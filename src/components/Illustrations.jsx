// Hand-drawn SVG illustrations for the dashboard: a listener character
// (styled by the current theme), a potted plant, a star mascot, a crown
// and music notes. Inline SVG, so they stay crisp and need no image files.

import { mix } from '../themes/color.js';
import { THEMES } from '../themes/themes.js';
import { useProfile } from '../store/ProfileContext.jsx';

/** The character's colours for a theme: its `art` block, filled in from the palette. */
export function artPalette(theme = THEMES[0], character) {
  const a = theme.art || {};
  const c = theme.c;
  const hair = a.hairColor || '#1f2c45';
  const hoodie = a.hoodie || c.sidebar[0];
  const band = a.band || mix(hoodie, '#000000', 0.15);
  return {
    variant: character || (a.hair === 'long' ? 'girl' : 'boy'),
    skin: '#f4c7a6', skinShade: '#e3a985', blush: '#f19a8e',
    hair, hairHi: mix(hair, '#ffffff', 0.18), brow: mix(hair, '#000000', 0.1),
    hoodie, hoodieShade: mix(hoodie, '#000000', 0.2), strings: mix(hoodie, '#ffffff', 0.7),
    band, cup: a.cup || mix(band, '#ffffff', 0.12), cupRing: a.cupRing || c.accent,
    pot: a.pot || [mix(c.surface, c.accent, 0.25), mix(c.surface, c.accent, 0.4)],
    crown: a.crown || ['#ffd54a', '#f2b51f'],
    ...(a.palette || {}),
  };
}

function Head({ c, variant }) {
  return (
    <g>
      {/* hair at the back (girl: long hair + bun) */}
      {variant === 'girl' && (
        <>
          <circle cx="100" cy="40" r="19" fill={c.hair} />
          <circle cx="94" cy="35" r="6" fill={c.hairHi} opacity="0.6" />
          <path d="M52 92 C44 132 50 160 64 172 L80 150 L76 100 Z" fill={c.hair} />
          <path d="M148 92 C156 132 150 160 136 172 L120 150 L124 100 Z" fill={c.hair} />
        </>
      )}
      {/* neck */}
      <path d="M86 140 h28 v18 q-14 8 -28 0 z" fill={c.skinShade} />
      {/* face */}
      <ellipse cx="100" cy="102" rx="43" ry="46" fill={c.skin} />
      {/* hair on top */}
      {variant === 'boy' ? (
        <path
          d="M56 98 C50 60 74 42 102 44 C130 44 154 60 146 100 C140 84 134 76 126 72 C122 80 112 84 100 82
             C110 78 112 72 110 68 C100 78 84 82 70 80 C64 86 60 92 56 98 Z"
          fill={c.hair}
        />
      ) : (
        <path
          d="M57 100 C52 62 76 50 100 50 C126 50 150 62 143 100 C138 86 132 78 124 74 C112 84 92 84 80 76
             C72 82 62 90 57 100 Z"
          fill={c.hair}
        />
      )}
      <path d="M84 56 C94 50 112 50 122 58" stroke={c.hairHi} strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
      {/* brows, closed eyes, blush, smile */}
      <path d="M74 92 q9 -5 18 0" stroke={c.brow} strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M108 92 q9 -5 18 0" stroke={c.brow} strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M75 106 q8 7 16 0" stroke="#2b2230" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path d="M109 106 q8 7 16 0" stroke="#2b2230" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      {variant === 'girl' && (
        <>
          <path d="M74 106 l-4 -3 M91 106 l3 -3" stroke="#2b2230" strokeWidth="2" strokeLinecap="round" />
          <path d="M108 106 l-3 -3 M125 106 l4 -3" stroke="#2b2230" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      <ellipse cx="72" cy="120" rx="8" ry="5" fill={c.blush} opacity="0.55" />
      <ellipse cx="128" cy="120" rx="8" ry="5" fill={c.blush} opacity="0.55" />
      <path d="M90 126 q10 9 20 0" stroke="#8a3d3a" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      {/* headphones */}
      <path d="M52 104 C48 56 74 34 100 34 C126 34 152 56 148 104" stroke={c.band} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M58 70 C66 50 82 42 100 41" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="40" y="88" width="24" height="40" rx="11" fill={c.cup} />
      <rect x="136" y="88" width="24" height="40" rx="11" fill={c.cup} />
      <rect x="44" y="93" width="9" height="30" rx="4.5" fill={c.cupRing} opacity="0.7" />
      <rect x="147" y="93" width="9" height="30" rx="4.5" fill={c.cupRing} opacity="0.7" />
    </g>
  );
}

function Hoodie({ c }) {
  return (
    <g>
      <path d="M26 200 C28 168 52 150 82 146 L100 158 L118 146 C148 150 172 168 174 200 Z" fill={c.hoodie} />
      <path d="M70 148 C74 162 86 170 100 170 C114 170 126 162 130 148 L118 146 L100 158 L82 146 Z" fill={c.hoodieShade} />
      <path d="M90 164 v24 M110 164 v24" stroke={c.strings} strokeWidth="3" strokeLinecap="round" />
      <circle cx="90" cy="190" r="2.5" fill={c.strings} />
      <circle cx="110" cy="190" r="2.5" fill={c.strings} />
    </g>
  );
}

/** Head-and-shoulders portrait, for the sidebar and profile. */
export function AvatarArt({ theme, character, className }) {
  const profile = useProfile();
  const c = artPalette(theme, character || profile.character);
  const { variant } = c;
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Your listener avatar">
      <Hoodie c={c} />
      <Head c={c} variant={variant} />
    </svg>
  );
}

/** The hero character: hands on the headphones, enjoying the music. */
export function ListenerArt({ theme, character, className }) {
  const profile = useProfile();
  const c = artPalette(theme, character || profile.character);
  const { variant } = c;
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <Hoodie c={c} />
      {/* raised arms */}
      <path d="M34 200 C30 170 30 140 40 122 L58 128 C54 146 56 170 62 200 Z" fill={c.hoodie} />
      <path d="M166 200 C170 170 170 140 160 122 L142 128 C146 146 144 170 138 200 Z" fill={c.hoodie} />
      <Head c={c} variant={variant} />
      {/* hands over the ear cups */}
      <ellipse cx="46" cy="120" rx="13" ry="16" fill={c.skin} />
      <ellipse cx="154" cy="120" rx="13" ry="16" fill={c.skin} />
      <path d="M40 112 q6 -4 12 0 M40 119 q6 -4 12 0" stroke={c.skinShade} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M148 112 q6 -4 12 0 M148 119 q6 -4 12 0" stroke={c.skinShade} strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function MusicNotes({ className, color = 'currentColor' }) {
  return (
    <svg viewBox="0 0 60 70" className={className} aria-hidden="true">
      <g fill={color}>
        <path d="M14 10 l22 -6 v24 a7 6 0 1 1 -4 -5 v-12 l-14 4 v18 a7 6 0 1 1 -4 -5 z" opacity="0.9" />
        <path d="M44 40 l10 -3 v16 a5 4.5 0 1 1 -3 -4 v-7 l-7 2 z" opacity="0.7" />
      </g>
    </svg>
  );
}

export function PlantArt({ theme, className }) {
  const { pot } = artPalette(theme);
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden="true">
      <g fill="#7fae6a">
        <path d="M60 86 C40 70 30 46 38 26 C52 40 60 60 60 86 Z" />
        <path d="M60 86 C76 66 92 56 108 58 C100 76 82 86 60 86 Z" fill="#8fbe78" />
        <path d="M60 86 C46 76 22 72 10 78 C22 92 44 94 60 86 Z" fill="#6f9e5c" />
        <path d="M60 86 C64 60 72 34 90 20 C94 44 82 70 60 86 Z" fill="#94c27e" />
        <path d="M60 86 C56 66 50 50 58 30 C66 48 66 66 60 86 Z" fill="#a4cf8c" />
      </g>
      <path d="M30 84 h60 l-7 48 q-2 6 -8 6 h-30 q-6 0 -8 -6 z" fill={pot[0]} />
      <path d="M26 80 h68 v10 h-68 z" rx="4" fill={pot[1]} />
    </svg>
  );
}

