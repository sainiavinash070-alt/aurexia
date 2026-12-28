import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Page } from '../components/ui';
import { STAFF_ROLES, useAuth, type StaffRole } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Customers, Fees, SiteNotice, Staff, Tickets } from '../components/AdminTools';
import Invest from '../components/Invest';
import { GoldDecor } from '../components/Motion';
import Notes from '../components/Notes';
import PracticeModule, { moduleNames } from '../components/PracticeModules';
import AdminStatus from '../components/AdminStatus';
import { Celebrate, SuccessDialog } from '../components/Celebrate';
import MyGold from '../components/MyGold';
import { TradeButton } from '../components/Market';
import PracticeDashboard, { Section, useOverview, type View } from '../components/PracticeDashboard';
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
  const [kind, setKind] = useState(() => sessionStorage.getItem('welcome'));
  useEffect(() => {
    if (!kind) return;
    sessionStorage.removeItem('welcome');
    // Code sign-ins keep a popup open until it is closed; password sign-ins get a short greeting.
    if (kind !== '1') return;
    const t = setTimeout(() => setKind(null), 2600);
    return () => clearTimeout(t);
  }, [kind]);
  if (!kind) return null;
  const note = 'Practice mode is virtual, with no cash value';
  if (kind === '1') return <div className="welcome"><Celebrate fireworks title="Welcome to AUREXIA" note={`Signed in · ${note}`} /></div>;
  return <SuccessDialog title={kind === 'verified' ? 'Registration successful' : 'Login successful'} note={note} onClose={() => setKind(null)}><p>{kind === 'verified' ? 'Your email is verified and your account is ready.' : 'Your email code was accepted.'}</p></SuccessDialog>;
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
      <GoldDecor />
      <Notes />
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

