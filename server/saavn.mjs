// Server-side JioSaavn client: the same public web API (www.jiosaavn.com/api.php)
// their own web player calls, ported from the YoloAIO Android app's
// JioSaavnClient.kt. Browsers can't call it directly (no CORS headers, and
// the language cookie `L` can't be set cross-site), so the web app goes
// through /api on this server instead.
import { desDecryptBase64 } from './des.mjs';

const BASE = 'https://www.jiosaavn.com/api.php';
const DECRYPT_KEY = '38346591';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export const LANGUAGES = [
  'telugu', 'hindi', 'tamil', 'kannada', 'malayalam', 'english', 'punjabi', 'marathi',
  'bengali', 'bhojpuri', 'gujarati', 'urdu', 'haryanvi', 'rajasthani', 'odia', 'assamese',
];
const QUALITIES = ['96', '160', '320'];
const DECADE_CHART = /\b(?:19|20)\d0s\b/;

// ── tiny TTL cache: feeds change slowly, and it keeps us polite to JioSaavn ──
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await fn();
  cache.set(key, { value, until: Date.now() + ttlMs });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return value;
}

export function cleanLanguages(raw) {
  const list = String(raw || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter((s) => LANGUAGES.includes(s));
  return list.length ? list : ['telugu', 'hindi', 'tamil'];
}

async function call(method, params = {}, languages = []) {
  const qs = new URLSearchParams({
    __call: method,
    api_version: '4',
    _format: 'json',
    _marker: '0',
    ctx: 'web6dot0',
    ...params,
  });
  const res = await fetch(`${BASE}?${qs}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      Referer: 'https://www.jiosaavn.com/',
      Cookie: `L=${encodeURIComponent(languages.join(',') || 'english')}; gdpr_acceptance=true; DL=english`,
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`JioSaavn ${method} failed (${res.status})`);
  let text = (await res.text()).trim();
  // The endpoint occasionally wraps the JSON in a JSONP-style "(...)".
  if (text.startsWith('(') && text.endsWith(')')) text = text.slice(1, -1);
  return JSON.parse(text);
}

// ── parsing ──────────────────────────────────────────────────────────────

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', '#039': "'" };
function decodeHtml(s) {
  if (!s) return '';
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, code) => {
    if (ENTITIES[code] !== undefined) return ENTITIES[code];
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return m;
  });
}

const val = (v) => (v === null || v === undefined || v === '' || v === 'null' ? '' : String(v));

function artwork(o) {
  const raw = val(o.image);
  if (!raw) return { small: '', large: '' };
  const fix = (size) => raw.replace(/\d+x\d+(?=\.(jpg|png|webp))/, size).replace(/^http:/, 'https:');
  return { small: fix('150x150'), large: fix('500x500') };
}

/** Decrypted stream URL for each available bitrate, best-effort. */
function streamUrls(more) {
  const enc = val(more.encrypted_media_url);
  if (!enc) return null;
  let url;
  try {
    url = desDecryptBase64(enc, DECRYPT_KEY);
  } catch {
    return null;
  }
  // Same normalisation as the Android app: https, and the AAC CDN host.
  url = url.replace(/^http:\/\//, 'https://').replace('https://h.saavncdn.com', 'https://aac.saavncdn.com');
  const m = url.match(/_(\d+)\.mp4/);
  if (!m) return { '160': url };
  const out = {};
  for (const q of QUALITIES) {
    if (q === '320' && val(more['320kbps']) !== 'true') continue;
    out[q] = url.replace(/_\d+\.mp4/, `_${q}.mp4`);
  }
  return out;
}

function primaryArtists(more) {
  const fromMap = (more.artistMap?.primary_artists || []).map((a) => decodeHtml(a.name)).filter(Boolean);
  return fromMap.length ? fromMap.join(', ') : decodeHtml(val(more.primary_artists));
}

export function parseSong(o, quality = '160') {
  if (!o || (o.type && o.type !== 'song')) return null;
  const id = val(o.id);
  const more = o.more_info;
  if (!id || !more) return null;
  const urls = streamUrls(more);
  if (!urls) return null;
  const { small, large } = artwork(o);
  const artist = primaryArtists(more) || decodeHtml(val(o.subtitle).split(' - ')[0]) || 'Unknown artist';
  return {
    id,
    title: decodeHtml(val(o.title) || val(o.song) || val(o.name)) || 'Untitled',
    artist,
    channel: artist,
    album: decodeHtml(val(more.album)),
    albumId: val(more.album_id),
    artists: (more.artistMap?.primary_artists || [])
      .filter((a) => val(a.id))
      .map((a) => ({ id: val(a.id), name: decodeHtml(a.name), image: artwork(a).large })),
    language: val(o.language),
    year: val(o.year),
    releaseDate: val(more.release_date),
    durationSec: Number(val(more.duration)) || 0,
    thumbnail: large,
    thumbnailSmall: small,
    playCount: Number(val(o.play_count)) || 0,
    url: urls[quality] || urls['160'] || Object.values(urls)[0],
    urls,
    permaUrl: val(o.perma_url),
  };
}

function parseAlbum(o) {
  const id = val(o?.id);
  if (!id) return null;
  const more = o.more_info || {};
  const { small, large } = artwork(o);
  // Feed albums often leave primary_artists empty and list the composer under
  // artists[] (role "music"), as the Android client notes.
  const map = more.artistMap || {};
  const all = map.artists || [];
  const music = all.filter((a) => a.role === 'music');
  const pickList = [map.primary_artists, music, all].find((l) => Array.isArray(l) && l.length) || [];
  const artistsFromMap = pickList.map((a) => decodeHtml(a.name)).filter(Boolean);
  return {
    type: 'album',
    id,
    title: decodeHtml(val(o.title) || val(o.name)) || 'Untitled album',
    artist: (decodeHtml(val(more.music) || val(o.subtitle)) || [...new Set(artistsFromMap)].slice(0, 3).join(', ') || 'Various artists')
      .replace(/\s*,\s*/g, ', '),
    language: val(o.language),
    year: val(o.year) || val(more.release_date).slice(0, 4),
    songCount: Number(val(more.song_count)) || 0,
    image: large,
    imageSmall: small,
    releaseDate: val(more.release_date),
  };
}

function parsePlaylist(o) {
  const id = val(o?.id);
  if (!id) return null;
  const more = o.more_info || {};
  const { small, large } = artwork(o);
  return {
    type: 'playlist',
    id,
    title: decodeHtml(val(o.title) || val(o.listname) || val(o.name)) || 'Untitled playlist',
    curator: decodeHtml(val(more.firstname) || val(o.subtitle)) || 'JioSaavn',
    songCount: Number(val(more.song_count) || val(o.count) || val(o.list_count)) || 0,
    image: large,
    imageSmall: small,
  };
}

const uniqueBy = (items, key) => {
  const seen = new Set();
  return items.filter((x) => {
    const k = key(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** Same song re-released on several albums: keep the first (most relevant). */
function dedupeSongs(songs) {
  return uniqueBy(uniqueBy(songs, (s) => s.id), (s) =>
    `${s.title.toLowerCase().replace(/\s*\(.*?\)\s*/g, '').trim()}|${s.artist.toLowerCase()}`
  );
}

// ── public API ───────────────────────────────────────────────────────────

export async function searchSongs({ q, page = 1, limit = 30, languages, quality }) {
  const query = String(q || '').trim();
  if (!query) return { items: [], more: false };
  return cached(`s:${query}:${page}:${limit}:${languages}:${quality}`, 10 * 60e3, async () => {
    const data = await call('search.getResults', { q: query, n: String(limit), p: String(page) }, languages);
    const raw = data.results || [];
    return { items: dedupeSongs(raw.map((r) => parseSong(r, quality)).filter(Boolean)), more: raw.length >= limit };
  });
}

export async function searchAlbums({ q, page = 1, limit = 20, languages }) {
  const query = String(q || '').trim();
  if (!query) return { items: [] };
  return cached(`sa:${query}:${page}:${limit}:${languages}`, 10 * 60e3, async () => {
    const data = await call('search.getAlbumResults', { q: query, n: String(limit), p: String(page) }, languages);
    return { items: (data.results || []).map(parseAlbum).filter(Boolean) };
  });
}

export async function searchPlaylists({ q, page = 1, limit = 20, languages }) {
  const query = String(q || '').trim();
  if (!query) return { items: [] };
  return cached(`sp:${query}:${page}:${limit}:${languages}`, 10 * 60e3, async () => {
    const data = await call('search.getPlaylistResults', { q: query, n: String(limit), p: String(page) }, languages);
    return { items: (data.results || []).map(parsePlaylist).filter(Boolean) };
  });
}

/** Fresh details (and stream URLs) for one or more song ids. Not cached. */
export async function songs(ids, quality) {
  const list = ids.filter(Boolean).slice(0, 50);
  if (!list.length) return [];
  const data = await call('song.getDetails', { pids: list.join(',') });
  const raw = Array.isArray(data.songs) ? data.songs : Object.values(data).filter((x) => x && typeof x === 'object');
  return raw.map((r) => parseSong(r, quality)).filter(Boolean);
}

export async function album(id, quality) {
  return cached(`al:${id}:${quality}`, 60 * 60e3, async () => {
    const data = await call('content.getAlbumDetails', { albumid: id });
    return {
      ...parseAlbum({ ...data, id: data.id || id }),
      songs: (data.list || data.songs || []).map((r) => parseSong(r, quality)).filter(Boolean),
    };
  });
}

export async function playlist(id, quality, limit = 50) {
  return cached(`pl:${id}:${quality}:${limit}`, 30 * 60e3, async () => {
    const data = await call('playlist.getDetails', { listid: id, n: String(limit), p: '1' });
    return {
      ...parsePlaylist({ ...data, id: data.id || id }),
      songs: dedupeSongs((data.list || data.songs || []).map((r) => parseSong(r, quality)).filter(Boolean)),
    };
  });
}

export async function artist(id, quality) {
  return cached(`ar:${id}:${quality}`, 60 * 60e3, async () => {
    const data = await call('artist.getArtistPageDetails', { artistId: id, n_song: '30', n_album: '12', page: '0', category: '', sort_order: '' });
    return {
      id,
      name: decodeHtml(val(data.name)),
      image: artwork(data).large,
      followers: Number(val(data.follower_count)) || 0,
      songs: dedupeSongs((data.topSongs || []).map((r) => parseSong(r, quality)).filter(Boolean)),
      albums: (data.topAlbums || []).map(parseAlbum).filter(Boolean),
    };
  });
}

/**
 * JioSaavn's home feed for the chosen languages: trending, new releases and
 * live charts (decade throwback charts dropped, as in the Android app).
 */
export async function home(languages, quality) {
  return cached(`home:${languages}:${quality}`, 20 * 60e3, async () => {
    const data = await call('webapi.getLaunchData', {}, languages);
    const pick = (arr) => (Array.isArray(arr) ? arr : []);
    const trending = pick(data.new_trending);
    const fresh = pick(data.new_albums);
    return {
      trendingSongs: dedupeSongs(trending.map((x) => parseSong(x, quality)).filter(Boolean)),
      trendingAlbums: trending.filter((x) => x.type === 'album').map(parseAlbum).filter(Boolean),
      trendingPlaylists: trending.filter((x) => x.type === 'playlist').map(parsePlaylist).filter(Boolean),
      newSongs: dedupeSongs(fresh.map((x) => parseSong(x, quality)).filter(Boolean)),
      newAlbums: fresh.filter((x) => x.type === 'album').map(parseAlbum).filter(Boolean),
      charts: pick(data.charts).map(parsePlaylist).filter((p) => p && !DECADE_CHART.test(p.title)),
      topPlaylists: pick(data.top_playlists).map(parsePlaylist).filter(Boolean),
    };
  });
}

/**
 * Songs similar to `id`, for autoplay after the queue runs out. Same order as
 * the Android app: JioSaavn's song station ("song radio", genuinely related
 * songs) first, `reco.getreco` (mostly this week's trending) as a fallback.
 */
export async function recommendations(id, quality, languages) {
  return cached(`reco:${id}:${quality}`, 60 * 60e3, async () => {
    let fromStation = [];
    try {
      const st = await call(
        'webradio.createEntityStation',
        { entity_id: JSON.stringify([id]), entity_type: 'queue', freemium: '0', ctx: 'android' },
        languages
      );
      if (val(st.stationid)) {
        const data = await call('webradio.getSong', { stationid: st.stationid, k: '20', next: '1', ctx: 'android' }, languages);
        fromStation = Object.values(data || {})
          .map((x) => (x && typeof x === 'object' ? parseSong(x.song, quality) : null))
          .filter(Boolean);
      }
    } catch {
      /* fall through to reco */
    }
    let fromReco = [];
    if (fromStation.length < 5) {
      try {
        const data = await call('reco.getreco', { pid: id, ctx: 'android' }, languages);
        const raw = Array.isArray(data) ? data : data?.[id] || [];
        fromReco = raw.map((r) => parseSong(r, quality)).filter(Boolean);
      } catch {
        /* nothing similar, autoplay just stops */
      }
    }
    return dedupeSongs([...fromStation, ...fromReco]).filter((s) => s.id !== id);
  });
}

export { QUALITIES };