export function StarMascot({ className }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path
        d="M50 6 L62 34 L93 37 L69 57 L76 88 L50 72 L24 88 L31 57 L7 37 L38 34 Z"
        fill="#ffd54a" stroke="#f2b51f" strokeWidth="3" strokeLinejoin="round"
      />
      <circle cx="41" cy="50" r="3.5" fill="#3b2b1a" />
      <circle cx="59" cy="50" r="3.5" fill="#3b2b1a" />
      <path d="M44 59 q6 6 12 0" stroke="#3b2b1a" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="34" cy="58" rx="4" ry="2.5" fill="#f59e8b" opacity="0.7" />
      <ellipse cx="66" cy="58" rx="4" ry="2.5" fill="#f59e8b" opacity="0.7" />
    </svg>
  );
}

export function CrownArt({ theme, className }) {
  const [a, b] = artPalette(theme).crown;
  return (
    <svg viewBox="0 0 100 70" className={className} aria-hidden="true">
      <path d="M10 56 L6 18 L30 36 L50 8 L70 36 L94 18 L90 56 Z" fill={a} stroke={b} strokeWidth="3" strokeLinejoin="round" />
      <rect x="10" y="54" width="80" height="10" rx="4" fill={b} />
      <circle cx="6" cy="18" r="5" fill={a} stroke={b} strokeWidth="2" />
      <circle cx="50" cy="8" r="5" fill={a} stroke={b} strokeWidth="2" />
      <circle cx="94" cy="18" r="5" fill={a} stroke={b} strokeWidth="2" />
    </svg>
  );
}
