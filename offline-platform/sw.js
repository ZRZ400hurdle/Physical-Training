const CACHE = 'pt-offline-677a828d253a';
const ASSETS = ["./", "./index.html", "./styles.css", "./data.js", "./typing.js", "./training.js", "./cloud-sync.js", "./app.js", "./offline-pwa.js", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./favicon.ico", "./篮球体能训练工作台_单文件版.html", "./使用说明.txt"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pt-offline-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((cached) => cached || caches.match('./index.html')))
  );
});
