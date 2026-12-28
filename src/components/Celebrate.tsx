import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** Gold success animation. Motion is switched off by CSS for visitors who ask for reduced motion. */
export function Celebrate({ title, note = 'Practice · virtual · no cash value' }: { title: string; note?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div className="celebrate" ref={ref} role="status">
      <div className="burst" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${(i * 360) / 14}deg` } as CSSProperties} />)}
        <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" /><path d="M25 41l10 10 21-22" /></svg>
      </div>
      <h4>{title}</h4>
      <p className="fine">{note}</p>
    </div>
  );
}

export function SuccessDialog({ title, onClose, children }: { title: string; onClose: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal success" aria-label={title} onClose={onClose}>
      <Celebrate title={title} />
      {children}
      <button className="btn" onClick={() => ref.current?.close()}>Done</button>
    </dialog>
  );
}
