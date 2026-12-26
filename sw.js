/* RiffDeck service worker
 * Strategy:
 *   - App shell (HTML, styles and scripts): network-first, fallback to cache
 *   - Static assets (manifest, icons): cache-first
 *   - Firebase / YouTube: passthrough (network-only)
 */
const CACHE = 'riffdeck-v3.0-personal-11.7';
const APP_SHELL = [
  './',
  './index.html',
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
      await c.addAll(APP_SHELL);
      // Failure to fetch extra readings must not prevent installation.
      await Promise.allSettled(['./icons/wave.png','./vendor/latin.js', './vendor/jp-readings.js'].map(url => c.add(url)));
    })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => ['riffdeck-v1.8','riffdeck-v1.9','riffdeck-v2.0','riffdeck-v2.1','riffdeck-v3-preview1','riffdeck-v3.0-stage-black','riffdeck-v3.0-phase-11','riffdeck-v3.0-clickable-chords','riffdeck-v3.0-play-highlight','riffdeck-v3.0-amber','riffdeck-v3.0-mobile-11.5','riffdeck-v3.0-workspace-11.6'].includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip cross-origin — Firebase and YouTube go straight to network
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML / JS / CSS
  if (req.destination === 'document' || req.destination === 'script' || req.destination === 'style' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match('./index.html')))
    );
    return;
  }

  // Cache-first for everything else (icons, manifest)
  event.respondWith(
    caches.match(req).then((cached) =>
      cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
    )
  );
});
