import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

export function mailError(message: string) {
  if (/rate limit|only request this after|too many/i.test(message)) return 'Too many emails were requested. Please wait a while and try again.';
  if (/not authorized|sending .*email|error sending/i.test(message)) return 'We could not send email to this address. Email delivery is not fully set up yet.';
  return message;
}

/** Popup for the code sent by email. The email may carry a link instead, so both routes are explained. */
export default function OtpDialog({ email, resend, onVerified, onClose }: { email: string; resend: () => Promise<string | undefined>; onVerified: () => Promise<void> | void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(60);
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  async function verify(e: FormEvent) {
    e.preventDefault(); e.stopPropagation();
    setBusy(true); setError(''); setNote('');
    try {
      const { error } = await supabase!.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) setError(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Check it, or ask for a new one.' : error.message);
      else await onVerified();
    } catch { setError('Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }
  async function again() {
    setError(''); setNote(''); setWait(60);
    const failed = await resend();
    if (failed) setError(failed); else setNote('Sent again.');
  }
  return (
    <dialog ref={ref} className="modal otp" aria-label="Email verification" onClose={onClose}>
      <img className="medallion" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
      <h3>Check your email</h3>
      <p>We sent an email to <b>{email}</b>. Type the code from it here.</p>
      <form onSubmit={verify}>
        <input className="code" aria-label="Email code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required autoFocus placeholder="••••••" />
        <button className="btn" type="submit" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Verify code'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p className="ok" role="status">{note}</p>}
      <p className="muted fine">Email has a link but no code? Open the link instead. Check spam too.</p>
      <div className="row center">
        <button type="button" className="link" disabled={wait > 0} onClick={() => void again()}>{wait ? `Resend in ${wait}s` : 'Resend email'}</button>
        <button type="button" className="link" onClick={() => ref.current?.close()}>Close</button>
      </div>
    </dialog>
  );
}
