import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useGoldPrice } from '../lib/price';
import { SuccessDialog } from './Celebrate';
import { TradeButton } from './Market';
import { NOTICE, PracticeHistory, PracticeLots, lots, staked, usePractice, vaed, vg, when, type State } from './Practice';

export const PracticeNote = ({ children }: { children?: ReactNode }) => <p className="draft"><strong>Practice · virtual.</strong> No real gold or token exists. {children ?? 'No cash value.'}</p>;

const held = (d: State) => lots(d).reduce((t, o) => t + Number(o.left), 0);
const locked = (d: State) => d.stakes.filter((k) => !k.released_at).reduce((t, k) => t + Number(k.grams), 0);
const Stats = ({ items }: { items: [string, string][] }) => <div className="grid stats">{items.map(([l, v]) => <div className="card" key={l}><p className="muted">{l}</p><p className="big">{v}</p></div>)}</div>;

/** The signed-in user's practice records, or a way to get them. */
function Mine({ children }: { children: (d: State) => ReactNode }) {
  const { session } = useAuth();
  const { data, error } = usePractice();
  if (!session) return <div className="card"><p>Log in to see your own practice figures here.</p><p className="row"><Link className="btn" to="/login">Log in</Link><Link className="btn ghost" to="/register">Create an account</Link></p></div>;
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading your practice records…</p>;
  return <>{children(data)}</>;
}

/** Step-by-step illustration. A visitor without practice gold can pick an example quantity. */
function Steps({ steps, finish }: { steps: (g: string) => [string, string][]; finish?: string }) {
  const [done, setDone] = useState(false);
  const { session } = useAuth();
  const { data } = usePractice();
  const [i, setI] = useState(0);
  const [example, setExample] = useState('10');
  const mine = session && data ? held(data) : 0;
  const n = mine || Math.max(Number(example) || 0, 0);
  const all = steps(vg(n));
  const [title, text] = all[i];
  return (
    <section className="card">
      <h3>Practice walkthrough</h3>
      {mine ? <p>Using your practice gold: <strong>{vg(mine)}</strong></p> : <label>Example quantity (grams, virtual)<input type="number" min="0" step="any" value={example} onChange={(e) => setExample(e.target.value)} /></label>}
      <div className="tabs">{all.map(([t], k) => <button key={t} aria-pressed={k === i} className={k === i ? 'on' : ''} onClick={() => setI(k)}>{k + 1}. {t}</button>)}</div>
      <p className="eyebrow">Practice step {i + 1} of {all.length}</p>
      <h4>{title}</h4>
      <p aria-live="polite">{text}</p>
      <div className="row">
        <button className="btn ghost small" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        <button className="btn small" onClick={() => (finish && i === all.length - 1 ? setDone(true) : setI((i + 1) % all.length))}>{i < all.length - 1 ? 'Next step' : finish ? 'Finish walkthrough' : 'Start again'}</button>
      </div>
      {done && <SuccessDialog title={finish!} onClose={() => { setDone(false); setI(0); }}><p>An illustration with {vg(n)}. No real gold or token was created.</p></SuccessDialog>}
    </section>
  );
}

export const TokenPractice = () => {
  const { price } = useGoldPrice();
  return (
    <>
      <PracticeNote>One practice AURG stands for one practice gram. AURG itself has not been issued.</PracticeNote>
      <Mine>{(d) => <Stats items={[['Your practice AURG', `${held(d).toFixed(4)} virtual`], ['Locked in practice stakes', `${locked(d).toFixed(4)} virtual`], ['Value at market price', price ? vaed(held(d) * price) : '—']]} />}</Mine>
      <div className="row"><TradeButton kind="Buy" /><TradeButton kind="Sell" ghost /></div>
      <Steps steps={(g) => [['Buy', `A practice purchase of ${g} adds the same number of practice AURG to your account.`], ['Hold', `Your account shows ${g} as practice AURG. Its virtual value moves with the gold price.`], ['Stake', 'A whole practice purchase can be locked for the days of a practice plan.'], ['Sell', 'Selling in practice removes the practice AURG and adds virtual money to your balance.']]} />
    </>
  );
};

export const TokenizationPractice = () => (
  <>
    <PracticeNote>This illustrates the proposed process. No bar, custodian or approval exists for these figures.</PracticeNote>
    <Steps finish="Practice tokenization complete" steps={(g) => [['Purchase', `Imagine bars totalling ${g} being bought and recorded by weight and purity.`], ['Custody', `In the design, an approved custodian would confirm that it holds ${g}. No custodian has been appointed.`], ['Reconciliation', `The vault record (${g}) would be matched against the token supply.`], ['Approval', 'Authorised people would approve issuance with more than one signature.'], ['Issuance', `Practice AURG equal to ${g} would be issued. Nothing is created on any blockchain.`], ['Redemption', 'When sold or redeemed, the same quantity of practice AURG is retired.']]} />
    <div className="row"><TradeButton kind="Buy" /></div>
  </>
);

