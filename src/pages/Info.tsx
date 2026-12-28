import { Link } from 'react-router-dom';
import { Cards, Page, Reveal } from '../components/ui';
import { useAuth } from '../lib/auth';
import { GoldMarket, TradeButton, usePlans, type Kind } from '../components/Market';

export const About = () => (
  <Page title="About AUREXIA" eyebrow="Company" lead="A gold tokenization and digital wealth platform, now in pre-launch.">
    <Cards items={[['Our aim', 'Make gold ownership clear and accessible through a digital record tied to physical metal.'], ['Our rule', 'A feature stays switched off until the real service, approval or verification behind it exists.'], ['Availability', 'Services open only where the required regulatory approval is in place.']]} />
  </Page>
);
export const Token = () => (
  <Page title="AURG Gold Token" eyebrow="AUREXIA GOLD · AURG" lead="AUREXIA GOLD (AURG) has not been issued and cannot be bought yet.">
    <Reveal><table><tbody>
      {[['Name', 'AUREXIA GOLD'], ['Symbol', 'AURG'], ['Proposed unit', '1 AURG = 1 gram of allocated physical gold'], ['Proposed purity', '999.9, subject to custodian specifications'], ['Standard', 'ERC-20'], ['Issued so far', 'None']].map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}
    </tbody></table></Reveal>
    <h2>Safeguards by design</h2>
    <Cards items={[['Controlled minting', 'Needs verified inventory, custody confirmation, reserve reconciliation and multisignature approval.'], ['Burning', 'Tokens are retired when gold is sold back or redeemed, under approved procedures.'], ['Emergency pause', 'Role-based controls built on OpenZeppelin standards, with an independent audit before launch.']]} />
  </Page>
);
export const Tokenization = () => (
  <Page title="Tokenization" eyebrow="How it is designed to work" lead="AURG has not been issued yet.">
    <ol className="steps">
      {[['Gold purchase', 'Bars are bought and recorded with serial number, weight and purity.'], ['Custody', 'An approved custodian confirms the bars are held and allocated.'], ['Reconciliation', 'Vault records are matched against token supply.'], ['Approval', 'Authorised people approve issuance through multisignature.'], ['Issuance', 'AURG is issued only for the confirmed quantity.'], ['Redemption', 'Tokens are retired when gold is delivered or sold.']].map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
    </ol>
  </Page>
);
export const Vault = () => (
  <Page title="Gold Vault" eyebrow="Custody" lead="Our custody partner has not been announced yet.">
    <h2>How custody will work</h2><Cards items={[['Bar register', 'Each bar recorded by serial number, weight and purity.'], ['Allocation', 'Records linking physical gold to issued tokens.'], ['Certificates', 'Custody certificates published once a custodian is appointed.']]} />
  </Page>
);
export const Reserves = () => (
  <Page title="Gold Reserves" eyebrow="Proof of backing" lead="No reserves are reported yet. Figures will be published only from audited records.">
    <Cards items={[['Verified gold', 'Quantity held, confirmed by the custodian.'], ['Coverage', 'Gold held compared with tokens issued.'], ['Audit reports', 'Dated reports from an independent auditor.']]} />
  </Page>
);
export const Price = () => (
  <Page title="Gold Price" eyebrow="Market data" lead="Indicative international gold price in AED. You cannot trade at this price on this site.">
    <GoldMarket />
  </Page>
);
const off = (title: string, lead: string, items: [string, string][], actions: Kind[] = []) => () => (
  <Page title={title} eyebrow="Platform" lead={lead}>
    {actions.length > 0 && <><div className="row">{actions.map((k, i) => <TradeButton key={k} kind={k} ghost={i > 0} />)}</div><GoldMarket /></>}
    <h2>How it will work</h2><Cards items={items} /><AccountCta />
  </Page>
);
function AccountCta() {
  const { session } = useAuth();
  return <p className="row">{session ? <Link className="btn ghost" to="/dashboard">Open dashboard</Link> : <Link className="btn ghost" to="/register">Create an account</Link>}</p>;
}
export const Buy = off('Buy Gold', 'Real buying is not available and no payment can be made on this site. You can try Practice mode with virtual money that has no cash value.', [['1. Quote', 'Choose currency and amount; see price, fees and gold quantity.'], ['2. Pay', 'Pay through an authorised provider, confirmed only by the provider to our server.'], ['3. Issue', 'AURG issued only after payment, custody and issuance checks pass.']], ['Buy']);
export const Sell = off('Sell Gold', 'Real selling is not available and no tokens have been issued. You can try Practice mode with virtual gold that has no cash value.', [['1. Quote', 'Choose an AURG quantity; see price and fees.'], ['2. Settle', 'Balance is checked and tokens retired under approved procedures.'], ['3. Payout', 'Payment through an authorised provider, tracked to completion.']], ['Sell']);
export function Staking() {
  const { plans } = usePlans();
  return (
    <Page title="Gold Staking" eyebrow="Platform" lead="Real staking is not open and no rewards are paid or guaranteed. You can try it in Practice mode with virtual gold that has no cash value.">
      <div className="row"><TradeButton kind="Stake" /></div>
      <h2>Plans</h2>
      {plans?.length ? <div className="grid">{plans.map((p) => <article className="card" key={p.id}><h3>{p.name}</h3><p className="big">{p.reward_rate}% <span className="fine">a year, not guaranteed</span></p><p>Locked for {p.lock_days} days · {p.min_grams}–{p.max_grams} g</p></article>)}</div> : <p className="muted">{plans ? 'No plans have been published.' : 'Loading…'}</p>}
      <Cards items={[['Buy first', 'The live gold price is recorded when you buy. Only that purchased gold can be staked.'], ['Locked term', 'No exit before the chosen number of days ends. The terms cannot be changed afterwards.'], ['Funded rewards', 'Rewards would never be paid from new customer deposits.']]} />
      <AccountCta />
    </Page>
  );
}
export const Wallet = off('Global Wallet', 'The wallet is not open yet. Please do not send funds to any address.', [['Receive and send', 'Address, QR code and transfers once wallet infrastructure is approved.'], ['Track', 'Transaction hash and confirmation status from the blockchain.'], ['Key safety', 'Private keys are never stored in the website.']], ['Deposit', 'Buy', 'Withdraw']);
export const Portfolio = off('Portfolio', 'Portfolio tracking will show only real records from your account.', [['Balances', 'Available and locked gold.'], ['History', 'Purchases, sales and transfers.'], ['Performance', 'Calculated from authorised price data.']]);
export const Explorer = () => (
  <Page title="Token Explorer" eyebrow="On-chain records" lead="AURG has not been issued, so there are no transactions to show yet." />
);
export const Security = () => (
  <Page title="Security" eyebrow="Protection" lead="How your account is protected.">
    <Cards items={[['Accounts', 'Email verification, password reset and authenticator-app two-step verification.'], ['Your records', 'Customers can see only their own records and cannot change financial entries.'], ['Staff access', 'Role-based access with a second factor.'], ['Independent audit', 'Required before money services open. Not yet carried out.']]} />
  </Page>
);
export const Compliance = () => (
  <Page title="Compliance" eyebrow="Regulation" lead="AUREXIA does not currently claim any licence, registration or regulatory approval. The checks below will apply before any money service opens.">
    <Cards items={[['Identity checks (KYC)', 'Identity and address checks through an authorised provider.'], ['AML and screening', 'Sanctions, PEP and transaction monitoring.'], ['Eligibility', 'Access limited to places where the service is permitted.']]} />
  </Page>
);
const faqs = [['Can I buy AURG today?', 'No. It has not been issued and the site cannot take payments.'], ['Is AURG backed by gold now?', 'No. One gram of allocated gold per token is the proposed design. No reserves have been verified.'], ['Is AUREXIA licensed?', 'No licence is claimed. Legal and regulatory approval is required before launch.'], ['Can I earn returns by staking?', 'Not yet. When open, only gold you have bought here can be staked, and no returns are guaranteed.'], ['Can I redeem physical gold?', 'Not yet. Redemption needs real custody and delivery partners.'], ['What can I do now?', 'Read about the plan. You can create an account and follow the live gold price. An account does not give you any tokens, gold or investment.']];
export const Faq = () => (
  <Page title="FAQ" eyebrow="Questions">{faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</Page>
);
export const NotFound = () => <Page title="Page not found"><Link className="btn" to="/">Go home</Link></Page>;
