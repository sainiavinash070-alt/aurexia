import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { vaed, vg, when } from './Practice';
import { Section, type Overview, type useOverview } from './PracticeDashboard';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Kind = { key: string; help: string; label: string; grams?: string; note?: string; statuses: string[]; user?: boolean; choices?: string[] };
const records: Record<string, Kind> = {
  'Gold Inventory': { key: 'inventory', help: 'Sample gold bars ka record banayein aur status badlein; yeh asli gold nahi hai.', label: 'Sample bar name', grams: 'Weight (grams)', note: 'Purity or note', statuses: ['available', 'allocated', 'retired'] },
  'Vault Management': { key: 'vault', help: 'Sample vault banayein, note likhein, open ya closed karein; koi asli vault nahi hai.', label: 'Sample vault name', grams: 'Sample capacity (grams)', note: 'Note', statuses: ['open', 'closed'] },
  'Reserve Verification': { key: 'reserve', help: 'Practice reserve check likhein aur users ke practice gold se milayein; yeh koi audit nahi hai.', label: 'Sample check name', grams: 'Grams counted (sample)', note: 'Note', statuses: ['draft', 'checked', 'cancelled'] },
  'Token Management': { key: 'token', help: 'Sample mint ya burn entry banayein; blockchain par kuch nahi banta.', label: 'Sample entry name', grams: 'Sample AURG quantity', note: 'Note', statuses: ['mint', 'burn', 'cancelled'] },
  'Reward Funding': { key: 'funding', help: 'Virtual reward pool mein grams likhein, taaki diye gaye practice reward se tulna ho sake.', label: 'Funding entry name', grams: 'Virtual grams', note: 'Note', statuses: ['added', 'cancelled'] },
  'Physical Redemption': { key: 'redemption', help: 'Practice redemption request banayein aur status aage badhayein; koi gold deliver nahi hota aur balance nahi badalta.', label: 'Request name', grams: 'Virtual grams', note: 'Note', statuses: ['requested', 'approved', 'completed', 'rejected'], user: true },
  'Payment Management': { key: 'payment', help: 'Sirf virtual jaanch ka status; yahan koi paisa, card ya bank detail nahi li jaati aur koi payment company judi nahi hai.', label: 'Virtual record type', statuses: ['pending', 'done', 'cancelled'], user: true, choices: ['Virtual buy check', 'Virtual sell check', 'Virtual adjustment'] },
};
export const moduleNames = [...Object.keys(records), 'Buy Orders', 'Sell Orders', 'Wallet Management', 'Reward Settlements', 'Notifications'];

const who = (r: Row) => r.full_name || (r.user_id ? `User ${String(r.user_id).slice(0, 8)}` : 'Everyone');
type Run = (fn: string, args: Row, after?: () => void) => Promise<void>;

