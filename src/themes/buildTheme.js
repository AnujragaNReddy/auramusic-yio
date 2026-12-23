import { FONTS } from './themes.js';
import { contrast, ensureContrast, mix, rgba } from './color.js';

// Turns a compact theme (themes.js) into the full set of CSS variables the
// app's stylesheets use, plus the data-* attributes that switch structural
// styles (surface, shape, layout, decor) in styles/themes.css.

const SHAPES = {
  round: { rs: 1.15, pill: '999px', round: '50%' },
  soft: { rs: 0.85, pill: '999px', round: '50%' },
  sharp: { rs: 0.3, pill: '6px', round: '50%' },
  square: { rs: 0, pill: '0px', round: '0px' },
};

function fontStack(key, fallback) {
  const f = FONTS[key];
  return `'${f.family}', ${fallback}`;
}

/** One Google Fonts stylesheet URL with both of a theme's families. */
export function fontHref(theme) {
  const keys = [...new Set([theme.font.display, theme.font.body])];
  const fam = keys.map((k) => `family=${FONTS[k].css}`).join('&');
  return `https://fonts.googleapis.com/css2?${fam}&display=swap`;
}

function surfaceVars(s, c, dark) {
  const tint = c.text;
  const ink = c.text;
  const elevated = dark ? mix(c.surface, '#ffffff', 0.06) : mix(c.surface, '#ffffff', 0.5);
  const border = mix(c.surface, c.text, dark ? 0.16 : 0.13);
  const common = { '--border-w': '1px', '--blur': '0px', '--ink': ink };
  switch (s) {
    case 'glass':
      return dark
        ? { ...common, '--blur': '16px', '--glass': rgba(c.surface, 0.62), '--glass-strong': rgba(elevated, 0.9), '--glass-border': 'rgba(255,255,255,0.09)',
            '--shadow-card': '0 14px 34px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.06)',
            '--shadow-pop': '0 6px 16px rgba(0,0,0,0.4)',
            '--shadow-panel': '0 18px 40px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)' }
        : { ...common, '--blur': '14px', '--glass': rgba(c.surface, 0.58), '--glass-strong': rgba(c.surface, 0.85), '--glass-border': 'rgba(255,255,255,0.6)',
            '--shadow-card': `0 12px 30px ${rgba(tint, 0.16)}, inset 0 1px 0 rgba(255,255,255,0.7), inset 0 -2px 6px ${rgba(tint, 0.06)}`,
            '--shadow-pop': `0 6px 14px ${rgba(tint, 0.22)}, inset 0 1px 0 rgba(255,255,255,0.45)`,
            '--shadow-panel': `0 18px 40px ${rgba(tint, 0.25)}, inset 0 1px 0 rgba(255,255,255,0.18)` };
    case 'flat':
      return { ...common, '--glass': c.surface, '--glass-strong': elevated, '--glass-border': border,
        '--shadow-card': dark ? '0 8px 20px rgba(0,0,0,0.25)' : `0 1px 2px ${rgba(tint, 0.06)}, 0 8px 20px ${rgba(tint, 0.07)}`,
        '--shadow-pop': `0 3px 8px ${rgba(dark ? '#000000' : tint, 0.18)}`,
        '--shadow-panel': dark ? '0 10px 30px rgba(0,0,0,0.35)' : `0 10px 30px ${rgba(tint, 0.12)}` };
    case 'outline':
      return { ...common, '--border-w': '1.5px', '--glass': c.surface, '--glass-strong': c.surface,
        '--glass-border': mix(c.surface, c.text, dark ? 0.45 : 0.85),
        '--shadow-card': 'none', '--shadow-pop': 'none', '--shadow-panel': 'none' };
    case 'sketch':
      return { ...common, '--border-w': '2px', '--glass': c.surface, '--glass-strong': c.surface, '--glass-border': c.text,
        '--shadow-card': `2px 3px 0 ${rgba(tint, 0.18)}`, '--shadow-pop': `1px 2px 0 ${rgba(tint, 0.25)}`, '--shadow-panel': 'none' };
    case 'brutal':
      return { ...common, '--border-w': '2.5px', '--glass': c.surface, '--glass-strong': c.surface, '--glass-border': ink,
        '--shadow-card': `6px 6px 0 ${ink}`, '--shadow-pop': `3px 3px 0 ${ink}`, '--shadow-panel': `6px 6px 0 ${ink}` };
    case 'pop':
      return { ...common, '--border-w': '2.5px', '--glass': c.surface, '--glass-strong': c.surface, '--glass-border': ink,
        '--shadow-card': `6px 6px 0 ${c.accent2 || c.accent}`, '--shadow-pop': `3px 3px 0 ${ink}`, '--shadow-panel': `6px 6px 0 ${c.accent}` };
    case 'pixel':
      return { ...common, '--border-w': '3px', '--glass': c.surface, '--glass-strong': elevated, '--glass-border': mix(c.surface, '#000000', 0.55),
        '--shadow-card': '6px 6px 0 rgba(0,0,0,0.6)', '--shadow-pop': '4px 4px 0 rgba(0,0,0,0.65)', '--shadow-panel': '6px 0 0 rgba(0,0,0,0.5)' };
    case 'neu': {
      const lo = mix(c.bg, '#000000', 0.16);
      const hi = mix(c.bg, '#ffffff', 0.75);
      return { ...common, '--glass': c.bg, '--glass-strong': c.bg, '--glass-border': 'rgba(255,255,255,0.35)',
        '--shadow-card': `9px 9px 20px ${lo}, -9px -9px 20px ${hi}`,
        '--shadow-pop': `5px 5px 10px ${lo}, -5px -5px 10px ${hi}`,
        '--shadow-panel': `10px 10px 24px ${lo}, -10px -10px 24px ${hi}`,
        '--shadow-inset': `inset 5px 5px 10px ${lo}, inset -5px -5px 10px ${hi}` };
    }
    case 'neon':
      return { ...common, '--blur': '8px', '--glass': rgba(c.surface, 0.78), '--glass-strong': rgba(elevated, 0.92), '--glass-border': rgba(c.accent, 0.55),
        '--shadow-card': `0 0 0 1px ${rgba(c.accent, 0.12)}, 0 0 26px ${rgba(c.accent, 0.2)}, inset 0 0 22px ${rgba(c.accent, 0.06)}`,
        '--shadow-pop': `0 0 16px ${rgba(c.accent, 0.6)}`,
        '--shadow-panel': `0 0 30px ${rgba(c.accent, 0.22)}` };
    case 'paper':
      return { ...common, '--glass': c.surface, '--glass-strong': elevated, '--glass-border': border,
        '--shadow-card': dark ? '0 1px 0 rgba(255,255,255,0.04) inset, 0 14px 30px rgba(0,0,0,0.4)' : `0 1px 0 ${rgba(tint, 0.08)}, 0 12px 26px ${rgba(tint, 0.1)}`,
        '--shadow-pop': `0 4px 10px ${rgba(dark ? '#000000' : tint, 0.22)}`,
        '--shadow-panel': dark ? '0 14px 34px rgba(0,0,0,0.45)' : `0 12px 30px ${rgba(tint, 0.16)}` };
    case 'ornate':
      return { ...common, '--glass': rgba(c.surface, 0.88), '--glass-strong': elevated, '--glass-border': rgba(c.accent, 0.55),
        '--shadow-card': `0 0 0 4px ${rgba(c.surface, 0.9)}, 0 0 0 5px ${rgba(c.accent, 0.35)}, 0 16px 34px rgba(0,0,0,0.4)`,
        '--shadow-pop': `0 0 14px ${rgba(c.accent, 0.45)}`,
        '--shadow-panel': `0 0 0 1px ${rgba(c.accent, 0.4)}, 0 18px 40px rgba(0,0,0,0.45)` };
    default:
      return surfaceVars('flat', c, dark);
  }
}

