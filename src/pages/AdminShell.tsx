import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { AdminLogin } from './Auth';
import { Admin } from './Dashboard';

/** The admin area: its own address and sign-in, without the public website menu. */
export default function AdminShell() {
  const { loading, session, needsMfa } = useAuth();
  useEffect(() => {
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });
    document.head.append(meta);
    return () => meta.remove();
  }, []);
  return (
    <div className="admin-app">
      <header className="nav"><div className="wrap nav-in">
        <span className="logo"><span>A</span>AUREXIA ADMIN</span>
        <div className="row"><Link to="/">View website</Link>{session && <button className="btn ghost small" onClick={() => void supabase!.auth.signOut()}>Sign out</button>}</div>
      </div></header>
      <main>{loading ? <p className="wrap body">Loading…</p> : !session || needsMfa ? <AdminLogin /> : <Admin />}</main>
    </div>
  );
}
