import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, Pause, Music2, Heart, Clock3, Flame, Loader2 } from 'lucide-react';
import { getHomeFeed, getPlaylist, getSimilarSongs, searchJioSaavnSongs } from '../api/jiosaavn.js';
import { CURATED_TRACKS } from '../lib/curatedSongs.js';
import { summarize, formatHours } from '../lib/listeningStats.js';
import { cleanTitle } from '../lib/titleClean.js';
import { useLibrary } from '../store/LibraryContext.jsx';
import { usePlayer } from '../store/PlayerContext.jsx';
import { useProfile } from '../store/ProfileContext.jsx';
import { ListenerArt, MusicNotes, PlantArt, StarMascot } from '../components/Illustrations.jsx';
import { useBeatVars } from '../components/BeatVisualizer.jsx';
import './HomePage.css';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good Night';
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  if (h < 21) return 'Good Evening';
  return 'Good Night';
}

const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const dayOfYear = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);

function StatCard({ n, icon: Icon, label, value, sub }) {
  return (
    <div className={`stat-card stat-${n}`}>
      <span className="stat-icon"><Icon size={24} strokeWidth={2.4} /></span>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      <span className="stat-sub">{sub}</span>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const { recent, liked, stats } = useLibrary();
  const { currentTrack, isPlaying, playQueue, togglePlay } = usePlayer();
  const { displayName, theme, beatFx, languages } = useProfile();
  const heroRef = useRef(null);
  /** Only songs in the listener's languages (songs without a language tag are kept). */
  const inMyLanguages = (list) => (list || []).filter((t) => !t.language || languages.includes(String(t.language).toLowerCase()));
  useBeatVars(heroRef, beatFx !== false);
  const [feed, setFeed] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let alive = true;
    getHomeFeed().then((f) => alive && setFeed(f)).catch(() => alive && setFeed({}));
    return () => {
      alive = false;
    };
  }, []);

  const summary = useMemo(() => summarize(stats, liked), [stats, liked]);

  // Today's mix rotates through the live charts for your languages.
  const charts = feed?.charts?.length ? feed.charts : feed?.topPlaylists || [];
  // Prefer charts named after the listener's languages: the feed also
  // carries all-India charts ("India Superhits", "Trending Today") that mix
  // every language.
  const ownCharts = charts.filter((c) => languages.some((l) => (c.title || '').toLowerCase().includes(l)));
  const mixPool = ownCharts.length ? ownCharts : charts;
  const dailyMix = mixPool.length ? mixPool[dayOfYear() % mixPool.length] : null;

  const hasRecent = recent.length > 0;
  const listTitle = hasRecent ? 'Recently Played' : 'Trending Now';
  const listTracks = hasRecent
    ? recent.slice(0, 3)
    : inMyLanguages(feed?.newSongs?.length ? feed.newSongs : feed?.trendingSongs?.length ? feed.trendingSongs : CURATED_TRACKS).slice(0, 3);
  const listSource = hasRecent ? recent : inMyLanguages(feed?.newSongs?.length ? feed.newSongs : feed?.trendingSongs?.length ? feed.trendingSongs : CURATED_TRACKS);

  async function playPlaylist(pl, label) {
    setBusy(label);
    try {
      const data = await getPlaylist(pl.id);
      if (data.songs?.length) playQueue(data.songs, 0);
    } catch {
      /* falls back below */
    } finally {
      setBusy('');
    }
  }

  async function playSomething() {
    setBusy('hero');
    try {
      let pool = [];
      if (dailyMix) {
        const data = await getPlaylist(dailyMix.id).catch(() => null);
        pool = inMyLanguages(data?.songs);
      }
      // Top up from the feed's own-language trending and new songs.
      if (pool.length < 8) pool = [...pool, ...inMyLanguages(feed?.trendingSongs), ...inMyLanguages(feed?.newSongs)];
      // No live feed (or too little): the curated picks in these languages,
      // then a search for hits in each language.
      if (pool.length < 8) pool = [...pool, ...inMyLanguages(CURATED_TRACKS)];
      if (pool.length < 8) {
        const found = await Promise.all(languages.slice(0, 3).map((l) => searchJioSaavnSongs(`${l} hits`).catch(() => [])));
        pool = [...pool, ...inMyLanguages(found.flat())];
      }
      const seen = new Set();
      pool = pool.filter((t) => t && !seen.has(t.id) && seen.add(t.id));
      if (pool.length) playQueue(shuffled(pool), 0);
    } finally {
      setBusy('');
    }
  }

  async function exploreForYou() {
    const seed = recent[0] || liked[0];
    if (!seed) {
      navigate('/discover');
      return;
    }
    setBusy('explore');
    const similar = await getSimilarSongs(seed.id);
    setBusy('');
    if (similar.length) playQueue(similar, 0);
    else navigate('/discover');
  }

  const rowPlaying = (t) => currentTrack?.id === t.id && isPlaying;

  return (
    <div className="dash">
      {/* ── hero ── */}
      <section className={`dash-hero ${isPlaying ? 'is-playing' : ''}`} ref={heroRef}>
        <ListenerArt theme={theme} className="dash-hero-char" />
        <MusicNotes className="dash-hero-notes" />
        <div className="dash-hero-text">
          <h2>{greeting()}, {displayName}!</h2>
          <p>Time for your next track!</p>
          <button className="dash-hero-btn" onClick={playSomething} disabled={busy === 'hero'}>
            {busy === 'hero' ? <Loader2 size={18} className="spin" /> : <Play size={18} fill="currentColor" />}
            Play Something
          </button>
        </div>
        <PlantArt theme={theme} className="dash-hero-plant" />
        <div className="dash-hero-shelf" aria-hidden="true" />
      </section>

      {/* ── stats ── */}
      <section className="dash-stats" aria-label="Your listening stats">
        <StatCard n={1} icon={Music2} label="Songs Played" value={summary.plays.toLocaleString()} sub={`+${summary.playsThisWeek} this week`} />
        <StatCard n={2} icon={Heart} label="Favorites" value={summary.favorites.toLocaleString()} sub={`+${summary.favoritesThisWeek} this week`} />
        <StatCard n={3} icon={Clock3} label="Hours Listened" value={formatHours(summary.hours)} sub={`+${formatHours(summary.hoursThisWeek)} this week`} />
        <StatCard n={4} icon={Flame} label="Current Streak" value={summary.streak} sub={summary.streak === 1 ? 'day in a row' : 'days in a row'} />
      </section>

      {/* ── recent + daily mix ── */}
      <section className="dash-grid">
        <div className="glass-card dash-card">
          <div className="dash-card-head">
            <h3>{listTitle}</h3>
            <Link to={hasRecent ? '/activity' : '/discover'} className="chip-btn">See All</Link>
          </div>
          <ul className="dash-list">
            {listTracks.map((t) => (
              <li key={t.id}>
                <img src={t.thumbnail} alt="" loading="lazy" />
                <span className="dash-list-text">
                  <strong>{cleanTitle(t.title)}</strong>
                  <small>{t.artist || t.channel}</small>
                </span>
                <button
                  className={`round-play ${rowPlaying(t) ? 'is-pause' : ''}`}
                  aria-label={rowPlaying(t) ? `Pause ${t.title}` : `Play ${t.title}`}
                  onClick={() => (currentTrack?.id === t.id ? togglePlay() : playQueue(listSource, listSource.findIndex((x) => x.id === t.id)))}
                >
                  {rowPlaying(t) ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                </button>
              </li>
            ))}
            {!listTracks.length && <li className="dash-empty">Loading songs…</li>}
          </ul>
        </div>

        <div className="glass-card dash-card">
          <div className="dash-card-head">
            <h3>Daily Mix</h3>
            <Link to="/discover" className="chip-btn">See All</Link>
          </div>
          {dailyMix ? (
            <div className="dash-mix">
              <Link to={`/collection/playlist/${dailyMix.id}`} className="dash-mix-link" aria-label={`Open ${dailyMix.title}`}>
                <img src={dailyMix.image} alt="" />
                <span className="dash-mix-text">
                  <strong>{dailyMix.title}</strong>
                  <small>{dailyMix.songCount ? `${dailyMix.songCount} songs` : dailyMix.curator}</small>
                </span>
              </Link>
              <button className="round-play dash-mix-play" aria-label={`Play ${dailyMix.title}`} onClick={() => playPlaylist(dailyMix, 'mix')}>
                {busy === 'mix' ? <Loader2 size={18} className="spin" /> : <Play size={18} fill="currentColor" />}
              </button>
            </div>
          ) : (
            <div className="dash-mix skeleton" style={{ aspectRatio: '16 / 8' }} />
          )}
        </div>
      </section>

      {/* ── discover banner ── */}
      <section className="dash-discover">
        <StarMascot className="dash-discover-star" />
        <div className="dash-discover-text">
          <strong>Discover new music</strong>
          <span>{recent[0] || liked[0] ? `Songs like "${cleanTitle((recent[0] || liked[0]).title)}", made just for you` : 'Made just for you'}</span>
        </div>
        <button className="dash-discover-btn" onClick={exploreForYou} disabled={busy === 'explore'}>
          {busy === 'explore' && <Loader2 size={16} className="spin" />} Explore Now
        </button>
      </section>
    </div>
  );
}
