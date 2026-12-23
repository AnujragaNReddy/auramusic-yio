import { useEffect, useRef } from 'react';
import { useProfile } from '../store/ProfileContext.jsx';
import { subscribeBeat, getBeatState } from '../lib/beat.js';
import './ThemeBackdrop.css';

// The living background behind each theme. Particle themes (snow, petals,
// leaves, bubbles, confetti, stars, sparkles, steam, matrix rain) share one
// canvas; the rest are CSS layers (aurora, synthwave grid, vinyl, mandala).
// Everything speeds up and swells a little with the music's bass and beats.
// "Animated backgrounds" off in Settings, or reduced motion, keeps it still.

const PARTICLES = {
  snow: { count: 70, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, vy: 18 + Math.random() * 30, vx: 0, ph: Math.random() * 6 }) },
  petals: { count: 34, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 5 + Math.random() * 6, vy: 20 + Math.random() * 25, vx: 10 + Math.random() * 20, ph: Math.random() * 6, rot: Math.random() * 6 }) },
  leaves: { count: 22, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 7 + Math.random() * 7, vy: 22 + Math.random() * 20, vx: -8 + Math.random() * 16, ph: Math.random() * 6, rot: Math.random() * 6 }) },
  bubbles: { count: 36, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 3 + Math.random() * 12, vy: -(14 + Math.random() * 26), vx: 0, ph: Math.random() * 6 }) },
  confetti: { count: 46, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 4 + Math.random() * 4, vy: 30 + Math.random() * 40, vx: -10 + Math.random() * 20, ph: Math.random() * 6, rot: Math.random() * 6, c: Math.floor(Math.random() * 3) }) },
  stars: { count: 120, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 0.4 + Math.random() * 1.5, vy: 0, vx: 0, ph: Math.random() * 6, tw: 0.5 + Math.random() * 2 }) },
  sparkles: { count: 26, init: (p, w, h) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, r: 3 + Math.random() * 5, vy: -4 - Math.random() * 6, vx: 0, ph: Math.random() * 6, tw: 0.6 + Math.random() * 1.4 }) },
  steam: { count: 18, init: (p, w, h) => Object.assign(p, { x: w * (0.1 + Math.random() * 0.8), y: h + Math.random() * h, r: 30 + Math.random() * 50, vy: -(12 + Math.random() * 14), vx: 0, ph: Math.random() * 6 }) },
  matrix: { count: 0, init: () => {} },
};

const GLYPHS = 'アイウエオカキクケコサシスセソ0123456789ABCDEF<>/{}=+*';

function drawParticle(kind, g, p, colors, t, boost) {
  switch (kind) {
    case 'snow':
      g.globalAlpha = 0.75;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(p.x, p.y, p.r * (1 + boost * 0.5), 0, Math.PI * 2);
      g.fill();
      break;
    case 'petals':
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot + Math.sin(t + p.ph) * 0.6);
      g.globalAlpha = 0.75;
      g.fillStyle = '#f7a8c0';
      g.beginPath();
      g.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fbd0dc';
      g.beginPath();
      g.ellipse(-p.r * 0.2, -p.r * 0.1, p.r * 0.45, p.r * 0.22, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      break;
    case 'leaves':
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot + Math.sin(t * 0.8 + p.ph) * 0.9);
      g.globalAlpha = 0.55;
      g.fillStyle = p.ph > 3 ? '#7fae6a' : '#b88a3a';
      g.beginPath();
      g.moveTo(0, -p.r);
      g.quadraticCurveTo(p.r * 0.9, 0, 0, p.r);
      g.quadraticCurveTo(-p.r * 0.9, 0, 0, -p.r);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.15)';
      g.beginPath();
      g.moveTo(0, -p.r);
      g.lineTo(0, p.r);
      g.stroke();
      g.restore();
      break;
    case 'bubbles':
      g.globalAlpha = 0.5;
      g.strokeStyle = colors.a;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(p.x, p.y, p.r * (1 + boost * 0.35), 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 0.35;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.22, 0, Math.PI * 2);
      g.fill();
      break;
    case 'confetti':
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot + t * 2 + p.ph);
      g.globalAlpha = 0.8;
      g.fillStyle = [colors.a, colors.b, colors.c][p.c];
      g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2 + Math.abs(Math.sin(t * 3 + p.ph)) * p.r * 0.5);
      g.restore();
      break;
    case 'stars': {
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * p.tw + p.ph));
      g.globalAlpha = Math.min(1, tw + boost * 0.5);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(p.x, p.y, p.r * (1 + boost * 0.8), 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'sparkles': {
      const s = p.r * (0.4 + 0.6 * Math.abs(Math.sin(t * p.tw + p.ph))) * (1 + boost * 0.6);
      g.globalAlpha = 0.8;
      g.fillStyle = colors.a;
      g.beginPath();
      g.moveTo(p.x, p.y - s);
      g.quadraticCurveTo(p.x, p.y, p.x + s, p.y);
      g.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
      g.quadraticCurveTo(p.x, p.y, p.x - s, p.y);
      g.quadraticCurveTo(p.x, p.y, p.x, p.y - s);
      g.fill();
      break;
    }
    case 'steam': {
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      gr.addColorStop(0, 'rgba(255,255,255,0.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = 1;
      g.fillStyle = gr;
      g.beginPath();
      g.arc(p.x + Math.sin(t * 0.7 + p.ph) * 20, p.y, p.r, 0, Math.PI * 2);
      g.fill();
      break;
    }
    default:
  }
}

