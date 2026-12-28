/* RiffDeck service worker
 * Strategy:
 *   - App shell (HTML, styles and scripts): versioned cache-first, bump CACHE on each release
 *   - Static assets (manifest, icons): cache-first
 *   - Firebase / YouTube: passthrough (network-only)
 */
const CACHE = 'riffdeck-v3.0-reliability-14.2';
const APP_SHELL = [
  './',
  './index.html',
  './js/app.js',
  './js/core/config.js',
  './js/core/dom.js',
  './js/core/keyboard.js',
  './js/core/state.js',
  './js/core/utils.js',
  './js/data/band.js',
  './js/data/band-drafts.js',
  './js/data/format.js',
  './js/data/library.js',
  './js/music/chords.js',
  './js/music/chord-index.js',
  './js/music/chord-details.js',
  './js/music/guitar.js',
  './js/music/nashville.js',
  './js/player/metronome.js',
  './js/player/position.js',
  './js/player/scroll.js',
  './js/player/song.js',
  './js/player/session.js',
  './js/player/stage.js',
  './js/player/video.js',
  './js/player/wake.js',
  './js/ui/chart.js',
  './js/ui/chord-library.js',
  './js/ui/chord-template.js',
  './js/ui/fretboard.js',
  './js/ui/trainer.js',
  './js/ui/ear.js',
  './js/music/pluck.js',
  './js/ui/editor.js',
  './js/ui/guitar.js',
  './js/ui/import.js',
  './js/ui/library.js',
  './js/ui/navigation.js',
  './js/ui/samples.js',
  './js/ui/setlist.js',
  './js/ui/settings.js',
  './js/ui/view.js',
  './styles/performance.css',
  './styles/chord-library.css',
  './styles/base.css',
  './styles/chart.css',
  './styles/dialogs.css',
  './styles/header.css',
  './styles/library.css',
  './styles/mobile.css',
  './styles/player.css',
  './styles/print.css',
  './styles/responsive.css',
  './styles/stage.css',
  './styles/tokens.css',
  './styles/workspace.css',
  './assets/fonts/ibm-plex-mono-latin-400-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-500-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-600-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-700-normal.woff2',
  './assets/fonts/inter-latin-wght-normal.woff2',
  './personal-sync.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async c => {
      await c.addAll(APP_SHELL.map(path => new Request(new URL(path, self.registration.scope), {cache:'reload'})));
      // Failure to fetch extra readings must not prevent installation.
      const optional = new AbortController();
      const timeout = setTimeout(() => optional.abort(), 5000);
      await Promise.allSettled(['./icons/wave.png','./vendor/latin.js', './vendor/jp-readings.js'].map(url =>
        c.add(new Request(new URL(url, self.registration.scope), {signal:optional.signal}))));
      clearTimeout(timeout);
    })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => ['riffdeck-v1.8','riffdeck-v1.9','riffdeck-v2.0','riffdeck-v2.1','riffdeck-v3-preview1','riffdeck-v3.0-stage-black','riffdeck-v3.0-phase-11','riffdeck-v3.0-clickable-chords','riffdeck-v3.0-play-highlight','riffdeck-v3.0-amber','riffdeck-v3.0-mobile-11.5','riffdeck-v3.0-workspace-11.6','riffdeck-v3.0-personal-11.7','riffdeck-v3.0-stage-11.9','riffdeck-v3.0-chord-library-12.0','riffdeck-v3.0-band-access-12.1','riffdeck-v3.0-band-recovery-12.2','riffdeck-v3.0-parser-stage-12.5','riffdeck-v3.0-trainer-13.0','riffdeck-v3.0-ear-13.1'].includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip cross-origin — Firebase and YouTube go straight to network
  if (url.origin !== self.location.origin) return;

  // Only serve the versioned shell. Never cache query strings or user data.
  const root = new URL(self.registration.scope);
  if (!url.pathname.startsWith(root.pathname)) return;
  const path = './' + url.pathname.slice(root.pathname.length);
  if (!APP_SHELL.includes(path) && !['./icons/wave.png','./vendor/latin.js','./vendor/jp-readings.js'].includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(path === './' ? './index.html' : path);
    if (cached) return cached;
    return fetch(req);
  })());
});
