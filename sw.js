// خدمة العامل: تخزين الواجهة للعمل دون اتصال. لا نخزّن أبداً /rest أو /auth (بيانات حيّة/حساسة).
const V = 'mikyal-language-loading-c01';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'css/tokens.css', 'css/app.css', 'css/design2.css', 'css/mikyal-motion.css', 'css/mikyal-home.css', 'css/mikyal-sale.css', 'css/mikyal-approved.css', 'css/mikyal-entry.css', 'css/mikyal-copy.css', 'css/mikyal-purchase.css', 'js/mikyal-purchase-data.js', 'js/mikyal-purchase-register.js', 'js/mikyal-purchase-detail.js', 'js/mikyal-party-accounts.js', 'js/mikyal-party-statement.js', 'js/mikyal-stock.js', 'js/mikyal-product-profile.js', 'js/mikyal-product-status.js', 'js/mikyal-product-range.js', 'js/mikyal-inventory-reports.js', 'js/mikyal-reports-board.js', 'js/mikyal-report-sources.js', 'js/mikyal-report-validation.js', 'js/mikyal-report-detail-data.js', 'js/mikyal-report-filters.js', 'js/mikyal-report-supplier.js', 'js/mikyal-report-export.js', 'js/mikyal-operation-logs.js', 'js/mikyal-invoice-finder.js', 'js/mikyal-correction-data.js', 'js/mikyal-invoice-correction.js', 'js/mikyal-supplier-payment.js', 'js/mikyal-copy.js', 'js/mikyal-copy-data.js', 'js/mikyal-signature-data.js', 'js/mikyal-signature-settings.js', 'js/mikyal-copy-text.js', 'js/mikyal-copy-paper.js', 'js/mikyal-copy-marks.js', 'js/vendor/qrcode-generator.mjs', 'css/mikyal-register.css', 'js/mikyal-register.js', 'js/mikyal-sale-register-data.js', 'js/mikyal-pilot-ui.js', 'js/mikyal-more.js', 'js/mikyal-workspace-ui.js', 'js/mikyal-sale.js', 'js/mikyal-sale-data.js', 'js/mikyal-sale-copy.js', 'fonts/mikyal/inter-latin.woff2', 'fonts/mikyal/noto-sans-arabic.woff2', 'js/mikyal-home.js', 'js/mikyal-home-data.js', 'fonts/Tajawal-Regular.ttf', 'fonts/Tajawal-Medium.ttf', 'fonts/Tajawal-Bold.ttf', 'js/app.js', 'js/mikyal-loading.js', 'js/api.js', 'js/idb.js', 'js/sync.js', 'js/util.js', 'js/data.js', 'js/ui.js', 'js/docs.js', 'js/views.js', 'js/mikyal-count-value.js', 'js/importer.js', 'js/sheetimport.js', 'js/invoicedoc.js', 'js/barcodes.js', 'js/icons.js', 'js/fields.js', 'js/scanner.js', 'js/export.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
const OPTIONAL_MOTION = ['js/vendor/lottie-light-5.13.0.min.js','icons/motion/mikyal-loading-light.json','icons/motion/mikyal-loading-dark.json'];
const staticURLs = new Set([...ASSETS,...OPTIONAL_MOTION].map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k!==V&&(/^(?:v\d+[-a-z0-9]*|mikyal-apple-v\d+-pilot|mikyal-composite-count-c01)$/.test(k))).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // Dynamic reads, configuration and writes are never cached. A missing JS file never receives HTML.
  const index=new URL('index.html',self.registration.scope); const scope=new URL(self.registration.scope);
  if(e.request.mode==='navigate'&&(u.pathname===scope.pathname||u.pathname===index.pathname)){
    e.respondWith(fetch(e.request).catch(()=>caches.open(V).then(c=>c.match(index.href)).then(r=>r||Response.error())));return;
  }
  if(!staticURLs.has(u.href))return;
  e.respondWith(caches.open(V).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
