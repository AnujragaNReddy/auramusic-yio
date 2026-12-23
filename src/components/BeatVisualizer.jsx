import { useEffect, useRef } from 'react';
import { subscribeBeat } from '../lib/beat.js';
import { useProfile } from '../store/ProfileContext.jsx';

/**
 * Feeds the live beat into CSS on one element: --beat (pulse 0..1),
 * --bass and --level. Only that element's subtree restyles each frame.
 */
export function useBeatVars(ref, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return undefined;
    const unsub = subscribeBeat((s) => {
      el.style.setProperty('--beat', s.beat.toFixed(3));
      el.style.setProperty('--bass', s.bassN.toFixed(3));
      el.style.setProperty('--level', s.levelN.toFixed(3));
    });
    return () => {
      unsub();
      ['--beat', '--bass', '--level'].forEach((k) => el.style.removeProperty(k));
    };
  }, [ref, enabled]);
}

/** n log-spaced bands from 40 Hz to 12 kHz, each 0..1. */
export function bands(s, n, out) {
  const lo = 40;
  const hi = 12000;
  for (let i = 0; i < n; i++) {
    const f0 = lo * (hi / lo) ** (i / n);
    const f1 = lo * (hi / lo) ** ((i + 1) / n);
    const a = Math.max(1, Math.floor(f0 / s.binHz));
    const b = Math.max(a, Math.min(s.freq.length - 1, Math.floor(f1 / s.binHz)));
    let sum = 0;
    for (let k = a; k <= b; k++) sum += s.freq[k];
    const v = (sum / ((b - a + 1) * 255)) * Math.min(4, s.gain || 1);
    // Lift the quieter highs a little so the whole width moves.
    out[i] = Math.min(1, v * (1 + (i / n) * 0.6));
  }
  return out;
}

function grad(g, x0, y0, x1, y1, c1, c2) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, c1);
  gr.addColorStop(1, c2);
  return gr;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

/** Point + outward normal at distance d along a rounded rect, clockwise from top centre. */
function perimeter(x0, y0, bw, bh, r) {
  const segs = [];
  const line = (ax, ay, bx, by, nx, ny) => segs.push({ len: Math.hypot(bx - ax, by - ay), at: (u) => [ax + (bx - ax) * u, ay + (by - ay) * u, nx, ny] });
  const arc = (cx, cy, a0) =>
    segs.push({ len: (Math.PI / 2) * r, at: (u) => { const a = a0 + (u * Math.PI) / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]; } });
  const cx = x0 + bw / 2;
  line(cx, y0, x0 + bw - r, y0, 0, -1);
  arc(x0 + bw - r, y0 + r, -Math.PI / 2);
  line(x0 + bw, y0 + r, x0 + bw, y0 + bh - r, 1, 0);
  arc(x0 + bw - r, y0 + bh - r, 0);
  line(x0 + bw - r, y0 + bh, x0 + r, y0 + bh, 0, 1);
  arc(x0 + r, y0 + bh - r, Math.PI / 2);
  line(x0, y0 + bh - r, x0, y0 + r, -1, 0);
  arc(x0 + r, y0 + r, Math.PI);
  line(x0 + r, y0, cx, y0, 0, -1);
  const total = segs.reduce((t, sg) => t + sg.len, 0);
  return {
    total,
    at(d) {
      let rest = ((d % total) + total) % total;
      for (const sg of segs) {
        if (rest <= sg.len) return sg.at(sg.len ? rest / sg.len : 0);
        rest -= sg.len;
      }
      return segs[0].at(0);
    },
  };
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

