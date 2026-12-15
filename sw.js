const cacheName = 'watashi-no-nikki-v13';
const shell = ['./', './index.html', './style.css?v=stickers-v4', './diary.js?v=stickers-v4', './stickers.js?v=stickers-v4', './stickers.css?v=stickers-v4', './chiikawa-sticker.png', './hachiware-sticker.png', './usagi-sticker.png', './chiikawa-moods.png', './hachiware-moods.png', './usagi-moods.png', './momonga-moods.png', './kurimanju-moods.png', './shisa-moods.png', './rakko-moods.png?v=stickers-v4', './kani-moods.png', './deco-daily.png', './deco-weather.png', './deco-vibe.png', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys
      .filter(key => key.startsWith('watashi-no-nikki-') && key !== cacheName)
      .map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('./index.html')));
    return;
  }
  if (shell.some(path => new URL(path, self.location).href === request.url)) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  }
});
