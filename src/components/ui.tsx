import { motion } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';

export type State = 'NOT CONFIGURED' | 'PENDING ACTIVATION' | 'NOT BUILT YET';
export const Badge = ({ children }: { children: string }) => <span className={`badge ${children === 'PENDING ACTIVATION' ? 'pending' : ''}`}>{children}</span>;

export const Reveal = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.6 }}>{children}</motion.div>
);

export function Page({ title, eyebrow, lead, status, children }: { title: string; eyebrow?: string; lead?: string; status?: State; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} — AUREXIA`; }, [title]);
  return (
    <>
      <header className="page-head">
        <motion.div className="wrap" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
          {status && <Badge>{status}</Badge>}
        </motion.div>
      </header>
      <div className="wrap body">{children}</div>
    </>
  );
}

export const Cards = ({ items }: { items: [string, string, State?][] }) => (
  <Reveal className="grid">
    {items.map(([t, d, s]) => <article className="card" key={t}><h3>{t}</h3><p>{d}</p>{s && <Badge>{s}</Badge>}</article>)}
  </Reveal>
);
