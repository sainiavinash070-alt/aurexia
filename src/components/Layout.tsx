import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ScrollReveal } from './Motion';
import { supabase } from '../lib/supabase';

const main: [string, string][] = [['/about', 'About'], ['/token', 'AURG Token'], ['/tokenization', 'Tokenization'], ['/price', 'Gold Price'], ['/staking', 'Staking'], ['/security', 'Security'], ['/faq', 'FAQ']];
const groups: [string, [string, string][]][] = [
  ['Company', [['/about', 'About AUREXIA'], ['/contact', 'Contact'], ['/faq', 'FAQ'], ['/security', 'Security'], ['/compliance', 'Compliance']]],
  ['Gold', [['/token', 'AURG Gold Token'], ['/tokenization', 'Tokenization'], ['/vault', 'Gold Vault'], ['/reserves', 'Gold Reserves'], ['/price', 'Gold Price']]],
  ['Platform', [['/buy', 'Buy Gold'], ['/sell', 'Sell Gold'], ['/staking', 'Gold Staking'], ['/wallet', 'Global Wallet'], ['/portfolio', 'Portfolio'], ['/explorer', 'Token Explorer']]],
  ['Legal', [['/privacy', 'Privacy Policy'], ['/terms', 'Terms'], ['/risk', 'Risk Disclosure']]],
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { session } = useAuth();
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    // Stays empty until the phase 2 database file has been run.
    const load = () => void supabase?.rpc('get_site_notice').then(({ data }) => setAnnouncement(typeof data === 'string' ? data : ''));
    load(); window.addEventListener('site-notice', load);
    return () => window.removeEventListener('site-notice', load);
  }, []);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <div className="notice">Practice mode is open with virtual money and gold (no cash value). Real trading, deposits and withdrawals are not open.</div>
      {announcement && <div className="notice announce">{announcement}</div>}
      <nav className="nav">
        <div className="wrap nav-in">
          <Link to="/" className="logo"><img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />AUREXIA</Link>
          <button className="burger" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>{open ? '✕' : '☰'}</button>
          <div className={`links ${open ? 'open' : ''}`}>
            {main.map(([to, l]) => <NavLink key={to} to={to}>{l}</NavLink>)}
            <details className="more" key={pathname}>
              <summary>More</summary>
              <div>{groups.flatMap((g) => g[1]).filter(([to]) => !main.some((m) => m[0] === to)).map(([to, l]) => <NavLink key={to} to={to}>{l}</NavLink>)}</div>
            </details>
            {open && groups.flatMap((g) => g[1]).filter(([to]) => !main.some((m) => m[0] === to)).map(([to, l]) => <NavLink key={to} to={to} className="mobile-only">{l}</NavLink>)}
            {session ? <Link to="/dashboard" className="btn small">Dashboard</Link> : <><NavLink to="/login">Login</NavLink><Link to="/register" className="btn small">Register</Link></>}
          </div>
        </div>
      </nav>
      <ScrollReveal />
      <main><Outlet /></main>
      <footer>
        <div className="wrap foot">
          <div><p className="logo"><img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />AUREXIA</p><p>The Future of Digital Gold &amp; Wealth.</p></div>
          {groups.map(([h, ls]) => <div key={h}><h4>{h}</h4>{ls.map(([to, l]) => <Link key={to} to={to}>{l}</Link>)}</div>)}
        </div>
        <p className="wrap muted fine">Images are for illustration only. © AUREXIA.</p>
        <p className="wrap credit">Developed by <b>AI Soft Studio</b></p>
      </footer>
    </>
  );
}
