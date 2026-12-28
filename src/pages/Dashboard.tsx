import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Page } from '../components/ui';
import { STAFF_ROLES, useAuth, type StaffRole } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Customers, Fees, SiteNotice, Staff, StakingPlans, Tickets } from '../components/AdminTools';
import Invest from '../components/Invest';
import AdminStatus from '../components/AdminStatus';
import { Celebrate } from '../components/Celebrate';
import MyGold from '../components/MyGold';
import { TradeButton } from '../components/Market';
import { PracticeAdmin, PracticeHome } from '../components/Practice';
import { usePortfolio } from '../lib/holdings';

type Row = Record<string, unknown>;
function useRows(table: string, columns: string, limit = 25, owner?: string) {
  const [state, set] = useState<{ rows?: Row[]; error?: string }>({});
  useEffect(() => {
    let live = true;
    const query = supabase!.from(table).select(columns);
    // Staff can read everyone's rows; a personal dashboard must still show only its owner's.
    void (owner ? query.eq('user_id', owner) : query).order('created_at', { ascending: false }).limit(limit)
      .then(({ data, error }) => live && set(error ? { error: error.message } : { rows: data as unknown as Row[] }));
    return () => { live = false; };
  }, [table, columns, limit, owner]);
  return state;
}
const labels: Record<string, string> = { created_at: 'Date', price_aed_per_gram: 'Price per gram (AED)', stake_price_aed_per_gram: 'Purchase price (AED)', matures_at: 'Unlocks', full_name: 'Name' };
const cell = (column: string, value: unknown) =>
  value === null || value === undefined ? '—'
  : column.endsWith('_at') ? new Date(String(value)).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  : typeof value === 'object' ? JSON.stringify(value) : String(value).replace(/_/g, ' ');
function Table({ title, table, columns, limit, owner, empty = 'No records.' }: { title: string; table: string; columns: string; limit?: number; owner?: string; empty?: string }) {
  const { rows, error } = useRows(table, columns, limit, owner);
  const cols = columns.split(',');
  return (
    <section className="card">
      <h3>{title}</h3>
      {error ? <p className="error">Could not load right now.</p> : !rows ? <p className="muted">Loading…</p> : !rows.length ? <p className="muted">{empty}</p> : (
        <div className="scroll"><table><thead><tr>{cols.map((c) => <th key={c}>{labels[c] ?? c.replace(/_/g, ' ')}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}>{cell(c, r[c])}</td>)}</tr>)}</tbody></table></div>
      )}
    </section>
  );
}

function Guard({ title, children }: { title: string; children: (userId: string) => React.ReactNode }) {
  const { loading, session, needsMfa } = useAuth();
  if (!supabase) return <Page title={title} lead="Accounts are not available right now."><Link className="btn" to="/">Go home</Link></Page>;
  if (loading) return <Page title={title}><p>Loading…</p></Page>;
  if (!session || needsMfa) return <Navigate to="/login" replace />;
  return <>{children(session.user.id)}</>;
}