const DRAW = {
  /**
   * Bars standing out of a rounded rectangle (the cassette in the full
   * player), mirrored left/right: bass at the top centre, highs at the
   * bottom. Each detected beat sends a ripple outline outwards, and a glow
   * swells with the bass.
   */
  frame(g, w, h, s, v, c) {
    const n = v.length;
    const bw = w * 0.64;
    const bh = bw * 0.625;
    const x0 = (w - bw) / 2;
    const y0 = (h - bh) / 2;
    const r = bw * 0.05;
    const room = Math.min(x0, y0) - 6;
    const per = perimeter(x0, y0, bw, bh, r);

    const now = performance.now();
    const dt = c.last ? Math.min(0.05, (now - c.last) / 1000) : 1 / 60;
    c.last = now;
    c.ripples = c.ripples || [];
    if (s.isBeat) c.ripples.push({ t: 0, k: 0.6 + s.bassN * 0.6 });

    // Glow around the box, swelling with the bass.
    g.save();
    g.shadowColor = c.a;
    g.shadowBlur = 18 + s.bassN * 50 + s.beat * 30;
    g.strokeStyle = c.a;
    g.globalAlpha = 0.35 + s.beat * 0.5;
    g.lineWidth = 2 + s.beat * 3;
    roundRectPath(g, x0 - 3, y0 - 3, bw + 6, bh + 6, r + 3);
    g.stroke();
    g.restore();

    // Beat ripples.
    c.ripples = c.ripples.filter((rp) => rp.t < 0.9);
    c.ripples.forEach((rp) => {
      rp.t += dt;
      const e = rp.t / 0.9;
      const grow = 8 + e * room * 1.25;
      g.globalAlpha = (1 - e) * 0.75 * rp.k;
      g.strokeStyle = c.b;
      g.lineWidth = 4 * (1 - e) + 1;
      roundRectPath(g, x0 - grow, y0 - grow, bw + grow * 2, bh + grow * 2, r + grow);
      g.stroke();
    });
    g.globalAlpha = 1;

    // Spectrum bars around the outline.
    const count = Math.max(90, Math.round(per.total / 7));
    g.lineCap = 'round';
    g.lineWidth = Math.max(2, (per.total / count) * 0.55);
    g.strokeStyle = grad(g, 0, 0, w, h, c.a, c.b);
    g.beginPath();
    for (let k = 0; k < count; k++) {
      const t = k / count;
      const f = Math.min(t, 1 - t) * 2; // 0 at top centre → 1 at bottom centre
      const i = Math.min(n - 1, Math.floor(f * n));
      const [px, py, nx, ny] = per.at(t * per.total);
      const len = 3 + v[i] * room * (0.78 + s.beat * 0.22);
      const off = 8 + s.beat * 4;
      g.moveTo(px + nx * off, py + ny * off);
      g.lineTo(px + nx * (off + len), py + ny * (off + len));
    }
    g.stroke();
  },

  bars(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / n;
    const bw = Math.max(1.5, slot * 0.62);
    g.fillStyle = grad(g, 0, h, 0, 0, c.a, c.b);
    for (let i = 0; i < n; i++) {
      const bh = Math.max(2, v[i] * h * (0.9 + s.beat * 0.1));
      rr(g, i * slot + (slot - bw) / 2, h - bh, bw, bh, Math.min(bw / 2, 4));
      g.fill();
    }
  },
  mirror(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / n;
    const bw = Math.max(1.5, slot * 0.6);
    g.fillStyle = grad(g, 0, 0, w, 0, c.a, c.b);
    for (let i = 0; i < n; i++) {
      const bh = Math.max(2, v[i] * h * (0.85 + s.beat * 0.15));
      rr(g, i * slot + (slot - bw) / 2, (h - bh) / 2, bw, bh, bw / 2);
      g.fill();
    }
  },
  /** Bars mirrored around the middle: lows in the centre, highs at both ends. */
  center(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / (n * 2);
    const bw = Math.max(1.5, slot * 0.6);
    g.fillStyle = grad(g, 0, 0, w, 0, c.b, c.a);
    for (let k = 0; k < n * 2; k++) {
      const i = k < n ? n - 1 - k : k - n;
      const bh = Math.max(2, v[i] * h * (0.85 + s.beat * 0.15));
      rr(g, k * slot + (slot - bw) / 2, (h - bh) / 2, bw, bh, bw / 2);
      g.fill();
    }
  },
  blocks(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / n;
    const cell = Math.max(3, Math.min(slot - 2, 8));
    const rows = Math.max(3, Math.floor(h / (cell + 2)));
    for (let i = 0; i < n; i++) {
      const lit = Math.max(1, Math.round(v[i] * rows));
      for (let r = 0; r < lit; r++) {
        g.fillStyle = r > rows * 0.75 ? c.b : c.a;
        g.fillRect(Math.round(i * slot + (slot - cell) / 2), Math.round(h - (r + 1) * (cell + 2)), cell, cell);
      }
    }
  },
  dots(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / n;
    for (let i = 0; i < n; i++) {
      const r = Math.max(1.5, Math.min(slot * 0.45, 2 + v[i] * slot * 0.5));
      const y = h - r - v[i] * (h - r * 2);
      g.fillStyle = i % 2 ? c.b : c.a;
      g.beginPath();
      g.arc(i * slot + slot / 2, y, r, 0, Math.PI * 2);
      g.fill();
    }
  },
  wave(g, w, h, s, v, c) {
    const wave = s.wave;
    const step = Math.max(1, Math.floor(wave.length / Math.max(64, w / 2)));
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.strokeStyle = grad(g, 0, 0, w, 0, c.a, c.b);
    g.shadowColor = c.a;
    g.shadowBlur = 8 + s.beat * 12;
    g.beginPath();
    for (let i = 0, x = 0; i < wave.length; i += step, x += (w * step) / wave.length) {
      const y = h / 2 + ((wave[i] - 128) / 128) * (h / 2) * 0.95;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.shadowBlur = 0;
  },
  line(g, w, h, s, v, c) {
    const n = v.length;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * w;
      const y = h - Math.max(1, v[i] * h * 0.95);
      if (i === 0) g.lineTo(x, y);
      else {
        const px = ((i - 1) / (n - 1)) * w;
        const py = h - Math.max(1, v[i - 1] * h * 0.95);
        g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      }
    }
    g.lineTo(w, h);
    g.closePath();
    g.globalAlpha = 0.18;
    g.fillStyle = c.a;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 1.5;
    g.strokeStyle = c.a;
    g.stroke();
  },
  sketch(g, w, h, s, v, c) {
    const n = v.length;
    const slot = w / n;
    const bw = slot * 0.6;
    g.lineWidth = 1.6;
    g.strokeStyle = c.a;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(3, v[i] * h * 0.95);
      const x = i * slot + (slot - bw) / 2;
      const j = () => (Math.random() - 0.5) * 1.6;
      g.beginPath();
      g.moveTo(x + j(), h);
      g.lineTo(x + j(), h - bh + j());
      g.lineTo(x + bw + j(), h - bh + j());
      g.lineTo(x + bw + j(), h);
      g.stroke();
      if (bh > 10) {
        g.beginPath();
        g.moveTo(x + 2, h - bh * 0.3);
        g.lineTo(x + bw - 2, h - bh * 0.6);
        g.stroke();
      }
    }
  },
  /** Bars radiating out of a circle (meant to sit around album art). */
  radial(g, w, h, s, v, c) {
    const n = v.length;
    const cx = w / 2;
    const cy = h / 2;
    const r0 = Math.min(w, h) * 0.36;
    const room = Math.min(w, h) / 2 - r0 - 2;
    g.lineCap = 'round';
    g.lineWidth = Math.max(2, ((Math.PI * 2 * r0) / (n * 2)) * 0.55);
    g.strokeStyle = grad(g, 0, 0, w, h, c.a, c.b);
    for (let k = 0; k < n * 2; k++) {
      // Mirror the spectrum so both halves of the ring match.
      const i = k < n ? k : n * 2 - 1 - k;
      const ang = (k / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const len = 3 + v[i] * room * (0.85 + s.beat * 0.15);
      const r1 = r0 + s.beat * 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      g.lineTo(cx + Math.cos(ang) * (r1 + len), cy + Math.sin(ang) * (r1 + len));
      g.stroke();
    }
  },
};

/**
 * Canvas visualizer drawn from the live beat analyser, in the style the
 * current theme asks for (or `variant`). Draws nothing heavy while paused.
 */
export default function BeatVisualizer({ variant, bars = 48, className, ariaHidden = true }) {
  const canvasRef = useRef(null);
  const { theme, beatFx } = useProfile();
  const kind = variant || theme.viz;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || beatFx === false) return undefined;
    const g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const colors = {
      a: css.getPropertyValue('--viz-1').trim() || '#2c7a85',
      b: css.getPropertyValue('--viz-2').trim() || '#5c7c99',
    };
    const v = new Float32Array(bars);
    let size = { w: 0, h: 0 };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const draw = DRAW[kind] || DRAW.bars;
    const unsub = subscribeBeat((s) => {
      if (!size.w) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, size.w, size.h);
      bands(s, bars, v);
      draw(g, size.w, size.h, s, v, colors);
    });
    return () => {
      unsub();
      ro.disconnect();
    };
  }, [kind, bars, theme.id, beatFx]);

  if (beatFx === false) return null;
  return <canvas ref={canvasRef} className={className} aria-hidden={ariaHidden} data-viz={kind} />;
}
