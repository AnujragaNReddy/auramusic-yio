// Merging the library between this browser and the signed-in account's copy
// in Firestore (doc `libraries/{uid}`).
//
// Every device keeps its own full copy in localStorage and edits it offline;
// sync merges copies, so it never matters which device saw a change first:
//
//   liked songs   keyed by song id, newest `likedAt` wins
//   playlists     keyed by playlist id, newest `updatedAt` wins (whole playlist)
//   saved albums  album id → savedAt
//   recent        union by song id, newest `playedAt` first, top 30
//   stats         one block per device, summed for display, so plays on two
//                 devices add up instead of overwriting each other
//
// Removals leave a tombstone (id → removedAt), so un-liking a song on the
// phone also removes it on the laptop instead of the merge bringing it back.
// Tombstones are dropped after 90 days.

export const EMPTY_STATS = { plays: 0, days: {}, langs: {}, artists: {}, tracks: {} };
const TOMBSTONE_TTL = 90 * 864e5;
const RECENT_MAX = 30;

const sortObj = (o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** When a playlist was last changed; older saves only have the id's timestamp. */
export const playlistStamp = (p) => p.updatedAt || Number(String(p.id).replace(/^pl_/, '')) || 0;

function mergeGone(a = {}, b = {}, now = Date.now()) {
  const out = {};
  for (const src of [a, b]) {
    for (const [id, at] of Object.entries(src)) {
      if (now - at < TOMBSTONE_TTL && !(out[id] >= at)) out[id] = at;
    }
  }
  return out;
}

/** Same song from two copies: keep the newer one, but don't lose a stream URL. */
function pick(a, b, stamp) {
  const [win, other] = stamp(a) >= stamp(b) ? [a, b] : [b, a];
  if (!win.url && other.url) return { ...win, url: other.url, urls: other.urls };
  return win;
}

function mergeKeyed(listA = [], listB = [], gone, stamp) {
  const byId = new Map();
  for (const item of [...listA, ...listB]) {
    if (!item?.id) continue;
    const had = byId.get(item.id);
    byId.set(item.id, had ? pick(had, item, stamp) : item);
  }
  return [...byId.values()].filter((item) => !(gone[item.id] >= stamp(item)));
}

function sumStats(list) {
  const out = { plays: 0, days: {}, langs: {}, artists: {}, tracks: {} };
  for (const s of list) {
    if (!s) continue;
    out.plays += s.plays || 0;
    for (const [k, d] of Object.entries(s.days || {})) {
      const cur = out.days[k] || { sec: 0, plays: 0 };
      out.days[k] = { sec: cur.sec + (d.sec || 0), plays: cur.plays + (d.plays || 0) };
    }
    for (const [k, n] of Object.entries(s.langs || {})) out.langs[k] = (out.langs[k] || 0) + n;
    for (const [k, n] of Object.entries(s.artists || {})) out.artists[k] = (out.artists[k] || 0) + n;
    // Per-song taste: plays and seconds add up across devices, latest play wins.
    for (const [id, t] of Object.entries(s.tracks || {})) {
      const cur = out.tracks[id];
      out.tracks[id] = cur
        ? { ...cur, ...t, p: (cur.p || 0) + (t.p || 0), s: (cur.s || 0) + (t.s || 0), t: Math.max(cur.t || 0, t.t || 0) }
        : { ...t };
    }
  }
  return out;
}

/** This device's stats plus every other device's, as one stats object. */
export const combinedStats = (lib) => sumStats([lib.stats, ...Object.values(lib.otherStats || {})]);

// How much listening a stats block holds, to pick the fuller of two copies.
const weight = (s) => (s?.plays || 0) * 1e6 + Object.values(s?.days || {}).reduce((n, d) => n + (d.sec || 0), 0);

/**
 * Merge two copies of the library. `local` is this browser's. Only this
 * device writes its own stats block, so the local one wins, unless the cloud
 * holds more (this account used this browser before another account did).
 */
export function mergeLibrary(local, remote, now = Date.now()) {
  const likedGone = mergeGone(local.likedGone, remote.likedGone, now);
  const playlistsGone = mergeGone(local.playlistsGone, remote.playlistsGone, now);
  const albumsGone = mergeGone(local.albumsGone, remote.albumsGone, now);

  const liked = mergeKeyed(local.liked, remote.liked, likedGone, (t) => t.likedAt || 0).sort(
    (a, b) => (b.likedAt || 0) - (a.likedAt || 0) || (a.id < b.id ? -1 : 1)
  );
  // Keep playlists in creation order (their ids are pl_<created ms>).
  const playlists = mergeKeyed(local.playlists, remote.playlists, playlistsGone, playlistStamp).sort((a, b) => (a.id < b.id ? -1 : 1));

  const albums = {};
  for (const src of [remote.albums, local.albums]) {
    for (const [id, at] of Object.entries(src || {})) if (!(albums[id] >= at)) albums[id] = at;
  }
  for (const [id, at] of Object.entries(albums)) if (albumsGone[id] >= at) delete albums[id];

  const recent = mergeKeyed(local.recent, remote.recent, {}, (t) => t.playedAt || 0)
    .sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0) || (a.id < b.id ? -1 : 1))
    .slice(0, RECENT_MAX);

  return {
    ...local,
    liked,
    likedGone: sortObj(likedGone),
    playlists,
    playlistsGone: sortObj(playlistsGone),
    albums: sortObj(albums),
    albumsGone: sortObj(albumsGone),
    recent,
    stats: weight(remote.stats) > weight(local.stats) ? remote.stats : local.stats,
    otherStats: remote.otherStats || local.otherStats || {},
  };
}

