// "Play Something": a fresh queue from the listener's own taste.
//
// Taste comes from the library's per-song record (stats.tracks: plays,
// seconds heard, last played), liked songs and recent plays:
//
//   mostly   how many times a song was played
//   long     how many minutes of it were heard, and whether it was played
//            through (skips barely count)
//   latest   how recently, fading over a couple of weeks
//
// From that, each press builds a new mix in the chosen languages:
//
//   ~40%  songs like a few favourites (JioSaavn song radio), seeds picked at
//         random by weight, so each press starts somewhere different
//   ~25%  more from the top artists (artist search)
//   ~20%  something new: trending / new releases not heard yet
//   ~15%  old favourites to come back to
//
// Songs from the last couple of presses and the last 30 plays are left out
// (except the favourites slice), and one artist never plays twice in a row.
// With no history yet it falls back to charts, trending and language hits,
// still varied per press.

const DAY = 864e5;
const LAST_KEY = 'aura.forYou.last.v1';
const LAST_TTL = 6 * 60 * 60e3;

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** `n` distinct items picked at random, each in proportion to its `weight`. */
export function weightedSample(items, n, weight = (x) => x.score) {
  const pool = items.filter((x) => weight(x) > 0);
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, x) => s + weight(x), 0);
    let r = Math.random() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= weight(pool[i]);
      if (r <= 0) break;
    }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

const firstArtist = (t) => (t?.artist || t?.channel || '').split(',')[0].trim();

/**
 * Scores songs and artists from the library. Pure: pass `now` to test.
 * Returns { songs: [{id, score, a, l, track?}], artists: [{name, score}], empty }.
 */
export function tasteProfile({ stats, liked = [], recent = [], languages = [] }, now = Date.now()) {
  const inLang = (l) => !l || !languages.length || languages.includes(String(l).toLowerCase());
  const recency = (t) => Math.exp(-Math.max(0, now - (t || 0)) / (14 * DAY));
  const byId = new Map();
  const objects = new Map([...recent, ...liked].map((t) => [t.id, t]));

  for (const [id, r] of Object.entries(stats?.tracks || {})) {
    if (!inLang(r.l)) continue;
    const plays = r.p || 0;
    const sec = r.s || 0;
    // How much of the song was heard per play (unknown length: ~2.5 min).
    const completion = Math.min(1, sec / Math.max(1, plays * (r.d || 150)));
    // Mostly skipped: not a taste signal (and a weak one even when repeated).
    if (plays && completion < 0.25 && plays < 6) continue;
    const skipPenalty = completion < 0.25 ? 0.2 : 1;
    const score = (Math.log1p(sec / 60) * 2 + Math.log1p(plays)) * (0.4 + completion) * (0.3 + recency(r.t)) * skipPenalty;
    byId.set(id, { id, score, a: r.a, l: r.l, track: objects.get(id) });
  }
  // Likes are a strong signal on their own.
  for (const t of liked) {
    if (!inLang(t.language)) continue;
    const cur = byId.get(t.id) || { id: t.id, score: 0, a: firstArtist(t), l: t.language, track: t };
    byId.set(t.id, { ...cur, track: t, score: cur.score + 2.5 * (0.5 + recency(t.likedAt)) });
  }
  // Very recent plays nudge the mix toward the current mood.
  for (const t of recent.slice(0, 10)) {
    if (!inLang(t.language)) continue;
    const cur = byId.get(t.id) || { id: t.id, score: 0, a: firstArtist(t), l: t.language, track: t };
    byId.set(t.id, { ...cur, track: cur.track || t, score: cur.score + 1.2 * recency(t.playedAt) });
  }

  const songs = [...byId.values()].filter((s) => s.score > 0).sort((x, y) => y.score - x.score);
  const artistScore = new Map();
  for (const s of songs) if (s.a) artistScore.set(s.a, (artistScore.get(s.a) || 0) + s.score);
  const artists = [...artistScore.entries()]
    .map(([name, score]) => ({ name, score }))
    .sort((x, y) => y.score - x.score);
  return { songs, artists, empty: songs.length === 0 };
}

function readLast() {
  try {
    const { at, ids } = JSON.parse(localStorage.getItem(LAST_KEY)) || {};
    return Date.now() - at < LAST_TTL ? new Set(ids) : new Set();
  } catch {
    return new Set();
  }
}

function rememberLast(queue) {
  try {
    const keep = [...readLast()].slice(-80);
    localStorage.setItem(LAST_KEY, JSON.stringify({ at: Date.now(), ids: [...keep, ...queue.map((t) => t.id)].slice(-120) }));
  } catch {
    /* not remembered: the next press may repeat a little more */
  }
}

