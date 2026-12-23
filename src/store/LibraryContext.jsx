import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const LibraryContext = createContext(null);
const STORAGE_KEY = 'aura.library.v1';
const EMPTY_STATS = { plays: 0, days: {}, langs: {}, artists: {} };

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

function loadInitial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        liked: [], playlists: [], recent: [], savedAlbumIds: [],
        ...parsed,
        stats: { ...EMPTY_STATS, ...(parsed.stats || {}) },
      };
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { liked: [], playlists: [], recent: [], savedAlbumIds: [], stats: EMPTY_STATS };
}

export function LibraryProvider({ children }) {
  const [state, setState] = useState(loadInitial);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or unavailable — app still works, just won't persist */
    }
  }, [state]);

  const toggleLike = useCallback((track) => {
    setState((s) => {
      const exists = s.liked.some((t) => t.id === track.id);
      return {
        ...s,
        liked: exists ? s.liked.filter((t) => t.id !== track.id) : [{ ...slim(track), likedAt: Date.now() }, ...s.liked],
      };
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
  // actually starts, not when a song is merely queued).
  const recordPlay = useCallback((track) => {
    setState((s) => {
      const st = s.stats;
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
        },
      };
    });
  }, []);

  const addListenSeconds = useCallback((sec) => {
    if (!(sec > 0)) return;
    setState((s) => {
      const key = dayKey();
      const day = s.stats.days[key] || { sec: 0, plays: 0 };
      return { ...s, stats: { ...s.stats, days: { ...s.stats.days, [key]: { ...day, sec: day.sec + sec } } } };
    });
  }, []);

  const createPlaylist = useCallback((name) => {
    const id = `pl_${Date.now()}`;
    setState((s) => ({ ...s, playlists: [...s.playlists, { id, name, tracks: [] }] }));
    return id;
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    setState((s) => ({ ...s, playlists: s.playlists.filter((p) => p.id !== playlistId) }));
  }, []);

  const addToPlaylist = useCallback((playlistId, track) => {
    setState((s) => ({
      ...s,
      playlists: s.playlists.map((p) =>
        p.id === playlistId && !p.tracks.some((t) => t.id === track.id) ? { ...p, tracks: [...p.tracks, slim(track)] } : p
      ),
    }));
  }, []);

  const removeFromPlaylist = useCallback((playlistId, trackId) => {
    setState((s) => ({
      ...s,
      playlists: s.playlists.map((p) => (p.id === playlistId ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) } : p)),
    }));
  }, []);

  const toggleSavedAlbum = useCallback((albumId) => {
    setState((s) => {
      const ids = s.savedAlbumIds || [];
      const exists = ids.includes(albumId);
      return { ...s, savedAlbumIds: exists ? ids.filter((id) => id !== albumId) : [...ids, albumId] };
    });
  }, []);

  const isAlbumSaved = useCallback((albumId) => (state.savedAlbumIds || []).includes(albumId), [state.savedAlbumIds]);

  const value = {
    liked: state.liked,
    playlists: state.playlists,
    recent: state.recent,
    stats: state.stats,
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
