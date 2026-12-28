import { useEffect, useRef, type CSSProperties } from 'react';

/** A gold illustration that turns in 3D as the page scrolls. CSS transforms only, so it stays light on phones. */
export default function Scene3D() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      // 0 when the scene enters from below, 1 when it leaves at the top.
      el.style.setProperty('--p', Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height))).toFixed(3));
    };
    const queue = () => { frame ||= requestAnimationFrame(draw); };
    draw();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => { removeEventListener('scroll', queue); removeEventListener('resize', queue); cancelAnimationFrame(frame); };
  }, []);
  const bars = [[-112, 0], [0, 0], [112, 0], [-56, 1], [56, 1], [0, 2]];
  return (
    <section className="scene" ref={ref}>
      <div className="stage" aria-hidden="true">
        <div className="glow" />
        <div className="rig">
          {bars.map(([x, level], i) => (
            <div className="cube" key={i} style={{ '--x': `${x}px`, '--l': level } as CSSProperties}>
              <i className="f" /><i className="b" /><i className="l" /><i className="r" /><i className="t">999.9</i>
            </div>
          ))}
          {[0, 1, 2, 3, 4, 5].map((i) => <span className="orbit" key={i} style={{ '--i': i } as CSSProperties}>A</span>)}
        </div>
      </div>
      <p className="muted fine">Illustration only. It does not show a real vault, real bars or any gold held for anyone.</p>
    </section>
  );
}
