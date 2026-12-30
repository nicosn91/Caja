// Guarda la pantalla para poder abrir la caja sin internet. Lo que va a script.google.com nunca se guarda acá.
// En cada versión nueva hay que cambiar el número de CACHE.
var CACHE = 'caja-v1.2';
var ARCHIVOS = ['./', 'index.html', 'estilos.css', 'negocio.js', 'base.js', 'practica.js', 'conexion.js', 'venta.js', 'pedidos.js', 'cierre.js', 'stock.js', 'arranque.js',
  'manifest.webmanifest', 'icon.svg', 'logo.svg', 'icon-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARCHIVOS); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('caja-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(function (r) {
      var copia = r.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copia); });
      return r;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); })
  );
});
