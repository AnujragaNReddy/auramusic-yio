import { useEffect, useId, useRef } from 'react';
import { getBeatState } from '../lib/beat.js';
import { cleanTitle } from '../lib/titleClean.js';

// A cassette tape for the full-screen player.
//
// - The reels turn while the song plays, at real tape speed: the reel with
//   more tape on it turns slower (ω = v / r).
// - Tape moves from the left spool to the right one as the song progresses.
// - Every beat kicks the reels forward, bumps the whole cassette, flashes the
//   label stripe and lights the play LED. The spectrum and beat ripples around
//   it are drawn by BeatVisualizer's "frame" style.
//
// Driven by its own animation loop (not React renders), reading the beat
// state each frame, so it runs smoothly even when the analyser is off.

const HUB_L = [152, 123];
const HUB_R = [248, 123];
const MIN_R = 17;
const MAX_R = 47;

function Hub({ hubRef, cx, cy }) {
  return (
    <g ref={hubRef} transform={`rotate(0 ${cx} ${cy})`}>
      <circle cx={cx} cy={cy} r="15" fill="#f1ede6" />
      <circle cx={cx} cy={cy} r="15" fill="none" stroke="#c9c2b6" strokeWidth="1.5" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect key={a} x={cx - 2} y={cy - 9} width="4" height="5" rx="1" fill="#2b2622" transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
      <circle cx={cx} cy={cy} r="5.5" fill="#2b2622" />
      <rect x={cx - 1} y={cy - 15} width="2" height="6" fill="#c9c2b6" />
    </g>
  );
}

export default function Cassette({ track, isPlaying, progress = 0 }) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef(null);
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const spoolL = useRef(null);
  const spoolR = useRef(null);
  const stripeRef = useRef(null);
  const ledRef = useRef(null);
  const live = useRef({ isPlaying, progress, aL: 0, aR: 0 });
  live.current.isPlaying = isPlaying;
  live.current.progress = progress;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const L = live.current;
      const p = Math.min(1, Math.max(0, L.progress));
      const rL = MIN_R + (MAX_R - MIN_R) * (1 - p);
      const rR = MIN_R + (MAX_R - MIN_R) * p;
      const s = getBeatState();
      const beat = L.isPlaying ? s.beat : 0;
      if (L.isPlaying) {
        const v = 95 * (1 + beat * 1.6); // tape speed, kicked on each beat
        L.aL = (L.aL + ((v / rL) * dt * 180) / Math.PI) % 360;
        L.aR = (L.aR + ((v / rR) * dt * 180) / Math.PI) % 360;
      }
      leftRef.current?.setAttribute('transform', `rotate(${L.aL.toFixed(2)} ${HUB_L[0]} ${HUB_L[1]})`);
      rightRef.current?.setAttribute('transform', `rotate(${L.aR.toFixed(2)} ${HUB_R[0]} ${HUB_R[1]})`);
      spoolL.current?.setAttribute('r', rL.toFixed(2));
      spoolR.current?.setAttribute('r', rR.toFixed(2));
      if (stripeRef.current) stripeRef.current.style.opacity = String(0.75 + beat * 0.25);
      if (ledRef.current) ledRef.current.style.opacity = String(L.isPlaying ? 0.35 + beat * 0.65 : 0.12);
      if (rootRef.current) {
        const bass = L.isPlaying ? s.bassN : 0;
        rootRef.current.style.transform = `translateY(${(-beat * 6).toFixed(2)}px) scale(${(1 + beat * 0.035 + bass * 0.01).toFixed(4)}) rotate(${(beat * -0.6).toFixed(2)}deg)`;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const title = cleanTitle(track?.title || '');
  const artist = track?.channel || track?.artist || '';

  return (
    <div className="cassette" ref={rootRef}>
      <svg viewBox="0 0 400 250" role="img" aria-label={`Cassette playing ${title}`}>
        <defs>
          <clipPath id={`win-${uid}`}>
            <rect x="108" y="90" width="184" height="66" rx="33" />
          </clipPath>
          <clipPath id={`art-${uid}`}>
            <rect x="36" y="42" width="38" height="38" rx="6" />
          </clipPath>
          <clipPath id={`txt-${uid}`}>
            <rect x="82" y="40" width="250" height="42" />
          </clipPath>
          <linearGradient id={`shine-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* shell */}
        <rect x="0" y="0" width="400" height="250" rx="20" className="cas-shell" />
        <rect x="0" y="0" width="400" height="250" rx="20" fill={`url(#shine-${uid})`} />
        {[[16, 16], [384, 16], [16, 234], [384, 234]].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="6" fill="#9a958c" />
            <path d={`M${x - 3.5} ${y} h7`} stroke="#4a463f" strokeWidth="1.6" />
          </g>
        ))}

        {/* label */}
        <rect x="26" y="24" width="348" height="146" rx="10" fill="#f4eee3" />
        <rect ref={stripeRef} x="26" y="24" width="348" height="12" rx="4" className="cas-stripe" />
        <rect x="26" y="150" width="348" height="9" className="cas-stripe-2" />
        <image href={track?.thumbnail} x="36" y="42" width="38" height="38" preserveAspectRatio="xMidYMid slice" clipPath={`url(#art-${uid})`} />
        <g clipPath={`url(#txt-${uid})`}>
          <text x="84" y="58" className="cas-title">{title}</text>
          <text x="84" y="75" className="cas-artist">{artist}</text>
        </g>
        <text x="350" y="66" className="cas-side">A</text>
        <path d="M36 102 H100 M300 102 H364" stroke="#d6cdbd" strokeWidth="1.5" />

        {/* tape window */}
        <rect x="102" y="84" width="196" height="78" rx="39" fill="#121014" />
        <g clipPath={`url(#win-${uid})`}>
          <rect x="108" y="90" width="184" height="66" fill="#2a2420" />
          <circle ref={spoolL} cx={HUB_L[0]} cy={HUB_L[1]} r={MAX_R} fill="#3d2b20" />
          <circle ref={spoolR} cx={HUB_R[0]} cy={HUB_R[1]} r={MIN_R} fill="#3d2b20" />
          <Hub hubRef={leftRef} cx={HUB_L[0]} cy={HUB_L[1]} />
          <Hub hubRef={rightRef} cx={HUB_R[0]} cy={HUB_R[1]} />
          <rect x="108" y="90" width="184" height="22" fill="#ffffff" opacity="0.06" />
        </g>
        <rect x="102" y="84" width="196" height="78" rx="39" fill="none" stroke="#000" strokeOpacity="0.4" strokeWidth="2" />

        {/* bottom head area and running tape */}
        <path d="M88 250 L104 192 H296 L312 250 Z" className="cas-bottom" />
        <path d="M112 196 Q150 206 200 206 Q250 206 288 196" fill="none" stroke="#3d2b20" strokeWidth="3" />
        {[124, 276].map((x) => (
          <circle key={x} cx={x} cy="226" r="7" fill="#121014" />
        ))}
        {[160, 200, 240].map((x) => (
          <rect key={x} x={x - 6} y="218" width="12" height="12" rx="2" fill="#121014" />
        ))}
        <circle ref={ledRef} cx="372" cy="200" r="5" className="cas-led" />
      </svg>
    </div>
  );
}
