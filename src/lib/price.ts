import { useEffect, useState } from 'react';

// Indicative market price from gold-api.com (free, commercial use permitted by its terms).
// History from the CC0 fawazahmed0/currency-api daily files. Neither is a dealing price.
const OZ = 31.1034768; // grams per troy ounce
export const AED_PER_USD = 3.6725; // fixed peg
export type Point = { t: number; v: number }; // v = AED per gram
export type Live = { status: 'loading' | 'ok' | 'unavailable'; price?: number; usdOz?: number; at?: number; points: Point[] };

let state: Live = { status: 'loading', points: [] };
const listeners = new Set<(s: Live) => void>();
let timer: number | undefined;
const publish = (s: Live) => { state = s; listeners.forEach((l) => l(s)); };

async function poll() {
  try {
    const res = await fetch('https://api.gold-api.com/price/XAU', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const d = await res.json();
    const at = Date.parse(d.updatedAt);
    if (!res.ok || d.currency !== 'USD' || !(d.price > 0) || !at) throw new Error('bad price response');
    const price = (d.price * AED_PER_USD) / OZ;
    const last = state.points.at(-1);
    const points = last && last.t >= at ? state.points : [...state.points, { t: at, v: price }].slice(-240);
    publish({ status: 'ok', price, usdOz: d.price, at, points });
  } catch (e) {
    console.warn('Gold price unavailable', e);
    publish({ status: 'unavailable', points: state.points });
  }
}

export function useGoldPrice() {
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set); set(state);
    if (timer === undefined) { void poll(); timer = window.setInterval(() => { if (!document.hidden) void poll(); }, 30000); }
    return () => { listeners.delete(set); if (!listeners.size) { clearInterval(timer); timer = undefined; } };
  }, []);
  return s;
}

const cache = new Map<string, Promise<Point | null>>();
function day(date: string) {
  let p = cache.get(date);
  if (!p) {
    p = fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/xau.min.json`, { signal: AbortSignal.timeout(10000) })
      .then(async (r) => { const d = await r.json(); return r.ok && d.xau?.aed > 0 ? { t: Date.parse(date), v: d.xau.aed / OZ } : null; })
      .catch(() => null);
    cache.set(date, p);
    void p.then((v) => { if (!v) cache.delete(date); });
  }
  return p;
}
export function useHistory(days: number) {
  const [s, set] = useState<{ days: number; points: Point[] }>();
  useEffect(() => {
    if (!days) return;
    let live = true;
    const step = days > 45 ? 3 : 1;
    const dates = Array.from({ length: Math.ceil(days / step) }, (_, i) => new Date(Date.now() - (1 + i * step) * 864e5).toISOString().slice(0, 10)).reverse();
    void Promise.all(dates.map(day)).then((r) => live && set({ days, points: r.filter((p): p is Point => !!p) }));
    return () => { live = false; };
  }, [days]);
  return s?.days === days ? s.points : undefined;
}

export const aed = (n: number) => `AED ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
