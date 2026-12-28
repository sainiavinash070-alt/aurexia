import Scene3D from '../components/Scene3D';
import GoldRain from '../components/GoldRain';
import Depth from '../components/Depth';
import { motion } from 'framer-motion';
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Cards, Reveal } from '../components/ui';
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
    <Depth>
      <GoldRain />
      <section className="hero">
        <div className="layers" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>
        <div className="wrap hero-in">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9 }}>
            <p className="eyebrow">Digital gold · Pre-launch</p>
            <h1>The Future of <em>Digital Gold</em> &amp; Wealth</h1>
            <p className="lead">AUREXIA is building a platform where each AURG token is designed to represent one gram of allocated physical gold. It will open only after custody, audit and regulatory requirements are met.</p>
            <div className="row"><Link to="/token" className="btn">Explore AURG</Link><Link to="/register" className="btn ghost">Create an account</Link></div>
            <p className="muted fine">Practice mode is virtual, with no cash value. The gold animation is decoration only.</p>
          </motion.div>
          <div className="coin-box"><Fallback><Suspense fallback={flatCoin}><CoinScene /></Suspense></Fallback></div>
        </div>
      </section>
      <Scene3D />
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
        <Reveal><img src={asset('bullion.webp')} alt="Gold bars" loading="lazy" /></Reveal>
        <Reveal>
          <p className="eyebrow">Your account</p><h2>Your gold, in one place</h2>
          <p>Follow the live gold price and see your own purchases and staking on a private dashboard. Real buying is not open yet; Practice mode lets you try it with virtual money that has no cash value.</p>
          <div className="row"><Link to="/dashboard" className="btn ghost">Open dashboard</Link></div>
        </Reveal>
      </section>
    </Depth>
  );
}
