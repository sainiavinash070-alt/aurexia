import { Page } from '../components/ui';
function Legal({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <Page title={title} eyebrow="Legal">
      <div className="draft"><strong>DRAFT — awaiting lawyer review.</strong> This text is a placeholder for discussion. It is not final, not legal advice and not a binding agreement.</div>
      {sections.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
    </Page>
  );
}
export const Privacy = () => <Legal title="Privacy Policy" sections={[['Information collected', 'If account sign-up is enabled: name, email address and the information you choose to submit, such as support messages. No identity documents or payment details are collected at this stage.'], ['Processors', 'Account data would be processed by Supabase. The website is hosted on GitHub Pages, which may log visitor IP addresses. Gold prices are fetched by your browser from gold-api.com and the jsDelivr network, which can see your IP address.'], ['Cookies and storage', 'Sign-in sessions are kept in your browser’s local storage. No advertising or analytics trackers are included.'], ['Your rights', 'Access, correction and deletion procedures, the data controller’s legal identity and a privacy contact are still to be confirmed.']]} />;
export const Terms = () => <Legal title="Terms" sections={[['Status of the service', 'AUREXIA is in development. Nothing on this site is an offer or invitation to buy, sell or invest.'], ['Accounts', 'An account gives no right to any token, gold, return or future allocation.'], ['Operator and law', 'The operating legal entity, governing law and dispute process are still to be confirmed.'], ['Eligibility', 'Country and age restrictions will be set before any financial service is enabled.']]} />;
export const Risk = () => <Legal title="Risk Disclosure" sections={[['Gold price risk', 'The value of gold can fall as well as rise.'], ['Custody and counterparty risk', 'Any future token would depend on custodians, auditors and providers performing their duties.'], ['Technology risk', 'Smart contracts, wallets and websites can fail or be attacked. Lost credentials may mean lost access.'], ['Regulatory risk', 'Approval may be delayed, refused or withdrawn, and the service may never launch in your country.']]} />;
