import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, loadFirestore } from './AuthContext.jsx';
import {
  EMPTY_STATS, mergeLibrary, toCloud, fromCloud, cloudSignature, contentSignature, combinedStats, deviceId,
} from '../lib/librarySync.js';

// The listener's library: liked songs, playlists, saved albums, recent plays
// and listening stats. It always lives in localStorage, so the app works
// signed out and offline. When someone is signed in it is also kept in
// Firestore at `libraries/{uid}` and merged both ways (see lib/librarySync.js),
// live: a song liked on the phone shows up on the laptop within a second.

const LibraryContext = createContext(null);
const STORAGE_KEY = 'aura.library.v1';

/** Local-time YYYY-MM-DD, the key listening stats are bucketed by. */
export function dayKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Saved tracks only need what's needed to show and re-resolve them; stream
// URLs are kept too (they don't expire) so they play without a lookup.
function slim(track) {
  const { id, title, artist, channel, album, albumId, language, year, durationSec, thumbnail, url, urls } = track;
  return { id, title, artist, channel: channel || artist, album, albumId, language, year, durationSec, thumbnail, url, urls };
}

// Per-song listening record: p plays, s seconds heard, t last played (ms),
// a first artist, l language, d duration (s). Kept to the strongest songs.
const TRACKS_MAX = 300;
function touchTrack(tracks = {}, track, add) {
  const cur = tracks[track.id] || { p: 0, s: 0 };
  const next = {
    ...tracks,
    [track.id]: {
      p: cur.p + (add.p || 0),
      s: Math.round(cur.s + (add.s || 0)),
      t: Date.now(),
      a: (track.artist || track.channel || '').split(',')[0].trim(),
      l: (track.language || '').toLowerCase(),
      d: track.durationSec || cur.d || 0,
    },
  };
  const ids = Object.keys(next);
  if (ids.length <= TRACKS_MAX + 40) return next;
  // Drop the weakest: little listening, long ago.
  const score = (r) => r.s / 60 + r.p * 2 - (Date.now() - r.t) / (30 * 864e5);
  ids.sort((x, y) => score(next[y]) - score(next[x]));
  return Object.fromEntries(ids.slice(0, TRACKS_MAX).map((id) => [id, next[id]]));
}

const emptyLibrary = () => ({
  liked: [], likedGone: {}, playlists: [], playlistsGone: {}, albums: {}, albumsGone: {}, recent: [],
  stats: EMPTY_STATS, otherStats: {}, ownerUid: null,
});

function loadInitial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const { savedAlbumIds, ...parsed } = JSON.parse(raw);
      const lib = { ...emptyLibrary(), ...parsed, stats: { ...EMPTY_STATS, ...(parsed.stats || {}) } };
      // Older saves kept saved albums as a plain id list.
      if (savedAlbumIds?.length && !parsed.albums) lib.albums = Object.fromEntries(savedAlbumIds.map((id) => [id, 1]));
      return lib;
    }
  } catch {
    /* ignore corrupt storage */
  }
  return emptyLibrary();
}

const SYNC_ERRORS = {
  'permission-denied': 'Firestore refused access. Publish the rules from firestore.rules in the Firebase console.',
  'not-found': 'Firestore isn\u2019t set up for this Firebase project yet (Build → Firestore Database → Create database).',
  'failed-precondition': 'Firestore isn\u2019t set up for this Firebase project yet (Build → Firestore Database → Create database).',
  unavailable: 'Offline. Your library will sync when you\u2019re back online.',
  'invalid-argument': 'Your library is too big to sync in one piece.',
  'resource-exhausted': 'The Firebase project\u2019s free daily quota is used up. Sync resumes tomorrow.',
  slow: 'Can\u2019t reach Firestore. Check a Firestore database exists for this Firebase project (Build → Firestore Database), then reload.',
};
export const syncMessage = (code) => SYNC_ERRORS[code] || 'Couldn\u2019t sync your library. It\u2019s still saved on this device.';
const RETRY = new Set(['unavailable', 'deadline-exceeded', 'aborted', 'internal', 'resource-exhausted']);

