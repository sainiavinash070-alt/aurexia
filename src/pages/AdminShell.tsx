import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { AdminLogin } from './Auth';
import AdminStatus from '../components/AdminStatus';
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
        <span className="logo"><img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />AUREXIA ADMIN</span>
        <div className="row"><Link to="/">View website</Link>{session && <button className="btn ghost small" onClick={() => void supabase!.auth.signOut()}>Sign out</button>}</div>
      </div></header>
      <main>{loading ? <p className="wrap body">Loading…</p> : !session || needsMfa ? <><AdminLogin /><div className="wrap body"><AdminStatus email={session?.user.email} /></div></> : <Admin />}</main>
    </div>
  );
}
