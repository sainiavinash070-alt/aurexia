import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Page } from '../components/ui';
import OtpDialog, { mailError } from '../components/OtpDialog';
import { useAuth } from '../lib/auth';
import { siteUrl, supabase } from '../lib/supabase';

type Msg = { error?: string; ok?: string; seen?: boolean };
function AuthForm({ title, submit, onSubmit, children, footer }: { title: string; submit: string; onSubmit: (f: Record<string, string>) => Promise<Msg | void>; children: ReactNode; footer?: ReactNode }) {
  const [msg, setMsg] = useState<Msg>({});
  const [busy, setBusy] = useState(false);
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setMsg({});
    try { setMsg((await onSubmit(fields)) ?? {}); }
    catch { setMsg({ error: 'Something went wrong. Please try again.' }); }
    finally { setBusy(false); }
  }
  return (
    <Page title={title} eyebrow="Account">
      <form className="card form auth-card" onSubmit={handle}>
        <img className="medallion" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
        {!supabase && <div className="draft">Accounts are not available right now.</div>}
        <fieldset disabled={!supabase || busy}>{children}<button className="btn" type="submit">{busy ? 'Please wait…' : submit}</button></fieldset>
        {msg.error && <p className="error" role="alert">{msg.error}</p>}
        {msg.ok && <p className="ok" role="status">{msg.ok}</p>}
        {footer}
      </form>
    </Page>
  );
}
const Field = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label>{label}<input required {...p} /></label>;
const password = <Field label="Password (at least 10 characters)" name="password" type="password" minLength={10} autoComplete="new-password" />;

