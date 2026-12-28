import { useEffect, useId, useRef, useState } from 'react';
import { AED_PER_USD, aed, useGoldPrice, useHistory, type Point } from '../lib/price';
import { supabase } from '../lib/supabase';
import Quote from './Quote';
import { PracticeForm } from './Practice';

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

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB');
const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function GoldMarket() {
  const live = useGoldPrice();
  const [picked, setPicked] = useState(30);
  const hasTicks = live.points.length > 1;
  const days = picked === 0 && !hasTicks ? 30 : picked; // 0 = prices received since this page was opened
  const history = useHistory(days || 30);
  // Daily history ending at the current market price, so there is a line from the first load.
  const daily = history && live.price && live.at && live.at > (history.at(-1)?.t ?? 0) ? [...history, { t: live.at, v: live.price }] : history;
  const points = days ? daily : live.points;
  const stale = live.at !== undefined && Date.now() - live.at > 15 * 60000;
  const ranges: [number, string][] = [[7, '7 days'], [30, '30 days'], [90, '90 days'], ...(hasTicks ? [[0, 'Live'] as [number, string]] : [])];
  return (
    <div className="card market">
      <p className="eyebrow">Gold 999.9 · market price per gram</p>
      <p className="price" aria-live="polite">{live.price ? aed(live.price) : live.status === 'loading' ? 'Loading…' : 'Price unavailable'}</p>
      {live.at && <p className="muted fine">{!stale && <span className="dot" />}{stale ? 'Market closed or delayed. Last price' : 'Live · updated'} {date(live.at)}, {clock(live.at)} · converted from US$ at {AED_PER_USD}</p>}
      <div className="tabs">{ranges.map(([d, l]) => <button key={d} aria-pressed={days === d} className={days === d ? 'on' : ''} onClick={() => setPicked(d)}>{l}</button>)}</div>
      {points && points.length > 1 ? <Chart points={points} format={aed} time={days ? date : clock} />
        : <p className="muted chart-wait">{points ? 'Price history is unavailable right now.' : 'Loading graph…'}</p>}
      <p className="muted fine">Source: gold-api.com · history: exchange-api. Market price for information, not an AUREXIA dealing price.</p>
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
/** Money in and out. Both stay closed. */
function TradeForm({ kind }: { kind: 'Deposit' | 'Withdraw' }) {
  const { price } = useGoldPrice();
  const [value, setValue] = useState('');
  const n = Number(value) > 0 ? Number(value) : 0;
  return (
    <>
      <GoldMarket />
      <label>Amount (AED)<input type="number" min="0" step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      {kind === 'Deposit'
        ? <p className="quote">{!n ? 'Enter an amount.' : price ? <>{aed(n)} ≈ <strong>{(n / price).toFixed(4)} g</strong> of gold at the market price</> : 'No estimate without a live price.'}</p>
        : <Quote kind={kind} amount={n} price={price} />}
      <p className="draft">{kind} is not available. Nothing is charged or saved. Please do not send money to anyone for AUREXIA.</p>
      <button className="btn" disabled>Confirm {kind.toLowerCase()}</button>
    </>
  );
}

export function TradeButton({ kind, ghost, holdingId }: { kind: Kind; ghost?: boolean; holdingId?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  const practice = kind === 'Buy' || kind === 'Sell' || kind === 'Stake';
  const title = practice ? `Practice ${kind} (virtual)` : kind;
  const label = practice ? `Practice ${kind}` : kind;
  return (
    <>
      <button className={`btn small ${ghost ? 'ghost' : ''}`} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog ref={ref} className="modal" aria-label={title} onClose={() => setOpen(false)}>
          <div className="modal-head"><h3>{title}</h3><button className="burger-x" aria-label="Close" onClick={() => ref.current?.close()}>✕</button></div>
          {kind === 'Deposit' || kind === 'Withdraw' ? <TradeForm kind={kind} /> : <><GoldMarket /><PracticeForm kind={kind} holdingId={holdingId} /></>}
        </dialog>
      )}
    </>
  );
}