// ── Firestore document shape ──────────────────────────────────────────────

// The cloud copy leaves out the per-quality URL list (the main URL is kept,
// and songs without one are looked up again when played), so a big library
// stays well under Firestore's 1 MB document limit.
function cloudTrack(t) {
  const { urls, ...rest } = t;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}

export function toCloud(lib, deviceId) {
  return {
    v: 1,
    liked: lib.liked.map(cloudTrack),
    likedGone: sortObj(lib.likedGone),
    playlists: lib.playlists.map((p) => ({ id: p.id, name: p.name, updatedAt: playlistStamp(p), tracks: (p.tracks || []).map(cloudTrack) })),
    playlistsGone: sortObj(lib.playlistsGone),
    albums: sortObj(lib.albums),
    albumsGone: sortObj(lib.albumsGone),
    recent: lib.recent.map(cloudTrack),
    stats: sortObj({ ...(lib.otherStats || {}), [deviceId]: lib.stats }),
  };
}

export function fromCloud(data, deviceId) {
  const { [deviceId]: mine, ...others } = data?.stats || {};
  return {
    liked: data?.liked || [],
    likedGone: data?.likedGone || {},
    playlists: data?.playlists || [],
    playlistsGone: data?.playlistsGone || {},
    albums: data?.albums || {},
    albumsGone: data?.albumsGone || {},
    recent: data?.recent || [],
    stats: { ...EMPTY_STATS, ...(mine || {}) },
    otherStats: others,
  };
}

/** JSON with object keys sorted at every level (Firestore doesn't keep key order). */
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** A stable fingerprint of what would be written, to skip no-op writes. */
export const cloudSignature = (lib, deviceId) => stable(toCloud(lib, deviceId));

/** Fingerprint without the listening stats, which change every few seconds while playing. */
export const contentSignature = (lib, deviceId) => {
  const { stats, ...rest } = toCloud(lib, deviceId);
  return stable(rest);
};

/** A random id for this browser, so its play counts are kept apart from other devices'. */
export function deviceId() {
  const KEY = 'aura.device.v1';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = `d_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'd_unknown';
  }
}