function backgroundImage(theme) {
  const { c, mode } = theme;
  const dark = mode === 'dark';
  const glow = dark ? rgba(c.accent, 0.1) : 'rgba(255,255,255,0.6)';
  const base = `radial-gradient(1100px 600px at 85% -10%, ${glow}, transparent 60%), linear-gradient(165deg, ${c.bg} 0%, ${c.bg2} 100%)`;
  const flat = `linear-gradient(${c.bg}, ${c.bg})`;
  // Only images here: the value is used as background-image.
  switch (theme.decor) {
    case 'ruled':
      return `linear-gradient(90deg, transparent 78px, ${rgba('#e05a5a', 0.35)} 78px 80px, transparent 80px), repeating-linear-gradient(180deg, transparent 0 31px, ${rgba('#5a8fd6', 0.22)} 31px 32px), ${flat}`;
    case 'halftone': {
      const dot = encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><circle cx='8' cy='8' r='1.5' fill='${rgba(c.text, 0.14)}'/></svg>`);
      return `url("data:image/svg+xml,${dot}"), ${flat}`;
    }
    case 'stripes':
      return `radial-gradient(circle at 100% 100%, transparent 0 140px, #d9541e 140px 175px, #e0a030 175px 210px, #5f8f5a 210px 245px, #8b5aa0 245px 280px, transparent 280px), ${base}`;
    case 'scanlines':
    case 'matrix':
      return `radial-gradient(900px 500px at 80% -10%, ${rgba(c.accent, 0.12)}, transparent 60%), ${flat}`;
    default:
      return base;
  }
}

export function buildTheme(theme) {
  const { c } = theme;
  const dark = theme.mode === 'dark';
  const shape = SHAPES[theme.shape] || SHAPES.round;
  const display = FONTS[theme.font.display];
  const sidebarLight = contrast(c.sidebarText, '#ffffff') < contrast(c.sidebarText, '#000000');

  const dim = ensureContrast(c.dim, c.surface, 4.6, c.text);
  const faint = ensureContrast(mix(c.dim, c.surface, 0.25), c.surface, 4.5, c.text);
  const elevated = dark ? mix(c.surface, '#ffffff', 0.06) : mix(c.surface, '#ffffff', 0.5);

  const statBg = (hex) =>
    dark
      ? `linear-gradient(160deg, ${mix(c.surface, hex, 0.26)}, ${mix(c.surface, hex, 0.12)})`
      : `linear-gradient(160deg, ${mix(c.surface, hex, 0.1)}, ${mix(c.surface, hex, 0.24)})`;

  const vars = {
    '--font': fontStack(theme.font.body, 'system-ui, sans-serif'),
    '--font-display': fontStack(theme.font.display, 'system-ui, sans-serif'),
    '--display-adjust': display.adjust ? String(display.adjust) : 'none',
    '--display-case': theme.caps ? 'uppercase' : 'none',
    '--rs': String(shape.rs),
    '--radius-pill': shape.pill,
    '--radius-round': shape.round,

    '--bg': c.bg,
    '--bg-image': backgroundImage(theme),
    '--surface': c.surface,
    '--surface-elevated': elevated,
    '--border': mix(c.surface, c.text, dark ? 0.16 : 0.13),
    '--text': c.text,
    '--text-dim': dim,
    '--text-faint': faint,
    '--accent': c.accent,
    '--accent-strong': dark ? mix(c.accent, '#ffffff', 0.15) : mix(c.accent, '#000000', 0.2),
    '--on-accent': c.onAccent,
    '--panel-bg': theme.surface === 'neu' ? c.bg : rgba(c.surface, 0.9),
    ...surfaceVars(theme.surface, c, dark),

    '--sidebar-bg': `linear-gradient(180deg, ${c.sidebar[0]} 0%, ${c.sidebar[1] || c.sidebar[0]} 100%)`,
    '--sidebar-text': c.sidebarText,
    '--sidebar-text-dim': ensureContrast(mix(c.sidebarText, c.sidebar[0], 0.22), c.sidebar[0], 4.5, c.sidebarText),
    '--sidebar-active-bg': theme.surface === 'neu' ? c.bg : c.sidebarText,
    '--sidebar-active-text': theme.surface === 'neu' ? c.accent : c.sidebar[0],
    '--sidebar-hover': sidebarLight ? rgba(c.sidebarText, 0.08) : 'rgba(255,255,255,0.1)',

    '--hero-bg': `linear-gradient(135deg, ${c.hero[0]} 0%, ${c.hero[1] || c.hero[0]} 100%)`,
    '--hero-text': c.heroText,
    '--hero-text-dim': ensureContrast(mix(c.heroText, c.hero[0], 0.2), c.hero[1] || c.hero[0], 4.5, c.heroText),
    '--hero-shelf': mix(c.hero[1] || c.hero[0], '#000000', 0.2),
    '--hero-btn-bg': c.accent,
    '--hero-btn-text': c.onAccent,
    '--notes-color': c.accent,

    '--stat-text': c.text,
    '--stat-sub': dim,
    '--chart-bar': c.accent,
    '--chart-bar-dim': mix(c.surface, c.accent, 0.4),
    '--chart-grid': rgba(c.text, 0.12),

    '--promo-bg': `linear-gradient(180deg, ${c.promo[0]} 0%, ${c.promo[1]} 100%)`,
    '--promo-text': c.promoText,
    '--promo-btn-bg': c.accent,
    '--promo-btn-text': c.onAccent,
    '--discover-bg': `linear-gradient(90deg, ${c.hero[0]} 0%, ${c.hero[1] || c.hero[0]} 100%)`,
    '--discover-text': c.heroText,

    '--viz-1': c.accent,
    '--viz-2': c.stats[1],
    '--decor-1': c.accent,
    '--decor-2': c.stats[1],
    '--decor-3': c.stats[2],
  };
  c.stats.forEach((hex, i) => {
    vars[`--stat-${i + 1}-bg`] = statBg(hex);
    vars[`--stat-${i + 1}-icon`] = hex;
    vars[`--stat-${i + 1}-icon-fg`] = contrast('#ffffff', hex) >= 3 ? '#ffffff' : mix(hex, '#000000', 0.75);
  });

  // Hand-tuned values for a theme win over the derived ones.
  Object.assign(vars, theme.vars || {});

  return {
    vars,
    attrs: {
      theme: theme.id,
      mode: theme.mode,
      surface: theme.surface,
      shape: theme.shape,
      layout: theme.layout,
      decor: theme.decor,
    },
    fontHref: fontHref(theme),
    themeColor: c.sidebar[0],
  };
}
