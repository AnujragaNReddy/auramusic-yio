import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, SearchX } from 'lucide-react';
import { searchJioSaavnSongs, searchJioSaavnAlbums, searchJioSaavnPlaylists } from '../api/jiosaavn.js';
import MediaCard from '../components/MediaCard.jsx';
import { CURATED_TRACKS, CURATED_ALBUMS } from '../lib/curatedSongs.js';
import { usePlayer } from '../store/PlayerContext.jsx';
import SongCard from '../components/SongCard.jsx';
import AlbumCard from '../components/AlbumCard.jsx';
import ExploreTiles from '../components/ExploreTiles.jsx';
import '../pages/LibraryPage.css';
import './SearchPage.css';

function searchCurated(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return CURATED_TRACKS.filter(
    (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q) || t.album.toLowerCase().includes(q)
  );
}

function searchAlbums(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return CURATED_ALBUMS.filter((a) => a.name.toLowerCase().includes(q));
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const query = params.get('q') || '';
  const [input, setInput] = useState(query);
  const [saavnResults, setSaavnResults] = useState(null);
  const [collections, setCollections] = useState([]);
  const { currentTrack, isPlaying, playQueue } = usePlayer();

  useEffect(() => setInput(query), [query]);

  const curatedMatches = useMemo(() => searchCurated(query), [query]);
  const albumMatches = useMemo(() => searchAlbums(query), [query]);

  // JioSaavn results are directly playable now — no bridge to anything
  // else needed before a result can go into the queue.
  useEffect(() => {
    if (!query) return;
    let alive = true;
    setSaavnResults(null);
    setCollections([]);
    searchJioSaavnSongs(query, { limit: 30 }).then((r) => alive && setSaavnResults(r));
    Promise.all([searchJioSaavnAlbums(query), searchJioSaavnPlaylists(query)]).then(([albums, playlists]) => {
      if (alive) setCollections([...albums.slice(0, 10), ...playlists.slice(0, 6)]);
    });
    return () => {
      alive = false;
    };
  }, [query]);

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim()) return;
    navigate(`/search?q=${encodeURIComponent(input.trim())}`);
  }

  const noResultsYet = query && saavnResults !== null && saavnResults.length === 0 && curatedMatches.length === 0 && albumMatches.length === 0;

  return (
    <div>
      <form className="search-hero" onSubmit={handleSubmit}>
        <SearchIcon size={20} />
        <input
          autoFocus
          placeholder="Search any song, artist, album or movie..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="search-hero-btn">Search</button>
      </form>

      {!query && <ExploreTiles onPick={(term) => navigate(`/search?q=${encodeURIComponent(term)}`)} />}

      {query && collections.length > 0 && (
        <>
          <h3 className="search-section-title">Albums &amp; Playlists</h3>
          <div className="media-row no-scrollbar">
            {collections.map((item) => <MediaCard key={`${item.type}:${item.id}`} item={item} />)}
          </div>
        </>
      )}

      {query && albumMatches.length > 0 && collections.length === 0 && (
        <>
          <h3 className="search-section-title">Albums</h3>
          <div className="playlist-grid" style={{ marginBottom: 8 }}>
            {albumMatches.map((album) => (
              <AlbumCard key={album.id} album={album} />
            ))}
          </div>
        </>
      )}

      {query && curatedMatches.length > 0 && (
        <>
          <h3 className="search-section-title">Instantly playable</h3>
          <div className="search-grid">
            {curatedMatches.map((track, i) => (
              <SongCard
                key={track.id}
                track={track}
                isActive={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                onPlay={() => playQueue(curatedMatches, i)}
              />
            ))}
          </div>
        </>
      )}

      {query && (
        <>
          <h3 className="search-section-title">Songs</h3>
          {saavnResults === null && (
            <div className="search-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="song-card-skeleton">
                  <div className="skeleton" style={{ width: '100%', aspectRatio: '1 / 1' }} />
                  <div className="skeleton" style={{ width: '80%', height: 14 }} />
                </div>
              ))}
            </div>
          )}
          {noResultsYet && (
            <div className="empty-state">
              <SearchX size={32} />
              <h3>No songs found</h3>
              <p>Try a different search — song name, movie name, or singer.</p>
            </div>
          )}
          {saavnResults?.length > 0 && (
            <div className="search-grid">
              {saavnResults.map((track, i) => (
                <SongCard
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  onPlay={() => playQueue(saavnResults, i)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
