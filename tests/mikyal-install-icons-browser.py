"""Loopback Chrome manifest, offline cache and image validation. No production access."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import hashlib,json,threading
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
 def do_POST(self):raise AssertionError('Mutation attempted in icon fixture')
 def do_GET(self):
  if self.path=='/config.json':
   b=b'{"supabaseUrl":"/stub","supabaseAnonKey":"fixture-only"}';self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b);return
  super().do_GET()
s=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)));threading.Thread(target=s.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{s.server_port}'
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=b.new_context(reduced_motion='reduce');outside=[]
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else (outside.append(r.request.url),r.abort()))
  p=c.new_page();p.goto(origin+'/index.html');expect(p.locator('.mk-entry')).to_be_visible();expect(p.locator('#mk-launch')).to_be_hidden();assert p.title()=='مكيال'
  p.wait_for_function('!!navigator.serviceWorker.controller',timeout=15000); m=json.loads((ROOT/'manifest.webmanifest').read_text()); assert m['name']==m['short_name']=='مكيال' and m['start_url']=='./index.html' and m['scope']=='./'
  page_links=p.locator('link[rel=icon],link[rel=apple-touch-icon],link[rel=manifest]').evaluate_all('(a)=>a.map(e=>e.getAttribute("href"))'); assets=sorted(set(page_links+[i['src'] for i in m['icons']])); assert len(assets)==8
  for x in assets:
   path=ROOT/x.split('?')[0]; assert x.endswith('?v=mikyal-mark-1') and path.is_file()
  c.set_offline(True);p.reload();expect(p.locator('.mk-entry')).to_be_visible();assert p.title()=='مكيال'
  actual=p.evaluate('''async items=>Object.fromEntries(await Promise.all(items.map(async x=>{const r=await fetch(x);if(!r.ok)throw Error(x);const bytes=await r.arrayBuffer();return [x,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')]})))''',assets)
  for x in assets:assert actual[x]==hashlib.sha256((ROOT/x.split('?')[0]).read_bytes()).hexdigest()
  assert not outside,outside;b.close()
 print('Chrome loaded Arabic name, manifest, startup and valid service-worker control; exact versioned icon and manifest bytes also served offline. Loopback only.')
finally:s.shutdown()
