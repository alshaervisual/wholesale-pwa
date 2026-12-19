// خدمة العامل: تخزين الواجهة للعمل دون اتصال. لا نخزّن أبداً /rest أو /auth (بيانات حيّة/حساسة).
const V = 'v25-mikyal-sale';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'css/tokens.css', 'css/app.css', 'css/design2.css', 'css/mikyal-motion.css', 'css/mikyal-home.css', 'css/mikyal-sale.css', 'js/mikyal-sale.js', 'js/mikyal-sale-data.js', 'js/mikyal-sale-copy.js', 'fonts/mikyal/inter-latin.woff2', 'fonts/mikyal/noto-sans-arabic.woff2', 'js/mikyal-home.js', 'js/mikyal-home-data.js', 'fonts/Tajawal-Regular.ttf', 'fonts/Tajawal-Medium.ttf', 'fonts/Tajawal-Bold.ttf', 'js/app.js', 'js/api.js', 'js/idb.js', 'js/sync.js', 'js/util.js', 'js/data.js', 'js/ui.js', 'js/docs.js', 'js/views.js', 'js/importer.js', 'js/sheetimport.js', 'js/invoicedoc.js', 'js/barcodes.js', 'js/icons.js', 'js/fields.js', 'js/scanner.js', 'js/export.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/rest/') || u.pathname.startsWith('/auth/') || u.pathname.endsWith('config.json')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
