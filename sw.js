const cacheName = 'watashi-no-nikki-v9';
const shell = ['./', './index.html', './style.css', './diary.js?v=sticker-motion', './stickers.js?v=sticker-motion', './stickers.css?v=sticker-motion', './chiikawa-sticker.png', './hachiware-sticker.png', './usagi-sticker.png', './chiikawa-moods.png', './hachiware-moods.png', './usagi-moods.png', './momonga-moods.png', './kurimanju-moods.png', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)));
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
