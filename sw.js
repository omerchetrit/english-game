/* Offline cache for the installable version (GitHub Pages / any https host). */
var C = 'spellcity-v13';
var FILES = ['./', './index.html', './css/game.css', './js/words.js', './js/analyzer.js', './js/store.js', './js/economy.js', './js/audio.js', './js/scene.js', './js/scene3d.js', './models/car.json', './models/car-lod.json', './models/gt.json', './models/gt-lod.json', './models/classic.json', './models/env-night.json', './models/env-sunset.json', './models/env-dawn.json', './js/coach.js', './js/app.js', './manifest.webmanifest', './icons/icon.svg'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(FILES); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== C; }).map(function (x) { return caches.delete(x); })); })); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(C).then(function (c) { c.put(e.request, copy); }); return r;
  }).catch(function () { return caches.match(e.request); }));
});