export const VaultPractice = () => (
  <>
    <PracticeNote>This is not a custody record. No gold is stored for these entries.</PracticeNote>
    <Mine>{(d) => (
      <section className="card">
        <h3>Your practice vault</h3>
        <p>Practice gold recorded: <strong>{vg(held(d))}</strong> · locked in stakes: {vg(locked(d))}</p>
        {!lots(d).length ? <p className="muted">Empty. Make a practice purchase to add an entry.</p> : lots(d).map((o) => <div className="item" key={o.id}><span><strong>{vg(o.left!)}</strong> practice entry, {when(o.created_at)}</span><span className="badge">{staked(d, o.id) ? 'Locked · virtual' : 'Available · virtual'}</span></div>)}
      </section>
    )}</Mine>
    <div className="row"><TradeButton kind="Buy" /></div>
    <Steps steps={(g) => [['Register', `Each bar would be recorded by serial number, weight and purity, up to ${g} in this example.`], ['Allocate', `The record would link ${g} of physical gold to the same quantity of tokens.`], ['Certify', 'A custodian would issue a certificate. None has been issued, because no custodian is appointed.']]} />
  </>
);

export const ReservesPractice = () => (
  <>
    <PracticeNote>These are not reserve figures. AUREXIA reports no real gold reserves and no audit.</PracticeNote>
    <Mine>{(d) => <Stats items={[['Practice gold recorded', vg(held(d))], ['Practice AURG in your account', `${held(d).toFixed(4)} virtual`], ['Practice coverage', held(d) ? '100% (by definition)' : '—']]} />}</Mine>
    <Steps steps={(g) => [['Count the gold', `An auditor would confirm the gold held, here the example of ${g}.`], ['Count the tokens', `The tokens issued would be totalled, here ${g} of practice AURG.`], ['Compare', 'Coverage is gold held divided by tokens issued. Practice figures always match because both come from the same records.']]} />
  </>
);

export const ExplorerPractice = () => (
  <>
    <PracticeNote>These are your own practice records from the site's database. They are not blockchain transactions.</PracticeNote>
    <Mine>{(d) => {
      const rows = [
        ...d.orders.map((o) => ({ id: o.id, at: o.created_at, type: `Practice ${o.side}`, grams: o.grams, note: vaed(o.total) })),
        ...d.stakes.map((k) => ({ id: k.id, at: k.created_at, type: 'Practice stake', grams: k.grams, note: k.released_at ? `Unlocked ${when(k.released_at)}` : `Locked until ${when(k.unlocks_at)}` })),
      ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      return <ExplorerList rows={rows} />;
    }}</Mine>
    <div className="row"><TradeButton kind="Buy" /><TradeButton kind="Stake" ghost /></div>
  </>
);

function ExplorerList({ rows }: { rows: { id: string; at: string; type: string; grams: number; note: string }[] }) {
  const [find, setFind] = useState('');
  const shown = rows.filter((r) => `${r.id.slice(0, 8)} ${r.type}`.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <section className="card">
      <h3>Practice records</h3>
      <label>Search by reference or type<input value={find} onChange={(e) => setFind(e.target.value)} /></label>
      {!shown.length ? <p className="muted">{rows.length ? 'No matching practice record.' : 'No practice records yet. Make a practice purchase to create one.'}</p> : (
        <div className="scroll"><table><thead><tr><th>Reference</th><th>Date</th><th>Type</th><th>Gold</th><th>Details</th></tr></thead>
          <tbody>{shown.map((r) => <tr key={r.id}><td>{r.id.slice(0, 8)}</td><td>{when(r.at)}</td><td>{r.type}</td><td>{vg(r.grams)}</td><td>{r.note}</td></tr>)}</tbody></table></div>
      )}
    </section>
  );
}

export const WalletPractice = () => {
  const { price } = useGoldPrice();
  return (
    <>
      <p className="draft">{NOTICE}</p>
      <div className="row"><TradeButton kind="Buy" /><TradeButton kind="Sell" ghost /><TradeButton kind="Stake" ghost /></div>
      <Mine>{(d) => <><Stats items={[['Virtual balance', vaed(d.balance)], ['Practice gold', vg(held(d))], ['Gold value now (virtual)', price ? vaed(held(d) * price) : '—']]} /><PracticeLots data={d} title="Your practice gold: sell, stake or unlock" /><PracticeHistory data={d} /></>}</Mine>
      <p className="muted">Deposit and withdraw are off. This wallet has no address and cannot send or receive anything. Please do not send money or crypto to anyone for AUREXIA.</p>
    </>
  );
};

export const StakingPlansPractice = () => (
  <Mine>{(d) => <>{d.plans.length ? <div className="grid">{d.plans.map((p) => <article className="card" key={p.id}><h3>{p.name}</h3><p>Locked for {p.lock_days} days</p><p>{p.reward_rate ? `Practice reward ${p.reward_rate}% a year, virtual only` : 'No practice reward'}</p></article>)}</div> : <p className="muted">No practice plan is switched on.</p>}<PracticeLots data={d} title="Stake or unlock your practice gold" /></>}</Mine>
);