function ParticleCanvas({ kind, animate }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const spec = PARTICLES[kind];
    if (!canvas || !spec) return undefined;
    const g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const colors = {
      a: css.getPropertyValue('--decor-1').trim(),
      b: css.getPropertyValue('--decor-2').trim(),
      c: css.getPropertyValue('--decor-3').trim(),
    };
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    let parts = [];
    let columns = [];
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const area = Math.min(1.4, (w * h) / (1440 * 900));
      parts = Array.from({ length: Math.round(spec.count * area) }, () => spec.init({}, w, h));
      columns = Array.from({ length: Math.ceil(w / 18) }, () => ({ y: Math.random() * h, v: 60 + Math.random() * 120 }));
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let boost = 0;
    let shooting = null;
    const unsub = subscribeBeat((s) => {
      boost = Math.max(boost * 0.9, s.bassN * 0.6 + s.beat * 0.6);
    });

    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const speed = 1 + boost * 1.6;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (kind === 'matrix') {
        // Fade the previous frame for trails, then draw a glyph per column.
        g.fillStyle = 'rgba(5, 8, 5, 0.12)';
        g.fillRect(0, 0, w, h);
        g.font = '15px "JetBrains Mono", monospace';
        g.fillStyle = colors.a;
        columns.forEach((col, i) => {
          col.y += col.v * dt * speed;
          if (col.y > h + 40) col.y = -Math.random() * h * 0.5;
          g.globalAlpha = 0.55;
          g.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], i * 18, col.y);
        });
      } else {
        g.clearRect(0, 0, w, h);
        parts.forEach((p) => {
          p.y += p.vy * dt * speed;
          p.x += (p.vx + Math.sin(t + p.ph) * 12) * dt * speed;
          if (p.rot !== undefined) p.rot += dt * 0.6 * speed;
          if (p.vy > 0 && p.y > h + 20) Object.assign(p, spec.init({}, w, h), { y: -20 });
          if (p.vy < 0 && p.y < -p.r * 2) Object.assign(p, spec.init({}, w, h), { y: h + p.r });
          if (p.x > w + 30) p.x = -20;
          if (p.x < -30) p.x = w + 20;
          drawParticle(kind, g, p, colors, t, boost);
        });
        if (kind === 'stars') {
          // An occasional shooting star, more often when the music hits.
          if (!shooting && Math.random() < 0.002 + (getBeatState().isBeat ? 0.05 : 0)) {
            shooting = { x: Math.random() * w * 0.7, y: Math.random() * h * 0.4, life: 1 };
          }
          if (shooting) {
            shooting.x += 700 * dt;
            shooting.y += 260 * dt;
            shooting.life -= dt * 1.4;
            const gr = g.createLinearGradient(shooting.x - 120, shooting.y - 45, shooting.x, shooting.y);
            gr.addColorStop(0, 'rgba(255,255,255,0)');
            gr.addColorStop(1, `rgba(255,255,255,${Math.max(0, shooting.life)})`);
            g.globalAlpha = 1;
            g.strokeStyle = gr;
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(shooting.x - 120, shooting.y - 45);
            g.lineTo(shooting.x, shooting.y);
            g.stroke();
            if (shooting.life <= 0) shooting = null;
          }
        }
      }
      g.globalAlpha = 1;
      boost *= 0.96;
      if (animate && document.visibilityState === 'visible') raf = requestAnimationFrame(step);
    };
    if (animate) raf = requestAnimationFrame(step);
    else step(performance.now()); // one still frame

    const onVis = () => {
      if (animate && document.visibilityState === 'visible' && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      } else if (document.visibilityState !== 'visible') {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [kind, animate]);
  return <canvas ref={ref} className="tb-canvas" />;
}

/** Sets --bass/--beat on the CSS layers so they pulse with the music. */
function useLayerBeat(ref, on) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return undefined;
    return subscribeBeat((s) => {
      el.style.setProperty('--bass', s.bassN.toFixed(3));
      el.style.setProperty('--beat', s.beat.toFixed(3));
    });
  }, [ref, on]);
}

export default function ThemeBackdrop() {
  const { theme, motionFx, beatFx } = useProfile();
  const ref = useRef(null);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animate = motionFx !== false && !reduced;
  const { decor } = theme;
  useLayerBeat(ref, animate && beatFx !== false);

  return (
    <>
      <div ref={ref} className={`theme-backdrop decor-${decor} ${animate ? 'is-animated' : ''}`} aria-hidden="true">
        {PARTICLES[decor] && <ParticleCanvas key={`${decor}-${theme.id}`} kind={decor} animate={animate} />}
        {decor === 'aurora' && (
          <>
            <span className="tb-aurora a1" />
            <span className="tb-aurora a2" />
            <span className="tb-aurora a3" />
          </>
        )}
        {decor === 'synthgrid' && (
          <>
            <span className="tb-sun" />
            <span className="tb-grid" />
          </>
        )}
        {decor === 'vinyl' && <span className="tb-vinyl" />}
        {decor === 'mandala' && <span className="tb-mandala" />}
        {decor === 'stripes' && <span className="tb-groove" />}
      </div>
      {decor === 'scanlines' && (
        <>
          <div className="theme-overlay scanlines" aria-hidden="true" />
          <div className="theme-overlay crt" aria-hidden="true" />
        </>
      )}
    </>
  );
}
