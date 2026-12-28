import { useEffect, useState } from 'react';
import { aed } from '../lib/price';
import { supabase } from '../lib/supabase';

type Breakdown = { too_small?: boolean; unit_price: number; spread_pct: number; value: number; fee: number; tax: number; tax_pct: number; total: number; grams: number | null };

/** Estimate with the deductions the operator has set. The database does the calculation. */
export default function Quote({ kind, amount, price }: { kind: 'Buy' | 'Sell' | 'Withdraw'; amount: number; price?: number }) {
  const [s, set] = useState<{ for: string; q?: Breakdown | null; failed?: boolean }>({ for: '' });
  const id = `${kind}:${amount}`;
  useEffect(() => {
    if (!amount || !price) return;
    let live = true;
    const t = setTimeout(() => {
      if (!supabase) return set({ for: id, failed: true });
      void supabase.rpc('fee_quote', { p_kind: kind.toLowerCase(), p_amount: amount, p_price: price })
        .then(({ data, error }) => live && set(error ? { for: id, failed: true } : { for: id, q: data as Breakdown | null }));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [id, kind, amount, price]);
  if (!price) return <p className="quote">No estimate without a live price.</p>;
  if (!amount) return <p className="quote">Enter an amount to see the estimate.</p>;
  if (s.for !== id) return <p className="quote">Calculating…</p>;
  const q = s.q;
  if (!q) return (
    <>
      <p className="quote">{kind === 'Sell' ? <>{amount} g ≈ <strong>{aed(amount * price)}</strong></> : kind === 'Buy' ? <>{aed(amount)} ≈ <strong>{(amount / price).toFixed(4)} g</strong> of gold</> : <strong>{aed(amount)}</strong>}</p>
      <p className="muted fine">Before fees and deductions. {s.failed ? 'Fees could not be loaded right now.' : 'Fees have not been published yet.'}</p>
    </>
  );
  if (q.too_small) return <p className="quote">This amount is too small to cover the charges.</p>;
  const rows: [string, string][] = [
    ...(kind === 'Withdraw' ? [] : [[`Price per gram${q.spread_pct ? ` (includes ${q.spread_pct}% spread)` : ''}`, aed(q.unit_price)] as [string, string]]),
    [kind === 'Withdraw' ? 'Withdrawal amount' : 'Gold value', aed(q.value)],
    ['Fee', aed(q.fee)],
    [`Tax (${q.tax_pct}%)`, aed(q.tax)],
    ...(kind === 'Buy' ? [['You pay', aed(q.total)], ['Gold you would get', `${Number(q.grams).toFixed(4)} g`]] as [string, string][] : [['You would receive', aed(q.total)] as [string, string]]),
  ];
  return <table className="breakdown"><tbody>{rows.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>;
}
