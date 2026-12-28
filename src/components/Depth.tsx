import { useEffect, useRef, type ReactNode } from 'react';

/** Layered 3D depth: pointer and scroll position drive CSS variables; cards tilt toward a mouse pointer. */
export default function Depth({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0, x = 0, y = 0, card: HTMLElement | null = null;
    const reset = () => { card?.style.removeProperty('--rx'); card?.style.removeProperty('--ry'); card?.classList.remove('tilt'); };
    const draw = () => {
      frame = 0;
      el.style.setProperty('--mx', x.toFixed(3)); el.style.setProperty('--my', y.toFixed(3));
      el.style.setProperty('--sy', String(Math.min(scrollY, 900)));
    };
    const queue = () => { frame ||= requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX / innerWidth - 0.5; y = e.clientY / innerHeight - 0.5; queue();
      const next = (e.target as HTMLElement).closest<HTMLElement>('.card');
      if (next !== card) { reset(); card = next; }
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.classList.add('tilt');
      card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 10}deg`);
      card.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 10}deg`);
    };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('scroll', queue, { passive: true });
    return () => { removeEventListener('pointermove', move); removeEventListener('scroll', queue); cancelAnimationFrame(frame); };
  }, []);
  return <div className="depth" ref={ref}>{children}</div>;
}