function RecordForm({ kind, data, run, edit }: { kind: Kind; data: Overview; run: Run; edit: boolean }) {
  const blank = { id: '', label: kind.choices?.[0] ?? '', grams: '', note: '', status: kind.statuses[0], user: '' };
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  function save(e: FormEvent) {
    e.preventDefault();
    void run('admin_practice_record', { p_module: kind.key, p_id: f.id || null, p_label: f.label, p_grams: !kind.grams || f.grams === '' ? null : Number(f.grams), p_note: kind.note ? f.note : null, p_status: f.status, p_user: f.user || null }, () => setF(blank));
  }
  const list = data.records.filter((r) => r.module === kind.key);
  const total = list.filter((r) => !['cancelled', 'rejected', 'retired'].includes(r.status)).reduce((t, r) => t + Number(r.grams ?? 0) * (r.status === 'burn' ? -1 : 1), 0);
  return (
    <>
      {kind.key === 'reserve' && <p>Users hold <strong>{vg(data.totals.grams)}</strong> practice gold. Sample counts add up to <strong>{vg(total)}</strong>.</p>}
      {kind.key === 'funding' && <p>Sample pool <strong>{vg(total)}</strong> · practice rewards given <strong>{vg(data.rewards)}</strong></p>}
      {edit && <form className="card form" onSubmit={save}>
        {kind.choices ? <label>{kind.label}<select value={f.label} onChange={set('label')}>{kind.choices.map((c) => <option key={c}>{c}</option>)}</select></label>
          : <label>{kind.label}<input required maxLength={80} value={f.label} onChange={set('label')} /></label>}
        {kind.grams && <label>{kind.grams}<input type="number" min="0" step="any" required value={f.grams} onChange={set('grams')} /></label>}
        {kind.note && <label>{kind.note}<input maxLength={300} value={f.note} onChange={set('note')} /></label>}
        {kind.user && <label>User<select value={f.user} onChange={set('user')}><option value="">No user</option>{data.users.map((u) => <option key={u.user_id} value={u.user_id}>{who(u)}</option>)}</select></label>}
        <label>Status<select value={f.status} onChange={set('status')}>{kind.statuses.map((s) => <option key={s}>{s}</option>)}</select></label>
        <span><button className="btn small">{f.id ? 'Save changes' : 'Add sample record'}</button> {f.id && <button type="button" className="btn ghost small" onClick={() => setF(blank)}>Cancel</button>}</span>
      </form>}
      {!list.length ? <p className="muted">No sample records yet.</p> : list.map((r) => (
        <div className="item" key={r.id}>
          <span><strong>{r.label}</strong> · {r.status}{r.grams != null && ` · ${vg(r.grams)}`}{r.user_id && ` · ${who(r)}`}<br /><span className="muted fine">SAMPLE · {when(r.created_at)}{r.note ? ` · ${r.note}` : ''}</span></span>
          {edit && <button className="btn ghost small" onClick={() => setF({ id: r.id, label: r.label, grams: r.grams == null ? '' : String(r.grams), note: r.note ?? '', status: r.status, user: r.user_id ?? '' })}>Edit</button>}
        </div>
      ))}
    </>
  );
}

function Orders({ side, data, run, edit }: { side: 'buy' | 'sell'; data: Overview; run: Run; edit: boolean }) {
  const list = data.orders.filter((o) => o.side === side);
  return !list.length ? <p className="muted">Abhi koi practice {side} order nahi hai.</p> : <>{list.map((o) => (
    <div className="item" key={o.id}>
      <span><strong>{who(o)}</strong> · {vg(o.grams)} · {vaed(o.total)}<br /><span className="muted fine">{when(o.created_at)} · {vaed(o.unit_price)} per gram{o.checked && ' · checked'}</span></span>
      {edit && <span>{!o.checked && <button className="btn ghost small" onClick={() => void run('admin_practice_check', { p_order: o.id })}>Mark checked</button>}{' '}
        {o.can_undo && <button className="btn ghost small" onClick={() => { if (window.confirm(`Undo this practice buy and return ${vaed(o.total)}?`)) void run('admin_practice_undo_buy', { p_order: o.id }); }}>Undo and refund (virtual)</button>}</span>}
    </div>
  ))}</>;
}

function Wallets({ data, run, edit }: { data: Overview; run: Run; edit: boolean }) {
  const [f, setF] = useState({ user: '', amount: '', reason: '' });
  return (
    <>
      {edit && <form className="card form" onSubmit={(e) => { e.preventDefault(); void run('admin_practice_balance', { p_user: f.user, p_change: Number(f.amount), p_reason: f.reason }, () => setF({ user: '', amount: '', reason: '' })); }}>
        <label>User<select required value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })}><option value="">Choose…</option>{data.users.map((u) => <option key={u.user_id} value={u.user_id}>{who(u)} · {vaed(u.balance_aed)}</option>)}</select></label>
        <label>Change virtual balance by (AED, use minus to reduce)<input type="number" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label>Reason<input required minLength={3} maxLength={120} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
        <button className="btn small">Update virtual balance</button>
      </form>}
      {!data.users.length ? <p className="muted">Abhi kisi ne practice shuru nahi ki.</p> : data.users.map((u) => <div className="item" key={u.user_id}><span><strong>{who(u)}</strong><br /><span className="muted fine">{vg(u.grams)} held</span></span><span>{vaed(u.balance_aed)}</span></div>)}
    </>
  );
}

