import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Smartphone, X } from 'lucide-react';
import { useAuth } from '../store/AuthContext.jsx';
import { GoogleG } from './SignIn.jsx';
import './SignInDialog.css';

const CODES = [
  ['+91', 'India'], ['+1', 'US / Canada'], ['+44', 'UK'], ['+971', 'UAE'], ['+65', 'Singapore'],
  ['+61', 'Australia'], ['+49', 'Germany'], ['+966', 'Saudi Arabia'], ['+974', 'Qatar'], ['+60', 'Malaysia'],
];

/** "+91" + "098765 43210" → "+919876543210"; a number typed with its own "+" is kept. */
function toE164(code, raw) {
  const t = raw.trim();
  if (t.startsWith('+')) return `+${t.replace(/\D/g, '')}`;
  return `${code}${t.replace(/\D/g, '').replace(/^0+/, '')}`;
}

/** Sign in with Google, or with a phone number and SMS code. */
export default function SignInDialog() {
  const { dialog, busy, error, signInWithGoogle, sendPhoneCode, confirmPhoneCode, openSignIn, closeSignIn } = useAuth();
  const [code, setCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const captchaRef = useRef(null);
  const step = dialog === 'phone' ? (sentTo ? 'code' : 'number') : 'choose';

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeSignIn();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeSignIn]);

  async function sendCode(e) {
    e.preventDefault();
    const number = toE164(code, phone);
    if (await sendPhoneCode(number, captchaRef.current)) {
      setSentTo(number);
      setOtp('');
    }
  }

  async function verify(e) {
    e.preventDefault();
    await confirmPhoneCode(otp.trim());
  }

  return (
    <div className="sid-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeSignIn()}>
      <div className="sid-card" role="dialog" aria-modal="true" aria-labelledby="sid-title">
        <header className="sid-head">
          {step !== 'choose' ? (
            <button type="button" className="icon-btn" aria-label="Back" onClick={() => (step === 'code' ? setSentTo('') : openSignIn('choose'))}>
              <ArrowLeft size={19} />
            </button>
          ) : (
            <span />
          )}
          <h2 id="sid-title">{step === 'choose' ? 'Sign in to Aura' : step === 'number' ? 'Sign in with phone' : 'Enter the code'}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={closeSignIn}>
            <X size={19} />
          </button>
        </header>

        {step === 'choose' && (
          <div className="sid-options">
            <p className="sid-sub">Your name and photo come along. Favorites and playlists stay in this browser.</p>
            <button type="button" className="gsi-btn sid-wide" onClick={signInWithGoogle} disabled={busy}>
              {busy ? <Loader2 size={18} className="spin" /> : <GoogleG />}
              <span>Continue with Google</span>
            </button>
            <button type="button" className="btn-ghost sid-wide" onClick={() => openSignIn('phone')} disabled={busy}>
              <Smartphone size={18} /> Continue with phone
            </button>
          </div>
        )}

        {step === 'number' && (
          <form className="sid-form" onSubmit={sendCode}>
            <p className="sid-sub">We&rsquo;ll text you a 6-digit code. Standard SMS rates may apply.</p>
            <label className="sid-label" htmlFor="sid-phone">Phone number</label>
            <div className="sid-phone">
              <select value={code} onChange={(e) => setCode(e.target.value)} aria-label="Country code">
                {CODES.map(([c, n]) => (
                  <option key={c} value={c}>{c} {n}</option>
                ))}
              </select>
              <input
                id="sid-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoFocus
              />
            </div>
            <button type="submit" className="btn-solid sid-wide" disabled={busy || phone.replace(/\D/g, '').length < 6}>
              {busy && <Loader2 size={18} className="spin" />} Send code
            </button>
          </form>
        )}

        {step === 'code' && (
          <form className="sid-form" onSubmit={verify}>
            <p className="sid-sub">Sent to <strong>{sentTo}</strong>.</p>
            <label className="sid-label" htmlFor="sid-otp">6-digit code</label>
            <input
              id="sid-otp"
              className="sid-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
            <button type="submit" className="btn-solid sid-wide" disabled={busy || otp.length !== 6}>
              {busy && <Loader2 size={18} className="spin" />} Verify &amp; sign in
            </button>
            <button type="button" className="sid-link" onClick={() => setSentTo('')} disabled={busy}>
              Wrong number or no SMS? Send again
            </button>
          </form>
        )}

        {error && <p className="sid-error" role="alert">{error}</p>}
        {/* Firebase's invisible reCAPTCHA attaches here. */}
        <div ref={captchaRef} />
      </div>
    </div>
  );
}
