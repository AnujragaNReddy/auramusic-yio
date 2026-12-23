import { useEffect, useRef } from 'react';
import { getBeatState } from '../../lib/beat.js';
import { bands } from '../BeatVisualizer.jsx';

// A stick figure dancing on a lit disco floor. Each beat moves it to the next
// pose of the current move; every 8 beats it switches to another move. The
// tween between poses takes one beat length (from the analyser's BPM), so the
// figure lands each pose on the beat. When the analyser can't run (iOS, or
// beat effects off) it dances to a steady 112 bpm clock instead.

// A pose: torso lean, head tilt, then [shoulder, elbow] per arm and
// [hip, knee] per leg, all in degrees (0 = hanging straight down, positive =
// towards the figure's right), plus `y`, the hip drop in body units.
const P = (lean, head, la, le, ra, re, ll, lk, rl, rk, y = 0) => ({ lean, head, la, le, ra, re, ll, lk, rl, rk, y });

const MOVES = [
  // Arms pumping up, bouncing.
  [P(0, -6, 165, -20, -150, 40, 16, 0, -16, 0, 0.14), P(0, 6, 150, -40, -165, 20, 16, 0, -16, 0, -0.02)],
  // Two-step with clapping arms.
  [P(-6, -8, 70, -80, -40, -20, 12, 0, -24, 34, 0.08), P(6, 8, 40, 20, -70, 80, 24, -34, -12, 0, 0.08)],
  // Disco point: one arm up, one on the hip.
  [P(-10, -12, 150, 0, -50, -100, 8, 0, -30, 34, 0.05), P(-2, 6, 60, -100, -50, -100, 20, -24, -12, 0, 0.12),
   P(10, 12, 50, 100, -150, 0, 30, -34, -8, 0, 0.05), P(2, -6, 50, 100, -60, 100, 12, 0, -20, 24, 0.12)],
  // Wave the arms side to side.
  [P(-12, -14, 110, 40, -70, 40, 6, 0, -26, 14, 0.04), P(12, 14, 70, -40, -110, -40, 26, -14, -6, 0, 0.04)],
  // Squat and jump.
  [P(0, 0, 70, -60, -70, 60, 34, -66, -34, 66, 0.36), P(0, -6, 170, 0, -170, 0, 6, -10, -6, 10, -0.22)],
  // Running man.
  [P(8, 4, -40, 80, 60, -90, 44, -76, -20, 10, 0.12), P(-8, -4, 60, 90, -40, -80, 20, -10, -44, 76, 0.12)],
];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function mixPose(a, b, t) {
  const out = {};
  for (const k in a) out[k] = lerp(a[k], b[k], t);
  return out;
}

