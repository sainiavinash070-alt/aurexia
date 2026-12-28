import { useEffect, useState } from 'react';
import { aed, useGoldPrice, type Point } from '../lib/price';
import { supabase } from '../lib/supabase';
import { Chart } from './Market';

type Move = { at: string; grams: number };
/** Running total of grams from dated movements, carried forward to now. */
export function series(moves: Move[]): Point[] {
  let total = 0;
  const points = moves.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((m) => ({ t: Date.parse(m.at), v: (total += m.grams) }));
  return points.length ? [...points, { t: Date.now(), v: total }] : [];
}

export function Graph({ title, points, error, empty, price }: { title: string; points?: Point[]; error: boolean; empty: string; price?: number }) {
  const now = points?.at(-1)?.v;
  return (
    <section className="card">
      <h3>{title}</h3>
      {error ? <p className="error">Your records could not be loaded right now.</p> : !points ? <p className="muted">Loading…</p> : !points.length ? <p className="muted chart-empty">{empty}</p> : (
        <>
          <Chart points={points} format={(v) => `${v.toFixed(4)} g`} time={(t) => new Date(t).toLocaleDateString('en-GB')} />
          {price && <p>Value at today’s market price: <strong>{aed(now! * price)}</strong></p>}
        </>
      )}
    </section>
  );
}

/** Both graphs are drawn only from this customer's own records. */
export default function Invest({ userId }: { userId: string }) {
  const [data, setData] = useState<{ owned?: Point[]; staked?: Point[]; ownedError?: boolean; stakedError?: boolean }>({});
  const { price } = useGoldPrice();
  useEffect(() => {
    let live = true;
    void Promise.all([
      supabase!.from('buy_orders').select('created_at,grams').eq('user_id', userId).eq('status', 'settled'),
      supabase!.from('sell_orders').select('created_at,grams').eq('user_id', userId).in('status', ['settled', 'paid_out']),
      supabase!.from('staking_positions').select('created_at,matures_at,grams,status').eq('user_id', userId),
    ]).then(([buy, sell, stake]) => {
      if (!live) return;
      const ownedError = !!(buy.error || sell.error), stakedError = !!stake.error;
      setData({
        ownedError, stakedError,
        owned: ownedError ? undefined : series([...buy.data!.map((r) => ({ at: r.created_at, grams: Number(r.grams) })), ...sell.data!.map((r) => ({ at: r.created_at, grams: -Number(r.grams) }))]),
        staked: stakedError ? undefined : series(stake.data!.flatMap((r) => [{ at: r.created_at, grams: Number(r.grams) }, ...(r.status === 'active' ? [] : [{ at: r.matures_at, grams: -Number(r.grams) }])])),
      });
    });
    return () => { live = false; };
  }, [userId]);
  return (
    <div className="pair">
      <Graph title="Investment graph" points={data.owned} error={!!data.ownedError} price={price} empty="Your investment graph starts with your first completed purchase." />
      <Graph title="Staking graph" points={data.staked} error={!!data.stakedError} price={price} empty="Your staking graph starts with your first stake of purchased gold." />
    </div>
  );
}
