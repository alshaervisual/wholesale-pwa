"""Local fixture for startup, transitions, reduced motion and failure states. Never connects to Supabase."""
import functools, importlib.util, json, sys, threading, time
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('pilot', ROOT/'tests/mikyal-pilot-browser.py')
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
flags={}; writes=[]; missing=[]
class H(t.fx.Handler):
 def emit(self,d,code=200):
  data=json.dumps(d,ensure_ascii=False).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers()
  try:self.wfile.write(data)
  except (BrokenPipeError,ConnectionResetError):pass
 def do_GET(self):
  path=urlparse(self.path).path
  if path=='/config.json':return self.emit({'supabaseUrl':origin+'/stub','supabaseAnonKey':'fixture-only'})
  if path.startswith('/stub/'):
   name=path.rsplit('/',1)[-1]
   if name in ['purchase_invoices','sales_invoices','products','stock','devices']:return self.emit([])
   missing.append(name);return self.emit({'message':'unmapped GET'},404)
  time.sleep(flags.get(path,0));return super().do_GET()
 def do_POST(self):
  name=urlparse(self.path).path.rsplit('/',1)[-1]; d=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or '{}')
  if name=='my_businesses':
   time.sleep(flags.get(name,0))
   if flags.get('failScope'):return self.emit({'message':'synthetic backend unavailable'},503)
   return self.emit([{'id':t.BIZ,'name':'متجر الساحة التجريبي','currency':'ILS'}])
  if name=='sync_pull':return self.emit(t.fx.pull('ar', t.fx.PERMS+['finance.manage','purchases.create','catalog.manage','inventory.adjust']))
  if name=='report_summary':return self.emit(dict(t.REPORT,**{'from':d['p_from'],'to':d['p_to']}))
  if name=='report_counts_damage':return self.emit({'counts':[],'damage':[]})
  if name in ('report_debts','report_stock','list_documents','list_members','list_finance_docs'):return self.emit([])
  if name=='get_sale_signature_setting_v1':return self.emit({'active_asset_id':None})
  if name in ('sync_apply','register_device','create_business','mikyal-sale-signature'):
   writes.append(name);return self.emit({'message':'mutation forbidden in loading fixture'},409)
  missing.append(name);return self.emit({'message':'unmapped POST'},404)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT)))
origin=f'http://127.0.0.1:{server.server_port}';threading.Thread(target=server.serve_forever,daemon=True).start()
def make(b,theme,lang,reduced=False,actor=True,workers='block',record=None):
 c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1,service_workers=workers,reduced_motion='reduce' if reduced else 'no-preference',**({'record_video_dir':str(record),'record_video_size':{'width':390,'height':844}} if record else {}))
 outside=[]; c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else (outside.append(r.request.url),r.abort()))
 p=c.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)));p.goto(origin+'/fixture-boot')
 p.evaluate('''async ([t,l,id,biz])=>{localStorage.setItem('theme',t);localStorage.setItem('mikyal.home.language',l);if(id){const {kvSet}=await import('/js/idb.js');await kvSet('session',{access_token:'fixture-only',expires_at:Date.now()+3600000,user:{id:'fixture-actor'}});await kvSet('device_'+biz+':fixture-actor','fixture-device');}}''',[theme,lang,actor,t.BIZ]);return c,p,err,outside

