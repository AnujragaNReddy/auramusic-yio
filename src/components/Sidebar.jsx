import { Link, useLocation } from 'react-router-dom';
import {
  Home, Compass, Search, Heart, ListMusic, Disc3, Radio, Activity, Settings,
} from 'lucide-react';
import { useProfile } from '../store/ProfileContext.jsx';
import { CrownArt } from './Illustrations.jsx';
import UserAvatar from './UserAvatar.jsx';
import './Sidebar.css';

const LINKS = [
  { to: '/', label: 'Dashboard', icon: Home, match: (p) => p === '/' },
  { to: '/discover', label: 'Discover', icon: Compass, match: (p) => p.startsWith('/discover') || p.startsWith('/collection') },
  { to: '/search', label: 'Search', icon: Search, match: (p) => p.startsWith('/search') },
  { to: '/liked', label: 'Favorites', icon: Heart, match: (p) => p.startsWith('/liked') },
  { to: '/playlists', label: 'Playlists', icon: ListMusic, match: (p) => p.startsWith('/playlist') },
  { to: '/albums', label: 'My Music', icon: Disc3, match: (p) => ['/albums', '/album/', '/artists', '/artist/'].some((x) => p.startsWith(x)) },
  { to: '/atmosphere', label: 'Moods', icon: Radio, match: (p) => p.startsWith('/atmosphere') },
  { to: '/activity', label: 'Activity', icon: Activity, match: (p) => p.startsWith('/activity') || p.startsWith('/profile') },
  { to: '/settings', label: 'Settings', icon: Settings, match: (p) => p.startsWith('/settings') },
];

export default function Sidebar() {
  const { pathname } = useLocation();
  const { theme, displayName } = useProfile();

  return (
    <aside className="sidebar">
      <Link to="/activity" className="sidebar-profile">
        <span className="sidebar-avatar">
          <UserAvatar />
        </span>
        <span className="sidebar-hi">Hi, {displayName}!</span>
      </Link>

      <nav className="sidebar-nav" aria-label="Main">
        {LINKS.map(({ to, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link key={to} to={to} className={`sidebar-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon size={21} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-promo">
        <CrownArt theme={theme} className="sidebar-promo-art" />
        <strong>Make it yours</strong>
        <p>Pick your languages, sound quality and theme.</p>
        <Link to="/settings" className="sidebar-promo-btn">Customize</Link>
      </div>
    </aside>
  );
}
