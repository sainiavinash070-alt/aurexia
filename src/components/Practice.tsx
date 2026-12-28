import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { aed, useGoldPrice } from '../lib/price';
import { supabase } from '../lib/supabase';
import { Graph, series } from './Invest';
import { GoldMarket, TradeButton } from './Market';
import Quote from './Quote';
import { Celebrate } from './Celebrate';
import GoldRain from './GoldRain';

type Order = { id: string; side: 'buy' | 'sell' | 'reward'; grams: number; left?: number; unit_price: number; fee: number; tax: number; total: number; created_at: string };
type Stake = { id: string; lot_id: string; plan_name: string; grams: number; lock_days: number; reward_rate: number | null; created_at: string; unlocks_at: string; released_at: string | null; reward_grams: number | null };
type Plan = { id: string; name: string; lock_days: number; reward_rate: number | null; min_grams: number; max_grams: number; enabled: boolean };
export type State = { enabled: boolean; max_order: number | null; balance: number; orders: Order[]; stakes: Stake[]; plans: Plan[] };

export const NOTICE = 'Practice mode: virtual money and virtual gold only. No cash value. It cannot be withdrawn, exchanged or turned into money or gold.';
export const vaed = (n: number) => `${aed(Number(n))} virtual`;
export const vg = (n: number) => `${Number(n).toFixed(4)} g virtual`;
export const when = (s: string) => new Date(s).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const explain = (m: string) => (/could not find the function|schema cache/i.test(m) ? 'Practice mode is not available yet. The latest database update needs to be applied.' : m);
const changed = () => window.dispatchEvent(new Event('practice'));

export function usePractice() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [s, set] = useState<{ data?: State; error?: string }>({});
  useEffect(() => {
    if (!supabase || !userId) return;
    let live = true;
    const load = () => void supabase!.rpc('practice_state').then(({ data, error }) => live && set(error || !data?.orders ? { error: explain(error?.message ?? 'Practice records could not be loaded.') } : { data: data as State }));
    load();
    window.addEventListener('practice', load);
    return () => { live = false; window.removeEventListener('practice', load); };
  }, [userId]);
  return s;
}

export const staked = (d: State, lot: string) => d.stakes.find((k) => k.lot_id === lot && !k.released_at);
export const lots = (d: State) => d.orders.filter((o) => o.side !== 'sell' && Number(o.left) > 0);

