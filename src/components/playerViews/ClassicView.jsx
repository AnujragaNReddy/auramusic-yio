import BeatVisualizer from '../BeatVisualizer.jsx';

// The album cover in the middle of a radial spectrum ring, pulsing with the bass.
export default function ClassicView({ track }) {
  return (
    <div className="pv pv-classic">
      <BeatVisualizer className="np-ring" variant="radial" bars={64} />
      <img src={track?.thumbnail} alt="" className="classic-art" />
    </div>
  );
}