function Settlements({ data, run, edit }: { data: Overview; run: Run; edit: boolean }) {
  return !data.stakes.length ? <p className="muted">Abhi koi practice stake nahi hai.</p> : <>{data.stakes.map((k) => {
    const due = !k.released_at && Date.parse(k.unlocks_at) <= Date.now();
    return (
      <div className="item" key={k.id}>
        <span><strong>{who(k)}</strong> · {k.plan_name} · {vg(k.grams)}<br /><span className="muted fine">{k.released_at ? `Settled ${when(k.released_at)} · reward ${vg(k.reward_grams ?? 0)}` : `Unlocks ${when(k.unlocks_at)}`}</span></span>
        {k.released_at ? <span className="badge">Settled</span> : !due ? <span className="badge">Locked</span> : edit && <button className="btn small" onClick={() => void run('admin_practice_settle', { p_stake: k.id })}>Settle (virtual)</button>}
      </div>
    );
  })}</>;
}

function Notify({ data, run, edit }: { data: Overview; run: Run; edit: boolean }) {
  const [f, setF] = useState({ user: '', title: '', body: '' });
  return (
    <>
      {edit && <form className="card form" onSubmit={(e) => { e.preventDefault(); void run('admin_practice_notify', { p_user: f.user || null, p_title: f.title, p_body: f.body }, () => setF({ user: '', title: '', body: '' })); }}>
        <label>Send to<select value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })}><option value="">Everyone</option>{data.users.map((u) => <option key={u.user_id} value={u.user_id}>{who(u)}</option>)}</select></label>
        <label>Title<input required maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>Message<textarea required maxLength={500} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <button className="btn small">Send in-app message</button>
      </form>}
      {data.notes.map((n) => <div className="item" key={n.id}><span><strong>{n.title}</strong><br />{n.body}<br /><span className="muted fine">{who(n)} · {when(n.created_at)}</span></span></div>)}
    </>
  );
}

const otherHelp: Record<string, string> = {
  'Buy Orders': 'Users ke practice buy dekhein, checked mark karein, ya bina chhue order ko undo karke virtual paisa lautayein.',
  'Sell Orders': 'Users ke practice sell dekhein aur checked mark karein.',
  'Wallet Management': 'Kisi user ka virtual balance badhayein ya ghatayein; reason likhna zaroori hai.',
  'Reward Settlements': 'Jin stake ki lock date poori ho gayi hai unko Settle karein; date se pehle nahi khulta.',
  Notifications: 'Ek user ya sabko app ke andar message bhejein; email ya SMS nahi jaata.',
};

export default function PracticeModule({ name, overview, edit }: { name: string; overview: ReturnType<typeof useOverview>; edit: boolean }) {
  const { data, error, load } = overview;
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  useEffect(() => setMsg(undefined), [name]);
  const run: Run = async (fn, args, after) => {
    const { error } = await supabase!.rpc(fn, args);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Saved (practice).' });
    if (!error) { after?.(); load(); }
  };
  const kind = records[name];
  return (
    <Section title={name} help={kind?.help ?? otherHelp[name]}>
      {!edit && <p className="muted">Badalne ke liye super_admin role chahiye.</p>}
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      {error === 'update' ? <div className="draft">Is section ko chalu karne ke liye Supabase mein <code>20270103000000_practice_admin.sql</code> ek baar chalayein, phir Refresh dabayein.</div>
        : error ? <p className="error">{error}</p> : !data ? <p className="muted">Loading…</p>
        : kind ? <RecordForm key={name} kind={kind} data={data} run={run} edit={edit} />
        : name === 'Buy Orders' ? <Orders side="buy" data={data} run={run} edit={edit} />
        : name === 'Sell Orders' ? <Orders side="sell" data={data} run={run} edit={edit} />
        : name === 'Wallet Management' ? <Wallets data={data} run={run} edit={edit} />
        : name === 'Reward Settlements' ? <Settlements data={data} run={run} edit={edit} />
        : <Notify data={data} run={run} edit={edit} />}
      <button className="btn ghost small" onClick={load}>Refresh</button>
    </Section>
  );
}
