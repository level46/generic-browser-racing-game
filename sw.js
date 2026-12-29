// The service worker: makes the game installable and playable offline, in whatever folder it is served from.
// Network first, so updates show at once. The game itself is kept at install; tracks are kept once they have been
// driven, in a cache of their own that outlives new versions. Give CACHE a new number with every change.
const CACHE = 'gbrg-v38';
const DATA = 'gbrg-data';
const SHELL = [
  'play.html', 'style.css', 'slotboard.ttf?v=6', 'vendor/three.module.js', 'vendor/three.core.js', 'data/index.json',
  'src/awake.js', 'src/bikes.js', 'src/bridges.js', 'src/buildings.js', 'src/carparts.js', 'src/cars.js', 'src/champ.js', 'src/classics.js', 'src/coach.js',
  'src/compare.js', 'src/contact.js', 'src/curve.js', 'src/driver.js', 'src/effects.js', 'src/engine-model.js', 'src/engine-road.js', 'src/engine-worker.js',
  'src/engine-worklet.js', 'src/extras.js', 'src/far.js', 'src/film.js', 'src/sky.js', 'src/matter.js', 'src/ground.js', 'src/flora.js', 'src/dust.js', 'src/film-sound.js', 'src/goals.js', 'src/i18n.js', 'src/ideal.js', 'src/input.js', 'src/install.js', 'src/lesson.js',
  'src/main.js', 'src/manga.js', 'src/models.js', 'src/mp4.js', 'src/notes.js', 'src/passing.js', 'src/physics.js', 'src/pitlabel.js', 'src/pitlane.js', 'src/pits.js',
  'src/laws.js', 'src/wheels.js', 'src/prefs.js', 'src/quality.js', 'src/race.js', 'src/real.js', 'src/reel.js', 'src/relief.js', 'src/replay.js', 'src/rig.js', 'src/heat.js', 'src/air.js', 'src/cell.js', 'src/tip.js', 'src/moto.js', 'src/roadside.js', 'src/season.js', 'src/setup.js',
  'src/shapes.js', 'src/shot-hud.js', 'src/shot-worker.js', 'src/solid.js', 'src/sound.js', 'src/stage.js', 'src/stands.js', 'src/strip.js', 'src/track.js',
  'src/tracks.js', 'src/traffic.js', 'src/update.js?v=38', 'src/view.js', 'src/ways.js', 'src/weather.js', 'src/weekend.js', 'src/world.js',
  'manifest.webmanifest', 'logo.svg', 'icon.svg', 'tab.svg', 'icon-192-v4.png', 'icon-512-v4.png', 'icon-maskable-512-v4.png', 'apple-touch-icon.png',
];
const cacheFor = (url) => (url.pathname.startsWith(new URL('data/', self.registration.scope).pathname) && !url.pathname.endsWith('/index.json') ? DATA : CACHE);

// Only what really was asked for (no redirect, no HTML in place of a script).
const ok = (req, res) => res && res.ok && !res.redirected && res.type === 'basic'
  && (req.mode === 'navigate' || !(res.headers.get('content-type') || '').includes('text/html'));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (p) => {
      try {
        const req = new Request(new URL(p, self.registration.scope), { cache: 'reload', credentials: 'same-origin' });
        const res = await fetch(req);
        // The page itself is HTML, everything else must not be.
        if (p === 'play.html' ? res.ok && !res.redirected : ok(req, res)) await cache.put(req, res);
      } catch { /* offline: skip */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== DATA && k.startsWith('gbrg-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const home = new URL('play.html', self.registration.scope);
  // Of the pages only the game is kept, whatever its ?query.
  if (req.mode === 'navigate' && url.pathname !== home.pathname) return;
  const key = req.mode === 'navigate' ? home.href : req;
  e.respondWith((async () => {
    try {
      const res = await (cacheFor(url) === DATA ? fetch(req) : fetch(req, { cache: 'no-cache' }));      // always ask whether it is still the newest: a tab brought back would else take its old page from the browser's store
      if (ok(req, res)) {
        const copy = res.clone();
        e.waitUntil(caches.open(cacheFor(url)).then((c) => c.put(key, copy)).catch(() => { /* storage full */ }));
      }
      return res;
    } catch {
      return (await caches.match(key)) || Response.error();
    }
  })());
});
