import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useProfile } from './ProfileContext.jsx';
import SignInDialog from '../components/SignInDialog.jsx';

// Optional sign-in through Firebase Authentication: Google, or phone number
// with an SMS code (Firebase's invisible reCAPTCHA guards the SMS send).
//
// It turns on only when the four VITE_FIREBASE_* values are set (see
// .env.example); without them the sign-in buttons are hidden and the app
// works exactly as before. Signing in is never required: it puts your Google
// name and photo on the profile and syncs the library (favorites, playlists,
// saved albums, recent plays, stats) to Firestore so it follows the account
// across devices; see LibraryContext and lib/librarySync.js.
//
// Firebase is loaded on demand (its own chunk) but preloaded as soon as the
// app starts, so the Google popup can open straight from the click. Browsers
// block popups that open after an await.

const CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const firebaseConfigured = Object.values(CONFIG).every(Boolean);

let loading = null;
function loadFirebase() {
  loading ||= Promise.all([import('firebase/app'), import('firebase/auth')]).then(([app, auth]) => {
    const instance = auth.getAuth(app.initializeApp(CONFIG));
    return { auth, instance };
  });
  return loading;
}

let loadingStore = null;
/** Firestore, loaded only once someone signs in. */
export function loadFirestore() {
  loadingStore ||= Promise.all([loadFirebase(), import('firebase/firestore')]).then(([{ instance }, fs]) => {
    // Track fields that are missing are left out instead of failing the write.
    const db = fs.initializeFirestore(instance.app, { ignoreUndefinedProperties: true });
    return { fs, db };
  });
  return loadingStore;
}

const MESSAGES = {
  'auth/unauthorized-domain': 'This site is not on the Firebase project\u2019s authorized domains (Authentication → Settings).',
  'auth/operation-not-allowed': 'Google sign-in is not enabled in the Firebase project (Authentication → Sign-in method).',
  'auth/network-request-failed': 'Network problem. Check your connection and try again.',
  'auth/invalid-api-key': 'The Firebase API key is not valid. Check VITE_FIREBASE_API_KEY.',
  'auth/invalid-phone-number': 'That phone number doesn\u2019t look right. Include the country code, e.g. +91 98765 43210.',
  'auth/missing-phone-number': 'Enter your phone number.',
  'auth/too-many-requests': 'Too many attempts from this device. Wait a while and try again.',
  'auth/quota-exceeded': 'The SMS quota for this project is used up for today.',
  'auth/billing-not-enabled': 'Phone sign-in needs billing (Blaze plan) enabled on the Firebase project.',
  'auth/captcha-check-failed': 'The security check failed. Please try again.',
  'auth/invalid-verification-code': 'That code isn\u2019t right. Check the SMS and try again.',
  'auth/missing-verification-code': 'Enter the 6-digit code from the SMS.',
  'auth/code-expired': 'That code has expired. Send a new one.',
  'auth/session-expired': 'That code has expired. Send a new one.',
};
const friendly = (e) => MESSAGES[e?.code] || 'Sign-in failed. Please try again.';
const QUIET = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

function toUser(u) {
  if (!u) return null;
  return { uid: u.uid, name: u.displayName || '', email: u.email || '', phone: u.phoneNumber || '', photo: u.photoURL || '' };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { name, updateProfile } = useProfile();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null); // null | 'choose' | 'phone'
  const fb = useRef(null);
  const confirmation = useRef(null);
  const verifier = useRef(null);
  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    if (!firebaseConfigured) return undefined;
    let unsub = () => {};
    let alive = true;
    loadFirebase()
      .then(({ auth, instance }) => {
        if (!alive) return;
        fb.current = { auth, instance };
        // Finishes a redirect sign-in (the fallback when popups are blocked).
        auth.getRedirectResult(instance).catch((e) => !QUIET.has(e?.code) && setError(friendly(e)));
        unsub = auth.onAuthStateChanged(instance, (u) => {
          const next = toUser(u);
          setUser(next);
          setReady(true);
          // Fill in the name from Google if the listener hasn't typed one.
          if (next?.name && !nameRef.current.trim()) updateProfile({ name: next.name.split(' ')[0].slice(0, 24) });
        });
      })
      .catch(() => {
        if (!alive) return;
        setError('Could not load sign-in.');
        setReady(true);
      });
    return () => {
      alive = false;
      unsub();
    };
  }, [updateProfile]);

  const signInWithGoogle = useCallback(async () => {
    if (!firebaseConfigured) return;
    setError('');
    setBusy(true);
    try {
      const { auth, instance } = fb.current || (await loadFirebase());
      const provider = new auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await auth.signInWithPopup(instance, provider);
        setDialog(null);
      } catch (e) {
        if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
          await auth.signInWithRedirect(instance, provider);
          return;
        }
        throw e;
      }
    } catch (e) {
      if (!QUIET.has(e?.code)) setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const resetVerifier = () => {
    try {
      verifier.current?.clear();
    } catch {
      /* already gone */
    }
    verifier.current = null;
  };

  /** Sends the SMS code. `container` is the element the invisible reCAPTCHA uses. */
  const sendPhoneCode = useCallback(async (phoneNumber, container) => {
    setError('');
    setBusy(true);
    try {
      const { auth, instance } = fb.current || (await loadFirebase());
      resetVerifier();
      verifier.current = new auth.RecaptchaVerifier(instance, container, { size: 'invisible' });
      confirmation.current = await auth.signInWithPhoneNumber(instance, phoneNumber, verifier.current);
      return true;
    } catch (e) {
      resetVerifier();
      setError(friendly(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const confirmPhoneCode = useCallback(async (code) => {
    if (!confirmation.current) return false;
    setError('');
    setBusy(true);
    try {
      await confirmation.current.confirm(code);
      confirmation.current = null;
      resetVerifier();
      setDialog(null);
      return true;
    } catch (e) {
      setError(friendly(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const openSignIn = useCallback((mode = 'choose') => {
    setError('');
    setDialog(mode);
  }, []);
  const closeSignIn = useCallback(() => {
    setDialog(null);
    setError('');
    confirmation.current = null;
    resetVerifier();
  }, []);

  const signOut = useCallback(async () => {
    if (!fb.current) return;
    await fb.current.auth.signOut(fb.current.instance).catch(() => {});
  }, []);

  const value = {
    configured: firebaseConfigured, ready, user, busy, error, dialog,
    signInWithGoogle, sendPhoneCode, confirmPhoneCode, signOut, openSignIn, closeSignIn,
  };
  return (
    <AuthContext.Provider value={value}>
      {children}
      {firebaseConfigured && dialog && <SignInDialog />}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
