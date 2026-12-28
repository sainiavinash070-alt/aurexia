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
await db.query("insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key, price_aed_per_gram) values ($1, 1, 'AED', 1, 'k1', 400)", [bob]);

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
await test('visitors can read only the notice and switched-on plans', async () => {
  assert.equal((await as(null, 'select * from public.public_staking_plans()')).rows.length, 0);
  await as(null, 'select public.get_site_notice()');
  await denied(as(null, 'select * from public.staking_plans'));
  await denied(as(null, "select public.admin_set_site_notice('x')"));
});
const save = (rate, on, legal, id = 'null') => `select public.admin_save_staking_plan(${id}, 'Ninety', 90, ${rate}, 1, 100, ${on}, '${legal}') as id`;
let plan;
await test('only finance staff with a second factor can save plans; switching on needs legal approval', async () => {
  await denied(as(alice, save(5, false, ''), 'aal2'));
  await denied(as(boss, save(5, false, '')));
  await denied(as(boss, save(5, true, ' '), 'aal2').catch((e) => { throw new Error('not allowed: ' + e.message); }));
  plan = (await as(boss, save(5, false, ''), 'aal2')).rows[0].id;
  await as(boss, save(6, true, 'TEST-REF', `'${plan}'`), 'aal2');
  assert.equal((await as(null, 'select * from public.public_staking_plans()')).rows.length, 1);
  assert.ok((await db.query("select 1 from public.audit_logs where action like 'staking_plan_%'")).rows.length >= 2);
});
await test('a customer cannot open a stake from the browser', async () => {
  await denied(as(alice, `insert into public.staking_positions (user_id, plan_id, grams, matures_at, stake_price_aed_per_gram) values ('${alice}', '${plan}', 5, now(), 400)`));
});
const buy = async (user, key, status = 'settled', grams = 5) => (await db.query(
  `insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key, status, price_aed_per_gram) values ($1, ${grams}, 'AED', 2000, $2, $3, 400) returning id`, [user, key, status])).rows[0].id;