function Receipt({ order, stake }: { order?: Order; stake?: Stake }) {
  const rows: [string, string][] = order
    ? [['Type', `Practice ${order.side}`], ['Date', when(order.created_at)], ['Gold', vg(order.grams)], ['Price per gram', vaed(order.unit_price)], ['Fee', vaed(order.fee)], ['Tax', vaed(order.tax)], [order.side === 'buy' ? 'Paid' : 'Received', vaed(order.total)], ['Reference', order.id.slice(0, 8)]]
    : [['Type', 'Practice stake'], ['Plan', stake!.plan_name], ['Gold', vg(stake!.grams)], ['Locked until', when(stake!.unlocks_at)], ['Practice reward', stake!.reward_rate ? `${stake!.reward_rate}% a year, virtual` : 'None'], ['Reference', stake!.id.slice(0, 8)]];
  return (
    <div className="receipt" role="status">
      {order?.side === 'buy' && <GoldRain burst />}
      <Celebrate title={order ? `Practice ${order.side} successful` : 'Practice stake locked'} fireworks={order?.side === 'buy'} />
      <h4>Practice receipt · virtual</h4>
      <table className="breakdown"><tbody>{rows.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
      <p className="muted fine">{NOTICE}</p>
    </div>
  );
}

export function PracticeForm({ kind, holdingId }: { kind: 'Buy' | 'Sell' | 'Stake'; holdingId?: string }) {
  const { session, needsMfa } = useAuth();
  const { data, error } = usePractice();
  const { price } = useGoldPrice();
  const [value, setValue] = useState('');
  const [lotId, setLot] = useState(holdingId ?? '');
  const [planId, setPlan] = useState('');
  const [request, setRequest] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [done, setDone] = useState<{ order?: Order; stake?: Stake }>();
  const n = Number(value) > 0 ? Number(value) : 0;
  const notice = <p className="draft">{NOTICE}</p>;
  if (!session) return (
    <>
      {notice}
      {kind !== 'Stake' && <><label>{kind === 'Sell' ? 'Gold (grams, virtual)' : 'Amount (virtual AED)'}<input type="number" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} /></label><Quote kind={kind} amount={n} price={price} /></>}
      <p><Link className="btn" to="/login">Log in to practise</Link></p>
    </>
  );
  if (needsMfa) return <>{notice}<p>Enter the code from your authenticator app to finish signing in.</p><p><Link className="btn" to="/login">Enter code</Link></p></>;
  if (error) return <>{notice}<p className="error">{error}</p></>;
  if (!data) return <p className="muted">Loading…</p>;
  if (done) return <><Receipt {...done} /><button className="btn ghost small" onClick={() => { setDone(undefined); setValue(''); setRequest(crypto.randomUUID()); }}>New practice order</button></>;

  const open = lots(data).filter((o) => !staked(data, o.id));
  const lot = open.find((o) => o.id === lotId) ?? open[0];
  const plans = lot ? data.plans.filter((p) => Number(lot.left) >= p.min_grams && Number(lot.left) <= p.max_grams) : [];
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const grams = lot && value === '' ? Number(lot.left) : n;
  const ready = data.enabled && (kind === 'Buy' ? n > 0 && n <= data.balance : kind === 'Sell' ? !!lot && grams > 0 && grams <= Number(lot.left) : !!lot && !!plan);

  async function confirm(e: FormEvent) {
    e.preventDefault(); setBusy(true); setFailed('');
    const { data: row, error } = kind === 'Buy' ? await supabase!.rpc('practice_buy', { p_aed: n, p_request: request })
      : kind === 'Sell' ? await supabase!.rpc('practice_sell', { p_lot: lot!.id, p_grams: grams, p_request: request })
      : await supabase!.rpc('practice_stake', { p_lot: lot!.id, p_plan: plan!.id });
    setBusy(false);
    if (error) return setFailed(explain(error.message));
    setDone(kind === 'Stake' ? { stake: row as Stake } : { order: row as Order });
    changed();
  }
  const pick = lot && <label>Your practice purchase<select value={lot.id} onChange={(e) => { setLot(e.target.value); setValue(''); }}>{open.map((o) => <option key={o.id} value={o.id}>{vg(o.left!)} · {when(o.created_at)}</option>)}</select></label>;
  return (
    <form className="form" onSubmit={(e) => void confirm(e)}>
      {notice}
      {!data.enabled && <p className="error">Practice trading is paused.</p>}
      {kind === 'Buy' ? (
        <>
          <p>Virtual balance: <strong>{vaed(data.balance)}</strong>{data.max_order ? ` · largest purchase ${vaed(data.max_order)}` : ''}</p>
          <label>Amount (virtual AED)<input type="number" min="0" step="0.01" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
          {n > data.balance ? <p className="error">Not enough virtual balance.</p> : <Quote kind="Buy" amount={n} price={price} />}
        </>
      ) : !lot ? <p className="quote">You have no {kind === 'Stake' ? 'unstaked ' : ''}practice gold. Make a practice purchase first.</p> : kind === 'Sell' ? (
        <>
          {pick}
          <label>Gold to sell (grams, virtual)<input type="number" min="0" step="any" placeholder={`All: ${Number(lot.left)}`} value={value} onChange={(e) => setValue(e.target.value)} /></label>
          {grams > Number(lot.left) ? <p className="error">That is more than this purchase holds.</p> : <Quote kind="Sell" amount={grams} price={price} />}
        </>
      ) : (
        <>
          {pick}
          <p>Price recorded at purchase: <strong>{vaed(lot.unit_price)}</strong> per gram. All {vg(lot.left!)} of this purchase is staked.</p>
          {plan ? (
            <>
              <label>Practice plan<select value={plan.id} onChange={(e) => setPlan(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.lock_days} days</option>)}</select></label>
              <p>Locked for <strong>{plan.lock_days} days</strong>. No exit before then. {plan.reward_rate ? `Practice reward ${plan.reward_rate}% a year, virtual only.` : 'No practice reward on this plan.'}</p>
            </>
          ) : <p className="muted">No practice plan fits this purchase.</p>}
        </>
      )}
      <p className="muted fine">The price is read by the server when you confirm, so it can differ slightly from the estimate.</p>
      {failed && <p className="error">{failed}</p>}
      <button className="btn" disabled={busy || !ready}>Confirm practice {kind.toLowerCase()}</button>
    </form>
  );
}

