import { useEffect, useRef } from 'react';
import { getBeatState } from '../../lib/beat.js';
import BeatVisualizer from '../BeatVisualizer.jsx';

// A pair of speaker cabinets. The woofer cones pump with the bass and kick
// on beats, the tweeters shiver with the treble, and a ring of sound leaves
// each woofer on every beat. Album art sits between them over a mirrored
// spectrum.

function Cabinet({ side }) {
  return (
    <div className={`spk-cab spk-${side}`}>
      <span className="spk-tweeter"><i /></span>
      <span className="spk-woofer">
        <i className="spk-wave" />
        <i className="spk-wave spk-wave-2" />
        <b className="spk-cone"><em /></b>
      </span>
      <span className="spk-port" />
    </div>
  );
}

export default function SpeakersView({ track, isPlaying }) {
  const rootRef = useRef(null);
  const playing = useRef(isPlaying);
  playing.current = isPlaying;

  useEffect(() => {
    let raf = 0;
    let prev = 0;
    let ring = 0;
    const step = () => {
      const el = rootRef.current;
      const s = getBeatState();
      const on = playing.current && s.active;
      if (el) {
        const bass = on ? s.bassN : 0;
        const treble = on ? Math.min(1, s.treble * (s.gain || 1) * 2.2) : 0;
        if (on && s.beat > prev + 0.4) {
          // Restart the ring animation on each beat by toggling between two copies.
          ring = 1 - ring;
          el.dataset.ring = String(ring);
        }
        prev = s.beat;
        el.style.setProperty('--woof', (bass * 0.75 + (on ? s.beat : 0) * 0.45).toFixed(3));
        el.style.setProperty('--tweet', treble.toFixed(3));
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pv pv-speakers" ref={rootRef} data-ring="0">
      <Cabinet side="l" />
      <div className="spk-mid">
        <BeatVisualizer className="spk-viz" variant="center" bars={14} />
        <img src={track?.thumbnail} alt="" className="spk-art" />
      </div>
      <Cabinet side="r" />
    </div>
  );
}