const stake = (user, order) => db.query('insert into public.staking_positions (user_id, plan_id, buy_order_id, grams, matures_at) values ($1, $2, $3, 99, now())', [user, plan, order]);
let holding;
await test('a purchase must record its price and cannot be rewritten', async () => {
  await assert.rejects(db.query("insert into public.buy_orders (user_id, grams, currency, total_amount, idempotency_key) values ($1, 1, 'AED', 1, 'np')", [alice]), /price at purchase/);
  holding = await buy(alice, 'h1');
  await assert.rejects(db.exec('update public.buy_orders set price_aed_per_gram = 1'), /immutable/);
  await assert.rejects(db.query('update public.buy_orders set grams = 50 where id = $1', [holding]), /immutable/);
});
await test('only your own completed purchase can be staked', async () => {
  await assert.rejects(stake(alice, null), /only a completed purchase/);
  await assert.rejects(stake(alice, await buy(alice, 'q', 'quoted')), /only a completed purchase/);
  await assert.rejects(stake(alice, await buy(bob, 'b1')), /only a completed purchase/);
});
await test('lock rule: whole purchase at its bought price, no early exit, staked gold unsellable', async () => {
  await stake(alice, holding);
  const r = (await db.query("select grams, stake_price_aed_per_gram as price, lock_days, reward_rate, matures_at > now() + interval '89 days' as locked from public.staking_positions")).rows[0];
  assert.equal(Number(r.grams), 5); assert.equal(Number(r.price), 400); assert.equal(r.lock_days, 90); assert.equal(Number(r.reward_rate), 6); assert.ok(r.locked);
  await assert.rejects(stake(alice, holding), /already staked|unique|duplicate/);
  const sell = () => db.query("insert into public.sell_orders (user_id, grams, currency, total_amount, idempotency_key) values ($1, 1, 'AED', 1, 's1')", [alice]);
  await assert.rejects(sell(), /staked or not owned/);
  for (const sql of ["update public.staking_positions set status = 'withdrawn'", "update public.staking_positions set status = 'completed'", 'update public.staking_positions set matures_at = now()', 'delete from public.staking_positions'])
    await assert.rejects(db.exec(sql), /locked|immutable/);
  await as(boss, save(9, true, 'TEST-REF', `'${plan}'`), 'aal2');
  assert.equal(Number((await db.query('select reward_rate from public.staking_positions')).rows[0].reward_rate), 6);
  // Simulate the term ending: backdate with the rule briefly off, then close normally.
  await db.exec("alter table public.staking_positions disable trigger staking_position_rules; update public.staking_positions set matures_at = now() - interval '1 day'; alter table public.staking_positions enable trigger staking_position_rules");
  await db.exec("update public.staking_positions set status = 'completed'");
  await sell();
});
await test('admin actions check the role', async () => {
  await denied(as(alice, `select public.admin_set_account_status('${bob}', 'restricted')`, 'aal2'));
  await as(boss, `select public.admin_set_account_status('${alice}', 'restricted')`, 'aal2');
  await denied(as(boss, `select public.admin_set_account_status('${boss}', 'restricted')`, 'aal2'));
  await as(boss, "select public.admin_set_site_notice('Hello')", 'aal2');
  assert.equal((await as(null, 'select public.get_site_notice() as m')).rows[0].m, 'Hello');
});
const quote = async (kind, amount, price = 400) => (await as(null, `select public.fee_quote('${kind}', ${amount}, ${price}) as q`)).rows[0].q;
const fees = (kind, spread, pct, fixed, tax, on) => `select public.admin_save_fees('${kind}', ${spread}, ${pct}, ${fixed}, ${tax}, '${on}')`;
await test('no fees exist until staff with a second factor set them', async () => {
  assert.equal(await quote('buy', 1000), null);
  await denied(as(alice, fees('buy', 1, 1, 1, 1, 'charges'), 'aal2'));
  await denied(as(boss, fees('buy', 1, 1, 1, 1, 'charges')));
  await denied(as(null, fees('buy', 1, 1, 1, 1, 'charges')));
  await denied(as(boss, fees('buy', 99, 1, 1, 1, 'charges'), 'aal2'));
  await denied(as(boss, "update public.fee_schedules set fee_pct = 0", 'aal2'));
});
await test('quotes apply spread, fee and tax, and the lines add up', async () => {
  await as(boss, fees('buy', 1, 2, 10, 5, 'charges'), 'aal2');
  const b = await quote('buy', 1000);
  assert.equal(b.unit_price, 404); assert.equal(+(b.value + b.fee + b.tax).toFixed(2), 1000);
  assert.ok(Math.abs(b.tax - b.fee * 0.05) <= 0.02); assert.ok(Math.abs(b.fee - (b.value * 0.02 + 10)) <= 0.01);
  await as(boss, fees('buy', 0, 0, 0, 5, 'value'), 'aal2');
  assert.equal((await quote('buy', 1050)).value, 1000);
  await as(boss, fees('sell', 1, 2, 10, 5, 'value'), 'aal2');
  const s = await quote('sell', 10);
  assert.deepEqual([s.value, s.fee, s.tax, s.total], [3960, 89.2, 198, 3672.8]);
  await as(boss, fees('withdraw', 0, 1, 25, 5, 'charges'), 'aal2');
  const w = await quote('withdraw', 1000);
  assert.deepEqual([w.fee, w.tax, w.total], [35, 1.75, 963.25]);
  assert.equal((await quote('withdraw', 5)).too_small, true);
  await as(boss, "select public.admin_clear_fees('withdraw')", 'aal2');
  assert.equal(await quote('withdraw', 1000), null);
  assert.ok((await db.query("select 1 from public.audit_logs where action like 'fees_%'")).rows.length >= 4);
});
console.log(`${n} database tests passed`);
