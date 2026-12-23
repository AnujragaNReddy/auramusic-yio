// Beat analyser for the player.
//
// Listens to what the <audio> element is playing with the Web Audio API,
// and once per animation frame publishes:
//
//   level   overall loudness, 0..1
//   bass / mid / treble   band energies, 0..1
//   beat    a pulse that jumps to 1 on each detected beat and decays to 0
//   bpm     a running tempo estimate (0 until it has enough beats)
//   freq / wave   raw spectrum and waveform bytes, for visualizers
//
// Beat detection is spectral flux on the bass band against an adaptive
// threshold (mean + k·σ over the last ~0.7 s), with a refractory period, so
// it follows kicks and bass hits rather than a fixed clock.
//
// Playback safety: where the browser can (Chrome, Edge) we analyse a
// *capture* of the element's output, so the audio itself never goes through
// the AudioContext. If the context is ever suspended, only the visuals stop
// and the music keeps playing. Elsewhere (Firefox, desktop Safari) the
// element is routed through the context, which is created during the tap
// that starts playback. iOS is skipped: it pauses routed audio in the
// background.

const subs = new Set();
const state = {
  active: false, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, isBeat: false, bpm: 0,
  // The same, auto-gained against the song's recent peak (0..1), so quiet
  // and loud songs move the visuals equally clearly.
  levelN: 0, bassN: 0, gain: 1,
  freq: new Uint8Array(1024), wave: new Uint8Array(2048), binHz: 23.4,
};

let ctx = null;
let analyser = null;
let source = null;
let stream = null;
let audioEl = null;
let mode = '';
let raf = 0;
let lastT = 0;
let prevBass = null;
const fluxHist = [];
let lastBeatAt = 0;
let silentFrames = 0;
let peak = 0.2;
let peakBass = 0.3;
const beatTimes = [];

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isFirefox = () => /firefox/i.test(navigator.userAgent);

export function beatSupported() {
  return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext) && !isIOS();
}

// Chrome gives the capture a new audio track whenever the element's source
// changes (every new song), and the old track goes silent. So on each new
// song we take a fresh capture and hook the analyser to its live track,
// waiting for the track if it isn't there yet.
function connectStream(force = false) {
  if (!ctx || mode !== 'stream' || !audioEl) return;
  try {
    if (force || !stream) {
      stream?.removeEventListener('addtrack', onAddTrack);
      stream = audioEl.captureStream();
      stream.addEventListener('addtrack', onAddTrack);
    }
    const tracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
    const track = tracks[tracks.length - 1];
    if (!track || (source && source.__track === track)) return;
    source?.disconnect();
    source = ctx.createMediaStreamSource(new MediaStream([track]));
    source.__track = track;
    source.connect(analyser);
    track.addEventListener('ended', () => connectStream(true), { once: true });
  } catch {
    /* no audio track yet; addtrack / the watchdog retries */
  }
}
function onAddTrack() {
  connectStream(false);
}
let lastSrc = '';
function onPlaying() {
  const src = audioEl?.currentSrc || '';
  connectStream(src !== lastSrc);
  lastSrc = src;
}

/** Wires the analyser to the audio element. Call from a user gesture. */
export function attachBeat(audio) {
  if (!beatSupported() || !audio) return;
  if (ctx) {
    resumeBeat();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.55;
    state.freq = new Uint8Array(analyser.frequencyBinCount);
    state.wave = new Uint8Array(analyser.fftSize);
    state.binHz = ctx.sampleRate / analyser.fftSize;
    audioEl = audio;
    if (typeof audio.captureStream === 'function' && !isFirefox()) {
      mode = 'stream';
      // Keep the graph pulled without making a second copy audible.
      const mute = ctx.createGain();
      mute.gain.value = 0;
      analyser.connect(mute).connect(ctx.destination);
      audio.addEventListener('playing', onPlaying);
      audio.addEventListener('loadstart', () => (lastSrc = ''));
      onPlaying();
    } else {
      mode = 'element';
      source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(ctx.destination);
    }
    audio.addEventListener('play', resumeBeat);
    audio.addEventListener('playing', () => {
      resumeBeat();
      startLoop();
    });
    resumeBeat();
    startLoop();
  } catch {
    ctx = null;
    analyser = null;
  }
}

