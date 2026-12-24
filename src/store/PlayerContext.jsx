import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { extractAura } from '../lib/colorExtract.js';
import { getJioSaavnSongById, getSimilarSongs } from '../api/jiosaavn.js';
import { useLibrary } from './LibraryContext.jsx';
import { readProfile } from './ProfileContext.jsx';
import { attachBeat } from '../lib/beat.js';

const PlayerContext = createContext(null);
const DEFAULT_AURA = { primary: 'rgb(124, 140, 255)', secondary: 'rgb(124, 140, 255)' };
const MAX_CONSECUTIVE_FAILURES = 3;

/** The best stream URL a track already carries for the chosen quality. */
function knownUrl(track) {
  const { quality } = readProfile();
  return track?.urls?.[quality] || track?.url || '';
}

// How playback works (and what was wrong before):
//
// - A track is loaded *imperatively* from the click that asked for it, not
//   from a React effect after the next render. When the track already has a
//   stream URL (every search/feed result does), `audio.play()` therefore runs
//   inside the user's tap, which mobile Safari and other strict autoplay
//   policies require.
// - Tracks without a URL (old saved songs, curated picks) are resolved by id
//   first. A URL that fails to load is re-resolved once before skipping.
// - Skips after a failure are capped, so a dead connection can't race through
//   the whole queue, and a blocked autoplay says "tap play" instead of
//   failing silently.
// - Every load gets a token, so a slow lookup for an old track can never
//   start playing over a newer one.
export function PlayerProvider({ children }) {
  const { addRecent, recordPlay, addListenSeconds } = useLibrary();
  const audioRef = useRef(null);

  const [queue, setQueueState] = useState([]);
  const [index, setIndexState] = useState(-1);
  const queueRef = useRef([]);
  const indexRef = useRef(-1);
  const currentTrack = index >= 0 && index < queue.length ? queue[index] : null;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(80);
  const [expanded, setExpanded] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [auraColors, setAuraColors] = useState(DEFAULT_AURA);
  const [notice, setNotice] = useState(null);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  const shuffleRef = useRef(shuffle);
  const repeatModeRef = useRef(repeatMode);
  shuffleRef.current = shuffle;
  repeatModeRef.current = repeatMode;

  const loadToken = useRef(0);
  const attemptRef = useRef(0); // 0: known URL, 1: freshly resolved URL
  const failuresRef = useRef(0);
  const countedRef = useRef(false); // has this load been counted as a play yet?
  const noticeTimerRef = useRef(null);
  const listenRef = useRef({ last: 0, pending: 0, track: null });

  const showNotice = useCallback((message) => {
    setNotice(message);
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 4500);
  }, []);

  const setQueue = useCallback((list) => {
    queueRef.current = list;
    setQueueState(list);
  }, []);
  const setIndex = useCallback((i) => {
    indexRef.current = i;
    setIndexState(i);
  }, []);

  const startAudio = useCallback(
    (url, token) => {
      const audio = audioRef.current;
      audio.src = url;
      const p = audio.play();
      if (p) {
        p.catch((err) => {
          if (token !== loadToken.current) return;
          if (err?.name === 'NotAllowedError') {
            setIsBuffering(false);
            showNotice('Your browser blocked autoplay. Tap play to start.');
          }
          // AbortError just means a newer load replaced this one.
        });
      }
    },
    [showNotice]
  );

  /** Loads queue[i] and starts it. `fresh` forces a new URL lookup. */
  const loadAt = useCallback(
    async (i, { fresh = false } = {}) => {
      const track = queueRef.current[i];
      const audio = audioRef.current;
      if (!track || !audio) return;
      // Hook up the beat analyser while we are still inside the user's tap.
      if (readProfile().beatFx !== false) attachBeat(audio);
      const token = ++loadToken.current;
      attemptRef.current = fresh ? 1 : 0;
      countedRef.current = false;
      setPosition(0);
      setDuration(track.durationSec || 0);
      setIsBuffering(true);

      const url = fresh ? '' : knownUrl(track);
      if (url) {
        startAudio(url, token);
        return;
      }
      // Pause what was playing while we look the song up.
      audio.pause();
      try {
        const resolved = await getJioSaavnSongById(track.id);
        if (token !== loadToken.current) return;
        // Remember the fresh URL so replays and the queue don't look it up again.
        const updated = { ...track, url: resolved.url, urls: resolved.urls, durationSec: track.durationSec || resolved.durationSec };
        const q = queueRef.current.map((t, j) => (j === i ? updated : t));
        setQueue(q);
        attemptRef.current = 1;
        startAudio(knownUrl(updated), token);
      } catch {
        if (token !== loadToken.current) return;
        handleFailureRef.current();
      }
    },
    [setQueue, startAudio]
  );

  /** Index to move to after the current one, or -1 at the end. */
  const nextIndex = useCallback(() => {
    const q = queueRef.current;
    const i = indexRef.current;
    if (shuffleRef.current && q.length > 1) {
      let r = i;
      while (r === i) r = Math.floor(Math.random() * q.length);
      return r;
    }
    if (i + 1 < q.length) return i + 1;
    return repeatModeRef.current === 'all' && q.length ? 0 : -1;
  }, []);

  const goTo = useCallback(
    (i) => {
      setIndex(i);
      loadAt(i);
    },
    [loadAt, setIndex]
  );

  // End of the queue: keep the music going with similar songs (JioSaavn's
  // song radio, as in the Android app) when autoplay is on.
  const autoplaySimilar = useCallback(async () => {
    const last = queueRef.current[indexRef.current];
    if (!last || !readProfile().autoplay) return false;
    const have = new Set(queueRef.current.map((t) => t.id));
    const more = (await getSimilarSongs(last.id)).filter((t) => !have.has(t.id)).slice(0, 15);
    if (!more.length || queueRef.current[indexRef.current]?.id !== last.id) return false;
    const q = [...queueRef.current, ...more];
    setQueue(q);
    goTo(indexRef.current + 1);
    showNotice('Up next: songs similar to what you just played');
    return true;
  }, [goTo, setQueue, showNotice]);

  const next = useCallback(() => {
    const n = nextIndex();
    if (n >= 0) {
      goTo(n);
      return;
    }
    autoplaySimilar().then((started) => {
      if (!started) audioRef.current?.pause();
    });
  }, [autoplaySimilar, goTo, nextIndex]);

  const handleFailureRef = useRef(() => {});
  handleFailureRef.current = () => {
    setIsBuffering(false);
    failuresRef.current += 1;
    if (failuresRef.current >= MAX_CONSECUTIVE_FAILURES) {
      audioRef.current?.pause();
      showNotice("Songs aren't loading right now. Check your connection and try again.");
      return;
    }
    const n = nextIndex();
    if (n < 0 || n === indexRef.current) {
      showNotice("Couldn't play this song.");
      return;
    }
    showNotice("Couldn't play this song, skipping to the next one.");
    goTo(n);
  };

  // Wire up the real <audio> element's events once.
  useEffect(() => {
    const audio = audioRef.current;
    audio.volume = volume / 100;

    const flushListening = (force) => {
      const l = listenRef.current;
      if (l.pending >= (force ? 1 : 10)) {
        // Credit the song these seconds were heard on (feeds "Play Something").
        addListenSeconds(Math.round(l.pending), l.track);
        l.pending = 0;
      }
    };
    const onTimeUpdate = () => {
      setPosition(audio.currentTime);
      // Only real playback counts towards "hours listened": small forward
      // steps between ticks, never seeks.
      const l = listenRef.current;
      const track = queueRef.current[indexRef.current] || null;
      if (l.track && track && l.track.id !== track.id) flushListening(true);
      l.track = track;
      const delta = audio.currentTime - l.last;
      if (!audio.paused && delta > 0 && delta < 2) l.pending += delta;
      l.last = audio.currentTime;
      flushListening(false);
    };
    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
      listenRef.current.last = 0;
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
      failuresRef.current = 0;
      const track = queueRef.current[indexRef.current];
      if (track && !countedRef.current) {
        countedRef.current = true;
        addRecent(track);
        recordPlay(track);
      }
    };
    const onPause = () => {
      setIsPlaying(false);
      flushListening(true);
    };
    const onWaiting = () => setIsBuffering(true);
    const onEnded = () => {
      flushListening(true);
      if (repeatModeRef.current === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        nextRef.current();
      }
    };
    const onError = () => {
      if (!audio.getAttribute('src')) return;
      const token = loadToken.current;
      // A known URL failed: look the song up again once before giving up.
      if (attemptRef.current === 0 && queueRef.current[indexRef.current]) {
        loadAtRef.current(indexRef.current, { fresh: true });
        return;
      }
      if (token === loadToken.current) handleFailureRef.current();
    };
    const onHide = () => flushListening(true);
    const onVisibility = () => document.visibilityState === 'hidden' && flushListening(true);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      window.removeEventListener('pagehide', onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nextRef = useRef(next);
  nextRef.current = next;
  const loadAtRef = useRef(loadAt);
  loadAtRef.current = loadAt;

  // Re-derive the Aura glow colors whenever the track changes.
  useEffect(() => {
    if (!currentTrack) {
      setAuraColors(DEFAULT_AURA);
      return undefined;
    }
    let cancelled = false;
    extractAura(currentTrack.thumbnail, currentTrack.id).then((c) => {
      if (!cancelled) setAuraColors(c);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.thumbnail]);

  const playQueue = useCallback(
    (list, startIndex = 0, { expand = false } = {}) => {
      if (!list?.length) return;
      failuresRef.current = 0;
      setQueue(list);
      goTo(Math.min(Math.max(startIndex, 0), list.length - 1));
      if (expand) setExpanded(true);
    },
    [goTo, setQueue]
  );

  const prev = useCallback(() => {
    const audio = audioRef.current;
    // Like every player: "previous" restarts the song unless it just began.
    if (audio.currentTime > 4 || indexRef.current <= 0) {
      audio.currentTime = 0;
      return;
    }
    goTo(indexRef.current - 1);
  }, [goTo]);

  const toggleShuffle = useCallback(() => setShuffle((v) => !v), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const jumpTo = useCallback((i) => goTo(i), [goTo]);

  const removeFromQueue = useCallback(
    (trackIndex) => {
      const q = queueRef.current.filter((_, i) => i !== trackIndex);
      const i = indexRef.current;
      setQueue(q);
      if (trackIndex < i) setIndex(i - 1);
      else if (trackIndex === i) {
        if (q.length) goTo(Math.min(i, q.length - 1));
        else {
          audioRef.current.pause();
          setIndex(-1);
        }
      }
    },
    [goTo, setIndex, setQueue]
  );

  // Clears everything except the track currently playing.
  const clearQueue = useCallback(() => {
    const current = queueRef.current[indexRef.current];
    setQueue(current ? [current] : []);
    setIndex(current ? 0 : -1);
  }, [setIndex, setQueue]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!queueRef.current.length) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    // Nothing loaded yet (e.g. the earlier load failed): load it now.
    if (!audio.getAttribute('src') || audio.error) {
      failuresRef.current = 0;
      loadAt(Math.max(indexRef.current, 0));
      return;
    }
    if (readProfile().beatFx !== false) attachBeat(audio);
    audio.play().catch(() => showNotice('Could not start playback. Tap play again.'));
  }, [loadAt, showNotice]);

  // Space bar toggles play/pause from anywhere, except while typing.
  useEffect(() => {
    function onKeyDown(e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const el = document.activeElement;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || el?.isContentEditable) return;
      if (!queueRef.current.length) return;
      e.preventDefault();
      togglePlay();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [togglePlay]);

  // Lock-screen / headset / keyboard media keys.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (currentTrack) {
      ms.metadata = new window.MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || currentTrack.channel || '',
        album: currentTrack.album || '',
        artwork: currentTrack.thumbnail ? [{ src: currentTrack.thumbnail, sizes: '500x500', type: 'image/jpeg' }] : [],
      });
    }
    const handlers = {
      play: () => audioRef.current.play().catch(() => {}),
      pause: () => audioRef.current.pause(),
      nexttrack: () => nextRef.current(),
      previoustrack: () => prev(),
      seekto: (d) => {
        if (d.seekTime != null) audioRef.current.currentTime = d.seekTime;
      },
    };
    Object.entries(handlers).forEach(([k, h]) => {
      try {
        ms.setActionHandler(k, h);
      } catch {
        /* unsupported action */
      }
    });
  }, [currentTrack, prev]);

  const seekTo = useCallback((seconds) => {
    const audio = audioRef.current;
    audio.currentTime = seconds;
    listenRef.current.last = seconds;
    setPosition(seconds);
  }, []);

  const setVolume = useCallback((v) => {
    setVolumeState(v);
    audioRef.current.volume = v / 100;
  }, []);

  const addToQueue = useCallback(
    (track) => {
      setQueue([...queueRef.current, track]);
      if (indexRef.current < 0) goTo(0);
    },
    [goTo, setQueue]
  );

  const value = {
    queue,
    index,
    currentTrack,
    isPlaying,
    isBuffering,
    position,
    duration,
    volume,
    expanded,
    queueOpen,
    panelOpen,
    auraColors,
    notice,
    shuffle,
    repeatMode,
    // "Next" is always available: at the end it continues with similar songs.
    hasNext: queue.length > 0,
    hasPrev: queue.length > 0,
    playQueue,
    next,
    prev,
    jumpTo,
    removeFromQueue,
    clearQueue,
    togglePlay,
    seekTo,
    setVolume,
    addToQueue,
    toggleShuffle,
    cycleRepeat,
    setExpanded,
    setQueueOpen,
    setPanelOpen,
  };

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/* crossOrigin lets the beat analyser read the stream (the CDN sends CORS headers). */}
      <audio ref={audioRef} preload="auto" crossOrigin="anonymous" />
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