function Security() {
  const { refresh } = useAuth();
  const [enrol, setEnrol] = useState<{ id: string; qr: string; secret: string }>();
  const [on, setOn] = useState<boolean>();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { void supabase!.auth.mfa.listFactors().then(({ data }) => setOn(!!data?.totp.length)); }, []);
  async function start() {
    setMsg('');
    const list = await supabase!.auth.mfa.listFactors();
    for (const f of list.data?.all.filter((f) => f.status === 'unverified') ?? []) await supabase!.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase!.auth.mfa.enroll({ factorType: 'totp' });
    if (error) return setMsg(error.message);
    setEnrol({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function verify() {
    const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId: enrol!.id, code });
    if (error) return setMsg(error.message);
    setEnrol(undefined); setOn(true); setMsg('Two-step verification is on.'); await refresh();
  }
  return (
    <section className="card">
      <h3>Security</h3>
      <p>Two-step verification: <strong>{on === undefined ? '…' : on ? 'On' : 'Off'}</strong></p>
      {on === false && !enrol && <button className="btn small" onClick={() => void start()}>Set up authenticator app</button>}
      {enrol && <div className="form"><img className="qr" src={enrol.qr} alt="QR code for your authenticator app" /><p className="muted">Or enter this key: <code>{enrol.secret}</code></p><label>6-digit code<input value={code} inputMode="numeric" onChange={(e) => setCode(e.target.value)} /></label><button className="btn small" onClick={() => void verify()}>Turn on</button></div>}
      <p><button className="btn ghost small" onClick={() => void supabase!.auth.signOut({ scope: 'others' }).then(({ error }) => setMsg(error ? error.message : 'Other devices have been signed out.'))}>Sign out other devices</button> <button className="btn ghost small" onClick={() => void supabase!.auth.signOut()}>Sign out</button></p>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}

function Welcome() {
  const [show, setShow] = useState(() => sessionStorage.getItem('welcome') === '1');
  useEffect(() => {
    if (!show) return;
    sessionStorage.removeItem('welcome');
    const t = setTimeout(() => setShow(false), 2600);
    return () => clearTimeout(t);
  }, [show]);
  return show ? <div className="welcome"><Celebrate title="Welcome to AUREXIA" note="Signed in · Practice mode is virtual, with no cash value" /></div> : null;
}

function CustomerHome({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<{ full_name: string; account_status: string } | null>();
  const real = usePortfolio(userId);
  useEffect(() => {
    void supabase!.from('profiles').select('full_name,account_status').eq('id', userId).maybeSingle().then(({ data }) => setProfile(data));
  }, [userId]);
  return (
    <Page title="Dashboard" eyebrow={profile ? `Welcome, ${profile.full_name || 'customer'}` : 'Your account'}>
      <Welcome />
      {profile === null && <p className="error">Your profile could not be loaded. Please contact support.</p>}
      {profile && profile.account_status !== 'active' && <div className="draft">Your account is restricted.</div>}
      <div className="row">{(['Deposit', 'Withdraw'] as const).map((k) => <TradeButton key={k} kind={k} ghost />)}<Link className="btn ghost small" to="/contact">Support</Link></div>
      <PracticeHome />
      {!!real.data?.holdings.length && <>
      <h2>Purchased gold</h2>
      <MyGold userId={userId} />
      <Invest userId={userId} />
      <Table title="Purchases" table="buy_orders" columns="created_at,grams,price_aed_per_gram,status" owner={userId} empty="No purchases yet." />
      <Table title="Sales" table="sell_orders" columns="created_at,grams,currency,status" owner={userId} empty="No sales yet." />
      <Table title="Staking" table="staking_positions" columns="created_at,grams,matures_at,status" owner={userId} empty="No staking yet." />
      <Table title="Transfers" table="token_transactions" columns="created_at,kind,grams,status" owner={userId} empty="No transfers yet." />
      </>}
      <Table title="Your support messages" table="support_tickets" columns="created_at,subject,status" owner={userId} empty="No messages yet." />
      <Security />
    </Page>
  );
}
export const Dashboard = () => <Guard title="Dashboard">{(id) => <CustomerHome userId={id} />}</Guard>;

type Module = { name: string; roles: StaffRole[]; table?: string; columns?: string };
const all = [...STAFF_ROLES];
const sa: StaffRole[] = ['super_admin'];
const fin: StaffRole[] = ['super_admin', 'finance_admin'];
const comp: StaffRole[] = ['super_admin', 'compliance_officer'];
const kyc: StaffRole[] = [...comp, 'kyc_officer'];
const ops: StaffRole[] = ['super_admin', 'operations_manager'];
const sup: StaffRole[] = [...ops, 'customer_support'];
// Who sees what mirrors the database policies; the database is what enforces it.
const modules: Module[] = [
  { name: 'Customer Management', roles: all, table: 'profiles', columns: 'created_at,full_name,account_status' },
  { name: 'Staking Plans', roles: ['super_admin', 'finance_admin'], table: 'staking_plans', columns: 'created_at,name,lock_days,enabled' },
  { name: 'Staking Positions', roles: ['super_admin', 'finance_admin'], table: 'staking_positions', columns: 'created_at,user_id,buy_order_id,grams,stake_price_aed_per_gram,matures_at,status' },
  { name: 'Fees & Deductions', roles: ['super_admin', 'finance_admin'] },
  { name: 'Practice Mode', roles: ['super_admin', 'finance_admin'] },
  { name: 'KYC Management', roles: kyc, table: 'kyc_records', columns: 'created_at,user_id,status,provider' },
  { name: 'Support Tickets', roles: sup, table: 'support_tickets', columns: 'created_at,subject,message,status' },
  { name: 'Staff & Permissions', roles: sa, table: 'user_roles', columns: 'created_at,user_id,role' },
  { name: 'Audit Logs', roles: comp, table: 'audit_logs', columns: 'created_at,actor_id,action,target' },
  { name: 'Gold Inventory', roles: [...fin, 'operations_manager'], table: 'gold_assets', columns: 'created_at,serial_number,weight_grams,purity,status' },
  { name: 'Vault Management', roles: [...fin, 'operations_manager'], table: 'vaults', columns: 'created_at,name,custodian,location' },
  { name: 'Reserve Verification', roles: [...fin, 'compliance_officer'], table: 'reserve_audits', columns: 'created_at,audit_date,auditor,verified_grams' },
  { name: 'Token Management', roles: fin, table: 'token_transactions', columns: 'created_at,kind,grams,status' },
  { name: 'Buy Orders', roles: fin, table: 'buy_orders', columns: 'created_at,user_id,grams,price_aed_per_gram,status' },
  { name: 'Sell Orders', roles: fin, table: 'sell_orders', columns: 'created_at,user_id,grams,status' },
  { name: 'Wallet Management', roles: fin, table: 'wallets', columns: 'created_at,user_id,address' },
  { name: 'Payment Management', roles: fin, table: 'payment_transactions', columns: 'created_at,provider,amount,currency,status' },
  { name: 'Reward Funding', roles: fin, table: 'reward_pools', columns: 'created_at,funding_source,funded_grams' },
  { name: 'Reward Settlements', roles: fin, table: 'reward_transactions', columns: 'created_at,user_id,grams,status' },
  { name: 'Physical Redemption', roles: ops, table: 'redemption_requests', columns: 'created_at,user_id,grams,status' },
  { name: 'Notifications', roles: sup, table: 'notifications', columns: 'created_at,user_id,title' },
  { name: 'Website CMS', roles: sa },
];

function AdminHome({ userId }: { userId: string }) {
  const [roles, setRoles] = useState<StaffRole[]>();
  const [aal2, setAal2] = useState(false);
  const { session } = useAuth();
  const [active, setActive] = useState(modules[0].name);
  const [customers, setCustomers] = useState<number>();
  useEffect(() => {
    void supabase!.from('user_roles').select('role').eq('user_id', userId).then(({ data }) => setRoles((data ?? []).map((r) => r.role as StaffRole)));
    void supabase!.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setAal2(data?.currentLevel === 'aal2'));
  }, [userId, session?.access_token]);
  useEffect(() => { if (aal2 && roles?.length) void supabase!.from('profiles').select('id', { count: 'exact', head: true }).then(({ count }) => setCustomers(count ?? undefined)); }, [aal2, roles]);
  if (!roles) return <Page title="Master Admin"><p>Checking permissions…</p></Page>;
  if (!roles.length) return <Page title="Access denied" lead="Your account does not have a staff role."><AdminStatus email={session?.user.email} role={false} mfa={aal2} />{!aal2 && <Security />}<button className="btn" onClick={() => void supabase!.auth.signOut()}>Sign in with another account</button></Page>;
  if (!aal2) return <Page title="Master Admin" lead="Staff access requires two-step verification. Set it up below."><AdminStatus email={session?.user.email} role mfa={false} /><Security /></Page>;
  const visible = modules.filter((m) => m.roles.some((r) => roles.includes(r)));
  const mod = visible.find((m) => m.name === active) ?? visible[0];
  return (
    <Page title="Master Admin" eyebrow={roles.join(', ').replace(/_/g, ' ')}>
      <div className="grid stats">
        <div className="card"><p className="muted">Registered accounts</p><p className="big">{customers ?? '—'}</p></div>
      </div>
      <div className="admin">
        <div className="side">{visible.map((m) => <button key={m.name} className={m.name === mod.name ? 'on' : ''} onClick={() => setActive(m.name)}>{m.name}</button>)}</div>
        <div>{mod.name === 'Staking Plans' ? <StakingPlans />
          : mod.name === 'Fees & Deductions' ? <Fees />
          : mod.name === 'Practice Mode' ? <PracticeAdmin />
          : mod.name === 'Customer Management' ? <Customers roles={roles} me={userId} />
          : mod.name === 'Support Tickets' ? <Tickets />
          : mod.name === 'Staff & Permissions' ? <Staff me={userId} />
          : mod.name === 'Website CMS' ? <SiteNotice />
          : mod.table ? <><Table key={mod.table} title={mod.name} table={mod.table} columns={mod.columns!} limit={100} /><p className="muted">View only.</p></>
          : null}</div>
      </div>
    </Page>
  );
}
/** Rendered by AdminShell only after sign-in; the database enforces every permission. */
export function Admin() {
  const { session } = useAuth();
  return session ? <AdminHome userId={session.user.id} /> : null;
}
