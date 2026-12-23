// /api/* routes, as a plain (req, res, next) middleware so the same code runs
// inside Vite's dev server (vite.config.js) and the production server
// (server/index.mjs).
import * as saavn from './saavn.mjs';

function send(res, status, body, maxAge = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', maxAge ? `public, max-age=${maxAge}` : 'no-store');
  res.end(JSON.stringify(body));
}

const intIn = (v, min, max, dflt) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

export async function apiHandler(req, res, next) {
  const url = new URL(req.url, 'http://local');
  if (!url.pathname.startsWith('/api/')) return next ? next() : send(res, 404, { error: 'Not found' });
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

  const p = url.searchParams;
  const languages = saavn.cleanLanguages(p.get('lang'));
  const quality = saavn.QUALITIES.includes(p.get('quality')) ? p.get('quality') : '160';
  const page = intIn(p.get('page'), 1, 50, 1);
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const id = parts[1] ? decodeURIComponent(parts[1]) : '';
  const validId = /^[\w-]{1,40}$/.test(id);

  try {
    switch (parts[0]) {
      case 'health':
        return send(res, 200, { ok: true });
      case 'search':
        return send(res, 200, await saavn.searchSongs({ q: p.get('q'), page, limit: intIn(p.get('limit'), 1, 50, 30), languages, quality }), 300);
      case 'search-albums':
        return send(res, 200, await saavn.searchAlbums({ q: p.get('q'), page, languages }), 300);
      case 'search-playlists':
        return send(res, 200, await saavn.searchPlaylists({ q: p.get('q'), page, languages }), 300);
      case 'songs': {
        const ids = String(p.get('ids') || id).split(',').filter((x) => /^[\w-]{1,40}$/.test(x));
        if (!ids.length) return send(res, 400, { error: 'Missing song id' });
        return send(res, 200, { items: await saavn.songs(ids, quality) });
      }
      case 'album':
        if (!validId) return send(res, 400, { error: 'Bad album id' });
        return send(res, 200, await saavn.album(id, quality), 600);
      case 'playlist':
        if (!validId) return send(res, 400, { error: 'Bad playlist id' });
        return send(res, 200, await saavn.playlist(id, quality, intIn(p.get('limit'), 1, 100, 50)), 600);
      case 'artist':
        if (!validId) return send(res, 400, { error: 'Bad artist id' });
        return send(res, 200, await saavn.artist(id, quality), 600);
      case 'home':
        return send(res, 200, await saavn.home(languages, quality), 600);
      case 'reco':
        if (!validId) return send(res, 400, { error: 'Bad song id' });
        return send(res, 200, { items: await saavn.recommendations(id, quality, languages) }, 600);
      default:
        return send(res, 404, { error: 'Unknown endpoint' });
    }
  } catch (err) {
    console.error(`[api] ${url.pathname}${url.search}:`, err.message);
    return send(res, 502, { error: 'Music service unavailable, try again shortly.' });
  }
}