export default function DancerView({ isPlaying }) {
  const canvasRef = useRef(null);
  const live = useRef({ isPlaying });
  live.current.isPlaying = isPlaying;

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const colA = css.getPropertyValue('--viz-1').trim() || '#2c7a85';
    const colB = css.getPropertyValue('--viz-2').trim() || '#5c7c99';
    const ink = css.getPropertyValue('--text').trim() || '#fff';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0;
    let H = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width;
      H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const spec = new Float32Array(16);
    let beatCount = 0;
    let move = 0;
    let lastBeatAt = performance.now();
    let prevBeat = 0;
    let from = MOVES[0][0];
    let to = MOVES[0][0];
    let pose = MOVES[0][0];
    let flash = 0;
    let raf = 0;
    let last = performance.now();

    const onBeat = (now) => {
      beatCount++;
      if (beatCount % 8 === 0) move = (move + 1 + Math.floor(Math.random() * (MOVES.length - 1))) % MOVES.length;
      const seq = MOVES[move];
      from = pose;
      to = seq[beatCount % seq.length];
      lastBeatAt = now;
      flash = 1;
      canvas.dataset.beats = String(beatCount);
      canvas.dataset.move = String(move);
    };

    const limb = (x, y, a1, a2, l1, l2) => {
      const r1 = (a1 * Math.PI) / 180;
      const x1 = x + Math.sin(r1) * l1;
      const y1 = y + Math.cos(r1) * l1;
      const r2 = ((a1 + a2) * Math.PI) / 180;
      const x2 = x1 + Math.sin(r2) * l2;
      const y2 = y1 + Math.cos(r2) * l2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      return [x2, y2];
    };

    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = getBeatState();
      const playing = live.current.isPlaying;
      const analysed = s.active && playing;

      if (analysed) {
        if (s.beat > prevBeat + 0.4) onBeat(now);
        // A long silence: keep dancing on the estimated tempo.
        else if (s.bpm && now - lastBeatAt > (60000 / s.bpm) * 1.9) onBeat(now);
      } else if (playing && now - lastBeatAt > 60000 / 112) onBeat(now);
      prevBeat = s.beat;

      const beatLen = Math.max(260, Math.min(900, s.bpm ? 60000 / s.bpm : 535));
      const t = playing ? Math.min(1, (now - lastBeatAt) / (beatLen * 0.7)) : 1;
      pose = mixPose(from, playing ? to : MOVES[0][0], ease(t));
      flash *= Math.exp(-dt / 0.2);
      const beat = analysed ? s.beat : flash * 0.6;
      if (analysed) bands(s, spec.length, spec);
      else for (let i = 0; i < spec.length; i++) spec[i] = playing ? 0.3 + 0.5 * Math.abs(Math.sin(now / 300 + i)) * flash : 0;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);

      // ── disco floor: tiles in perspective, each column lit by one band ──
      const horizon = H * 0.56;
      const rows = 5;
      const cols = spec.length;
      for (let r = 0; r < rows; r++) {
        const y0 = horizon + ((H - horizon) * (r / rows) ** 1.4);
        const y1 = horizon + ((H - horizon) * ((r + 1) / rows) ** 1.4);
        const spread0 = 0.3 + 0.7 * (r / rows);
        const spread1 = 0.3 + 0.7 * ((r + 1) / rows);
        for (let c = 0; c < cols; c++) {
          const u0 = c / cols - 0.5;
          const u1 = (c + 1) / cols - 0.5;
          const lit = spec[(c + r * 3) % cols];
          const on = lit > 0.35 + r * 0.06;
          g.beginPath();
          g.moveTo(W / 2 + u0 * W * spread0 + 1, y0 + 1);
          g.lineTo(W / 2 + u1 * W * spread0 - 1, y0 + 1);
          g.lineTo(W / 2 + u1 * W * spread1 - 1, y1 - 1);
          g.lineTo(W / 2 + u0 * W * spread1 + 1, y1 - 1);
          g.closePath();
          g.fillStyle = (c + r) % 2 ? colA : colB;
          g.globalAlpha = on ? 0.35 + lit * 0.55 : 0.07;
          g.fill();
        }
      }
      g.globalAlpha = 1;

      // ── spotlight cone that flares on beats ──
      const cx = W / 2;
      const spot = g.createRadialGradient(cx, horizon + H * 0.16, 4, cx, horizon + H * 0.16, H * 0.5);
      spot.addColorStop(0, colA);
      spot.addColorStop(1, 'transparent');
      g.globalAlpha = 0.18 + beat * 0.4;
      g.fillStyle = spot;
      g.beginPath();
      g.moveTo(cx - W * 0.05, 0);
      g.lineTo(cx + W * 0.05, 0);
      g.lineTo(cx + W * 0.26, horizon + H * 0.24);
      g.lineTo(cx - W * 0.26, horizon + H * 0.24);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;

      // ── the dancer ──
      const u = H * 0.13; // body unit
      const bounce = (s.bassN || 0) * 0.08 * (analysed ? 1 : 0);
      const hipX = cx + pose.lean * 0.4;
      const hipY = horizon + H * 0.2 - u * 2.15 + (pose.y + bounce) * u;
      const lean = (pose.lean * Math.PI) / 180;
      const neckX = hipX + Math.sin(lean) * u * 1.6;
      const neckY = hipY - Math.cos(lean) * u * 1.6;

      // Floor shadow.
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.ellipse(cx, horizon + H * 0.2 + 2, u * (0.9 - pose.y * 0.5), u * 0.16, 0, 0, Math.PI * 2);
      g.fill();

      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = ink;
      g.lineWidth = Math.max(4, u * 0.17);
      g.shadowColor = colA;
      g.shadowBlur = 10 + beat * 26;

      limb(hipX, hipY, -pose.ll, -pose.lk, u * 1.05, u * 1.05);
      limb(hipX, hipY, -pose.rl, -pose.rk, u * 1.05, u * 1.05);
      g.beginPath();
      g.moveTo(hipX, hipY);
      g.lineTo(neckX, neckY);
      g.stroke();
      const shX = hipX + Math.sin(lean) * u * 1.35;
      const shY = hipY - Math.cos(lean) * u * 1.35;
      limb(shX, shY, pose.lean - pose.la, -pose.le, u * 0.8, u * 0.75);
      limb(shX, shY, pose.lean - pose.ra, -pose.re, u * 0.8, u * 0.75);

      // Head.
      const ht = ((pose.lean + pose.head) * Math.PI) / 180;
      const hx = neckX + Math.sin(ht) * u * 0.48;
      const hy = neckY - Math.cos(ht) * u * 0.48;
      g.beginPath();
      g.arc(hx, hy, u * 0.36 * (1 + beat * 0.08), 0, Math.PI * 2);
      g.fillStyle = ink;
      g.fill();
      g.shadowBlur = 0;

      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="pv pv-dancer">
      <canvas ref={canvasRef} aria-label="A stick figure dancing to the beat" />
    </div>
  );
}
