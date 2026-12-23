import { useMemo } from 'react';
import { Heart, ListMusic, Clock3, Flame, Music2 } from 'lucide-react';
import { useLibrary } from '../store/LibraryContext.jsx';
import { usePlayer } from '../store/PlayerContext.jsx';
import { useProfile } from '../store/ProfileContext.jsx';
import { summarize, weekSeries, formatHours } from '../lib/listeningStats.js';
import { AvatarArt } from '../components/Illustrations.jsx';
import { ListeningChart } from '../components/DashboardCharts.jsx';
import SongRow from '../components/SongRow.jsx';
import './ProfilePage.css';

/** Activity: your listening stats, top artists and play history. */
export default function ProfilePage() {
  const { liked, playlists, recent, stats } = useLibrary();
  const { currentTrack, isPlaying, playQueue } = usePlayer();
  const { displayName, theme } = useProfile();
  const s = useMemo(() => summarize(stats, liked), [stats, liked]);
  const lastWeek = useMemo(() => weekSeries(stats, 1), [stats]);
  const thisWeek = useMemo(() => weekSeries(stats, 0), [stats]);
  const topArtists = useMemo(
    () => Object.entries(stats.artists).sort((a, b) => b[1] - a[1]).slice(0, 6),
    [stats.artists]
  );

  const tiles = [
    [Music2, s.plays.toLocaleString(), 'Songs played'],
    [Clock3, formatHours(s.hours), 'Hours listened'],
    [Flame, s.streak, 'Day streak'],
    [Heart, liked.length, 'Favorites'],
    [ListMusic, playlists.length, 'Playlists'],
  ];

  return (
    <div className="profile-page">
      <div className="profile-header">
        <div className="profile-avatar"><AvatarArt theme={theme} /></div>
        <div>
          <h1>{displayName === 'there' ? 'You' : displayName}</h1>
          <p>Your listening, stored only in this browser</p>
        </div>
      </div>

      <div className="profile-stats">
        {tiles.map(([Icon, num, label]) => (
          <div key={label} className="profile-stat glass-card">
            <Icon size={20} />
            <span className="profile-stat-num">{num}</span>
            <span className="profile-stat-label">{label}</span>
          </div>
        ))}
      </div>

      <div className="profile-charts">
        <div className="glass-card profile-chart">
          <h3>This week</h3>
          <ListeningChart days={thisWeek} />
        </div>
        <div className="glass-card profile-chart">
          <h3>Last week</h3>
          <ListeningChart days={lastWeek} />
        </div>
      </div>

      {topArtists.length > 0 && (
        <>
          <h2 className="section-title">Top artists</h2>
          <ol className="profile-artists">
            {topArtists.map(([name, plays]) => (
              <li key={name} className="glass-card">
                <strong>{name}</strong>
                <span>{plays} play{plays === 1 ? '' : 's'}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <h2 className="section-title">Recently played</h2>
      {recent.length === 0 ? (
        <div className="empty-state"><h3>Nothing yet</h3><p>Songs you play show up here.</p></div>
      ) : (
        <div className="glass-card profile-history">
          {recent.map((track, i) => (
            <SongRow
              key={track.id}
              track={track}
              index={i + 1}
              isActive={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              onPlay={() => playQueue(recent, i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
