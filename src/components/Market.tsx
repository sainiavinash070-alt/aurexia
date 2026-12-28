import { useEffect, useId, useRef, useState } from 'react';
import { AED_PER_USD, aed, useGoldPrice, useHistory, type Point } from '../lib/price';
import { useAuth } from '../lib/auth';
import { usePortfolio } from '../lib/holdings';
import { supabase } from '../lib/supabase';
import Quote from './Quote';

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
function StakeChoice({ holdingId }: { holdingId?: string }) {
  const { session } = useAuth();
  const { data, error } = usePortfolio(session?.user.id);
  const { plans } = usePlans();
  const [chosen, setChosen] = useState(holdingId ?? '');
  const [planId, setPlanId] = useState('');
  if (!session) return <p className="quote">Log in to see your gold. Only gold you have bought here can be staked.</p>;
  if (error) return <p className="error">Your holdings could not be loaded right now.</p>;
  if (!data || !plans) return <p className="muted">Loading…</p>;
  const open = data.holdings.filter((h) => !h.stakedUntil);
  const holding = open.find((h) => h.id === chosen) ?? open[0];
  if (!holding) return <p className="quote">You have no gold available to stake. Only gold you have bought here can be staked.</p>;
  const fits = plans.filter((p) => holding.grams >= p.min_grams && holding.grams <= p.max_grams);
  const plan = fits.find((p) => p.id === planId) ?? fits[0];
  return (
    <>
      <label>Your purchase<select value={holding.id} onChange={(e) => setChosen(e.target.value)}>{open.map((h) => <option key={h.id} value={h.id}>{h.grams} g · bought {date(h.at)}</option>)}</select></label>
      <p>Price recorded at purchase: <strong>{aed(holding.price)}</strong> per gram. The whole purchase of {holding.grams} g is staked.</p>
      {plan ? (
        <>
          <label>Plan<select value={plan.id} onChange={(e) => setPlanId(e.target.value)}>{fits.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.lock_days} days</option>)}</select></label>
          <p>Locked for <strong>{plan.lock_days} days</strong> (until {date(Date.now() + plan.lock_days * 864e5)} if started today). No exit before then. Reward {plan.reward_rate}% a year, not guaranteed.</p>
        </>
      ) : <p className="muted">No staking plan is available for this purchase.</p>}
    </>
  );
}

function TradeForm({ kind, holdingId }: { kind: Kind; holdingId?: string }) {
  const { price } = useGoldPrice();
  const [value, setValue] = useState('');
  const inGrams = kind === 'Sell';
  const n = Number(value) > 0 ? Number(value) : 0;
  return (
    <>
      <GoldMarket />
      {kind === 'Stake' ? <StakeChoice holdingId={holdingId} /> : (
        <>
          <label>{inGrams ? 'Gold (grams)' : 'Amount (AED)'}<input type="number" min="0" step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
          {kind === 'Deposit'
            ? <p className="quote">{!n ? 'Enter an amount.' : price ? <>{aed(n)} ≈ <strong>{(n / price).toFixed(4)} g</strong> of gold at the market price</> : 'No estimate without a live price.'}</p>
            : <Quote kind={kind} amount={n} price={price} />}
          <p className="muted fine">Estimate only.{kind === 'Buy' && ' The live price at the moment of purchase is recorded with your gold.'}</p>
        </>
      )}
      <p className="draft">{kind} is not available yet. Nothing is charged or saved. Please do not send money to anyone for AUREXIA.</p>
      <button className="btn" disabled>Confirm {kind.toLowerCase()}</button>
    </>
  );
}

export function TradeButton({ kind, ghost, holdingId }: { kind: Kind; ghost?: boolean; holdingId?: string }) {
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
          <TradeForm kind={kind} holdingId={holdingId} />
        </dialog>
      )}
    </>
  );
}
