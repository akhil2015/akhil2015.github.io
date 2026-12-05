/* Offline support. build.sh replaces the version and the asset list. */
var VERSION = '20261206005145', ASSETS = ["./", "AUDIO_REQUESTS.md", "CHARACTERS.md", "IMPROVEMENTS.md", "ROSTER.md", "UI_HANDOFF.md", "UI_REQUESTS.md", "css/style.css", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/og-image.png", "index.html", "js/ai.js", "js/arenas.js", "js/audio.js", "js/chars/brakka.js", "js/chars/duna.js", "js/chars/hask.js", "js/chars/jinx.js", "js/chars/kestrel.js", "js/chars/linsao.js", "js/chars/mara.js", "js/chars/ren.js", "js/chars/rook.js", "js/chars/sable.js", "js/game.js", "js/input.js", "js/lb-config.js", "js/lb.js", "js/mp-config.js", "js/music.js", "js/net.js", "js/pose.js", "js/pwa.js", "js/render.js", "js/sim.js", "js/ui.js", "manifest.webmanifest"];
var PREFIX = 'game:' + self.registration.scope + ':', CACHE = PREFIX + VERSION;   // per game, so the two games never evict each other
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;          // leaderboard: always live
  var cdn = /(cdnjs\.cloudflare|cdn\.jsdelivr)\.net$/.test(url.hostname);       // versioned libraries: cache first
  var font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !cdn && !font) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: url.origin === location.origin }).then(function (hit) {
      var net = fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; });
      if (cdn && hit) return hit;                                                     // versioned libraries: cache first
      // own files + fonts: network first (always fresh after a deploy), cache when offline
      return net.catch(function () { return hit || (req.mode === 'navigate' ? c.match('./') : Response.error()); });
    });
  }));
});