export function resumeBeat() {
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function subscribeBeat(fn) {
  subs.add(fn);
  startLoop();
  return () => subs.delete(fn);
}

export const getBeatState = () => state;

function bandAvg(arr, fromHz, toHz) {
  const a = Math.max(1, Math.floor(fromHz / state.binHz));
  const b = Math.min(arr.length - 1, Math.ceil(toHz / state.binHz));
  let sum = 0;
  for (let i = a; i <= b; i++) sum += arr[i];
  return sum / ((b - a + 1) * 255);
}

function estimateBpm(now) {
  beatTimes.push(now);
  while (beatTimes.length > 24) beatTimes.shift();
  if (beatTimes.length < 6) return;
  const gaps = [];
  for (let i = 1; i < beatTimes.length; i++) {
    let g = beatTimes[i] - beatTimes[i - 1];
    if (g < 250 || g > 2000) continue;
    // Fold double/half-time gaps into one beat length (≈ 70–180 bpm).
    while (g < 333) g *= 2;
    while (g > 857) g /= 2;
    gaps.push(g);
  }
  if (gaps.length < 4) return;
  gaps.sort((x, y) => x - y);
  const bpm = 60000 / gaps[Math.floor(gaps.length / 2)];
  state.bpm = state.bpm ? Math.round(state.bpm * 0.8 + bpm * 0.2) : Math.round(bpm);
}

function frame(t) {
  raf = 0;
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  const playing = Boolean(audioEl && !audioEl.paused && ctx && ctx.state === 'running');
  state.active = playing;
  state.isBeat = false;

  if (playing) {
    analyser.getByteFrequencyData(state.freq);
    analyser.getByteTimeDomainData(state.wave);
    const f = state.freq;
    state.bass = bandAvg(f, 40, 160);
    state.mid = bandAvg(f, 300, 2000);
    state.treble = bandAvg(f, 4000, 11000);
    state.level = bandAvg(f, 30, 11000);

    // Auto-gain: follow the recent peak, falling back slowly.
    peak = Math.max(peak * 0.997, state.level, 0.06);
    peakBass = Math.max(peakBass * 0.997, state.bass, 0.08);
    state.gain = 0.5 / peak;
    state.levelN = Math.min(1, state.level / peak);
    state.bassN = Math.min(1, state.bass / peakBass);

    // Watchdog: playing but the analyser hears nothing for ~1 s, so the
    // capture went stale (e.g. a source change we missed). Re-capture.
    if (mode === 'stream' && state.level === 0 && audioEl.currentTime > 0.5) {
      if (++silentFrames > 60) {
        silentFrames = 0;
        connectStream(true);
      }
    } else silentFrames = 0;

    // Spectral flux over the bass bins.
    const a = Math.max(1, Math.floor(40 / state.binHz));
    const b = Math.ceil(160 / state.binHz);
    if (!prevBass) prevBass = new Float32Array(b + 1);
    let flux = 0;
    for (let i = a; i <= b; i++) {
      const d = f[i] - prevBass[i];
      if (d > 0) flux += d;
      prevBass[i] = f[i];
    }
    fluxHist.push(flux);
    if (fluxHist.length > 43) fluxHist.shift();
    const mean = fluxHist.reduce((s, v) => s + v, 0) / fluxHist.length;
    const sd = Math.sqrt(fluxHist.reduce((s, v) => s + (v - mean) ** 2, 0) / fluxHist.length);
    const now = performance.now();
    if (fluxHist.length > 10 && flux > mean + 1.4 * sd && flux > 18 && state.bass > 0.25 && now - lastBeatAt > 280) {
      lastBeatAt = now;
      state.isBeat = true;
      state.beat = 1;
      estimateBpm(now);
    }
  } else {
    // Ease everything back to rest when paused.
    state.level *= 0.85;
    state.bass *= 0.85;
    state.mid *= 0.85;
    state.treble *= 0.85;
    state.levelN *= 0.85;
    state.bassN *= 0.85;
    state.freq.forEach((v, i, arr) => (arr[i] = v * 0.85));
    state.wave.fill(128);
  }
  state.beat *= Math.exp(-dt / 0.16);
  if (state.beat < 0.001) state.beat = 0;

  subs.forEach((fn) => fn(state));
  const resting = !playing && state.level < 0.002 && state.beat === 0;
  if (subs.size && !resting) raf = requestAnimationFrame(frame);
  else if (subs.size && resting) subs.forEach((fn) => fn(state)); // one last frame at rest
}

function startLoop() {
  if (!raf && subs.size) {
    lastT = 0;
    raf = requestAnimationFrame(frame);
  }
}