export function LibraryProvider({ children }) {
  const { user } = useAuth();
  const [state, setState] = useState(loadInitial);
  // off (signed out) | connecting | synced | saving | error
  const [sync, setSync] = useState({ status: 'off' });
  const stateRef = useRef(state);
  stateRef.current = state;
  const dev = useMemo(deviceId, []);
  const syncRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or unavailable — app still works, just won't persist */
    }
  }, [state]);

  // ── cloud sync ──────────────────────────────────────────────────────────

  const push = useCallback(async () => {
    const S = syncRef.current;
    if (!S) return;
    S.timer = 0;
    setSync((x) => ({ ...x, status: 'saving' }));
    try {
      let merged;
      await S.fs.runTransaction(S.db, async (tx) => {
        const snap = await tx.get(S.ref);
        const local = stateRef.current;
        merged = snap.exists() ? mergeLibrary(local, fromCloud(snap.data(), dev)) : local;
        tx.set(S.ref, { ...toCloud(merged, dev), updatedAt: S.fs.serverTimestamp() });
      });
      if (syncRef.current !== S) return;
      S.lastSig = cloudSignature(merged, dev);
      S.lastContentSig = contentSignature(merged, dev);
      setState((s) => mergeLibrary(s, merged));
      setSync({ status: 'synced', at: Date.now() });
    } catch (e) {
      if (syncRef.current !== S) return;
      setSync({ status: 'error', code: e?.code || 'unknown' });
      if (RETRY.has(e?.code)) {
        clearTimeout(S.timer);
        S.dueAt = Date.now() + 30000;
        S.timer = setTimeout(push, 30000);
      }
    }
  }, [dev]);

  // Write soon after a change to the library itself; listening stats alone
  // (they tick every 10 s while playing) are batched into one write a minute.
  const schedulePush = useCallback(() => {
    const S = syncRef.current;
    if (!S?.ready) return;
    const lib = stateRef.current;
    if (cloudSignature(lib, dev) === S.lastSig) return;
    const delay = contentSignature(lib, dev) !== S.lastContentSig ? 1200 : 60000;
    if (S.timer && S.dueAt <= Date.now() + delay) return;
    clearTimeout(S.timer);
    S.dueAt = Date.now() + delay;
    S.timer = setTimeout(push, delay);
  }, [dev, push]);

  useEffect(() => {
    schedulePush();
  }, [state, schedulePush]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setSync({ status: 'off' });
      return undefined;
    }
    let alive = true;
    let unsub = () => {};
    setSync({ status: 'connecting' });
    // The SDK retries a missing database or a dead connection quietly, so
    // say so if the first copy hasn't arrived after a while (it keeps trying).
    const slow = setTimeout(() => {
      if (alive && !syncRef.current?.ready) setSync({ status: 'error', code: 'slow' });
    }, 15000);
    // A library that belongs to another account is not merged into this one:
    // start from this account's cloud copy instead. A library made while
    // signed out is adopted by the first account that signs in.
    setState((s) => (s.ownerUid && s.ownerUid !== uid ? { ...emptyLibrary(), ownerUid: uid } : { ...s, ownerUid: uid }));

    loadFirestore()
      .then(({ fs, db }) => {
        if (!alive) return;
        const S = { fs, db, ref: fs.doc(db, 'libraries', uid), ready: false, lastSig: null, lastContentSig: null, timer: 0, dueAt: 0 };
        syncRef.current = S;
        unsub = fs.onSnapshot(
          S.ref,
          (snap) => {
            if (!alive) return;
            if (snap.exists()) {
              const remote = fromCloud(snap.data(), dev);
              S.lastSig = cloudSignature(remote, dev);
              S.lastContentSig = contentSignature(remote, dev);
              setState((s) => mergeLibrary(s, remote));
            } else {
              // Nothing in the cloud yet: this device's library becomes the first copy.
              S.lastSig = '';
              S.lastContentSig = '';
            }
            const first = !S.ready;
            S.ready = true;
            setSync((x) => (x.status === 'saving' ? x : { status: 'synced', at: Date.now() }));
            if (first) setTimeout(schedulePush, 0);
          },
          (e) => alive && setSync({ status: 'error', code: e?.code || 'unknown' })
        );
      })
      .catch((e) => alive && setSync({ status: 'error', code: e?.code || 'load' }));

    // Don't lose the last change when the tab is closed or hidden.
    const flush = () => {
      const S = syncRef.current;
      if (document.visibilityState === 'hidden' && S?.timer) {
        clearTimeout(S.timer);
        push();
      }
    };
    document.addEventListener('visibilitychange', flush);

    return () => {
      alive = false;
      clearTimeout(slow);
      unsub();
      document.removeEventListener('visibilitychange', flush);
      clearTimeout(syncRef.current?.timer);
      syncRef.current = null;
    };
  }, [user?.uid, dev, push, schedulePush]);

  // ── library actions ─────────────────────────────────────────────────────

  const toggleLike = useCallback((track) => {
    setState((s) => {
      const exists = s.liked.some((t) => t.id === track.id);
      const now = Date.now();
      return exists
        ? { ...s, liked: s.liked.filter((t) => t.id !== track.id), likedGone: { ...s.likedGone, [track.id]: now } }
        : { ...s, liked: [{ ...slim(track), likedAt: now }, ...s.liked] };
    });
  }, []);

  const isLiked = useCallback((id) => state.liked.some((t) => t.id === id), [state.liked]);

  const addRecent = useCallback((track) => {
    setState((s) => ({
      ...s,
      recent: [{ ...slim(track), playedAt: Date.now() }, ...s.recent.filter((t) => t.id !== track.id)].slice(0, 30),
    }));
  }, []);

  // A play counts once per track start (PlayerContext calls this when audio
  // actually starts, not when a song is merely queued). These are this
  // device's own stats; other devices' are added in for display.
  const recordPlay = useCallback((track) => {
    setState((s) => {
      const st = s.stats;
      const tracks = touchTrack(st.tracks, track, { p: 1 });
      const key = dayKey();
      const day = st.days[key] || { sec: 0, plays: 0 };
      const lang = (track.language || 'other').toLowerCase();
      const artist = (track.artist || '').split(',')[0].trim();
      return {
        ...s,
        stats: {
          ...st,
          plays: st.plays + 1,
          days: { ...st.days, [key]: { ...day, plays: day.plays + 1 } },
          langs: { ...st.langs, [lang]: (st.langs[lang] || 0) + 1 },
          artists: artist ? { ...st.artists, [artist]: (st.artists[artist] || 0) + 1 } : st.artists,
          tracks,
        },
      };
    });
  }, []);

  // `track` (when known) also credits the seconds to that song, so "Play
  // Something" can tell songs listened to the end from ones skipped.
  const addListenSeconds = useCallback((sec, track) => {
    if (!(sec > 0)) return;
    setState((s) => {
      const key = dayKey();
      const day = s.stats.days[key] || { sec: 0, plays: 0 };
      return {
        ...s,
        stats: {
          ...s.stats,
          days: { ...s.stats.days, [key]: { ...day, sec: day.sec + sec } },
          tracks: track?.id ? touchTrack(s.stats.tracks, track, { s: sec }) : s.stats.tracks,
        },
      };
    });
  }, []);

  const createPlaylist = useCallback((name) => {
    const now = Date.now();
    const id = `pl_${now}`;
    setState((s) => ({ ...s, playlists: [...s.playlists, { id, name, tracks: [], updatedAt: now }] }));
    return id;
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    setState((s) => ({
      ...s,
      playlists: s.playlists.filter((p) => p.id !== playlistId),
      playlistsGone: { ...s.playlistsGone, [playlistId]: Date.now() },
    }));
  }, []);

  const addToPlaylist = useCallback((playlistId, track) => {
    setState((s) => ({
      ...s,
      playlists: s.playlists.map((p) =>
        p.id === playlistId && !p.tracks.some((t) => t.id === track.id)
          ? { ...p, tracks: [...p.tracks, slim(track)], updatedAt: Date.now() }
          : p
      ),
    }));
  }, []);

  const removeFromPlaylist = useCallback((playlistId, trackId) => {
    setState((s) => ({
      ...s,
      playlists: s.playlists.map((p) =>
        p.id === playlistId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId), updatedAt: Date.now() } : p
      ),
    }));
  }, []);

  const toggleSavedAlbum = useCallback((albumId) => {
    setState((s) => {
      const now = Date.now();
      if (s.albums[albumId]) {
        const { [albumId]: _, ...rest } = s.albums;
        return { ...s, albums: rest, albumsGone: { ...s.albumsGone, [albumId]: now } };
      }
      return { ...s, albums: { ...s.albums, [albumId]: now } };
    });
  }, []);

  const isAlbumSaved = useCallback((albumId) => Boolean(state.albums[albumId]), [state.albums]);

  // Plays from every device the account has used, added together.
  const stats = useMemo(() => combinedStats(state), [state.stats, state.otherStats]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = {
    liked: state.liked,
    playlists: state.playlists,
    recent: state.recent,
    stats,
    sync,
    syncNow: push,
    recordPlay,
    addListenSeconds,
    toggleLike,
    isLiked,
    addRecent,
    createPlaylist,
    deletePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    toggleSavedAlbum,
    isAlbumSaved,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