export const PracticeHistory = ({ data }: { data: State }) => (
  <section className="card">
    <h3>Practice history (virtual)</h3>
    {!data.orders.length ? <p className="muted">No practice orders yet.</p> : (
      <div className="scroll"><table><thead><tr><th>Date</th><th>Type</th><th>Gold</th><th>Price per gram</th><th>Fee + tax</th><th>Amount</th></tr></thead>
        <tbody>{[...data.orders].reverse().map((o) => <tr key={o.id}><td>{when(o.created_at)}</td><td>Practice {o.side}</td><td>{vg(o.grams)}</td><td>{vaed(o.unit_price)}</td><td>{vaed(Number(o.fee) + Number(o.tax))}</td><td>{vaed(o.total)}</td></tr>)}</tbody></table></div>
    )}
  </section>
);

/** The user's practice purchases, each with what can be done to it now: sell, stake or unlock. */
export function PracticeLots({ data, title }: { data: State; title: string }) {
  const [failed, setFailed] = useState('');
  async function release(id: string) {
    const { error } = await supabase!.rpc('practice_release', { p_stake: id });
    setFailed(error ? explain(error.message) : ''); if (!error) changed();
  }
  return (
    <section className="card">
      <h3>{title}</h3>
      {!lots(data).length ? <p className="muted">No practice gold yet. Make a practice purchase to start.</p> : lots(data).map((o) => {
        const k = staked(data, o.id);
        return (
          <div className="item" key={o.id}>
            <span><strong>{vg(o.left!)}</strong> {o.side === 'reward' ? 'practice reward' : 'bought'} {when(o.created_at)} at {vaed(o.unit_price)} per gram{k && <><br /><span className="muted">{k.plan_name}: locked until {when(k.unlocks_at)}</span></>}</span>
            {!k ? <span><TradeButton kind="Sell" holdingId={o.id} ghost /> <TradeButton kind="Stake" holdingId={o.id} ghost /></span>
              : Date.parse(k.unlocks_at) <= Date.now() ? <button className="btn small" onClick={() => void release(k.id)}>Unlock practice gold</button>
              : <span className="badge">Locked · virtual</span>}
          </div>
        );
      })}
      {failed && <p className="error">{failed}</p>}
    </section>
  );
}

export function PracticeHome() {
  const { data, error } = usePractice();
  const { price } = useGoldPrice();
  const gold = data ? lots(data).reduce((t, o) => t + Number(o.left), 0) : 0;
  const locked = data ? data.stakes.filter((k) => !k.released_at).reduce((t, k) => t + Number(k.grams), 0) : 0;
  return (
    <>
      <h2>Practice account · virtual</h2>
      <p className="draft">{NOTICE}</p>
      <div className="row">{(['Buy', 'Sell', 'Stake'] as const).map((k) => <TradeButton key={k} kind={k} ghost={k !== 'Buy'} />)}</div>
      {error ? <p className="error">{error}</p> : !data ? <p className="muted">Loading…</p> : (
        <>
          <div className="grid stats">
            {[['Virtual balance', vaed(data.balance)], ['Practice gold', vg(gold)], ['Gold value now (virtual)', price ? vaed(gold * price) : '—'], ['Practice total (virtual)', price ? vaed(Number(data.balance) + gold * price) : '—'], ['Staked (virtual)', vg(locked)], ['Available (virtual)', vg(gold - locked)]].map(([l, v]) => <div className="card" key={l}><p className="muted">{l}</p><p className="big">{v}</p></div>)}
          </div>
          <PracticeLots data={data} title="Practice portfolio" />
          <GoldMarket />
          <div className="pair">
            <Graph title="Practice investment graph (virtual)" points={series(data.orders.map((o) => ({ at: o.created_at, grams: (o.side === 'sell' ? -1 : 1) * Number(o.grams) })))} error={false} price={price} empty="Your practice investment graph starts with your first practice purchase." />
            <Graph title="Practice staking graph (virtual)" points={series(data.stakes.flatMap((k) => [{ at: k.created_at, grams: Number(k.grams) }, ...(k.released_at ? [{ at: k.released_at, grams: -Number(k.grams) }] : [])]))} error={false} price={price} empty="Your practice staking graph starts with your first practice stake." />
          </div>
          <PracticeHistory data={data} />
        </>
      )}
    </>
  );
}

