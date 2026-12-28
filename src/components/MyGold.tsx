import { Badge } from './ui';
import { TradeButton } from './Market';
import { usePortfolio } from '../lib/holdings';
import { aed, useGoldPrice } from '../lib/price';

export default function MyGold({ userId }: { userId: string }) {
  const { data, error } = usePortfolio(userId);
  const { price } = useGoldPrice();
  const g = (n?: number) => (n === undefined ? '—' : `${n.toFixed(4)} g`);
  return (
    <>
      <div className="grid stats">
        {[['Gold owned', g(data?.owned)], ['Current value', data && price ? aed(data.owned * price) : '—'], ['Staked', g(data?.staked)], ['Available', g(data?.free)]].map(([l, v]) => <div className="card" key={l}><p className="muted">{l}</p><p className="big">{v}</p></div>)}
      </div>
      <section className="card">
        <h3>My gold</h3>
        {error ? <p className="error">Your holdings could not be loaded right now.</p> : !data ? <p className="muted">Loading…</p> : !data.holdings.length ? <p className="muted">You do not own any gold yet. Only gold you buy here can be staked.</p> : data.holdings.map((h) => (
          <div className="item" key={h.id}>
            <span><strong>{h.grams} g</strong> bought {new Date(h.at).toLocaleString('en-GB')} at {aed(h.price)} per gram</span>
            {h.stakedUntil ? <Badge>{`Locked until ${new Date(h.stakedUntil).toLocaleDateString('en-GB')}`}</Badge> : <TradeButton kind="Stake" holdingId={h.id} ghost />}
          </div>
        ))}
      </section>
    </>
  );
}
