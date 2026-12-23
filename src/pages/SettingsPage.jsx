import { useState } from 'react';
import { UserRound, Languages, AudioLines, Repeat, Trash2, Palette, Sparkles } from 'lucide-react';
import { useProfile, LANGUAGE_OPTIONS, QUALITY_OPTIONS } from '../store/ProfileContext.jsx';
import ThemePicker from '../components/ThemePicker.jsx';
import { AccountRow } from '../components/SignIn.jsx';
import { AvatarArt } from '../components/Illustrations.jsx';
import { useAuth } from '../store/AuthContext.jsx';
import { beatSupported } from '../lib/beat.js';
import './SettingsPage.css';

export default function SettingsPage() {
  const { name, theme, avatar, themeSpeed, beatFx, motionFx, languages, quality, autoplay, updateProfile } = useProfile();
  const { user } = useAuth();
  const hasPhoto = Boolean(user?.photo);
  const avatarNow = avatar === 'auto' ? (hasPhoto ? 'photo' : 'boy') : avatar === 'photo' && !hasPhoto ? 'boy' : avatar;
  const [draftName, setDraftName] = useState(name);
  const [cleared, setCleared] = useState(false);

  function toggleLanguage(code) {
    const next = languages.includes(code) ? languages.filter((l) => l !== code) : [...languages, code];
    if (next.length) updateProfile({ languages: next }); // keep at least one
  }

  function clearCaches() {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('aura.search-cache') || k === 'aura.whatsnew.seen')
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }
    setCleared(true);
    setTimeout(() => setCleared(false), 2500);
  }

  return (
    <div className="settings-page">
      <section className="settings-card settings-themes glass-card">
        <div className="settings-card-head">
          <Palette size={20} />
          <h3>Theme</h3>
          <span className="settings-current">Now: <strong>{theme.name}</strong></span>
        </div>
        <p className="settings-desc">
          Each theme changes the whole look: fonts, corners, card style, layout, the moving background
          and how the player&rsquo;s visualizer draws. Pick one and watch it spread over the page.
        </p>
        <ThemePicker />
        <div className="settings-speed" role="radiogroup" aria-label="Theme change animation">
          <span>Theme change animation</span>
          {[
            ['slow', 'Slow motion'],
            ['normal', 'Quick'],
          ].map(([value, label]) => (
            <button
              key={value}
              role="radio"
              aria-checked={themeSpeed === value}
              className={`pill ${themeSpeed === value ? 'active' : ''}`}
              onClick={() => updateProfile({ themeSpeed: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <UserRound size={20} />
          <h3>Profile &amp; account</h3>
        </div>
        <label className="settings-field">
          <span>Name</span>
          <input
            value={draftName}
            maxLength={24}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={() => updateProfile({ name: draftName.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            placeholder="Your name"
          />
        </label>
        <div className="settings-avatar" role="radiogroup" aria-label="Avatar">
          <span>Avatar</span>
          {hasPhoto && (
            <button role="radio" aria-checked={avatarNow === 'photo'} className={`settings-avatar-opt ${avatarNow === 'photo' ? 'selected' : ''}`} onClick={() => updateProfile({ avatar: 'photo' })}>
              <img src={user.photo} alt="" referrerPolicy="no-referrer" />
              <small>Google photo</small>
            </button>
          )}
          {[
            ['boy', 'Boy'],
            ['girl', 'Girl'],
          ].map(([value, label]) => (
            <button key={value} role="radio" aria-checked={avatarNow === value} className={`settings-avatar-opt ${avatarNow === value ? 'selected' : ''}`} onClick={() => updateProfile({ avatar: value })}>
              <AvatarArt theme={theme} character={value} />
              <small>{label}</small>
            </button>
          ))}
        </div>
        <AccountRow />
      </section>


      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <Sparkles size={20} />
          <h3>Visual effects</h3>
        </div>
        <label className="settings-toggle">
          <input type="checkbox" checked={beatFx !== false} onChange={(e) => updateProfile({ beatFx: e.target.checked })} />
          <span className="settings-switch" aria-hidden="true" />
          <span>Beat-reactive player: visualizer, pulsing art and BPM</span>
        </label>
        {!beatSupported() && <p className="settings-desc">Not available in this browser, so the player stays still.</p>}
        {beatSupported() && (
          <p className="settings-desc">If you turn it off while a song is playing, the analyser stays connected until you reload, but nothing reacts.</p>
        )}
        <label className="settings-toggle">
          <input type="checkbox" checked={motionFx !== false} onChange={(e) => updateProfile({ motionFx: e.target.checked })} />
          <span className="settings-switch" aria-hidden="true" />
          <span>Animated theme backgrounds (snow, stars, aurora…)</span>
        </label>
      </section>

      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <Languages size={20} />
          <h3>Music languages</h3>
        </div>
        <p className="settings-desc">Charts, new releases, Daily Mix and search are tuned to these.</p>
        <div className="settings-chips">
          {LANGUAGE_OPTIONS.map(([code, label]) => (
            <button
              key={code}
              className={`pill ${languages.includes(code) ? 'active' : ''}`}
              aria-pressed={languages.includes(code)}
              onClick={() => toggleLanguage(code)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <AudioLines size={20} />
          <h3>Sound quality</h3>
        </div>
        <div className="settings-options" role="radiogroup" aria-label="Sound quality">
          {QUALITY_OPTIONS.map(([value, label, hint]) => (
            <label key={value} className={`settings-option ${quality === value ? 'selected' : ''}`}>
              <input type="radio" name="quality" checked={quality === value} onChange={() => updateProfile({ quality: value })} />
              <strong>{label}</strong>
              <small>{hint}</small>
            </label>
          ))}
        </div>
        <p className="settings-desc">Applies from the next song you start.</p>
      </section>

      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <Repeat size={20} />
          <h3>Autoplay</h3>
        </div>
        <label className="settings-toggle">
          <input type="checkbox" checked={autoplay} onChange={(e) => updateProfile({ autoplay: e.target.checked })} />
          <span className="settings-switch" aria-hidden="true" />
          <span>When the queue ends, keep playing similar songs</span>
        </label>
      </section>

      <section className="settings-card glass-card">
        <div className="settings-card-head">
          <Trash2 size={20} />
          <h3>Cache</h3>
        </div>
        <p className="settings-desc">
          Clears cached lookups. Your favorites, playlists and listening stats are not touched.
        </p>
        <button className="btn-ghost" onClick={clearCaches}>{cleared ? 'Cleared!' : 'Clear cache'}</button>
      </section>
    </div>
  );
}
