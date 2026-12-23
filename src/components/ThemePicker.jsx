import { useEffect, useMemo } from 'react';
import { Check } from 'lucide-react';
import { THEMES, FONTS } from '../themes/themes.js';
import { buildTheme } from '../themes/buildTheme.js';
import { useProfile } from '../store/ProfileContext.jsx';
import { AvatarArt } from './Illustrations.jsx';
import './ThemePicker.css';

const DECOR_LABEL = {
  none: 'Clean', aurora: 'Aurora', synthgrid: 'Synth grid', scanlines: 'CRT scanlines', matrix: 'Code rain',
  vinyl: 'Spinning vinyl', ruled: 'Ruled paper', halftone: 'Halftone', bubbles: 'Bubbles', leaves: 'Falling leaves',
  stripes: 'Groovy stripes', petals: 'Petals', stars: 'Starfield', confetti: 'Confetti', mandala: 'Mandala',
  steam: 'Steam', snow: 'Snowfall', sparkles: 'Sparkles',
};

/** One small stylesheet with every theme's display face, subset to the names. */
function usePreviewFonts() {
  useEffect(() => {
    if (document.getElementById('aura-theme-previews')) return;
    const fams = [...new Set(THEMES.map((t) => t.font.display))].map((k) => `family=${FONTS[k].css.split(':')[0]}`);
    const text = encodeURIComponent([...new Set(THEMES.map((t) => t.name).join('') + 'Aa')].join(''));
    const link = document.createElement('link');
    link.id = 'aura-theme-previews';
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${fams.join('&')}&text=${text}&display=swap`;
    document.head.appendChild(link);
  }, []);
}

/**
 * The grid of 20 themes. Each card is drawn with that theme's own variables,
 * so it previews the real thing: colours, fonts, corners, card style.
 * Picking one spreads it over the page from where you clicked.
 */
export default function ThemePicker({ compact = false }) {
  const { theme: current, setTheme } = useProfile();
  usePreviewFonts();
  const built = useMemo(() => THEMES.map((t) => ({ t, vars: buildTheme(t).vars })), []);

  function pick(e, id) {
    const r = e.currentTarget.getBoundingClientRect();
    // Keyboard activation has no pointer position: spread from the card.
    const origin = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (id !== current.id) setTheme(id, origin);
  }

  return (
    <div className={`theme-picker ${compact ? 'is-compact' : ''}`} role="radiogroup" aria-label="Theme">
      {built.map(({ t, vars }) => {
        const selected = t.id === current.id;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`tp-item ${selected ? 'selected' : ''}`}
            onClick={(e) => pick(e, t.id)}
            title={`${t.name}: ${t.vibe}`}
          >
            <span className="tp-swatch" style={vars} data-surface={t.surface} data-shape={t.shape}>
              <span className="tp-preview">
                <span className="tp-side">
                  <span className="tp-avatar"><AvatarArt theme={t} /></span>
                  <i />
                  <i className="on" />
                  <i />
                </span>
                <span className="tp-main">
                  <span className="tp-hero">
                    <b>Aa</b>
                    <em />
                  </span>
                  <span className="tp-cards">
                    <span className="tp-card" />
                    <span className="tp-card" />
                  </span>
                  <span className="tp-eq" data-viz={t.viz}>
                    {[0.5, 0.9, 0.65, 1, 0.4, 0.75, 0.55].map((h, i) => (
                      <i key={i} style={{ '--h': h, '--d': `${i * 0.11}s` }} />
                    ))}
                  </span>
                </span>
              </span>
              <span className="tp-meta">
                <strong>{t.name}</strong>
                {!compact && <small>{t.vibe}</small>}
                {!compact && <span className="tp-tag">{DECOR_LABEL[t.decor] || t.decor} · {t.mode}</span>}
              </span>
            </span>
            {selected && (
              <span className="tp-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
            )}
          </button>
        );
      })}
    </div>
  );
}
