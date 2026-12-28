import { useEffect, useId, useRef, useState } from 'react';
import { AED_PER_USD, aed, useGoldPrice, useHistory, type Point } from '../lib/price';
import { supabase } from '../lib/supabase';
import { Badge } from './ui';

export function Chart({ points, format, time }: { points: Point[]; format: (v: number) => string; time: (t: number) => string }) {
  const [hover, setHover] = useState<number>();
  const fill = useId();
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs), max = Math.max(...vs), pad = (max - min) * 0.1 || max * 0.001 || 1;
  const t0 = points[0].t, span = points[points.length - 1].t - t0 || 1;
  const x = (t: number) => ((t - t0) / span) * 600;
  const y = (v: number) => 200 - ((v - min + pad) / (max - min + 2 * pad)) * 200;
  const line = points.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const h = hover === undefined ? points[points.length - 1] : points[Math.min(hover, points.length - 1)];
  return (
    <figure className="chart">
      <figcaption><span>{format(h.v)}</span><span className="muted">{time(h.t)}</span></figcaption>
      <svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label={`Chart from ${format(points[0].v)} to ${format(points[points.length - 1].v)}`}
        onPointerLeave={() => setHover(undefined)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const at = t0 + ((e.clientX - r.left) / r.width) * span;
          setHover(points.reduce((best, p, i) => (Math.abs(p.t - at) < Math.abs(points[best].t - at) ? i : best), 0));
        }}>
        <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d4af37" stopOpacity=".35" /><stop offset="1" stopColor="#d4af37" stopOpacity="0" /></linearGradient></defs>
        <polygon points={`0,200 ${line} ${x(points[points.length - 1].t)},200`} fill={`url(#${fill})`} />
        <polyline points={line} fill="none" stroke="#e8c766" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1={x(h.t)} x2={x(h.t)} y1="0" y2="200" stroke="#f1ddb0" strokeOpacity=".4" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="range muted fine"><span>Low {format(min)}</span><span>High {format(max)}</span></div>
    </figure>
  );
}

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai' }) + ' Dubai';
const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function GoldMarket() {
  const live = useGoldPrice();
  const [days, setDays] = useState(0);
  const history = useHistory(days);
  const points = days ? history : live.points;
  const stale = live.at !== undefined && Date.now() - live.at > 15 * 60000;
  return (
    <div className="card market">
      <p className="eyebrow">Gold 999.9 · indicative market price per gram</p>
      <p className="price" aria-live="polite">{live.price ? aed(live.price) : live.status === 'loading' ? 'Loading…' : 'Price unavailable'}</p>
      {live.at && <p className="muted fine">{stale ? 'Market closed or feed delayed. Last price' : 'Updated'} {date(live.at)}, {clock(live.at)} · US$ {live.usdOz!.toFixed(2)} per troy ounce × {AED_PER_USD} AED</p>}
      <div className="tabs">{([[0, 'Live'], [30, '30 days'], [90, '90 days']] as const).map(([d, l]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{l}</button>)}</div>
      {points && points.length > 1 ? <Chart points={points} format={aed} time={days ? date : clock} />
        : <p className="muted chart-wait">{!days ? (live.status === 'unavailable' ? 'No live data right now.' : 'The live graph draws as new prices arrive (checked every 30 seconds).') : points ? 'Price history is unavailable right now.' : 'Loading history…'}</p>}
      <p className="muted fine">Source: <a href="https://gold-api.com" target="_blank" rel="noreferrer">gold-api.com</a> (live), <a href="https://github.com/fawazahmed0/exchange-api" target="_blank" rel="noreferrer">exchange-api</a> (daily history). For information only. Not an AUREXIA buying or selling price.</p>
    </div>
  );
}

export type Plan = { id: string; name: string; lock_days: number; reward_rate: number; min_grams: number; max_grams: number };
export function usePlans() {
  const [s, set] = useState<{ plans?: Plan[]; error?: boolean }>({ plans: supabase ? undefined : [] });
  useEffect(() => {
    void supabase?.rpc('public_staking_plans').then(({ data, error }) => set(error ? { error: true, plans: [] } : { plans: data as Plan[] }));
  }, []);
  return s;
}

export type Kind = 'Buy' | 'Sell' | 'Deposit' | 'Withdraw' | 'Stake';
function TradeForm({ kind }: { kind: Kind }) {
  const { price } = useGoldPrice();
  const { plans } = usePlans();
  const [value, setValue] = useState('');
  const [planId, setPlanId] = useState('');
  const inGrams = kind === 'Sell' || kind === 'Stake';
  const n = Number(value) > 0 ? Number(value) : 0;
  const plan = plans?.find((p) => p.id === planId) ?? plans?.[0];
  return (
    <>
      <GoldMarket />
      {kind === 'Stake' && (plan ? (
        <>
          <label>Plan<select value={plan.id} onChange={(e) => setPlanId(e.target.value)}>{plans!.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.lock_days} days</option>)}</select></label>
          <p>Locked for <strong>{plan.lock_days} days</strong> (until {date(Date.now() + plan.lock_days * 864e5)} if started today). No exit before then. Reward rate {plan.reward_rate}% a year, not guaranteed. Limits {plan.min_grams}–{plan.max_grams} g.</p>
        </>
      ) : <p className="muted">{plans ? 'No staking plan is open. Once staking starts, the price at that moment is recorded and there is no exit before the plan’s days end.' : 'Loading plans…'}</p>)}
      <label>{inGrams ? 'Gold (grams)' : 'Amount (AED)'}<input type="number" min="0" step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <p className="quote">{!price ? 'No quote without a live price.' : !n ? 'Enter a number to see an indicative value.' : inGrams ? <>{n} g ≈ <strong>{aed(n * price)}</strong></> : <>{aed(n)} ≈ <strong>{(n / price).toFixed(4)} g</strong> of gold</>}</p>
      <p className="muted fine">Indicative only, before any fees or spread.</p>
      <div className="draft"><Badge>PENDING ACTIVATION</Badge> <span>{kind} is not open yet. Nothing is charged, saved or reserved. Please do not send money to anyone for AUREXIA.</span></div>
      <button className="btn" disabled>Confirm {kind.toLowerCase()}</button>
    </>
  );
}

export function TradeButton({ kind, ghost }: { kind: Kind; ghost?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  const title = kind === 'Buy' ? 'Buy Gold' : kind === 'Sell' ? 'Sell Gold' : kind;
  return (
    <>
      <button className={`btn small ${ghost ? 'ghost' : ''}`} onClick={() => setOpen(true)}>{title}</button>
      {open && (
        <dialog ref={ref} className="modal" aria-label={title} onClose={() => setOpen(false)}>
          <div className="modal-head"><h3>{title}</h3><button className="burger-x" aria-label="Close" onClick={() => ref.current?.close()}>✕</button></div>
          <TradeForm kind={kind} />
        </dialog>
      )}
    </>
  );
}
