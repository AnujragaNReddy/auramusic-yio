import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { THEMES, themeById } from '../themes/themes.js';
import { applyThemeToDom, spreadTheme } from '../themes/applyTheme.js';

// Who is listening, and how the app should look and sound for them. Kept in
// this browser only, like the rest of the library.
//
// `themeId` is one of the 20 themes in themes/themes.js. Until the listener
// has been through the welcome card (`onboarded: false`) it is shown.
const STORAGE_KEY = 'aura.profile.v1';

export const LANGUAGE_OPTIONS = [
  ['telugu', 'Telugu'], ['hindi', 'Hindi'], ['tamil', 'Tamil'], ['kannada', 'Kannada'],
  ['malayalam', 'Malayalam'], ['english', 'English'], ['punjabi', 'Punjabi'], ['marathi', 'Marathi'],
  ['bengali', 'Bengali'], ['bhojpuri', 'Bhojpuri'], ['gujarati', 'Gujarati'], ['urdu', 'Urdu'],
];

export const QUALITY_OPTIONS = [
  ['96', 'Data saver', '96 kbps'],
  ['160', 'Standard', '160 kbps'],
  ['320', 'High', '320 kbps where available'],
];

const DEFAULTS = {
  name: '',
  themeId: null,
  onboarded: false,
  // 'auto' (Google photo when signed in, else the boy character),
  // 'photo', 'boy' or 'girl'. Independent of the theme.
  avatar: 'auto',
  themeSpeed: 'slow', // 'slow' (slow-motion spread) | 'normal'
  beatFx: true, // beat-reactive player visuals
  playerView: 'cassette', // full-screen player scene: cassette | vinyl | dancer | speakers | classic
  motionFx: true, // animated theme backgrounds
  languages: ['telugu', 'hindi', 'tamil'],
  quality: '160',
  autoplay: true,
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && typeof raw === 'object') {
      const p = { ...DEFAULTS, ...raw };
      // Profiles from before themes: the old gender choice maps to its look.
      if (!p.themeId && raw.gender) p.themeId = raw.gender === 'female' ? 'lavender-dream' : 'slate-breeze';
      if (raw.gender && !raw.avatar) p.avatar = raw.gender === 'female' ? 'girl' : 'boy';
      if (raw.gender || raw.themeId) p.onboarded = p.onboarded || Boolean(p.themeId);
      if (p.themeId && !THEMES.some((t) => t.id === p.themeId)) p.themeId = THEMES[0].id;
      delete p.gender;
      return p;
    }
  } catch {
    /* corrupt or unavailable storage: start fresh */
  }
  return DEFAULTS;
}

/** Read without React, for the API client. */
export function readProfile() {
  return load();
}

export const SPEEDS = { slow: 2800, normal: 1100 };

const ProfileContext = createContext(null);

export function ProfileProvider({ children }) {
  const [profile, setProfile] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {
      /* not persisted, still works for this tab */
    }
  }, [profile]);

  // Keep <html> on the chosen theme (also covers the first render and
  // changes made without the spread animation).
  useLayoutEffect(() => {
    applyThemeToDom(themeById(profile.themeId));
  }, [profile.themeId]);

  const updateProfile = useCallback((patch) => setProfile((p) => ({ ...p, ...patch })), []);

  /** Switches theme with the spreading animation from `origin` ({x, y}). */
  const setTheme = useCallback(
    (id, origin) => {
      const theme = themeById(id);
      const duration = SPEEDS[profile.themeSpeed] || SPEEDS.slow;
      spreadTheme(
        theme,
        () => {
          applyThemeToDom(theme);
          flushSync(() => setProfile((p) => ({ ...p, themeId: id })));
        },
        { origin, duration }
      );
    },
    [profile.themeSpeed]
  );

  const value = {
    ...profile,
    theme: themeById(profile.themeId),
    displayName: profile.name.trim() || 'there',
    // The drawn character (hero art, and the avatar when no photo is used).
    character: profile.avatar === 'girl' ? 'girl' : 'boy',
    needsOnboarding: !profile.onboarded,
    updateProfile,
    setTheme,
  };
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider');
  return ctx;
}
