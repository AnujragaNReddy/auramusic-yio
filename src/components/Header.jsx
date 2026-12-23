import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Bell, PanelRight } from 'lucide-react';
import { usePlayer } from '../store/PlayerContext.jsx';
import { useProfile } from '../store/ProfileContext.jsx';
import { getHomeFeed } from '../api/jiosaavn.js';
import { AvatarArt } from './Illustrations.jsx';
import SignInButton from './SignIn.jsx';
import { useAuth } from '../store/AuthContext.jsx';
import './Header.css';

const TITLES = {
  '/': 'Dashboard',
  '/discover': 'Discover',
  '/search': 'Search',
  '/atmosphere': 'Moods',
  '/liked': 'Favorites',
  '/playlists': 'Playlists',
  '/albums': 'My Music',
  '/artists': 'My Music',
  '/settings': 'Settings',
  '/activity': 'Activity',
  '/profile': 'Activity',
};

const SEEN_KEY = 'aura.whatsnew.seen';

/** "What's new": the latest releases in your languages, unseen ones counted on the bell. */
function WhatsNew() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY)) || [];
    } catch {
      return [];
    }
  });
  const { playQueue } = usePlayer();
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    let alive = true;
    getHomeFeed()
      .then((feed) => {
        if (!alive) return;
        const albums = (feed.newAlbums || []).map((a) => ({ key: `album:${a.id}`, kind: 'album', item: a, title: a.title, sub: a.artist, image: a.image }));
        const songs = (feed.newSongs || []).map((s) => ({ key: `song:${s.id}`, kind: 'song', item: s, title: s.title, sub: s.artist, image: s.thumbnail }));
        setItems([...albums.slice(0, 4), ...songs.slice(0, 6)]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const unseen = items.filter((i) => !seen.includes(i.key)).length;

  function toggle() {
    setOpen((v) => !v);
    if (!open && unseen) {
      const next = items.map((i) => i.key);
      setSeen(next);
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    }
  }

  function pick(entry) {
    setOpen(false);
    if (entry.kind === 'album') navigate(`/collection/album/${entry.item.id}`);
    else {
      const songs = items.filter((i) => i.kind === 'song').map((i) => i.item);
      playQueue(songs, songs.findIndex((s) => s.id === entry.item.id));
    }
  }

  return (
    <div className="whatsnew" ref={ref}>
      <button className="header-round" onClick={toggle} aria-expanded={open} aria-label={`What's new${unseen ? `, ${unseen} new` : ''}`}>
        <Bell size={20} />
        {unseen > 0 && <span className="header-badge">{unseen}</span>}
      </button>
      {open && (
        <div className="whatsnew-pop" role="menu">
          <div className="whatsnew-head">New releases for you</div>
          {items.length === 0 && <p className="whatsnew-empty">Nothing new right now.</p>}
          {items.map((entry) => (
            <button key={entry.key} className="whatsnew-item" role="menuitem" onClick={() => pick(entry)}>
              <img src={entry.image} alt="" loading="lazy" />
              <span>
                <strong>{entry.title}</strong>
                <small>{entry.kind === 'album' ? 'Album' : 'Song'} · {entry.sub}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isSearchPage = location.pathname.startsWith('/search');
  const [q, setQ] = useState(isSearchPage ? params.get('q') || '' : '');
  const inputRef = useRef(null);
  const { panelOpen, setPanelOpen, currentTrack } = usePlayer();
  const { theme } = useProfile();
  const { user } = useAuth();

  useEffect(() => {
    if (isSearchPage) setQ(params.get('q') || '');
  }, [isSearchPage, params]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    if (!q.trim()) return;
    navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const title = TITLES[location.pathname] || '';

  return (
    <header className="app-header">
      <div className="app-header-title">
        <h1>{title}</h1>
      </div>

      <form className="app-header-search" onSubmit={handleSubmit} role="search">
        <Search size={18} />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for songs, artists..."
          aria-label="Search for songs, artists, albums"
        />
      </form>

      <div className="app-header-actions">
        {currentTrack && (
          <button
            className={`header-round ${panelOpen ? 'active' : ''}`}
            title={panelOpen ? 'Hide player panel' : 'Show player panel'}
            onClick={() => setPanelOpen((v) => !v)}
          >
            <PanelRight size={19} />
          </button>
        )}
        <WhatsNew />
        <SignInButton compact label="Sign in" />
        <Link to="/activity" className="header-avatar" aria-label="Your profile and activity">
          {user?.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" /> : <AvatarArt theme={theme} />}
        </Link>
      </div>
    </header>
  );
}
