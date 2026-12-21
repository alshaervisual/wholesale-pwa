"""Check exact 4caa511-to-versioned upgrade without modifying app data."""
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
import os,subprocess,json,mimetypes,threading,time,re,tempfile,shutil
root=Path(__file__).resolve().parents[1];stage=Path(tempfile.mkdtemp(prefix='mikyal-upgrade-fixture-'))
out=Path(os.environ.get('MIKYAL_RELEASE_PROOF_DIR', Path(tempfile.gettempdir())/'mikyal-release-proof'));out.mkdir(parents=True,exist_ok=True)
oldlist=['4caa511']; latest='generated'
for rev in oldlist:
 d=stage/rev;d.mkdir(exist_ok=True)
 if not (d/'sw.js').exists():
  result=subprocess.run(['git','archive',rev],cwd=root,stdout=subprocess.PIPE,check=True)
  subprocess.run(['tar','xf','-','-C',str(d)],input=result.stdout,check=True)
source={oldlist[0]:stage/oldlist[0],latest:root}
versions={rev:re.search(r"const V = '([^']+)'",(d/'sw.js').read_text()).group(1) for rev,d in source.items()}
release_prefix='releases/'+versions[latest].removeprefix('mikyal-release-')+'/'
state={'version':oldlist[0],'delay':False}
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*_):pass
 def reply(self,content,type='text/html',cache='no-store'):
  self.send_response(200);self.send_header('Content-Type',type);self.send_header('Cache-Control',cache);self.send_header('Content-Length',str(len(content)));self.end_headers()
  try:self.wfile.write(content)
  except (BrokenPipeError,ConnectionResetError):pass
 def do_POST(self):
  path=urlsplit(self.path).path;name=path.split('/')[-1];n=int(self.headers.get('content-length','0'));raw=json.loads(self.rfile.read(n) or b'{}')
  if name=='my_businesses':ans=[dict(id='fixture-business',name='محل اختبار التحديث',currency='ILS',roles=['owner'])]
  elif name=='sync_pull':ans=dict(permissions=['sales.create','sync.use','users.manage','reports.view','reports.view_cost'], server_time='2026-12-21T12:00:00+02:00')
  elif name=='report_summary':ans=dict(**{'from':raw.get('p_from'),'to':raw.get('p_to')},net_sales=100,gross_profit=50,net_profit=25,cash_total=80,receivables=50,payables=0)
  elif name=='sync_apply':state['unexpected_write']=True;ans=[]
  else:ans=[]
  self.reply(json.dumps(ans).encode(),'application/json')
 def do_GET(self):
  path=urlsplit(self.path).path
  if path=='/wholesale-pwa/qa-bootstrap':return self.reply(b'<!doctype html><title>Fixture</title>')
  if path=='/wholesale-pwa/config.json':return self.reply(json.dumps(dict(supabaseUrl=origin+'/mock',supabaseAnonKey='fixture-only')).encode(),'application/json')
  if path.startswith('/mock/'):return self.reply(b'[]','application/json')
  if not path.startswith('/wholesale-pwa/'):return self.send_error(404)
  repo=state['version'];relative=path.split('/wholesale-pwa/',1)[1] or 'index.html';p=source[repo]/relative
  if repo==latest and state.get('fail') and relative==release_prefix+'css/mikyal-copy.css':return self.send_error(503)
  if not p.is_file():return self.send_error(404)
  if repo==latest and state['delay'] and 'reload' in self.headers.get('Cache-Control','') and relative not in ['index.html','sw.js']:time.sleep(.12)
  if repo==latest and state['delay'] and relative=='sw.js':time.sleep(4)
  typ='application/javascript' if p.suffix in ['.js','.mjs'] else (mimetypes.guess_type(str(p))[0] or 'application/octet-stream')
  self.reply(p.read_bytes(),typ,'max-age=600')
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}';home=origin+'/wholesale-pwa/index.html#/dashboard'

