import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { STAFF_ROLES, type StaffRole } from '../lib/auth';
import { supabase } from '../lib/supabase';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const explain = (m: string) => (/could not find the function|schema cache/i.test(m) ? 'This is not available yet. The latest database update needs to be applied.' : m);

function useList(table: string, columns: string) {
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState('');
  const load = useCallback(() => {
    void supabase!.from(table).select(columns).order('created_at', { ascending: false }).limit(100)
      .then(({ data, error }) => { setRows((data ?? []) as unknown as Row[]); setError(error?.message ?? ''); });
  }, [table, columns]);
  useEffect(load, [load]);
  return { rows, error, load };
}
function useAction(done: () => void) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  async function run(fn: string, args: Row) {
    setBusy(true); setMsg(undefined);
    const { error } = await supabase!.rpc(fn, args);
    setBusy(false);
    setMsg(error ? { ok: false, text: explain(error.message) } : { ok: true, text: 'Saved.' });
    if (!error) done();
    return !error;
  }
  const note = msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>;
  return { run, busy, note };
}

const emptyPlan = { id: '', name: '', lock_days: '90', reward_rate: '', min_grams: '1', max_grams: '1000', enabled: false, legal_approval_reference: '' };
export function StakingPlans() {
  const { rows, error, load } = useList('staking_plans', 'id,created_at,name,lock_days,reward_rate,min_grams,max_grams,enabled,legal_approval_reference');
  const [f, setF] = useState(emptyPlan);
  const { run, busy, note } = useAction(load);
  const field = (k: keyof typeof emptyPlan, label: string, type = 'number', required = true) => (
    <label>{label}<input type={type} step="any" min={type === 'number' ? 0 : undefined} required={required} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  async function save(e: FormEvent) {
    e.preventDefault();
    if (await run('admin_save_staking_plan', { p_id: f.id || null, p_name: f.name, p_lock_days: Number(f.lock_days), p_rate: f.reward_rate === '' ? null : Number(f.reward_rate), p_min: Number(f.min_grams), p_max: Number(f.max_grams), p_enabled: f.enabled, p_legal: f.legal_approval_reference })) setF(emptyPlan);
  }
  return (
    <section className="card">
      <h3>Staking Plans</h3>
      <form className="form" onSubmit={(e) => void save(e)}>
        {field('name', 'Plan name', 'text')}
        {field('lock_days', 'Lock days (no exit before this)')}
        {field('reward_rate', 'Reward percentage (% a year)', 'number', false)}
        {field('min_grams', 'Smallest purchase that can be staked (grams)')}
        {field('max_grams', 'Largest purchase that can be staked (grams)')}
        {field('legal_approval_reference', 'Legal approval reference (needed to switch on)', 'text', false)}
        <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Show this plan to visitors (ON)</label>
        <p className="muted fine">Customers can stake only gold they have bought, one whole purchase at a time. Turn on only with real legal approval. Staking and rewards stay closed either way. Changes never alter a stake already opened.</p>
        <button className="btn small" disabled={busy}>{f.id ? 'Save changes' : 'Create plan'}</button> {f.id && <button type="button" className="btn ghost small" onClick={() => setF(emptyPlan)}>Cancel</button>}
        {note}
      </form>
      {error && <p className="error">{error}</p>}
      {rows && !rows.length && <p className="muted">No plans yet.</p>}
      {rows?.map((r) => (
        <div className="item" key={r.id}><span><strong>{r.name}</strong> · {r.lock_days} days · {r.reward_rate ?? '—'}% · {r.enabled ? 'ON' : 'OFF'}</span>
          <button className="btn ghost small" onClick={() => setF({ id: r.id, name: r.name, lock_days: String(r.lock_days), reward_rate: String(r.reward_rate ?? ''), min_grams: String(r.min_grams), max_grams: String(r.max_grams), enabled: r.enabled, legal_approval_reference: r.legal_approval_reference ?? '' })}>Edit</button></div>
      ))}
    </section>
  );
}

const feeKinds = [['buy', 'Buying'], ['sell', 'Selling'], ['withdraw', 'Withdrawal']] as const;
const blankFees = { spread_pct: '', fee_pct: '', fee_aed: '', tax_pct: '', tax_on: '' };
function FeeForm({ kind, label, row, reload }: { kind: string; label: string; row?: Row; reload: () => void }) {
  const [f, setF] = useState(blankFees);
  useEffect(() => { setF(row ? { spread_pct: String(row.spread_pct), fee_pct: String(row.fee_pct), fee_aed: String(row.fee_aed), tax_pct: String(row.tax_pct), tax_on: row.tax_on } : blankFees); }, [row]);
  const { run, busy, note } = useAction(reload);
  const field = (k: keyof typeof blankFees, text: string) => <label>{text}<input type="number" min="0" step="any" required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <form className="form fee" onSubmit={(e) => { e.preventDefault(); void run('admin_save_fees', { p_kind: kind, p_spread: kind === 'withdraw' ? 0 : Number(f.spread_pct), p_fee_pct: Number(f.fee_pct), p_fee_aed: Number(f.fee_aed), p_tax_pct: Number(f.tax_pct), p_tax_on: f.tax_on }); }}>
      <h4>{label} · {row ? 'published' : 'not set'}</h4>
      {kind !== 'withdraw' && field('spread_pct', kind === 'buy' ? 'Spread added to market price (%)' : 'Spread taken off market price (%)')}
      {field('fee_pct', 'Fee (%)')}
      {field('fee_aed', 'Fixed fee (AED)')}
      {field('tax_pct', 'Tax (%)')}
      <label>Tax is charged on<select required value={f.tax_on} onChange={(e) => setF({ ...f, tax_on: e.target.value })}><option value="">Choose…</option><option value="charges">The fees only</option><option value="value">{kind === 'withdraw' ? 'The whole amount' : 'Gold value and fees'}</option></select></label>
      <button className="btn small" disabled={busy}>Save {label.toLowerCase()} fees</button> {row && <button type="button" className="btn ghost small" disabled={busy} onClick={() => void run('admin_clear_fees', { p_kind: kind })}>Remove</button>}
      {note}
    </form>
  );
}
export function Fees({ practice = false }: { practice?: boolean }) {
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState('');
  const load = useCallback(() => { void supabase!.from('fee_schedules').select('kind,spread_pct,fee_pct,fee_aed,tax_pct,tax_on').then(({ data, error }) => { setRows(data ?? []); setError(error ? 'This is not available yet. The latest database update needs to be applied.' : ''); }); }, []);
  useEffect(load, [load]);
  return (
    <section className="card">
      <h3>{practice ? 'Practice fees (optional)' : 'Fees & Deductions'}</h3>
      <p className="muted">Nothing is set until you save it. Enter 0 where there is no charge. Saved rates are shown to visitors in the price popups. Every change is recorded in the audit log.</p>
      {error ? <p className="error">{practice && 'Fees edit karne ke liye Supabase mein 20270101000000_fees.sql ek baar chalayein. '}{error}</p> : !rows ? <p className="muted">Loading…</p> : <div className="pair">{feeKinds.filter(([kind]) => !practice || kind !== 'withdraw').map(([kind, label]) => <FeeForm key={kind} kind={kind} label={label} row={rows.find((r) => r.kind === kind)} reload={load} />)}</div>}
    </section>
  );
}