/** Interleaves buckets by weight and keeps one artist from playing twice in a row. */
function blend(buckets, size) {
  const out = [];
  const used = new Set();
  const queues = buckets.map((b) => ({ ...b, items: [...b.items] }));
  let guard = 0;
  while (out.length < size && queues.some((q) => q.items.length) && guard++ < size * 20) {
    const live = queues.filter((q) => q.items.length);
    const q = weightedSample(live, 1, (x) => x.weight)[0];
    const prevArtist = firstArtist(out[out.length - 1]);
    let idx = q.items.findIndex((t) => !used.has(t.id) && firstArtist(t) !== prevArtist);
    if (idx < 0) idx = q.items.findIndex((t) => !used.has(t.id));
    if (idx < 0) {
      q.items = [];
      continue;
    }
    const [t] = q.items.splice(idx, 1);
    used.add(t.id);
    out.push(t);
  }
  return out;
}

/**
 * Builds the queue. `api` = { similar(id), search(query, opts), chart(id) },
 * all returning arrays of tracks (and never throwing is not required).
 * `feed` is the home feed ({ trendingSongs, newSongs, charts }).
 * Returns { queue, basedOn: [artist names] }.
 */
export async function buildForYouQueue({ profile, languages = [], feed, recent = [], curated = [], api, size = 40 }) {
  const inLang = (t) => Boolean(t?.id) && (!t.language || !languages.length || languages.includes(String(t.language).toLowerCase()));
  const lastPresses = readLast();
  const recentIds = new Set(recent.slice(0, 30).map((t) => t.id));
  const fresh = (t) => inLang(t) && !lastPresses.has(t.id) && !recentIds.has(t.id);
  const safe = (p) => Promise.resolve(p).catch(() => []);
  const fromFeed = [...(feed?.trendingSongs || []), ...(feed?.newSongs || [])];

  if (profile.empty) {
    // New listener: a different own-language chart each time, trending, and
    // a random page of language hits.
    const charts = (feed?.charts || []).filter((c) => languages.some((l) => (c.title || '').toLowerCase().includes(l)));
    const chart = shuffle(charts)[0];
    const page = 1 + Math.floor(Math.random() * 3);
    const [chartSongs, ...hits] = await Promise.all([
      chart ? safe(api.chart(chart.id)) : [],
      ...languages.slice(0, 3).map((l) => safe(api.search(`${l} hits`, { page }))),
    ]);
    const pool = [...(chartSongs || []), ...fromFeed, ...hits.flat(), ...curated];
    const queue = blend([{ weight: 1, items: shuffle(pool.filter(fresh)) }], size);
    const fallback = queue.length >= 8 ? queue : blend([{ weight: 1, items: shuffle(pool.filter(inLang)) }], size);
    rememberLast(fallback);
    return { queue: fallback, basedOn: [] };
  }

  const seeds = weightedSample(profile.songs.slice(0, 15), 3);
  const topArtists = weightedSample(profile.artists.slice(0, 8), 3);
  const [similar, byArtist] = await Promise.all([
    Promise.all(seeds.map((s) => safe(api.similar(s.id)))),
    Promise.all(topArtists.map((a) => safe(api.search(a.name, { page: 1 + Math.floor(Math.random() * 2) })))),
  ]);
  // Only songs actually by that artist (a name search also finds covers and mentions).
  const artistSongs = byArtist.flatMap((list, i) =>
    shuffle((list || []).filter((t) => (t.artist || '').toLowerCase().includes(topArtists[i].name.toLowerCase()))).slice(0, 12)
  );
  const favourites = weightedSample(
    profile.songs.filter((s) => s.track && inLang(s.track)),
    8
  ).map((s) => s.track);

  // Fresh songs first in each source; if a source runs dry (pressed many times
  // in a row, or thin API results) songs from earlier presses follow, but
  // never the last 30 plays.
  const notRecent = (t) => inLang(t) && !recentIds.has(t.id);
  const freshFirst = (list) => [...list.filter(fresh), ...list.filter((t) => notRecent(t) && !fresh(t))];
  const buckets = [
    { weight: 0.4, items: freshFirst(shuffle(similar.flat())) },
    { weight: 0.25, items: freshFirst(artistSongs) },
    { weight: 0.2, items: freshFirst(shuffle(fromFeed)) },
    { weight: 0.15, items: favourites },
  ];
  let queue = blend(buckets, size);
  if (queue.length < 10) {
    // The API is down or empty: anything suitable beats silence.
    queue = blend([...buckets, { weight: 0.3, items: shuffle([...fromFeed, ...curated].filter(inLang)) }], size);
  }
  // Favourites come back during the mix, never as the opener.
  const favIds = new Set(favourites.map((t) => t.id));
  const opener = queue.findIndex((t) => !favIds.has(t.id));
  if (opener > 0) queue = [queue[opener], ...queue.slice(0, opener), ...queue.slice(opener + 1)];
  rememberLast(queue);
  return { queue, basedOn: topArtists.map((a) => a.name) };
}
