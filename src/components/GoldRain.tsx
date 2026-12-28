import { useEffect, useRef } from 'react';

/** Falling gold coins and flakes in three depth layers. Decoration only: it is not drawn for reduced-motion visitors. */
export default function GoldRain({ burst = false }: { burst?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The top layer keeps the burst above an open modal dialog; without popover support it stays a fixed layer.
    if (burst) try { canvas.showPopover(); } catch { /* older browser */ }
    const small = innerWidth < 700;
    const coin = document.createElement('canvas'); coin.width = coin.height = 48;
    const c = coin.getContext('2d')!;
    const g = c.createLinearGradient(4, 4, 44, 44);
    [[0, '#8a6a1f'], [0.45, '#fff1bd'], [0.65, '#d4af37'], [1, '#7c5d18']].forEach(([o, col]) => g.addColorStop(o as number, col as string));
    c.fillStyle = g; c.beginPath(); c.arc(24, 24, 22, 0, 7); c.fill();
    c.strokeStyle = '#fff6cf'; c.lineWidth = 2; c.beginPath(); c.arc(24, 24, 16, 0, 7); c.stroke();
    c.fillStyle = '#5a430f'; c.font = '600 22px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', 24, 25);
    let w = 0, h = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth; h = innerHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const count = burst ? (small ? 90 : 180) : (small ? 28 : 64);
    const drop = (i: number, first: boolean) => {
      const z = [0.45, 0.7, 1][i % 3]; // far, middle, near
      return { z, x: Math.random() * w, y: first ? (burst ? -Math.random() * h * 1.1 : Math.random() * h) : -30, v: (burst ? 260 : 40) * z + Math.random() * (burst ? 220 : 30), a: Math.random() * 7, s: 1 + Math.random() * 3, flake: i % 4 === 0 };
    };
    const parts = Array.from({ length: count }, (_, i) => drop(i, true));
    let px = 0, frame = 0, last = performance.now();
    const start = last;
    const move = (e: PointerEvent) => { px = e.clientX / w - 0.5; };
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      parts.forEach((p, i) => {
        p.y += p.v * dt; p.a += p.s * dt;
        if (p.y > h + 30) { if (burst) return; Object.assign(p, drop(i, false)); }
        alive++;
        const r = (p.flake ? 5 : 11) * p.z, x = p.x - px * 70 * p.z;
        ctx.globalAlpha = (burst ? 1 : 0.5) * (0.45 + p.z * 0.55);
        ctx.save(); ctx.translate(x, p.y); ctx.rotate(Math.sin(p.a) * 0.5);
        const flip = Math.max(0.15, Math.abs(Math.cos(p.a)));
        if (p.flake) { ctx.fillStyle = '#f6e3a1'; ctx.fillRect(-r * flip, -r, 2 * r * flip, 2 * r); } else ctx.drawImage(coin, -r * flip, -r, 2 * r * flip, 2 * r);
        ctx.restore();
      });
      if (burst && (!alive || now - start > 4500)) { ctx.clearRect(0, 0, w, h); try { canvas.hidePopover(); } catch { canvas.hidden = true; } return; }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    addEventListener('resize', size); addEventListener('pointermove', move, { passive: true });
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', size); removeEventListener('pointermove', move); };
  }, [burst]);
  return <canvas ref={ref} className={burst ? 'rain burst-rain' : 'rain'} popover={burst ? 'manual' : undefined} aria-hidden="true" />;
}
