import { motion } from 'framer-motion';
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Cards, Reveal } from '../components/ui';
import { GoldMarket, TradeButton } from '../components/Market';

const CoinScene = lazy(() => import('../components/Coin'));
const flatCoin = <div className="flat-coin">AURG</div>;
class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? flatCoin : this.props.children; }
}
const asset = (f: string) => `${import.meta.env.BASE_URL}img/${f}`;

export default function Home() {
  useEffect(() => { document.title = 'AUREXIA — The Future of Digital Gold & Wealth'; }, []);
  return (
    <>
      <section className="hero" style={{ backgroundImage: `linear-gradient(90deg,#08070af2 0%,#08070ab0 45%,#08070a40 100%),linear-gradient(0deg,#08070a 0%,transparent 35%),url(${asset('dubai.webp')})` }}>
        <div className="wrap hero-in">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9 }}>
            <p className="eyebrow">Dubai · Digital gold, in development</p>
            <h1>The Future of <em>Digital Gold</em> &amp; Wealth</h1>
            <p className="lead">AUREXIA is building a platform where each AURG token is designed to represent one gram of allocated physical gold. It will open only after custody, audit and regulatory requirements are met.</p>
            <div className="row"><Link to="/token" className="btn">Explore AURG</Link><Link to="/register" className="btn ghost">Create an account</Link></div>
            <Badge>PENDING ACTIVATION</Badge>
          </motion.div>
          <div className="coin-box"><Fallback><Suspense fallback={flatCoin}><CoinScene /></Suspense></Fallback></div>
        </div>
      </section>
      <section className="wrap section">
        <Reveal><h2>Live gold price</h2><GoldMarket /><div className="row"><TradeButton kind="Buy" /><TradeButton kind="Sell" ghost /></div></Reveal>
      </section>
      <section className="wrap section">
        <Reveal><p className="eyebrow">The proposed model</p><h2>Gold first. Tokens second.</h2></Reveal>
        <Cards items={[
          ['1 AURG = 1 gram', 'Proposed unit: one gram of allocated physical gold.'],
          ['999.9 purity', 'Proposed standard, subject to the appointed custodian’s specifications.'],
          ['No gold, no token', 'Design rule: issue only against verified, allocated gold with multi-person approval.'],
        ]} />
      </section>
      <section className="split wrap section">
        <Reveal><img src={asset('bullion.webp')} alt="Illustration of stacked gold bars" loading="lazy" /><p className="muted fine">Illustration only.</p></Reveal>
        <Reveal>
          <p className="eyebrow">Where things stand</p><h2>Honest status, not promises</h2>
          <ul className="status">
            {(['Custodian and vault', 'Verified gold reserves', 'Smart contract and security audit', 'Licensing and legal approval', 'Payments and identity checks'] as const).map((x) => <li key={x}><span>{x}</span><Badge>PENDING ACTIVATION</Badge></li>)}
          </ul>
        </Reveal>
      </section>
    </>
  );
}