def capture(p,path):p.screenshot(path=OUT/path,animations='allow')
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme,lang in [('light','ar'),('dark','en')]:
   flags.clear();c,p,err,outside=make(b,theme,lang,reduced=True,actor=False);held={}
   def pause(r):held[r.request.url.split('?')[0]]=r
   p.route('**/css/app.css',pause);p.route('**/js/app.js',pause);p.route('**/stub/auth/v1/token?*',pause)
   p.goto(origin+'/index.html',wait_until='commit');launch=p.locator('#mk-launch');expect(launch).to_be_visible(timeout=4500)
   p.wait_for_function("performance.getEntriesByName('first-contentful-paint').length===1",timeout=4500)
   assert origin+'/css/app.css' in held and origin+'/js/app.js' in held,held
   expect(p.locator('.mk-launch-static')).to_be_visible();expect(launch.locator('.mk-brand-progress')).to_be_visible();expect(launch.locator('.mk-content-skeleton')).to_have_count(0);expect(p.locator('.mk-intro-full')).to_be_visible();assert p.locator('#mk-intro-verse').get_attribute('data-playing') is None;capture(p,f'00-first-paint-{lang}-{theme}.png')
   held.pop(origin+'/css/app.css').continue_();held.pop(origin+'/js/app.js').continue_();expect(p.locator('.mk-entry')).to_be_visible();expect(launch).to_be_hidden()
   p.locator('#email').fill('test@example.invalid');p.locator('#pw').fill('fixture-only-password');p.locator('#loginbtn').click()
   confirm=p.locator('#loginbtn');wait=confirm.locator('.mk-action-state');expect(wait).to_be_visible();expect(wait).to_contain_text('Checking your sign-in' if lang=='en' else 'التحقق من تسجيل الدخول');expect(p.locator('.mk-entry-form')).to_have_attribute('aria-busy','true');expect(confirm).to_be_disabled()
   expect(wait.locator('.mk-entry-loading-glyph')).to_be_visible();expect(p.locator('#mk-entry-progress,.mk-entry .mk-content-skeleton')).to_have_count(0)
   capture(p,f'05-signing-in-{lang}-{theme}.png')
   for _ in range(30):
    if origin+'/stub/auth/v1/token' in held:break
    p.wait_for_timeout(30)
   assert origin+'/stub/auth/v1/token' in held, 'sign-in request never reached the local fixture'
   held.pop(origin+'/stub/auth/v1/token').fulfill(status=400,content_type='application/json',body=json.dumps({'error_code':'invalid_credentials','msg':'synthetic sign-in failure'}));expect(wait).to_have_count(0);expect(confirm).to_be_enabled();issue=p.locator('#loginbtn + .mk-action-error');expect(issue).to_contain_text('The email or password is incorrect' if lang=='en' else 'البريد أو كلمة المرور غير صحيحة');expect(issue).to_contain_text('Forgot your password?' if lang=='en' else 'نسيت كلمة المرور؟');capture(p,f'06-signin-error-{lang}-{theme}.png');assert not err and not outside,(err,outside);c.close()
  for theme,lang in [('light','ar'),('dark','ar'),('light','en'),('dark','en')]:
   flags.clear();flags.update({'my_businesses':1.9,'/js/mikyal-register.js':1.1,'/js/views.js':.9})
   c,p,err,outside=make(b,theme,lang);p.goto(origin+'/index.html',wait_until='commit');launch=p.locator('#mk-launch');expect(launch).to_be_visible();expect(launch).to_contain_text('جارٍ التحميل' if lang=='ar' else 'Loading');assert p.locator('html').get_attribute('dir')==('rtl' if lang=='ar' else 'ltr')
   expect(launch.locator('.mk-brand-progress')).to_be_visible();expect(launch.locator('.mk-content-skeleton')).to_have_count(0)
   assert launch.locator('.mk-brand-progress').evaluate("e=>getComputedStyle(e,'::after').animationName")=='mk-brand-progress'
   glyph=p.locator('.mk-launch-static');expect(glyph).to_be_visible();paths=glyph.locator('path');assert paths.count()==3
   assert paths.first.evaluate("e=>getComputedStyle(e).animationName")=='mk-brand-layers'
   p.wait_for_timeout(475)
   state=lambda:paths.evaluate_all('(els)=>els.map(el=>getComputedStyle(el).transform).join("|")');layers=set()
   for i in range(5):layers.add(state());p.wait_for_timeout(50)
   assert len(layers)>1, f'animation did not move: {theme}/{lang}'
   verse=p.locator('#mk-intro-verse');full=verse.locator('.mk-intro-full').text_content();typed=verse.locator('.mk-intro-typed');expect(typed).to_have_text(full,timeout=1800);capture(p,f'01-startup-{lang}-{theme}.png');p.wait_for_function("([full])=>{const v=document.querySelector('#mk-intro-verse');const shown=v.querySelector('.mk-intro-typed').textContent;return !v.hidden&&shown.length>0&&shown.length<full.length}",arg=[full],timeout=2000);expect(verse).to_be_hidden();expect(launch).to_be_hidden();expect(p.locator('.mk-home-board')).to_be_visible();assert not p.locator('#app').evaluate('el=>el.inert')
   p.locator('.mk-mobile-dock a[href="#/sales/list"]:visible').click(); status=p.locator('#mk-route-status');expect(status).to_be_visible();expect(status).to_contain_text('فتح الفواتير' if lang=='ar' else 'Opening invoices');expect(p.locator('.mk-home-board')).to_be_visible();assert p.locator('#app').get_attribute('aria-busy')=='true'
   expect(status).to_have_attribute('data-shown','');assert status.locator('.mk-route-mark').evaluate("e=>getComputedStyle(e,'::after').animationName")=="mk-skeleton-sweep"
   capture(p,f'02-home-to-invoices-{lang}-{theme}.png')
   expect(p.locator('.mk-register')).to_be_visible();expect(status).to_be_hidden();assert p.locator('#app').get_attribute('aria-busy') is None
   p.locator('.mk-mobile-dock a[href="#/inventory"]:visible').click();expect(status).to_be_visible()
   expect(p.locator('.mk-route-placeholder .mk-content-skeleton[aria-hidden=true]>i')).to_have_count(4);capture(p,f'03-invoices-to-inventory-{lang}-{theme}.png')
   expect(p.locator('.mk-stock-board')).to_be_visible();expect(status).to_be_hidden();assert not err and not outside,(err,outside);c.close()
  if '--record' in sys.argv:
   flags.clear();flags['my_businesses']=1.75;c,p,err,outside=make(b,'dark','ar',record=OUT/'recording')
   p.goto(origin+'/index.html',wait_until='commit');launch=p.locator('#mk-launch');expect(launch).to_be_visible();expect(launch).to_be_hidden(timeout=7500);assert not err and not outside,(err,outside);vid=p.video;c.close();vid.save_as(OUT/'brand-motion.webm')
  flags.clear();flags['my_businesses']=1.25;c,p,err,outside=make(b,'dark','ar',reduced=True)
  p.goto(origin+'/index.html',wait_until='commit');launch=p.locator('#mk-launch');expect(launch).to_be_visible()
  assert launch.locator('.mk-launch-static path').first.evaluate("e=>getComputedStyle(e).animationName")=='none'
  assert launch.locator('.mk-brand-progress').evaluate("e=>getComputedStyle(e,'::after').animationName")=='none'
  expect(p.locator('.mk-launch-status .mk-launch-ar:visible')).to_have_text('جارٍ التحميل…');capture(p,'04-static-reduced-dark.png');expect(launch).to_be_hidden();assert not err and not outside,(err,outside);c.close()
  flags.clear();flags.update({'my_businesses':.5,'failScope':True});c,p,err,outside=make(b,'light','ar');p.goto(origin+'/index.html',wait_until='commit');expect(p.locator('#mk-launch')).to_be_visible();expect(p.locator('.mk-entry')).to_be_visible();expect(p.locator('#mk-launch')).to_be_hidden();expect(p.locator('#toasts')).to_contain_text('synthetic backend unavailable');assert not err and not outside;c.close()
  assert not writes and not missing,(writes,missing)
 print('Verified first paint while CSS/JS are held, AR/EN sign-in pending and failed recovery, AR/EN startup in light/dark, three moving layers, Home→Invoices and Invoices→Inventory loading, hidden after mount, static reduced-motion fallback, and backend-error exit. Loopback only; no writes.')
finally:server.shutdown()
