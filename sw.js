// Funcionamiento sin conexión: guarda la app en el celular y sirve la última versión si no hay señal.
const V = 'ips-v1';
const APP = ['./', 'index.html', 'programacion.html', 'styles.css', 'config.js', 'app.js', 'data.js', 'logic.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(APP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // Datos de Firebase en tiempo real: los maneja el propio SDK (tiene su caché sin conexión).
  if (u.hostname.endsWith('googleapis.com') && !u.pathname.includes('/documents/publico/')) return;
  if (u.hostname.includes('firebaseapp.com') || u.hostname.includes('google.com')) return;
  // Propios archivos y programación pública: red primero, y si no hay señal, la copia guardada.
  e.respondWith(fetch(r).then(res => { if (res.ok && (u.origin === location.origin || u.hostname === 'www.gstatic.com' || u.hostname.endsWith('googleapis.com') || u.hostname === 'fonts.gstatic.com')) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: u.origin === location.origin && u.pathname.endsWith('.html') }).then(m => m || caches.match('index.html'))));
});
