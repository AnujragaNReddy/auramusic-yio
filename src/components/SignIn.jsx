import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Loader2, LogIn, LogOut, RefreshCw, Smartphone } from 'lucide-react';
import { useAuth } from '../store/AuthContext.jsx';
import { useLibrary, syncMessage } from '../store/LibraryContext.jsx';
import './SignIn.css';

/** Google's multi-colour "G", as its sign-in branding asks for. */
export function GoogleG({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Opens the sign-in dialog (Google or phone); nothing when Firebase isn't set up. */
export default function SignInButton({ label = 'Sign in', compact = false, className = '' }) {
  const { configured, user, openSignIn } = useAuth();
  if (!configured || user) return null;
  return (
    <button type="button" className={`gsi-btn ${compact ? 'is-compact' : ''} ${className}`} onClick={() => openSignIn()} aria-label={label} title={label}>
      <LogIn size={18} />
      {!compact && <span>{label}</span>}
    </button>
  );
}

/** The two methods side by side, for the welcome card. */
export function SignInChoices() {
  const { configured, user, busy, signInWithGoogle, openSignIn } = useAuth();
  if (!configured || user) return null;
  return (
    <div className="gsi-choices">
      <button type="button" className="gsi-btn" onClick={signInWithGoogle} disabled={busy}>
        {busy ? <Loader2 size={18} className="spin" /> : <GoogleG />}
        <span>Continue with Google</span>
      </button>
      <button type="button" className="gsi-btn" onClick={() => openSignIn('phone')} disabled={busy}>
        <Smartphone size={18} />
        <span>Continue with phone</span>
      </button>
    </div>
  );
}

/** Signed-in account row for Settings: photo, name, email, sign out. */
function ago(at) {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

/** Where the library stands with the cloud copy, under the account row. */
function SyncStatus() {
  const { sync, syncNow } = useLibrary();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  if (sync.status === 'off') return null;
  const busy = sync.status === 'connecting' || sync.status === 'saving';
  return (
    <p className={`gsi-sync ${sync.status === 'error' ? 'is-error' : ''}`} role="status">
      {sync.status === 'error' ? <CloudOff size={16} /> : busy ? <Loader2 size={16} className="gsi-spin" /> : <Cloud size={16} />}
      <span>
        {sync.status === 'connecting' && 'Connecting your library…'}
        {sync.status === 'saving' && 'Saving your library…'}
        {sync.status === 'synced' && `Library synced across your devices · ${ago(sync.at)}`}
        {sync.status === 'error' && syncMessage(sync.code)}
      </span>
      {sync.status === 'error' && (
        <button type="button" className="gsi-retry" onClick={syncNow}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </p>
  );
}

export function AccountRow() {
  const { configured, ready, user, error, dialog, signOut } = useAuth();
  if (!configured) {
    return <p className="settings-desc">Sign-in is off. Add the Firebase keys from .env.example to a .env file to turn it on.</p>;
  }
  return (
    <div className="gsi-account">
      {user ? (
        <>
          {user.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" /> : <span className="gsi-initial">{(user.name || user.email || '?')[0]}</span>}
          <span className="gsi-who">
            <strong>{user.name || 'Signed in'}</strong>
            <small>{user.email || user.phone}</small>
          </span>
          <button type="button" className="btn-ghost gsi-out" onClick={signOut}>
            <LogOut size={16} /> Sign out
          </button>
        </>
      ) : (
        <>
          <span className="gsi-who">
            <strong>{ready ? 'Not signed in' : 'Checking…'}</strong>
            <small>Sign in with Google or your phone to sync favorites, playlists and stats across your devices.</small>
          </span>
          <SignInButton />
        </>
      )}
      {user && <SyncStatus />}
      {error && !dialog && <p className="gsi-error" role="alert">{error}</p>}
    </div>
  );
}
