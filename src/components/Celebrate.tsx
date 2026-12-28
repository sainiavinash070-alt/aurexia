import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** Gold success animation. Motion is switched off by CSS for visitors who ask for reduced motion. */
/** Firecracker bursts with flying coins. Decoration only; CSS hides it when reduced motion is asked for. */
const Fireworks = () => (
  <div className="fireworks" aria-hidden="true">
    {[[18, 28, 0], [82, 22, 0.35], [50, 14, 0.7]].map(([x, y, delay], b) => (
      <div key={b} className="cracker" style={{ left: `${x}%`, top: `${y}%`, '--d': `${delay}s` } as CSSProperties}>
        {Array.from({ length: 12 }, (_, i) => <i key={i} className={i % 3 ? 'ray' : 'gcoin'} style={{ '--a': `${i * 30}deg` } as CSSProperties} />)}
      </div>
    ))}
  </div>
);

export function Celebrate({ title, note = 'Practice · virtual · no cash value', fireworks = false }: { title: string; note?: string; fireworks?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'start' }); }, []);
  return (
    <div className="celebrate" ref={ref} role="status">
      {fireworks && <Fireworks />}
      <div className="burst" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${(i * 360) / 14}deg` } as CSSProperties} />)}
        <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" /><path d="M25 41l10 10 21-22" /></svg>
      </div>
      <h4>{title}</h4>
      <p className="fine">{note}</p>
    </div>
  );
}

export function SuccessDialog({ title, note, onClose, children }: { title: string; note?: string; onClose: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal success" aria-label={title} onClose={onClose}>
      <Celebrate title={title} note={note} fireworks />
      {children}
      <button type="button" className="btn" onClick={() => ref.current?.close()}>Done</button>
    </dialog>
  );
}
