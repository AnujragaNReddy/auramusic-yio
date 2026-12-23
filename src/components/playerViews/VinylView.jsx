import { useEffect, useRef } from 'react';
import { getBeatState } from '../../lib/beat.js';
import BeatVisualizer from '../BeatVisualizer.jsx';

// A record on a turntable. The disc spins at 33⅓ rpm and kicks forward on
// each beat; the tonearm sits off the record when paused, swings in when the
// song plays and tracks inwards as the song progresses. The radial
// visualizer rings the record.
//
// Geometry is in the stage's own units: the overlay SVG is 100 × 78 (the
// stage's aspect), the record is centred at (50, 39) with radius ≈ 27.

const C = [50, 39];
const PIVOT = [86, 10];
const ARM = 36;

/** Arm angle (deg) that puts the stylus at distance d from the spindle. */
function angleFor(d) {
  let lo = 0;
  let hi = 51; // beyond ~51° the stylus would swing back out
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const a = (mid * Math.PI) / 180;
    const hx = PIVOT[0] - Math.sin(a) * ARM;
    const hy = PIVOT[1] + Math.cos(a) * ARM;
    const dist = Math.hypot(hx - C[0], hy - C[1]);
    if (dist > d) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export default function VinylView({ track, isPlaying, progress }) {
  const discRef = useRef(null);
  const armRef = useRef(null);
  const live = useRef({ isPlaying, progress, rot: 0, arm: 0 });
  live.current.isPlaying = isPlaying;
  live.current.progress = progress;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const L = live.current;
      const s = getBeatState();
      const beat = L.isPlaying ? s.beat : 0;
      if (L.isPlaying) L.rot = (L.rot + dt * 200 * (1 + beat * 0.9)) % 360;
      // Stylus from the outer groove (r 25) to the run-out (r 12).
      const target = L.isPlaying ? angleFor(25 - 13 * Math.min(1, Math.max(0, L.progress))) : 0;
      L.arm += (target - L.arm) * Math.min(1, dt * 3);
      if (discRef.current) discRef.current.style.transform = `rotate(${L.rot.toFixed(2)}deg) scale(${(1 + beat * 0.03).toFixed(4)})`;
      armRef.current?.setAttribute('transform', `rotate(${(L.arm + beat * 0.8).toFixed(2)} ${PIVOT[0]} ${PIVOT[1]})`);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pv pv-vinyl">
      <BeatVisualizer className="np-ring" variant="radial" bars={64} />
      <div className="vinyl-disc" ref={discRef}>
        <div className="vinyl-label" style={{ backgroundImage: `url(${track?.thumbnail})` }} />
        <span className="vinyl-spindle" />
      </div>
      <div className="vinyl-sheen" aria-hidden="true" />
      <svg className="vinyl-arm" viewBox="0 0 100 78" aria-hidden="true">
        <circle cx={PIVOT[0]} cy={PIVOT[1]} r="4.6" className="arm-base" />
        <g ref={armRef}>
          <line x1={PIVOT[0]} y1={PIVOT[1]} x2={PIVOT[0]} y2={PIVOT[1] + ARM - 3} className="arm-rod" />
          <rect x={PIVOT[0] - 2.2} y={PIVOT[1] + ARM - 4} width="4.4" height="6.5" rx="1" className="arm-head" />
          <circle cx={PIVOT[0]} cy={PIVOT[1]} r="2.2" className="arm-cap" />
        </g>
      </svg>
    </div>
  );
}