const blank = { id: '', name: '', lock_days: '30', reward_rate: '', min_grams: '0.001', max_grams: '1000', enabled: true };
export function PracticeAdmin({ part }: { part: 'plans' | 'settings' }) {
  const [data, setData] = useState<{ settings: { enabled: boolean; start_balance_aed: number; max_order_aed: number | null }; plans: Plan[] }>();
  const [msg, setMsg] = useState('');
  const [start, setStart] = useState('');
  const [max, setMax] = useState('');
  const [on, setOn] = useState(true);
  const [f, setF] = useState(blank);
  const load = useCallback(() => {
    void supabase!.rpc('practice_admin').then(({ data, error }) => {
      if (error || !data?.settings) return setMsg(explain(error?.message ?? 'Could not load practice settings.'));
      setData(data); setStart(String(data.settings.start_balance_aed)); setMax(String(data.settings.max_order_aed ?? '')); setOn(data.settings.enabled);
    });
  }, []);
  useEffect(load, [load]);
  async function save(e: FormEvent, fn: string, args: object, after?: () => void) {
    e.preventDefault();
    const { error } = await supabase!.rpc(fn, args);
    setMsg(error ? explain(error.message) : 'Saved.');
    if (!error) { after?.(); load(); }
  }
  const field = (k: 'name' | 'lock_days' | 'reward_rate' | 'min_grams' | 'max_grams', label: string, type = 'number', required = true) =>
    <label>{label}<input type={type} step="any" min={type === 'number' ? 0 : undefined} required={required} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <section className="card">
      {msg && <p role="status">{msg}</p>}
      {data && (
        <>
          {part === 'settings' && <form className="form" onSubmit={(e) => void save(e, 'admin_practice_settings', { p_enabled: on, p_start: Number(start), p_max: max === '' ? null : Number(max) })}>
            <label>Starting virtual balance (AED, for new practice accounts)<input type="number" min="0" step="any" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label>Largest practice purchase (AED, empty for no limit)<input type="number" min="0" step="any" value={max} onChange={(e) => setMax(e.target.value)} /></label>
            <label className="check"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Practice trading is ON</label>
            <button className="btn small">Save practice settings</button>
          </form>}
          {part === 'plans' && <><form className="form" onSubmit={(e) => void save(e, 'admin_practice_plan', { p_id: f.id || null, p_name: f.name, p_lock_days: Number(f.lock_days), p_rate: f.reward_rate === '' ? null : Number(f.reward_rate), p_min: Number(f.min_grams), p_max: Number(f.max_grams), p_enabled: f.enabled }, () => setF(blank))}>
            {field('name', 'Plan name', 'text')}
            {field('lock_days', 'Lock days')}
            {field('reward_rate', 'Practice reward (% a year, virtual, optional)', 'number', false)}
            {field('min_grams', 'Smallest (grams)')}
            {field('max_grams', 'Largest (grams)')}
            <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Plan is ON</label>
            <button className="btn small">{f.id ? 'Save practice plan' : 'Create practice plan'}</button> {f.id && <button type="button" className="btn ghost small" onClick={() => setF(blank)}>Cancel</button>}
          </form>
          {data.plans.map((p) => (
            <div className="item" key={p.id}><span><strong>{p.name}</strong> · {p.lock_days} days · {p.reward_rate ?? 0}% · {p.enabled ? 'ON' : 'OFF'}</span>
              <button className="btn ghost small" onClick={() => setF({ id: p.id, name: p.name, lock_days: String(p.lock_days), reward_rate: String(p.reward_rate ?? ''), min_grams: String(p.min_grams), max_grams: String(p.max_grams), enabled: p.enabled })}>Edit</button></div>
          ))}</>}
        </>
      )}
    </section>
  );
}
