import { useRef } from 'react';
import { Play, Pause, SkipForward, SkipBack, Heart, ChevronUp, Loader2 } from 'lucide-react';
import { usePlayer } from '../store/PlayerContext.jsx';
import { useLibrary } from '../store/LibraryContext.jsx';
import { cleanTitle } from '../lib/titleClean.js';
import { formatTime } from '../lib/formatTime.js';
import BeatVisualizer, { useBeatVars } from './BeatVisualizer.jsx';
import { useProfile } from '../store/ProfileContext.jsx';
import './MiniPlayer.css';

export default function MiniPlayer() {
  const { currentTrack, isPlaying, isBuffering, togglePlay, next, prev, hasNext, hasPrev, position, duration, setExpanded, auraColors } = usePlayer();
  const { isLiked, toggleLike } = useLibrary();
  const { theme, beatFx } = useProfile();
  const rootRef = useRef(null);
  useBeatVars(rootRef, Boolean(currentTrack) && beatFx !== false);

  if (!currentTrack) return null;
  const progress = duration > 0 ? (position / duration) * 100 : 0;
  const liked = isLiked(currentTrack.id);

  return (
    <div className={`mini-player ${isPlaying ? 'is-playing' : ''}`} ref={rootRef}>
      <BeatVisualizer className="mini-viz" variant={theme.viz === 'radial' ? 'mirror' : theme.viz} bars={64} />
      <div className="mini-progress-track">
        <div className="mini-progress" style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${auraColors.primary}, ${auraColors.secondary})` }} />
      </div>
      <button className="mini-main" onClick={() => setExpanded(true)}>
        <span className="mini-art-wrap">
          <img className="mini-art" src={currentTrack.thumbnail} alt="" />
        </span>
        <div className="mini-text">
          <span className="mini-title">{cleanTitle(currentTrack.title)}</span>
          <span className="mini-sub">{currentTrack.channel} · {formatTime(position)} / {formatTime(duration)}</span>
        </div>
      </button>

      <div className="mini-controls">
        <button
          className={`icon-btn ${liked ? 'liked' : ''}`}
          onClick={() => toggleLike(currentTrack)}
          title={liked ? 'Unlike' : 'Like'}
          aria-label={liked ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <button className="icon-btn" aria-label="Previous" disabled={!hasPrev} onClick={prev}><SkipBack size={18} fill="currentColor" /></button>
        <button className="icon-btn play-btn" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay}>
          {isBuffering ? <Loader2 size={20} className="spin" /> : isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
        </button>
        <button className="icon-btn" aria-label="Next" disabled={!hasNext} onClick={next}><SkipForward size={18} fill="currentColor" /></button>
        <button className="icon-btn expand-btn" aria-label="Open player" onClick={() => setExpanded(true)}><ChevronUp size={18} /></button>
      </div>
    </div>
  );
}
