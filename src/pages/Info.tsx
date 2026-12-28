import { Link } from 'react-router-dom';
import { Cards, Page, Reveal } from '../components/ui';
import { useAuth } from '../lib/auth';
import { GoldMarket, TradeButton, type Kind } from '../components/Market';
import { PracticeHome, NOTICE } from '../components/Practice';
import { ExplorerPractice, ReservesPractice, StakingPlansPractice, TokenPractice, TokenizationPractice, VaultPractice, WalletPractice } from '../components/Walkthrough';

export const About = () => (
  <Page title="About AUREXIA" eyebrow="Company" lead="A gold tokenization and digital wealth platform, now in pre-launch.">
    <Cards items={[['Our aim', 'Make gold ownership clear and accessible through a digital record tied to physical metal.'], ['Our rule', 'A feature stays switched off until the real service, approval or verification behind it exists.'], ['Availability', 'Services open only where the required regulatory approval is in place.']]} />
  </Page>
);
export const Token = () => (
  <Page title="AURG Gold Token" eyebrow="AUREXIA GOLD · AURG" lead="Try AURG in Practice mode. The real AUREXIA GOLD token has not been issued.">
    <TokenPractice />
    <h2>Proposed token</h2>
    <Reveal><table><tbody>
      {[['Name', 'AUREXIA GOLD'], ['Symbol', 'AURG'], ['Proposed unit', '1 AURG = 1 gram of allocated physical gold'], ['Proposed purity', '999.9, subject to custodian specifications'], ['Standard', 'ERC-20'], ['Issued so far', 'None']].map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}
    </tbody></table></Reveal>
    <h2>Safeguards by design</h2>
    <Cards items={[['Controlled minting', 'Needs verified inventory, custody confirmation, reserve reconciliation and multisignature approval.'], ['Burning', 'Tokens are retired when gold is sold back or redeemed, under approved procedures.'], ['Emergency pause', 'Role-based controls built on OpenZeppelin standards, with an independent audit before launch.']]} />
  </Page>
);
export const Tokenization = () => (
  <Page title="Tokenization" eyebrow="How it is designed to work" lead="Walk through the process with practice figures.">
    <TokenizationPractice />
    <h2>The proposed process</h2>
    <ol className="steps">
      {[['Gold purchase', 'Bars are bought and recorded with serial number, weight and purity.'], ['Custody', 'An approved custodian confirms the bars are held and allocated.'], ['Reconciliation', 'Vault records are matched against token supply.'], ['Approval', 'Authorised people approve issuance through multisignature.'], ['Issuance', 'AURG is issued only for the confirmed quantity.'], ['Redemption', 'Tokens are retired when gold is delivered or sold.']].map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
    </ol>
  </Page>
);
export const Vault = () => (
  <Page title="Gold Vault" eyebrow="Custody" lead="Explore a practice vault. No custody partner has been announced.">
    <VaultPractice />
    <h2>How custody will work</h2><Cards items={[['Bar register', 'Each bar recorded by serial number, weight and purity.'], ['Allocation', 'Records linking physical gold to issued tokens.'], ['Certificates', 'Custody certificates published once a custodian is appointed.']]} />
  </Page>
);
export const Reserves = () => (
  <Page title="Gold Reserves" eyebrow="Proof of backing" lead="See how a reserve check works. No real reserves are reported.">
    <ReservesPractice />
    <h2>What real reporting will need</h2>
    <Cards items={[['Verified gold', 'Quantity held, confirmed by the custodian.'], ['Coverage', 'Gold held compared with tokens issued.'], ['Audit reports', 'Dated reports from an independent auditor.']]} />
  </Page>
);
export const Price = () => (
  <Page title="Gold Price" eyebrow="Market data" lead="Live indicative gold price in AED. Use it for practice orders; no real trading happens here.">
    <div className="row"><TradeButton kind="Buy" /><TradeButton kind="Sell" ghost /></div>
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
export const Buy = off('Buy Gold', 'Buy practice gold at the live price with virtual money. No cash value and no payment.', [['1. Quote', 'Enter a virtual amount; see price, fees and gold quantity.'], ['2. Confirm', 'The server reads the live price and records your practice purchase.'], ['3. Receipt', 'Your practice receipt, portfolio and graph update.']], ['Buy']);
export const Sell = off('Sell Gold', 'Sell your practice gold at the live price. No cash value and no payout.', [['1. Choose', 'Pick one of your practice purchases that is not staked.'], ['2. Confirm', 'The server reads the live price and records the practice sale.'], ['3. Receipt', 'Virtual money returns to your practice balance.']], ['Sell']);
export const Staking = () => (
  <Page title="Gold Staking" eyebrow="Practice mode" lead="Lock practice gold for a chosen number of days. Virtual only, with no cash value.">
    <p className="draft">{NOTICE}</p>
    <div className="row"><TradeButton kind="Stake" /><TradeButton kind="Buy" ghost /></div>
    <h2>Practice plans</h2><StakingPlansPractice />
    <Cards items={[['Buy first', 'Only gold you bought in practice can be staked.'], ['Locked term', 'No exit before the chosen number of days ends.'], ['Real staking', 'Not open. No real rewards are paid or guaranteed.']]} />
  </Page>
);
export const Wallet = () => (
  <Page title="Global Wallet" eyebrow="Practice mode" lead="Your virtual balance, practice gold and practice history.">
    <WalletPractice />
  </Page>
);
export const Portfolio = () => {
  const { session } = useAuth();
  return (
    <Page title="Portfolio" eyebrow="Practice mode" lead="Your practice gold, value and graphs.">
      {session ? <PracticeHome /> : <><p className="draft">{NOTICE}</p><p className="row"><Link className="btn" to="/login">Log in to see your practice portfolio</Link><Link className="btn ghost" to="/register">Create an account</Link></p></>}
    </Page>
  );
};
export const Explorer = () => (
  <Page title="Token Explorer" eyebrow="Practice records" lead="Look up your own practice orders and stakes.">
    <ExplorerPractice />
  </Page>
);
export const Security = () => (
  <Page title="Security" eyebrow="Protection" lead="How your account is protected.">
    <Cards items={[['Accounts', 'Email verification, password reset and authenticator-app two-step verification.'], ['Your records', 'Customers can see only their own records and cannot change financial entries.'], ['Staff access', 'Role-based access with a second factor.'], ['Practice mode', 'The server reads the gold price and checks balances and locks. Practice records are kept apart from money records.'], ['Independent audit', 'Required before money services open. Not yet carried out.']]} />
  </Page>
);
export const Compliance = () => (
  <Page title="Compliance" eyebrow="Regulation" lead="AUREXIA does not currently claim any licence, registration or regulatory approval. The checks below will apply before any money service opens.">
    <Cards items={[['Identity checks (KYC)', 'Identity and address checks through an authorised provider.'], ['AML and screening', 'Sanctions, PEP and transaction monitoring.'], ['Eligibility', 'Access limited to places where the service is permitted.'], ['Practice mode', 'Virtual only: no payments, deposits, withdrawals, prizes or referrals. It is not an investment service.']]} />
  </Page>
);
const faqs = [['Can I buy AURG today?', 'No. It has not been issued and the site cannot take payments.'], ['Is AURG backed by gold now?', 'No. One gram of allocated gold per token is the proposed design. No reserves have been verified.'], ['Is AUREXIA licensed?', 'No licence is claimed. Legal and regulatory approval is required before launch.'], ['Can I earn returns by staking?', 'Not yet. When open, only gold you have bought here can be staked, and no returns are guaranteed.'], ['Can I redeem physical gold?', 'Not yet. Redemption needs real custody and delivery partners.'], ['What can I do now?', 'Create an account and use Practice mode to buy, sell and stake virtual gold at the live price. It has no cash value and gives you no token, gold or investment.']];
export const Faq = () => (
  <Page title="FAQ" eyebrow="Questions">{faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</Page>
);
export const NotFound = () => <Page title="Page not found"><Link className="btn" to="/">Go home</Link></Page>;
