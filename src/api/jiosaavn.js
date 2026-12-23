// Music data for the app. The primary source is this app's own /api (see
// server/), which talks to JioSaavn's public web API the same way the
// YoloAIO Android app does: official endpoints, stream URLs decrypted
// server-side. The community mirror (saavn.sumit.co) is kept only as a
// fallback for search and single-song lookups, e.g. when the static build
// is hosted without the server.
import { readProfile } from '../store/ProfileContext.jsx';

const MIRROR = 'https://saavn.sumit.co/api';

function prefs() {
  const p = readProfile();
  return { lang: p.languages.join(','), quality: p.quality };
}

async function api(path, params = {}) {
  const qs = new URLSearchParams({ ...prefs(), ...params });
  const res = await fetch(`/api/${path}?${qs}`);
  if (!res.ok) throw new Error(`Music service error (${res.status})`);
  const type = res.headers.get('content-type') || '';
  // A static host answers unknown paths with index.html: treat as "no API".
  if (!type.includes('application/json')) throw new Error('Music API not available');
  return res.json();
}

// ── mirror fallback ──────────────────────────────────────────────────────

function mirrorSong(s) {
  const artist = s.artists?.primary?.map((a) => a.name).join(', ') || 'Unknown artist';
  const byQuality = Object.fromEntries((s.downloadUrl || []).map((d) => [d.quality.replace('kbps', ''), d.url]));
  const { quality } = prefs();
  return {
    id: s.id,
    title: s.name,
    artist,
    channel: artist,
    album: s.album?.name || '',
    albumId: s.album?.id || '',
    language: s.language,
    year: s.year,
    durationSec: s.duration,
    thumbnail: s.image?.[s.image.length - 1]?.url || '',
    url: byQuality[quality] || byQuality['160'] || s.downloadUrl?.[s.downloadUrl.length - 1]?.url || '',
    urls: byQuality,
  };
}

async function mirror(path, params) {
  const url = new URL(`${MIRROR}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const body = await res.json();
  if (!res.ok || !body?.success) throw new Error('Mirror lookup failed');
  return body.data;
}

// ── public API ───────────────────────────────────────────────────────────

const memo = new Map();
function remember(key, ttlMs, fn) {
  const hit = memo.get(key);
  if (hit && hit.until > Date.now()) return hit.promise;
  const promise = fn().catch((err) => {
    memo.delete(key);
    throw err;
  });
  memo.set(key, { promise, until: Date.now() + ttlMs });
  return promise;
}

export async function searchJioSaavnSongs(query, { limit = 30, page = 1 } = {}) {
  const q = query.trim();
  if (!q) return [];
  return remember(`s:${q}:${limit}:${page}:${prefs().lang}`, 10 * 60e3, async () => {
    try {
      return (await api('search', { q, limit, page })).items;
    } catch {
      try {
        const data = await mirror('/search/songs', { query: q, limit, page });
        return (data?.results || []).map(mirrorSong).filter((s) => s.url);
      } catch {
        return [];
      }
    }
  });
}

export async function searchJioSaavnAlbums(query) {
  const q = query.trim();
  if (!q) return [];
  return remember(`sa:${q}`, 10 * 60e3, () => api('search-albums', { q }).then((d) => d.items).catch(() => []));
}

export async function searchJioSaavnPlaylists(query) {
  const q = query.trim();
  if (!q) return [];
  return remember(`sp:${q}`, 10 * 60e3, () => api('search-playlists', { q }).then((d) => d.items).catch(() => []));
}

/**
 * A fresh, playable copy of one song. Used when a saved track has no URL or
 * its URL failed, so songs liked weeks ago still play. Never cached.
 */
export async function getJioSaavnSongById(id) {
  try {
    const { items } = await api(`songs/${encodeURIComponent(id)}`);
    if (items?.[0]?.url) return items[0];
  } catch {
    /* try the mirror */
  }
  const data = await mirror(`/songs/${encodeURIComponent(id)}`, {});
  const song = mirrorSong(Array.isArray(data) ? data[0] : data);
  if (!song.url) throw new Error('No playable audio for this song');
  return song;
}

export const getHomeFeed = () => remember(`home:${prefs().lang}:${prefs().quality}`, 15 * 60e3, () => api('home'));
export const getAlbum = (id) => remember(`al:${id}:${prefs().quality}`, 30 * 60e3, () => api(`album/${encodeURIComponent(id)}`));
export const getPlaylist = (id) => remember(`pl:${id}:${prefs().quality}`, 30 * 60e3, () => api(`playlist/${encodeURIComponent(id)}`));
export const getArtist = (id) => remember(`ar:${id}:${prefs().quality}`, 30 * 60e3, () => api(`artist/${encodeURIComponent(id)}`));

/** Songs similar to `id` (JioSaavn song radio). Empty on any failure. */
export const getSimilarSongs = (id) =>
  remember(`reco:${id}`, 30 * 60e3, () => api(`reco/${encodeURIComponent(id)}`).then((d) => d.items || [])).catch(() => []);
