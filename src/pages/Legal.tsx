import { Page } from '../components/ui';
function Legal({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <Page title={title} eyebrow="Legal">
      <div className="draft">Preliminary version — under review and subject to change.</div>
      {sections.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
    </Page>
  );
}
export const Privacy = () => <Legal title="Privacy Policy" sections={[['Information collected', 'When you create an account: name, email address and the information you choose to submit, such as support messages. Identity documents and payment details are not collected.'], ['Processors', 'Account data is processed by our account service provider. Our web hosting provider may log visitor IP addresses. Gold prices are fetched by your browser from gold-api.com and the jsDelivr network, which can see your IP address.'], ['Cookies and storage', 'Sign-in sessions are kept in your browser’s local storage. No advertising or analytics trackers are included.'], ['Your rights', 'Access, correction and deletion procedures and a privacy contact will be published before money services open.']]} />;
export const Terms = () => <Legal title="Terms" sections={[['Status of the service', 'AUREXIA is in pre-launch. Nothing on this site is an offer or invitation to buy, sell or invest.'], ['Accounts', 'An account gives no right to any token, gold, return or future allocation.'], ['Operator and law', 'The operating company, governing law and dispute process will be published before money services open.'], ['Eligibility', 'Regional and age restrictions will be set before any financial service is enabled.']]} />;
export const Risk = () => <Legal title="Risk Disclosure" sections={[['Gold price risk', 'The value of gold can fall as well as rise.'], ['Custody and counterparty risk', 'Any future token would depend on custodians, auditors and providers performing their duties.'], ['Technology risk', 'Smart contracts, wallets and websites can fail or be attacked. Lost credentials may mean lost access.'], ['Regulatory risk', 'Approval may be delayed, refused or withdrawn, and the service may never launch where you live.']]} />;
