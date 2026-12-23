import { useState } from 'react';
import { useProfile } from '../store/ProfileContext.jsx';
import ThemePicker from './ThemePicker.jsx';
import { AvatarArt } from './Illustrations.jsx';
import { SignInChoices } from './SignIn.jsx';
import { useAuth } from '../store/AuthContext.jsx';
import './Onboarding.css';

/** First visit: a name and a theme. Both can be changed any time in Settings. */
export default function Onboarding() {
  const { needsOnboarding, updateProfile, name: savedName, theme, avatar } = useProfile();
  const [name, setName] = useState(savedName);
  const { user, error, dialog } = useAuth();
  // Signing in with Google fills the name in.
  const [filledFrom, setFilledFrom] = useState('');
  if (user?.name && filledFrom !== user.uid && !name.trim()) {
    setFilledFrom(user.uid);
    setName(user.name.split(' ')[0].slice(0, 24));
  }

  if (!needsOnboarding) return null;

  function submit(e) {
    e.preventDefault();
    updateProfile({ name: name.trim().slice(0, 24), themeId: theme.id, onboarded: true });
  }

  return (
    <div className="onb-backdrop">
      <form className="onb-card" onSubmit={submit} aria-labelledby="onb-title">
        <h2 id="onb-title">Welcome to Aura</h2>
        <p className="onb-sub">Tell us your name and pick a look. Tap a theme to try it on.</p>

        <div className="onb-google">
          <SignInChoices />
          {error && !dialog && <span className="gsi-error" role="alert">{error}</span>}
          {user && <span className="onb-signed">Signed in as {user.email || user.phone}</span>}
        </div>

        <label className="onb-field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aryan" maxLength={24} autoFocus />
        </label>

        <div className="onb-avatar" role="radiogroup" aria-label="Your character">
          <span className="onb-label">Your character</span>
          {[
            ['boy', 'Boy'],
            ['girl', 'Girl'],
          ].map(([value, label]) => {
            const on = (avatar === 'girl' ? 'girl' : 'boy') === value;
            return (
              <button key={value} type="button" role="radio" aria-checked={on} className={`onb-avatar-opt ${on ? 'selected' : ''}`} onClick={() => updateProfile({ avatar: value })}>
                <AvatarArt theme={theme} character={value} />
                <small>{label}</small>
              </button>
            );
          })}
        </div>

        <div className="onb-themes">
          <span className="onb-label">Theme: <strong>{theme.name}</strong></span>
          <ThemePicker compact />
        </div>

        <button type="submit" className="btn-solid onb-go">
          Let&rsquo;s go
        </button>
        <p className="onb-note">Saved only in this browser. You can change it any time in Settings.</p>
      </form>
    </div>
  );
}