export function Login() {
  const { session, needsMfa, refresh } = useAuth();
  const [byCode, setByCode] = useState(false);
  const [email, setEmail] = useState('');
  if (session && !needsMfa) return <Navigate to="/dashboard" replace />;
  if (session && needsMfa) return <MfaChallenge />;
  // Never creates accounts: registration stays the only way in.
  const sendCode = async (to: string) => {
    const { error } = await supabase!.auth.signInWithOtp({ email: to, options: { shouldCreateUser: false, emailRedirectTo: siteUrl('login') } });
    // An unknown address gets the same popup, so the page does not reveal who has an account.
    return error && !/signups not allowed/i.test(error.message) ? mailError(error.message) : undefined;
  };
  const tabs = (
    <div className="tabs" role="group" aria-label="How to sign in">
      <button type="button" aria-pressed={byCode} onClick={() => setByCode(true)}>Email code</button>
      <button type="button" aria-pressed={!byCode} onClick={() => setByCode(false)}>Password</button>
    </div>
  );
  return (
    <>
      <AuthForm key={String(byCode)} title="Login" submit={byCode ? 'Email me a code' : 'Sign in'} footer={<p><Link to="/forgot-password">Forgot password?</Link> · <Link to="/register">Create account</Link></p>}
        onSubmit={async (f) => {
          if (byCode) {
            const failed = await sendCode(f.email);
            if (failed) return { error: failed };
            setEmail(f.email); return;
          }
          const { error } = await supabase!.auth.signInWithPassword({ email: f.email, password: f.password });
          if (error && /not confirmed/i.test(error.message)) {
            const sent = await supabase!.auth.resend({ type: 'signup', email: f.email, options: { emailRedirectTo: siteUrl('login') } });
            if (sent.error) return { error: `Your email is not verified yet. ${mailError(sent.error.message)}` };
            setEmail(f.email); return;
          }
          if (error) return { error: error.message };
          sessionStorage.setItem('welcome', '1');
          await refresh();
        }}>
        {tabs}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        {!byCode && <Field label="Password" name="password" type="password" autoComplete="current-password" />}
      </AuthForm>
      {email && <OtpDialog email={email} onClose={() => setEmail('')}
        resend={async () => {
          if (byCode) return sendCode(email);
          const { error } = await supabase!.auth.resend({ type: 'signup', email, options: { emailRedirectTo: siteUrl('login') } });
          return error ? mailError(error.message) : undefined;
        }}
        onVerified={async () => { sessionStorage.setItem('welcome', 'code'); await refresh(); }} />}
    </>
  );
}
function MfaChallenge() {
  const { refresh } = useAuth();
  return (
    <AuthForm title="Two-step verification" submit="Verify" footer={<p><button type="button" className="link" onClick={() => void supabase!.auth.signOut()}>Sign out</button> · Lost your authenticator? Account recovery must be done by AUREXIA staff.</p>}
      onSubmit={async (f) => {
        const list = await supabase!.auth.mfa.listFactors();
        const factor = list.data?.totp[0];
        if (!factor) return { error: list.error?.message ?? 'No authenticator found.' };
        const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId: factor.id, code: f.code });
        if (error) return { error: error.message };
        await refresh();
      }}>
      <Field label="6-digit code from your authenticator app" name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" />
    </AuthForm>
  );
}
export function AdminLogin() {
  const { session, needsMfa, refresh } = useAuth();
  if (!supabase) return <Page title="Admin sign in" lead="Sign-in is not available right now." />;
  if (session && needsMfa) return <MfaChallenge />;
  return (
    <AuthForm title="Admin sign in" submit="Sign in" footer={<><p className="muted">Staff accounts only. There is no default password: use the email and password you registered with.</p><p><Link to="/register">Register</Link> · <Link to="/forgot-password">Forgot password?</Link></p></>}
      onSubmit={async (f) => {
        const { error } = await supabase!.auth.signInWithPassword({ email: f.email, password: f.password });
        if (error) return { error: error.message };
        await refresh();
      }}>
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
    </AuthForm>
  );
}
export function Register() {
  const nav = useNavigate();
  const { refresh } = useAuth();
  const [email, setEmail] = useState('');
  return (
    <>
    <AuthForm title="Registration" submit="Create account" footer={<p>Already registered? <Link to="/login">Sign in</Link></p>}
      onSubmit={async (f) => {
        const { data, error } = await supabase!.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.full_name }, emailRedirectTo: siteUrl('login') } });
        if (error) return { error: mailError(error.message) };
        if (data.session) { sessionStorage.setItem('welcome', '1'); nav('/dashboard'); return; }
        setEmail(f.email);
        return { ok: 'Verify your email to finish. Already registered? Sign in instead.' };
      }}>
      <Field label="Full name" name="full_name" maxLength={120} autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      {password}
      <label className="check"><input type="checkbox" required /> I have read the <Link to="/terms">Terms</Link>, <Link to="/privacy">Privacy Policy</Link> and <Link to="/risk">Risk Disclosure</Link>. An account gives me no tokens or gold.</label>
    </AuthForm>
    {email && <OtpDialog email={email} onClose={() => setEmail('')}
      resend={async () => {
        const { error } = await supabase!.auth.resend({ type: 'signup', email, options: { emailRedirectTo: siteUrl('login') } });
        return error ? mailError(error.message) : undefined;
      }}
      onVerified={async () => { sessionStorage.setItem('welcome', 'verified'); await refresh(); nav('/dashboard'); }} />}
    </>
  );
}
export const Forgot = () => (
  <AuthForm title="Reset your password" submit="Send reset link" onSubmit={async (f) => {
    const { error } = await supabase!.auth.resetPasswordForEmail(f.email, { redirectTo: siteUrl('reset-password') });
    return error ? { error: error.message } : { ok: 'If an account exists for that address, a reset link has been sent.' };
  }}><Field label="Email" name="email" type="email" autoComplete="email" /></AuthForm>
);
export function Reset() {
  const { loading, session, needsMfa } = useAuth();
  if (supabase && loading) return <Page title="Set a new password"><p>Checking your link…</p></Page>;
  if (supabase && !session) return <Page title="Set a new password" lead="This link is invalid or has expired."><Link className="btn" to="/forgot-password">Request a new link</Link></Page>;
  if (needsMfa) return <MfaChallenge />;
  return (
    <AuthForm title="Set a new password" submit="Save password" onSubmit={async (f) => {
      const { error } = await supabase!.auth.updateUser({ password: f.password });
      return error ? { error: error.message } : { ok: 'Password updated.' };
    }}>{password}</AuthForm>
  );
}
export function Contact() {
  const { session } = useAuth();
  if (!session) return (
    <Page title="Contact" eyebrow="Support" lead="Sign in to send us a message.">
      {supabase && <p>Registered users can <Link to="/login">sign in</Link> to send a support message.</p>}
    </Page>
  );
  return (
    <AuthForm title="Contact" submit="Send support message" onSubmit={async (f) => {
      const { error } = await supabase!.from('support_tickets').insert({ user_id: session.user.id, subject: f.subject, message: f.message });
      return error ? { error: error.message } : { ok: 'Your message was saved. A reply time cannot be promised yet.' };
    }}>
      <Field label="Subject" name="subject" maxLength={150} />
      <label>Message<textarea name="message" required rows={5} maxLength={4000} /></label>
    </AuthForm>
  );
}
