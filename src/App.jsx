import { Routes, Route } from 'react-router-dom';
import { LibraryProvider } from './store/LibraryContext.jsx';
import { PlayerProvider, usePlayer } from './store/PlayerContext.jsx';
import { ProfileProvider } from './store/ProfileContext.jsx';
import { AuthProvider } from './store/AuthContext.jsx';
import Onboarding from './components/Onboarding.jsx';
import ThemeBackdrop from './components/ThemeBackdrop.jsx';
import CollectionPage from './pages/CollectionPage.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';
import RightPanel from './components/RightPanel.jsx';
import MiniPlayer from './components/MiniPlayer.jsx';
import MobileNav from './components/MobileNav.jsx';
import NowPlayingOverlay from './components/NowPlayingOverlay.jsx';
import PlaybackNotice from './components/PlaybackNotice.jsx';
import HomePage from './pages/HomePage.jsx';
import DiscoverPage from './pages/DiscoverPage.jsx';
import AtmospherePage from './pages/AtmospherePage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import LikedSongsPage from './pages/LikedSongsPage.jsx';
import PlaylistsPage from './pages/PlaylistsPage.jsx';
import PlaylistPage from './pages/PlaylistPage.jsx';
import AlbumsLibraryPage from './pages/AlbumsLibraryPage.jsx';
import AlbumPage from './pages/AlbumPage.jsx';
import ArtistsLibraryPage from './pages/ArtistsLibraryPage.jsx';
import ArtistPage from './pages/ArtistPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

function Shell() {
  const { currentTrack, panelOpen } = usePlayer();
  const showPanel = Boolean(currentTrack && panelOpen);
  // The look comes from the listener's theme (Settings → Theme); the
  // artwork-derived aura is still used inside the now-playing views.

  return (
    <>
      <ThemeBackdrop />
      <div className={`app-shell ${showPanel ? 'has-panel' : ''}`}>
        <Sidebar />
        <div className="app-main-col">
          <Header />
          <PlaybackNotice />
          <main className="app-main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/discover" element={<DiscoverPage />} />
              <Route path="/atmosphere" element={<AtmospherePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/liked" element={<LikedSongsPage />} />
              <Route path="/playlists" element={<PlaylistsPage />} />
              <Route path="/playlist/:id" element={<PlaylistPage />} />
              <Route path="/albums" element={<AlbumsLibraryPage />} />
              <Route path="/album/:id" element={<AlbumPage />} />
              <Route path="/artists" element={<ArtistsLibraryPage />} />
              <Route path="/artist/:id" element={<ArtistPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/activity" element={<ProfilePage />} />
              <Route path="/collection/:type/:id" element={<CollectionPage />} />
            </Routes>
          </main>
          <MiniPlayer />
          <MobileNav />
        </div>
        {showPanel && <RightPanel />}
        <NowPlayingOverlay />
        <Onboarding />
      </div>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ProfileProvider>
        <AuthProvider>
          <LibraryProvider>
            <PlayerProvider>
              <Shell />
            </PlayerProvider>
          </LibraryProvider>
        </AuthProvider>
      </ProfileProvider>
    </ErrorBoundary>
  );
}