export type Module = { name: string; roles: StaffRole[]; table?: string; columns?: string };
const all = [...STAFF_ROLES];
const sa: StaffRole[] = ['super_admin'];
const fin: StaffRole[] = ['super_admin', 'finance_admin'];
const comp: StaffRole[] = ['super_admin', 'compliance_officer'];
const kyc: StaffRole[] = [...comp, 'kyc_officer'];
const ops: StaffRole[] = ['super_admin', 'operations_manager'];
const sup: StaffRole[] = [...ops, 'customer_support'];
// The admin menu while the site runs in Practice mode. The real-money record screens stay in
// the code (and stay protected by the database) but are replaced here by Practice versions.
const money: StaffRole[] = ['super_admin', 'finance_admin'];
const inGroup = (names: string[], roles: StaffRole[] = money) => names.map((name) => ({ name, roles }));
const groups: [string, { name: string; roles: StaffRole[] }[]][] = [
  ['Practice', [{ name: 'Dashboard', roles: money }, { name: 'Users', roles: all }, ...inGroup(['Buy Orders', 'Sell Orders', 'Stakes', 'Wallet Management', 'Reward Settlements', 'Plans'])]],
  ['Sample records', inGroup(['Gold Inventory', 'Vault Management', 'Reserve Verification', 'Token Management', 'Reward Funding', 'Payment Management', 'Physical Redemption'])],
  ['Website and admin', [...inGroup(['Notifications', 'Website CMS', 'Settings']), { name: 'Support messages', roles: sup }, { name: 'Staff & roles', roles: sa }, { name: 'Audit log', roles: comp }]],
];
const menu = groups.flatMap((g) => g[1]);
// Who sees what mirrors the database policies; the database is what enforces it.
export const realMoneyModules: Module[] = [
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
  useEffect(() => {
    void supabase!.from('user_roles').select('role').eq('user_id', userId).then(({ data }) => setRoles((data ?? []).map((r) => r.role as StaffRole)));
    void supabase!.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setAal2(data?.currentLevel === 'aal2'));
  }, [userId, session?.access_token]);
  if (!roles) return <Page title="Master Admin"><p>Checking permissions…</p></Page>;
  if (!roles.length) return <Page title="Access denied" lead="Your account does not have a staff role."><AdminStatus email={session?.user.email} role={false} mfa={aal2} />{!aal2 && <Security />}<button className="btn" onClick={() => void supabase!.auth.signOut()}>Sign in with another account</button></Page>;
  if (!aal2) return <Page title="Master Admin" lead="Staff access requires two-step verification. Set it up below."><AdminStatus email={session?.user.email} role mfa={false} /><Security /></Page>;
  return <AdminMenu roles={roles} userId={userId} />;
}
/** Only mounted for staff who passed the second factor. */
function AdminMenu({ roles, userId }: { roles: StaffRole[]; userId: string }) {
  const visible = menu.filter((m) => m.roles.some((r) => roles.includes(r)));
  const [active, setActive] = useState(visible[0]?.name);
  const [customers, setCustomers] = useState<number>();
  useEffect(() => { void supabase!.from('profiles').select('id', { count: 'exact', head: true }).then(({ count }) => setCustomers(count ?? undefined)); }, []);
  const name = visible.find((m) => m.name === active)?.name ?? visible[0]?.name;
  const canSee = roles.some((r) => money.includes(r));
  return (
    <div className="wrap body">
      <div className="draft"><strong>PRACTICE MODE</strong> · Sab kuch virtual hai. Asli paisa, deposit, withdraw aur asli gold band hai.</div>
      <div className="admin">
        <nav className="side" aria-label="Admin sections">{groups.map(([title, items]) => {
          const mine = items.filter((m) => visible.includes(m));
          return !!mine.length && <div className="side" key={title}><p className="eyebrow">{title}</p>{mine.map((m) => <button key={m.name} className={m.name === name ? 'on' : ''} onClick={() => setActive(m.name)}>{m.name}</button>)}</div>;
        })}</nav>
        <div>
          {canSee && <PracticeViews view={name} accounts={customers} edit={roles.includes('super_admin')} />}
          {name === 'Website CMS' && <Section title="Website CMS" practice={false} help="Har page ke upar dikhne wala announcement likhein; Practice / not real wali chetavni hamesha rahegi, hat nahi sakti."><SiteNoticeFor roles={roles} />{!roles.includes('super_admin') && <p className="muted">Badalne ke liye super_admin role chahiye.</p>}</Section>}
          {name === 'Users' && <>
            {!canSee && <h2>Users</h2>}
            <p className="help">Neeche saare registered accounts hain; galat account ko Restrict karke rok sakte hain.</p>
            <Customers roles={roles} me={userId} /></>}
          {name === 'Plans' && <Section title="Practice staking plans" help="Yahan naya plan banayein, din badlein, ya plan ON/OFF karein; purane stake nahi badalte."><PracticeAdmin part="plans" /></Section>}
          {name === 'Settings' && <Section title="Practice settings" help="Naye user ka starting balance, sabse bada order, practice ON/OFF aur optional fees yahan set karein.">
            <PracticeAdmin part="settings" /><Fees practice /><p className="muted fine">Saved fees also show in the website price popups.</p></Section>}
          {name === 'Support messages' && <Section title="Support messages" practice={false} help="Users ke message padhein aur status open, in progress ya closed karein."><Tickets /></Section>}
          {name === 'Staff & roles' && <Section title="Staff & roles" practice={false} help="Kisi ko admin team mein jodein ya uska role hatayein; sirf bharose wale logon ko dein."><Staff me={userId} /></Section>}
          {name === 'Audit log' && <Section title="Audit log" practice={false} help="Admin ne kab kya badla uska record; yeh badla ya mitaya nahi ja sakta."><Table title="Audit log" table="audit_logs" columns="created_at,actor_id,action,target" limit={100} empty="No changes recorded yet." /></Section>}
        </div>
      </div>
    </div>
  );
}
function PracticeViews({ view, accounts, edit }: { view?: string; accounts?: number; edit: boolean }) {
  const overview = useOverview();
  if (view && moduleNames.includes(view)) return <PracticeModule name={view} overview={overview} edit={edit} />;
  return view === 'Dashboard' || view === 'Users' || view === 'Orders' || view === 'Stakes' ? <PracticeDashboard view={view as View} overview={overview} accounts={accounts} /> : null;
}
const SiteNoticeFor = ({ roles }: { roles: StaffRole[] }) => (roles.includes('super_admin') ? <SiteNotice /> : null);
/** Rendered by AdminShell only after sign-in; the database enforces every permission. */
export function Admin() {
  const { session } = useAuth();
  return session ? <AdminHome userId={session.user.id} /> : null;
}
