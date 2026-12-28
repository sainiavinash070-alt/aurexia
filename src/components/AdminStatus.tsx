/** What the admin area still needs. Display only: the database enforces every permission. */
export default function AdminStatus({ email, role, mfa }: { email?: string; role?: boolean; mfa?: boolean }) {
  const rows: [string, boolean | undefined, string][] = [
    ['Signed in', !!email, email ? `Signed in as ${email}.` : 'You are not signed in. Register first if you have no account, verify your email, then sign in below.'],
    ['Staff role', role, role === undefined ? 'Checked after you sign in.' : role ? 'This account has a staff role.' : 'This account has no staff role. The project owner must grant super_admin in the Supabase SQL Editor.'],
    ['Authenticator', mfa, mfa === undefined ? 'Checked after you sign in.' : mfa ? 'Two-step verification passed.' : 'Two-step verification is not set up. Set it up below.'],
  ];
  return (
    <section className="card">
      <h3>Admin access checklist</h3>
      {rows.map(([name, ok, text]) => <div className="item" key={name}><span><strong>{name}</strong><br /><span className="muted">{text}</span></span><span className="badge">{ok ? 'Done' : ok === false ? 'Missing' : 'Waiting'}</span></div>)}
      {role === false && email && <><p>SQL to run once (Supabase → SQL Editor), then press Check again:</p><pre className="sql">{`insert into public.user_roles (user_id, role)\nselect id, 'super_admin' from auth.users where email = '${email.replace(/'/g, "''")}'\non conflict do nothing;`}</pre><button className="btn small" onClick={() => location.reload()}>Check again</button></>}
    </section>
  );
}