export function Customers({ roles, me }: { roles: StaffRole[]; me: string }) {
  const { rows, error, load } = useList('profiles', 'id,created_at,full_name,account_status');
  const { run, busy, note } = useAction(load);
  const can = roles.includes('super_admin') || roles.includes('compliance_officer');
  return (
    <section className="card">
      <h3>Customer Management</h3>
      {note}{error && <p className="error">{error}</p>}
      {rows?.map((r) => (
        <div className="item" key={r.id}><span>{r.full_name || 'No name'} · {r.account_status}<br /><code className="muted fine">{r.id}</code></span>
          {can && r.id !== me && <button className="btn ghost small" disabled={busy} onClick={() => void run('admin_set_account_status', { target: r.id, new_status: r.account_status === 'active' ? 'restricted' : 'active' })}>{r.account_status === 'active' ? 'Restrict' : 'Reactivate'}</button>}</div>
      ))}
    </section>
  );
}

export function Tickets() {
  const { rows, error, load } = useList('support_tickets', 'id,created_at,subject,message,status');
  const { run, busy, note } = useAction(load);
  return (
    <section className="card">
      <h3>Support Tickets</h3>
      {note}{error && <p className="error">{error}</p>}
      {rows && !rows.length && <p className="muted">No messages.</p>}
      {rows?.map((r) => (
        <div className="item" key={r.id}><span><strong>{r.subject}</strong><br />{r.message}</span>
          <select aria-label="Status" value={r.status} disabled={busy} onChange={(e) => void run('admin_set_ticket_status', { ticket: r.id, new_status: e.target.value })}>{['open', 'in_progress', 'closed'].map((s) => <option key={s}>{s}</option>)}</select></div>
      ))}
    </section>
  );
}

export function Staff({ me }: { me: string }) {
  const roles = useList('user_roles', 'created_at,user_id,role');
  const people = useList('profiles', 'id,created_at,full_name');
  const { run, busy, note } = useAction(roles.load);
  const [target, setTarget] = useState('');
  const [role, setRole] = useState<StaffRole>('customer_support');
  const name = (id: string) => people.rows?.find((p) => p.id === id)?.full_name || id;
  return (
    <section className="card">
      <h3>Staff &amp; Permissions</h3>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run('set_user_role', { target, new_role: role, grant_it: true }); }}>
        <label>Person<select required value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Choose…</option>{people.rows?.filter((p) => p.id !== me).map((p) => <option key={p.id} value={p.id}>{p.full_name || p.id}</option>)}</select></label>
        <label>Role<select value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>{STAFF_ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
        <button className="btn small" disabled={busy}>Give role</button>{note}
      </form>
      {roles.rows?.map((r) => (
        <div className="item" key={r.user_id + r.role}><span>{name(r.user_id)} · {r.role}</span>
          {r.user_id !== me && <button className="btn ghost small" disabled={busy} onClick={() => void run('set_user_role', { target: r.user_id, new_role: r.role, grant_it: false })}>Remove</button>}</div>
      ))}
    </section>
  );
}

export function SiteNotice() {
  const [text, setText] = useState('');
  const { run, busy, note } = useAction(() => window.dispatchEvent(new Event('site-notice')));
  useEffect(() => { void supabase!.rpc('get_site_notice').then(({ data }) => setText((data as string) ?? '')); }, []);
  return (
    <section className="card">
      <h3>Website announcement</h3>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run('admin_set_site_notice', { message: text }); }}>
        <label>Message shown at the top of every page (leave empty to hide)<textarea maxLength={200} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="btn small" disabled={busy}>Publish announcement</button>{note}
      </form>
    </section>
  );
}
