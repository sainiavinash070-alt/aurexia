import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Fades cards and headings in as they scroll into view. Content already on screen is never hidden. */
export function ScrollReveal() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.05 });
    const scan = () => document.querySelectorAll('main .card, main h2, main .step').forEach((el) => {
      if (seen.has(el) || el.closest('dialog')) return;
      seen.add(el);
      if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('reveal'); io.observe(el); }
    });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);
  return null;
}

/** Decorative gold coins and bars. Pure CSS, so it costs very little on a phone. */
export const GoldDecor = () => (
  <div className="gold-decor" aria-hidden="true">
    {[1, 2, 3, 4, 5].map((i) => <span key={i} className={`coin c${i}`}>A</span>)}
    <span className="bar b1">999.9</span><span className="bar b2">999.9</span>
  </div>
);