def latest_cache(p):return p.evaluate("async()=>await caches.keys()")
def has_lang(p):return bool(p.locator('.mk-header .mk-pinned-language,.mk-header [aria-label*=اللغة]').count())
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for old in oldlist:
   state.update(version=old,delay=False,unexpected_write=False)
   c=b.new_context(viewport={'width':390,'height':820},is_mobile=True,has_touch=True,service_workers='allow',reduced_motion='reduce');p=c.new_page();p.set_default_timeout(10000);p.add_init_script("window.ctrlChanges=0;navigator.serviceWorker?.addEventListener('controllerchange',()=>window.ctrlChanges++)")
   p.goto(origin+'/wholesale-pwa/qa-bootstrap');p.evaluate('''async()=>{const d=await import('/wholesale-pwa/js/idb.js'),now=new Date().toISOString();await d.kvSet('session',{user:{id:'fixture-owner'},access_token:'fixture-only',expires_at:Date.now()+3600000});await d.kvSet('business',{id:'fixture-business',name:'محل اختبار التحديث',roles:['owner'],currency:'ILS'});await d.kvSet('mikyal_sale_access',{business:'fixture-business',user:'fixture-owner',permissions:['sales.create','sync.use']});await d.kvSet('device_fixture-business:fixture-owner','fixture-terminal');await d.put('outbox',{op_id:'unsent-sentinel',status:'pending',seq:1,business_id:'fixture-business',actor_id:'fixture-owner',device_id:'old-fixture-terminal',created_at:now,type:'sale',payload:{id:'synthetic-draft'}});}''')
   p.goto(home);expect(p.locator('.mk-home-board')).to_be_visible();expect(p.locator('#mk-launch')).to_be_hidden();p.wait_for_function('!!navigator.serviceWorker.controller');assert latest_cache(p)==[versions[old]],(old,latest_cache(p));oldlang=has_lang(p)
   if old=='4caa511':assert oldlang,'The designated old baseline did not actually show the language button';p.screenshot(path=out/'Worker-Old-Header-ar.png',animations='disabled')
   state.update(version=latest,delay=True,fail=True)
   q=c.new_page();q.add_init_script("window.changes=0;navigator.serviceWorker.addEventListener('controllerchange',()=>window.changes++)")
   seen=[];q.on('response',lambda r:seen.append((r.url,r.from_service_worker,'mk-pinned-language' in r.text())) if 'mikyal-page-header.js' in r.url else None)
   q.goto(origin+'/wholesale-pwa/index.html?refresh=qa#/dashboard');expect(q.locator('.mk-home-board')).to_be_visible();expect(q.locator('#mk-launch')).to_be_hidden()
   assert not has_lang(q) and q.evaluate('window.changes')==0 and latest_cache(q)==[versions[old]], latest_cache(q)
   assert len(seen)==1 and release_prefix in seen[0][0] and seen[0][1:]==(False,False),seen
   pending="async(prefix)=>{const {get}=await import('/wholesale-pwa/'+prefix+'js/idb.js');const saved=await get('outbox','unsent-sentinel');return saved?.status==='pending'&&saved.payload?.id==='synthetic-draft'}"
   assert q.evaluate(pending,release_prefix) and not state['unexpected_write']
   q.evaluate('document.fonts.ready');q.screenshot(path=out/'Worker-Packaged-First-New-Tab-ar.png',animations='disabled')
   def query(test):
    for attempt in range(90):
     if test(): return
     q.wait_for_timeout(250)
    raise AssertionError('worker condition did not settle, cache keys='+str(latest_cache(q)))
   # Trigger a known retry with one required static asset unavailable.
   assert q.evaluate("async()=>{const r=await navigator.serviceWorker.ready;const before=navigator.serviceWorker.controller;await r.update();const i=r.installing;if(i&&i.state!=='redundant')await new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error('install not aborted')),20000);i.addEventListener('statechange',()=>{if(i.state==='redundant'){clearTimeout(t);res()}})});return before===navigator.serviceWorker.controller&&r.waiting===null}")
   query(lambda:latest_cache(q)==[versions[old]])
   assert q.evaluate(pending,release_prefix) and q.evaluate('window.changes')==0
   state.update(delay=False,fail=False)
   q.evaluate("async()=>{const r=await navigator.serviceWorker.ready;await r.update()}")
   query(lambda:q.evaluate('window.changes')>0 and q.evaluate("navigator.serviceWorker.controller?.state==='activated'") and latest_cache(q)==[versions[latest]])
   assert q.evaluate("async(k)=>{const c=await caches.open(k);const keys=await c.keys();return keys.every(r=>!r.url.includes('/mock')&&!r.url.endsWith('/config.json'))&&keys.some(r=>r.url.includes('/offline.html'))}",versions[latest]);assert q.evaluate(pending,release_prefix)
   c.set_offline(True)
   r=c.new_page();d=r.goto(origin+'/wholesale-pwa/index.html#/dashboard');assert d.ok and d.from_service_worker and release_prefix+'js/app.js' in d.text()
   expect(r.locator('.mk-home-board')).to_be_visible(timeout=12000);expect(r.locator('#mk-launch')).to_be_hidden();assert not has_lang(r)
   assert r.evaluate("async()=>{const list=await document.fonts.load(`400 16px Mikyal Arabic`,'مكيال');return list.some(x=>x.status==='loaded')}")
   assert r.evaluate(pending,release_prefix) and not state['unexpected_write'];r.screenshot(path=out/'Worker-Packaged-Offline-After-Upgrade-ar.png',animations='disabled');c.close()
  b.close()
 print('PASS: old worker on first open, failed asset rollback, retry and activation, offline signed-in dashboard, font, and queued invoice preserved',flush=True)
finally:
 server.shutdown()
 shutil.rmtree(stage)
