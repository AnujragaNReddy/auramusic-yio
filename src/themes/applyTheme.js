import { buildTheme } from './buildTheme.js';
import { FONTS } from './themes.js';

// Applies a theme to <html> (CSS variables + data-* attributes + its web
// fonts) and remembers the result, so index.html can paint the saved theme
// before React even loads.
//
// spreadTheme() wraps the switch in the "spreading" animation: with the View
// Transitions API the browser snapshots the old page, we apply the new theme,
// and the new page is revealed through a soft-edged circle that grows from the
// point that was clicked until it covers the whole window, in slow motion.
// Browsers without the API get a colour wave that washes across instead.

export const THEME_CACHE_KEY = 'aura.theme.cache.v1';
let appliedKeys = [];

function ensureFontLink(href) {
  let link = document.getElementById('aura-theme-font');
  if (!link) {
    link = document.createElement('link');
    link.id = 'aura-theme-font';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  return link;
}

export function applyThemeToDom(theme) {
  const { vars, attrs, fontHref, themeColor } = buildTheme(theme);
  const root = document.documentElement;
  // Drop variables only the previous theme set (e.g. neumorphic insets).
  const keys = Object.keys(vars);
  appliedKeys.filter((k) => !(k in vars)).forEach((k) => root.style.removeProperty(k));
  keys.forEach((k) => root.style.setProperty(k, vars[k]));
  appliedKeys = keys;
  Object.entries(attrs).forEach(([k, v]) => (root.dataset[k] = v));
  root.style.colorScheme = attrs.mode;
  ensureFontLink(fontHref);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = themeColor;
  try {
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({ id: theme.id, vars, attrs, fontHref, themeColor }));
  } catch {
    /* not cached: the theme still applies, it may just flash on next load */
  }
}

/** Waits (briefly) for a theme's fonts so the reveal doesn't reflow mid-way. */
async function preloadFonts(theme) {
  if (!document.fonts?.load) return;
  ensureFontLink(buildTheme(theme).fontHref);
  const fams = [...new Set([theme.font.display, theme.font.body])].map((k) => FONTS[k].family);
  const wait = Promise.all(fams.map((f) => document.fonts.load(`700 24px "${f}"`).catch(() => null)));
  await Promise.race([wait, new Promise((r) => setTimeout(r, 900))]);
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Runs `apply` (which must switch the DOM to the new theme synchronously)
 * inside the spreading reveal. origin = {x, y} in viewport px; duration in ms.
 */
export async function spreadTheme(theme, apply, { origin, duration = 2600 } = {}) {
  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  await preloadFonts(theme);

  if (prefersReducedMotion()) {
    apply();
    return;
  }

  root.style.setProperty('--vt-x', `${x}px`);
  root.style.setProperty('--vt-y', `${y}px`);
  root.style.setProperty('--vt-max', `${Math.ceil(maxR + 160)}px`);
  root.style.setProperty('--vt-dur', `${duration}ms`);

  if (document.startViewTransition) {
    root.classList.add('theme-spreading');
    const vt = document.startViewTransition(() => apply());
    vt.finished.finally(() => root.classList.remove('theme-spreading'));
    return;
  }

  // Fallback: a wave in the new background colour grows from the click,
  // the theme switches underneath it, then the wave fades away.
  const { vars } = buildTheme(theme);
  const wave = document.createElement('div');
  wave.className = 'theme-wave';
  wave.style.background = `radial-gradient(circle at ${x}px ${y}px, ${vars['--accent']} 0, ${vars['--bg']} 120px)`;
  document.body.appendChild(wave);
  const grow = wave.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${maxR + 160}px at ${x}px ${y}px)` }],
    { duration: duration * 0.75, easing: 'cubic-bezier(.55,.06,.3,1)', fill: 'forwards' }
  );
  await grow.finished.catch(() => null);
  apply();
  await wave.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration * 0.3, fill: 'forwards' }).finished.catch(() => null);
  wave.remove();
}
