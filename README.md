# Aura

A music streaming webapp for Telugu, Tamil, and Hindi songs — designed to look and feel like nothing else out there. No sidebar-and-grid layout, no corporate red/orange branding. Instead: a mood-reactive "Aura" that recolors the entire UI to match whatever song is playing, a spinning album-art disc instead of a flat player bar, and horizontal "dial rails" you scroll through like tuning a radio instead of static playlist grids.

## Streaming source: JioSaavn's public web API (via a small server)

Search, charts, new releases, albums, playlists, artist pages, "similar songs" and the audio streams all come from JioSaavn's own web API (`www.jiosaavn.com/api.php`), the same endpoints their web player calls. This is the same approach the YoloAIO Android app's Music component uses (`JioSaavnClient.kt`), ported to Node in `server/`:

- Browsers can't call that API directly (no CORS, and the `L` language cookie can't be set cross-site), so the app calls `/api/*` on its own server, which calls JioSaavn.
- Stream URLs arrive DES-encrypted; `server/des.mjs` decrypts them in plain JS (Node's OpenSSL 3 refuses DES without a legacy flag).
- The community mirror `saavn.sumit.co` is kept only as a fallback for search and single-song lookups.

This is unofficial use of JioSaavn's licensed catalog, a legal gray area, and the API can change without notice.

## Stack

- React 18 + Vite: frontend
- `server/`: dependency-free Node server: `/api/*` (JioSaavn) + serves the built app
- A plain HTML5 `<audio>` element: playback engine
- lucide-react icons, Nunito font
- Browser `localStorage`: profile, favorites, playlists, recently played, listening stats (no accounts, no database)

## Running it

```bash
npm install
npm run dev        # http://localhost:5174 (the /api routes run inside Vite)
```

Production:

```bash
npm run build
npm start          # http://localhost:8787 (PORT to change)
```

## Themes

There are 20 themes, picked on first visit and in **Settings → Theme**. A theme is more than colours: each one sets the fonts, corner shape, card style (glass, flat, outline, brutal, pixel, neumorphic, neon, paper, ornate, sketch), sidebar layout, a living background (aurora, starfield, snow, petals, code rain, synthwave grid, spinning vinyl…) and the style of the player's visualizer.

- Definitions: `src/themes/themes.js`. `src/themes/buildTheme.js` turns each one into CSS variables and checks text contrast. `src/styles/themes.css` holds the structural rules.
- Switching theme spreads the new one over the page from where you clicked, in slow motion (View Transitions API, with a fallback wave for other browsers). Settings has a Quick option, and reduced-motion users get an instant switch.
- The saved theme is cached in `localStorage` and applied by `index.html` before first paint, so it never flashes.

## Beat-reactive player

`src/lib/beat.js` analyses the playing audio with the Web Audio API and detects beats (bass spectral flux against an adaptive threshold). It also estimates BPM. The mini player, the right panel, the full-screen player (a cassette whose reels turn with the tape and kick on each beat, wrapped in a spectrum frame with beat ripples, glow and BPM), the dashboard character and the theme backgrounds all react to it. In Chrome and Edge it analyses a captured copy of the stream (re-captured on every song change), so playback never depends on it. Visuals are auto-gained, so quiet songs move as clearly as loud ones. Elsewhere the audio is routed through it; iOS is skipped. It can be turned off in Settings → Visual effects.

## Sign-in: Google or phone (optional)

Sign-in uses Firebase Authentication (Google, or phone number + SMS code behind Firebase's invisible reCAPTCHA). It only turns on when the four `VITE_FIREBASE_*` values are set in `.env` (see `.env.example`); without them no sign-in buttons appear. Enable both providers under Firebase → Authentication → Sign-in method. Signing in puts your name and photo on the profile and syncs your library across devices (below). When deploying, add the site's domain under Firebase → Authentication → Settings → Authorized domains.

### Library sync (Firestore)

Signed in, your liked songs, playlists, saved albums, recent plays and listening stats are kept in Firestore at `libraries/{uid}` and merged live with every device you use. The library still lives in `localStorage` too, so the app works signed out and offline; changes made offline sync on the next connection.

- Removals sync: un-liking or deleting a playlist on one device removes it everywhere (removals are remembered for 90 days).
- Play counts and listening time are kept per device and added together, so two devices never overwrite each other's stats.
- A library made while signed out is merged into the first account that signs in on that browser. Signing in with a different account loads that account's library instead of mixing the two.

Setup, once per Firebase project:
1. Firebase console → Build → **Firestore Database** → Create database (production mode, any region).
2. Firestore → **Rules**: paste the contents of [`firestore.rules`](firestore.rules) and Publish. They let each signed-in user read and write only their own library.

Settings → Profile & account shows the sync state, with a hint if Firestore isn't set up.

## Features

- **Dashboard**: greeting hero, Songs Played / Favorites / Hours Listened / Current Streak, recently played, a Daily Mix that rotates through the live charts for your languages, and "Discover new music" (song radio seeded by what you last played)
- **Discover**: live Top Charts, New Releases and Trending Playlists for your languages, plus the curated mood picks
- **Search**: songs, albums and playlists
- **Album, playlist and artist pages** for anything on JioSaavn (`/collection/:type/:id`)
- **Autoplay**: when the queue ends, similar songs keep playing (JioSaavn song radio, as on Android)
- **Settings**: name, account (Google or phone), 20 themes, visual effects, music languages, sound quality (96/160/320 kbps), autoplay
- **What's new** bell: latest releases in your languages
- Media keys and lock-screen controls (Media Session API)
- Favorites, playlists, queue, Activity page with listening history and top artists

## Known limitations (v1)

- **Sync needs sign-in**: signed out, Liked Songs and playlists live only in this browser's `localStorage`; clearing browser data loses them. Sign in to keep them in Firestore. Edits to the same playlist on two devices at once keep the later one.
- **Waveform is stylized, not real** — the API doesn't expose actual audio waveform data, so the scrubber shows a deterministic pattern seeded by song ID (same song always looks the same) rather than a true waveform.
- **No real masters for most English/Western pop** — see the catalog gap note above.

## Deploying

The app now needs its small Node server (for `/api`), so deploy it as a **web service**, not a static site. `render.yaml` is set up for Render: build `npm install && npm run build`, start `npm start`, health check `/api/health`. Any Node 18+ host works the same way.
