// Runs the real migration in an in-memory Postgres with a minimal stand-in for Supabase's auth schema.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, phone text, raw_user_meta_data jsonb);
  create table auth.mfa_factors (user_id uuid, status text);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);
for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));

const [alice, bob, boss] = ['a', 'b', 'c'].map((c) => `${c.repeat(8)}-0000-4000-8000-000000000000`);
for (const [id, meta] of [[alice, { full_name: 'Test A', role: 'super_admin' }], [bob, { full_name: 'Test B' }], [boss, { full_name: 'Test C' }]])
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [id, meta]);
await db.query("insert into public.user_roles (user_id, role) values ($1, 'super_admin')", [boss]);
await db.query("insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key) values ($1, 1, 'AED', 1, 'k1')", [bob]);

async function as(user, sql, aal = 'aal1') {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}`);
  await db.query("select set_config('request.jwt.claims', $1, false)", [user ? JSON.stringify({ sub: user, aal }) : '']);
  try { return await db.query(sql); } finally { await db.exec('reset role'); }
}
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('PASS', name); };
const count = async (user, table, aal) => (await as(user, `select * from public.${table}`, aal)).rows.length;
const denied = (p) => assert.rejects(p, /permission denied|row-level security|not allowed|immutable|your own|violates/);

await test('every public table has row level security', async () => {
  const r = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  assert.deepEqual(r.rows, []);
});
await test('sign-up creates a profile and cannot self-assign a role', async () => {
  assert.equal(await count(alice, 'profiles'), 1);
  assert.equal(await count(alice, 'user_roles'), 0);
});
await test('anonymous visitors can read nothing', async () => { for (const t of ['profiles', 'buy_orders', 'audit_logs']) await denied(as(null, `select * from public.${t}`)); });
await test("a customer cannot see another customer's orders", async () => { assert.equal(await count(alice, 'buy_orders'), 0); assert.equal(await count(bob, 'buy_orders'), 1); });
await test('customers cannot write money records', async () => {
  await denied(as(bob, `insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key) values ('${bob}', 5, 'AED', 1, 'k2')`));
  await denied(as(bob, "update public.buy_orders set status = 'settled'"));
  await denied(as(bob, `insert into public.token_transactions (user_id, kind, grams) values ('${bob}', 'mint', 100)`));
});
await test('customers cannot grant roles or change account status', async () => {
  await denied(as(alice, `insert into public.user_roles (user_id, role) values ('${alice}', 'super_admin')`));
  await denied(as(alice, `select public.set_user_role('${alice}', 'super_admin', true)`, 'aal2'));
  await denied(as(alice, "update public.profiles set account_status = 'active'"));
});
await test('a customer can edit only their own name', async () => {
  assert.equal((await as(alice, "update public.profiles set full_name = 'New'")).affectedRows, 1);
});
await test('support messages: own only', async () => {
  await as(alice, `insert into public.support_tickets (user_id, subject, message) values ('${alice}', 's', 'm')`);
  await denied(as(alice, `insert into public.support_tickets (user_id, subject, message) values ('${bob}', 's', 'm')`));
  assert.equal(await count(bob, 'support_tickets'), 0);
});
await test('staff powers require a second factor', async () => {
  assert.equal(await count(boss, 'profiles'), 1);
  assert.equal(await count(boss, 'profiles', 'aal2'), 3);
  await denied(as(boss, `select public.set_user_role('${bob}', 'kyc_officer', true)`));
});
await test('super admin can grant a role (audited) but not to themselves', async () => {
  await as(boss, `select public.set_user_role('${bob}', 'customer_support', true)`, 'aal2');
  assert.equal(await count(bob, 'user_roles'), 1);
  assert.ok((await count(boss, 'audit_logs', 'aal2')) >= 2);
  await denied(as(boss, `select public.set_user_role('${boss}', 'finance_admin', true)`, 'aal2'));
});
await test('a role only opens its own area', async () => {
  assert.equal(await count(bob, 'support_tickets', 'aal2'), 1);
  assert.equal(await count(bob, 'audit_logs', 'aal2'), 0);
});
await test('audit log cannot be altered, even by the database owner', async () => { await denied(db.exec('delete from public.audit_logs')); await denied(db.exec("update public.audit_logs set action = 'x'")); });
await test('duplicate order keys are rejected; staking cannot be enabled without legal approval', async () => {
  await denied(db.query("insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key) values ($1, 1, 'AED', 1, 'k1')", [bob]));
  await denied(db.exec("insert into public.staking_plans (name, lock_days, min_grams, max_grams, enabled) values ('x', 30, 1, 2, true)"));
});
await test('with two-step verification on, a password-only session sees nothing', async () => {
  await db.query("insert into auth.mfa_factors values ($1, 'verified')", [bob]);
  assert.equal(await count(bob, 'buy_orders'), 0);
  assert.equal(await count(bob, 'buy_orders', 'aal2'), 1);
});
await test('every column the dashboards ask for exists', async () => {
  const src = readFileSync('src/pages/Dashboard.tsx', 'utf8');
  const found = [...src.matchAll(/table(?:: |=)['"](\w+)['"],? columns(?:: |=)['"]([\w,]+)['"]/g)];
  assert.ok(found.length >= 20);
  for (const [, table, cols] of found) await db.query(`select ${cols} from public.${table}`);
});
console.log(`${n} database tests passed`);
