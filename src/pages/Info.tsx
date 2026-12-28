import { Link } from 'react-router-dom';
import { Badge, Cards, Page, Reveal } from '../components/ui';
import { useAuth } from '../lib/auth';

export const About = () => (
  <Page title="About AUREXIA" eyebrow="Company" lead="A proposed Dubai-based gold tokenization and digital wealth platform, currently being built.">
    <Cards items={[['Our aim', 'Make gold ownership clear and accessible through a digital record tied to physical metal.'], ['Our rule', 'A feature stays switched off until the real service, approval or verification behind it exists.'], ['Where', 'Primary market: Dubai, UAE. Other countries are subject to their own regulatory approval.']]} />
  </Page>
);
export const Token = () => (
  <Page title="AURG Gold Token" eyebrow="AUREXIA GOLD · AURG" lead="A planned ERC-20 token. It has not been deployed or issued, and it cannot be bought." status="PENDING ACTIVATION">
    <Reveal><table><tbody>
      {[['Name', 'AUREXIA GOLD'], ['Symbol', 'AURG'], ['Proposed unit', '1 AURG = 1 gram of allocated physical gold'], ['Proposed purity', '999.9, subject to custodian specifications'], ['Standard', 'ERC-20 (planned)'], ['Contract address', 'None — not deployed'], ['Total supply', 'None — nothing issued']].map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}
    </tbody></table></Reveal>
    <h2>Planned safeguards</h2>
    <Cards items={[['Controlled minting', 'Needs verified inventory, custody confirmation, reserve reconciliation and multisignature approval.'], ['Burning', 'Tokens are retired when gold is sold back or redeemed, under approved procedures.'], ['Emergency pause', 'Role-based controls built on OpenZeppelin standards, with an independent audit before launch.']]} />
  </Page>
);
export const Tokenization = () => (
  <Page title="Tokenization" eyebrow="How it is designed to work" status="PENDING ACTIVATION">
    <ol className="steps">
      {[['Gold purchase', 'Bars are bought and recorded with serial number, weight and purity.'], ['Custody', 'An approved custodian confirms the bars are held and allocated.'], ['Reconciliation', 'Vault records are matched against token supply.'], ['Approval', 'Authorised people approve issuance through multisignature.'], ['Issuance', 'AURG is issued only for the confirmed quantity.'], ['Redemption', 'Tokens are retired when gold is delivered or sold.']].map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
    </ol>
  </Page>
);
export const Vault = () => (
  <Page title="Gold Vault" eyebrow="Custody" lead="No custodian or vault has been announced." status="PENDING ACTIVATION">
    <Cards items={[['Bar register', 'Each bar recorded by serial number, weight and purity.'], ['Allocation', 'Records linking physical gold to issued tokens.'], ['Certificates', 'Custody certificates published once a custodian is appointed.']]} />
  </Page>
);
export const Reserves = () => (
  <Page title="Gold Reserves" eyebrow="Proof of backing" lead="There are no verified reserves to report. We will not publish a figure until it comes from audited records." status="NOT CONFIGURED">
    <table><tbody>{['Verified gold held', 'AURG supply', 'Reserve coverage', 'Last audit date', 'Audit report'].map((x) => <tr key={x}><th>{x}</th><td>Not available</td></tr>)}</tbody></table>
  </Page>
);
export const Price = () => (
  <Page title="Gold Price" eyebrow="Market data" lead="No authorised price provider is connected, so no price is shown. Please do not rely on this site for gold prices." status="NOT CONFIGURED">
    <table><tbody>{['AED', 'USD', 'EUR', 'GBP'].map((x) => <tr key={x}><th>{x} per gram</th><td>—</td></tr>)}</tbody></table>
  </Page>
);
const off = (title: string, lead: string, items: [string, string][]) => () => (
  <Page title={title} eyebrow="Platform" lead={lead} status="PENDING ACTIVATION"><h2>Planned flow</h2><Cards items={items} /><AccountCta /></Page>
);
function AccountCta() {
  const { session } = useAuth();
  return <p className="row">{session ? <Link className="btn ghost" to="/dashboard">Open dashboard</Link> : <Link className="btn ghost" to="/register">Create an account</Link>}</p>;
}
export const Buy = off('Buy Gold', 'Buying is not available. No payment can be made on this site.', [['1. Quote', 'Choose currency and amount; see price, fees and gold quantity.'], ['2. Pay', 'Pay through an authorised provider, confirmed only by the provider to our server.'], ['3. Issue', 'AURG issued only after payment, custody and issuance checks pass.']]);
export const Sell = off('Sell Gold', 'Selling is not available. No tokens have been issued.', [['1. Quote', 'Choose an AURG quantity; see price and fees.'], ['2. Settle', 'Balance is checked and tokens retired under approved procedures.'], ['3. Payout', 'Payment through an authorised provider, tracked to completion.']]);
export const Staking = off('Gold Staking', 'Staking is disabled. No rates or returns are offered or promised. It needs legal approval and a documented source of reward funding.', [['Approved plans', 'Lock period, limits and rates published only after approval.'], ['Funded rewards', 'Rewards would never be paid from new customer deposits.'], ['Clear terms', 'Maturity and early-withdrawal rules stated before anyone commits.']]);
export const Wallet = off('Global Wallet', 'The wallet is not active. There are no wallet addresses to send funds to.', [['Receive and send', 'Address, QR code and transfers once wallet infrastructure is approved.'], ['Track', 'Transaction hash and confirmation status from the blockchain.'], ['Key safety', 'Private keys are never stored in the website.']]);
export const Portfolio = off('Portfolio', 'Portfolio tracking will show only real records from your account.', [['Balances', 'Available and locked gold.'], ['History', 'Purchases, sales and transfers.'], ['Performance', 'Calculated from authorised price data.']]);
export const Explorer = () => (
  <Page title="Token Explorer" eyebrow="On-chain records" lead="There is no AURG contract, so there are no transactions, holders or supply to show." status="NOT CONFIGURED">
    <div className="card"><p>Contract address: none</p><Badge>NOT CONFIGURED</Badge></div>
  </Page>
);
export const Security = () => (
  <Page title="Security" eyebrow="Protection" lead="What this first version does, and what still has to happen before money is involved.">
    <Cards items={[['Accounts', 'Email verification, password reset and authenticator-app MFA, through Supabase Authentication.', 'PENDING ACTIVATION'], ['Database', 'Row-level security: customers see only their own records, and cannot write financial records.', 'PENDING ACTIVATION'], ['Staff access', 'Six roles; admin access requires a second factor.', 'PENDING ACTIVATION'], ['Independent audit', 'No security audit has been carried out yet.', 'PENDING ACTIVATION']]} />
  </Page>
);
export const Compliance = () => (
  <Page title="Compliance" eyebrow="Regulation" lead="AUREXIA does not currently claim any licence, registration or regulatory approval." status="PENDING ACTIVATION">
    <Cards items={[['Identity checks (KYC)', 'Passport, Emirates ID and address checks through an authorised provider.', 'NOT CONFIGURED'], ['AML and screening', 'Sanctions, PEP and transaction monitoring.', 'NOT CONFIGURED'], ['Country eligibility', 'Access limited to places where the service is permitted.', 'PENDING ACTIVATION']]} />
  </Page>
);
const faqs = [['Can I buy AURG today?', 'No. It has not been issued and the site cannot take payments.'], ['Is AURG backed by gold now?', 'No. One gram of allocated gold per token is the proposed design. No reserves have been verified.'], ['Is AUREXIA licensed?', 'No licence is claimed. Legal and regulatory approval is required before launch.'], ['Can I earn returns by staking?', 'No. Staking is disabled and no returns are promised.'], ['Can I redeem physical gold?', 'Not yet. Redemption needs real custody and delivery partners.'], ['What can I do now?', 'Read about the plan. If account sign-up is switched on, you can create a profile. An account does not give you any tokens, gold or investment.']];
export const Faq = () => (
  <Page title="FAQ" eyebrow="Questions">{faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</Page>
);
export const NotFound = () => <Page title="Page not found"><Link className="btn" to="/">Go home</Link></Page>;
