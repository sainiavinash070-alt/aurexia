import { useEffect, useState } from 'react';
import { aed, useGoldPrice, type Point } from '../lib/price';
import { supabase } from '../lib/supabase';
import { Chart } from './Market';

/** Gold held over time, from this customer's settled orders only. */
export default function Invest({ userId }: { userId: string }) {
  const [points, setPoints] = useState<Point[]>();
  const [error, setError] = useState(false);
  const { price } = useGoldPrice();
  useEffect(() => {
    void Promise.all([
      supabase!.from('buy_orders').select('created_at,grams').eq('user_id', userId).eq('status', 'settled'),
      supabase!.from('sell_orders').select('created_at,grams').eq('user_id', userId).in('status', ['settled', 'paid_out']),
    ]).then(([buy, sell]) => {
      if (buy.error || sell.error) return setError(true);
      let held = 0;
      setPoints([...buy.data.map((r) => [r.created_at, Number(r.grams)] as const), ...sell.data.map((r) => [r.created_at, -Number(r.grams)] as const)]
        .sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))
        .map(([at, g]) => ({ t: Date.parse(at), v: (held += g) })));
    });
  }, [userId]);
  const held = points?.at(-1)?.v;
  return (
    <section className="card">
      <h3>Investment graph</h3>
      {error ? <p className="error">Could not load your records.</p> : !points ? <p className="muted">Loading…</p> : !points.length ? <p className="muted">No investments yet. This graph draws only from your real, completed orders.</p> : (
        <>
          <Chart points={[...points, { t: Date.now(), v: held! }]} format={(v) => `${v.toFixed(4)} g`} time={(t) => new Date(t).toLocaleDateString('en-GB')} />
          {price && <p>Indicative value today: <strong>{aed(held! * price)}</strong></p>}
        </>
      )}
    </section>
  );
}
