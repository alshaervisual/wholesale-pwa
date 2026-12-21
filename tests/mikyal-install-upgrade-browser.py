"""Check a previously installed service worker refreshes a 10-minute-old app shell."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import re,threading
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]; NEW=re.search(r"const V = '([^']+)'",(ROOT/'sw.js').read_text())[1]; STATE={'old':True}; EVENTS=[]
OFFLINE_SHELL=re.search(r"const OFFLINE_SHELL = '([^']+)'",(ROOT/'sw.js').read_text())[1]
OLD_NAME='اسم التطبيق القديم'
OLD_INDEX=f'''<!doctype html><meta charset="utf-8"><title>{OLD_NAME}</title><link rel="manifest" href="manifest.webmanifest"><script>navigator.serviceWorker.register('sw.js');</script><h1>{OLD_NAME}</h1>'''.encode()
OLD_WORKER=b'''const V='mikyal-composite-count-c01';self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(['./','index.html','manifest.webmanifest'])).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.open(V).then(c=>c.match(new URL('index.html',location.href).href))));});'''
class H(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
 def end_headers(self):self.send_header('Cache-Control','max-age=600');super().end_headers()
 def reply(self,d,m):self.send_response(200);self.send_header('Content-Type',m);self.send_header('Content-Length',str(len(d)));self.end_headers();self.wfile.write(d)
 def do_GET(self):
  path=self.path.split('?')[0];EVENTS.append((self.path,STATE['old'],self.headers.get('Cache-Control')))
  if path=='/config.json':return self.reply(b'{"supabaseUrl":"/stub","supabaseAnonKey":"fixture-only"}','application/json')
  if STATE['old']:
   if path in ('/','/index.html'):return self.reply(OLD_INDEX,'text/html;charset=utf-8')
   if path=='/sw.js':return self.reply(OLD_WORKER,'application/javascript')
   if path=='/manifest.webmanifest':return self.reply(('{"name":"'+OLD_NAME+'"}').encode(),'application/manifest+json')
  try:return super().do_GET()
  except (BrokenPipeError,ConnectionResetError):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=b.new_context(reduced_motion='reduce');p=c.new_page();
  p.goto(origin+'/index.html');p.wait_for_function('!!navigator.serviceWorker.controller');assert p.title()==OLD_NAME;assert p.evaluate("caches.has('mikyal-composite-count-c01')")
  p.evaluate("caches.open('mikyal-purchase-draft-locale-c01')")
  p.evaluate("caches.open('mikyal-classic-return-locale-c01')")
  if NEW!='mikyal-ibm-arabic-font-c01':p.evaluate("caches.open('mikyal-ibm-arabic-font-c01')")
  if NEW!='mikyal-classic-payment-locale-c01' and 'mikyal-classic-payment-locale-c01' in (ROOT/'sw.js').read_text():p.evaluate("caches.open('mikyal-classic-payment-locale-c01')")
  if NEW in ('mikyal-classic-doc-locale-c01','mikyal-correction-locale-c01'):p.evaluate("caches.open('mikyal-classic-thermal-footer-c01')")
  if NEW=='mikyal-correction-locale-c01':p.evaluate("caches.open('mikyal-classic-doc-locale-c01')")
  if NEW=='mikyal-classic-sale-edit-locale-c01':p.evaluate("caches.open('mikyal-correction-locale-c01')")
  if NEW=='mikyal-product-scan-c01':p.evaluate("caches.open('mikyal-classic-sale-edit-locale-c01')")
  if NEW=='mikyal-classic-statement-locale-c01':p.evaluate("caches.open('mikyal-product-scan-c01')")
  if NEW=='mikyal-standalone-payment-locale-c01':p.evaluate("caches.open('mikyal-classic-statement-locale-c01')")
  if NEW in ('mikyal-classic-finance-core-locale-c01','mikyal-classic-finance-controls-locale-c01','mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):p.evaluate("caches.open('mikyal-standalone-payment-locale-c01')")
  if NEW in ('mikyal-classic-finance-controls-locale-c01','mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):p.evaluate("caches.open('mikyal-classic-finance-core-locale-c01')")
  if NEW in ('mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):p.evaluate("caches.open('mikyal-classic-finance-controls-locale-c01')")
  if NEW in ('mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):p.evaluate("caches.open('mikyal-classic-finance-people-locale-c01')")
  if NEW in ('mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):p.evaluate("caches.open('mikyal-classic-reports-locale-c01')")
  if NEW=='mikyal-context-actions-locale-c02':p.evaluate("caches.open('mikyal-context-actions-locale-c01')")
  if NEW=='mikyal-classic-products-locale-c01':p.evaluate("caches.open('mikyal-classic-catalog-admin-locale-c01')")
  if NEW=='mikyal-classic-catalog-admin-locale-c01':p.evaluate("caches.open('mikyal-classic-inventory-entry-locale-c01')")
  if NEW=='mikyal-pricing-design-c02':p.evaluate("caches.open('mikyal-context-actions-locale-c02')")
  STATE['old']=False
  p.evaluate("""async()=>{const r=await navigator.serviceWorker.ready;const prior=navigator.serviceWorker.controller;const changed=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('The new service worker did not activate')),15000);navigator.serviceWorker.addEventListener('controllerchange',()=>{if(navigator.serviceWorker.controller!==prior){clearTimeout(timeout);resolve();}});});await r.update();await changed;}""")
  p.wait_for_function("navigator.serviceWorker.controller?.state==='activated'",timeout=15000)
  assert p.evaluate("async v=>!(await caches.has('mikyal-composite-count-c01'))&&(await caches.has(v))",NEW)
  if NEW!='mikyal-purchase-draft-locale-c01':assert not p.evaluate("caches.has('mikyal-purchase-draft-locale-c01')")
  # Check the immutable offline shell and manifest before loading the new page.
  assert p.evaluate("async ([v,path])=>(await (await (await caches.open(v)).match(new URL(path,location.href).href)).text()).includes('manifest.webmanifest?v=mikyal-mark-1')",[NEW,OFFLINE_SHELL])
  assert p.evaluate("async v=>(await (await (await caches.open(v)).match(new URL('manifest.webmanifest?v=mikyal-mark-1',location.href).href)).json()).name",NEW)=='مكيال'
  if NEW=='mikyal-pricing-design-c02':assert not p.evaluate("caches.has('mikyal-context-actions-locale-c02')")
  c.set_offline(True);p.goto(origin+'/index.html');expect(p.locator('.mk-entry')).to_be_visible();assert p.title()=='مكيال';
  if 'ibm-plex-sans-arabic' in (ROOT/'index.html').read_text():
   assert p.evaluate("caches.keys().then(keys=>!keys.includes('mikyal-classic-return-locale-c01'))")
   if NEW!='mikyal-ibm-arabic-font-c01':assert not p.evaluate("caches.has('mikyal-ibm-arabic-font-c01')")
   assert p.evaluate("async()=>{const all=await Promise.all([400,500,600,700].map(w=>document.fonts.load(`${w} 16px 'Mikyal Arabic'`,'مكيال')));return all.every(list=>list.length===1&&list[0].status==='loaded')}")
  if NEW!='mikyal-classic-payment-locale-c01' and 'mikyal-classic-payment-locale-c01' in (ROOT/'sw.js').read_text():assert not p.evaluate("caches.has('mikyal-classic-payment-locale-c01')")
  if NEW=='mikyal-classic-doc-locale-c01':
   assert not p.evaluate("caches.has('mikyal-classic-thermal-footer-c01')")
   assert p.evaluate("async()=>typeof (await import('/js/invoicedoc.js')).showInvoiceDoc==='function'")
  if NEW=='mikyal-correction-locale-c01':assert not p.evaluate("caches.has('mikyal-classic-doc-locale-c01')")
  if NEW=='mikyal-classic-sale-edit-locale-c01':assert not p.evaluate("caches.has('mikyal-correction-locale-c01')")
  if NEW=='mikyal-product-scan-c01':
   assert not p.evaluate("caches.has('mikyal-classic-sale-edit-locale-c01')")
   assert p.evaluate("async()=>typeof (await import('/js/mikyal-product-scan.js')).productScan==='function'")
  if NEW=='mikyal-classic-statement-locale-c01':assert not p.evaluate("caches.has('mikyal-product-scan-c01')")
  if NEW=='mikyal-standalone-payment-locale-c01':assert not p.evaluate("caches.has('mikyal-classic-statement-locale-c01')")
  if NEW in ('mikyal-classic-finance-core-locale-c01','mikyal-classic-finance-controls-locale-c01','mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):assert not p.evaluate("caches.has('mikyal-standalone-payment-locale-c01')")
  if NEW in ('mikyal-classic-finance-controls-locale-c01','mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):assert not p.evaluate("caches.has('mikyal-classic-finance-core-locale-c01')")
  if NEW in ('mikyal-classic-finance-people-locale-c01','mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):assert not p.evaluate("caches.has('mikyal-classic-finance-controls-locale-c01')")
  if NEW in ('mikyal-classic-reports-locale-c01','mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):assert not p.evaluate("caches.has('mikyal-classic-finance-people-locale-c01')")
  if NEW in ('mikyal-classic-inventory-entry-locale-c01','mikyal-classic-catalog-admin-locale-c01'):assert not p.evaluate("caches.has('mikyal-classic-reports-locale-c01')")
  if NEW=='mikyal-context-actions-locale-c02':assert not p.evaluate("caches.has('mikyal-context-actions-locale-c01')")
  if NEW=='mikyal-classic-products-locale-c01':assert not p.evaluate("caches.has('mikyal-classic-catalog-admin-locale-c01')")
  if NEW=='mikyal-classic-catalog-admin-locale-c01':assert not p.evaluate("caches.has('mikyal-classic-inventory-entry-locale-c01')")
  c.set_offline(False);p.goto(origin+'/index.html');assert p.title()=='مكيال';assert any(path=='/'+OFFLINE_SHELL and not old and cc is not None for path,old,cc in EVENTS),EVENTS
  b.close()
 print('Old service worker with 10-minute HTTP cache migrated: new index and versioned manifest present before browser navigation, old cache retired, both online and offline show Mikyal.')
finally:server.shutdown()
