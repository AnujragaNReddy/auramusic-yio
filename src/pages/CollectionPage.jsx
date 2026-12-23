import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Pause, Shuffle, Heart } from 'lucide-react';
import { getAlbum, getPlaylist, getArtist } from '../api/jiosaavn.js';
import { usePlayer } from '../store/PlayerContext.jsx';
import { useLibrary } from '../store/LibraryContext.jsx';
import { cleanTitle } from '../lib/titleClean.js';
import { formatTime } from '../lib/formatTime.js';
import MediaCard from '../components/MediaCard.jsx';
import './PlaylistPage.css';
import '../components/AlbumCard.css';

const LOADERS = { album: getAlbum, playlist: getPlaylist, artist: getArtist };
const LABELS = { album: 'Album', playlist: 'Playlist', artist: 'Artist' };

const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** A live JioSaavn album, playlist or artist: /collection/:type/:id */
export default function CollectionPage() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const { playQueue, currentTrack, isPlaying, togglePlay } = usePlayer();
  const { isLiked, toggleLike } = useLibrary();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = LOADERS[type];
    if (!load) {
      setError('Unknown collection');
      return undefined;
    }
    let alive = true;
    setData(null);
    setError('');
    load(id)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError("Couldn't load this right now. Check your connection and try again."));
    return () => {
      alive = false;
    };
  }, [type, id]);

  const back = (
    <button className="back-link" onClick={() => navigate(-1)}>
      <ArrowLeft size={16} /> Back
    </button>
  );

  if (error) {
    return (
      <div>
        {back}
        <div className="empty-state"><h3>{error}</h3><Link to="/discover">Go to Discover</Link></div>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        {back}
        <div className="playlist-header">
          <div className="skeleton" style={{ width: 200, height: 200, borderRadius: 20 }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton" style={{ width: '50%', height: 34, marginBottom: 14 }} />
            <div className="skeleton" style={{ width: '30%', height: 16 }} />
          </div>
        </div>
      </div>
    );
  }

  const songs = data.songs || [];
  const title = data.title || data.name;
  const sub =
    type === 'artist'
      ? `${data.followers ? `${data.followers.toLocaleString()} followers · ` : ''}Top songs`
      : `${data.artist || data.curator || ''}${data.year ? ` · ${data.year}` : ''} · ${songs.length} song${songs.length === 1 ? '' : 's'}`;

  return (
    <div>
      {back}
      <div className="playlist-header">
        <div className="album-header-cover" style={type === 'artist' ? { borderRadius: '50%', overflow: 'hidden' } : undefined}>
          <img src={data.image} alt="" />
        </div>
        <div>
          <span className="playlist-header-label">{LABELS[type]}</span>
          <h1>{title}</h1>
          <p>{sub}</p>
          <div className="playlist-header-actions">
            <button className="btn-play-all" disabled={!songs.length} onClick={() => playQueue(songs, 0)}>
              <Play size={16} fill="currentColor" /> Play
            </button>
            <button className="btn-ghost" disabled={!songs.length} onClick={() => playQueue(shuffled(songs), 0)}>
              <Shuffle size={16} /> Shuffle
            </button>
          </div>
        </div>
      </div>

      {!songs.length && <div className="empty-state"><h3>No playable songs here</h3></div>}

      <div className="playlist-track-list">
        {songs.map((track, i) => {
          const active = currentTrack?.id === track.id;
          const liked = isLiked(track.id);
          return (
            <div key={track.id} className={`playlist-track-row numbered ${active ? 'active' : ''}`}>
              <span className="track-number">
                {active ? (isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />) : i + 1}
              </span>
              <button className="playlist-track-main" onClick={() => (active ? togglePlay() : playQueue(songs, i))}>
                <img src={track.thumbnail} alt="" loading="lazy" />
                <div>
                  <span className="playlist-track-title">{cleanTitle(track.title)}</span>
                  <span className="playlist-track-sub">
                    {track.artist}
                    {track.durationSec ? ` · ${formatTime(track.durationSec)}` : ''}
                  </span>
                </div>
              </button>
              <button
                className={`icon-btn track-like ${liked ? 'liked' : ''}`}
                onClick={() => toggleLike(track)}
                aria-label={liked ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Heart size={15} fill={liked ? 'currentColor' : 'none'} />
              </button>
            </div>
          );
        })}
      </div>

      {type === 'artist' && data.albums?.length > 0 && (
        <>
          <h2 className="section-title">Albums</h2>
          <div className="media-row no-scrollbar">
            {data.albums.map((a) => <MediaCard key={a.id} item={a} />)}
          </div>
        </>
      )}
    </div>
  );
}
