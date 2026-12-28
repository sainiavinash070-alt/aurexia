import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { when } from './Practice';

type Note = { id: string; title: string; body: string; created_at: string };
/** In-app messages from the admin. Stays hidden when there are none. */
export default function Notes() {
  const [notes, set] = useState<Note[]>([]);
  useEffect(() => { void supabase!.rpc('practice_notifications').then(({ data }) => set(Array.isArray(data) ? data : [])); }, []);
  return !notes.length ? null : (
    <section className="card"><h3>Notifications</h3>{notes.map((n) => <div className="item" key={n.id}><span><strong>{n.title}</strong><br />{n.body}<br /><span className="muted fine">{when(n.created_at)}</span></span></div>)}</section>
  );
}
