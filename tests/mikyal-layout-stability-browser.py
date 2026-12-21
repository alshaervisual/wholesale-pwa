"""Trace actual frame geometry with a delayed (synthetic) module response."""
import sys, functools, threading, types, json
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
file=ROOT/'tests/mikyal-purchase-browser.py';text=file.read_text();start="p.goto(origin+'/index.html#/purchases'+('/list' if register else ''));expect(p.locator('.mk-purchase'))";end="p.goto(origin+'/index.html#/sales');expect(p.locator('.mk-sale'))";assert start in text
base=types.ModuleType('base_fixture');base.__file__=str(file);exec(compile(text,str(file),'exec'),base.__dict__)
m=types.ModuleType('fixture');m.__file__=str(file);exec(compile(text.replace(start,end,1).replace("service_workers='allow'","service_workers='block'"),str(file),'exec'),m.__dict__)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(m.old.Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
trace='''()=>{window.snapshots=[];let live=true;window.stopTrace=()=>{live=false;return snapshots};const t=performance.now();function tick(){if(!live)return;const q=document.querySelector('#app'),page=q.querySelector('.mk-sale,.mk-purchase,.mk-register,.mk-home-board,.mk-classic-dated-paper');const brand=page?.querySelector('.mp-brandbar,.mk-reg-header,.mk-topbar,.mk-brandbar,.ms-brandbar');const r=brand?.getBoundingClientRect();const dock=page?.querySelector('.mk-pill-nav,.mk-mobile-dock');snapshots.push({t:Math.round(performance.now()-t),viewport:document.documentElement.clientWidth,scroll:scrollY,appHeight:q.offsetHeight,root:page?.className||(!q.children.length?'EMPTY':'LEGACY'),head:r&&[r.x,r.y,r.width,r.height],dock:dock?.getBoundingClientRect()?.y,overlay:!!document.querySelector('.mk-route-placeholder .mk-content-skeleton:not([hidden])')});requestAnimationFrame(tick);}tick();}'''
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width in (390,1280):
   c,p,calls,errs,ops,*_=m.setup(b,origin,width=width,role='manager',height=844,extra_perms=['sales.create','reports.view_cost']);expect(p.locator('#mk-launch')).to_be_hidden()
   p.evaluate('scrollTo(0,360)');p.screenshot(path=OUT/f'sale-before-{width}.png',animations='disabled');p.evaluate(trace);held=[]
   p.route('**/js/views.js',lambda r:held.append(r));p.evaluate("location.hash='#/reports'")
   for _ in range(70):
    if held:break
    p.wait_for_timeout(30)
   assert held,(width,p.url,p.locator('h1').all_text_contents(),calls,errs)
   p.wait_for_timeout(515);p.screenshot(path=OUT/f'pending-reports-{width}.png',animations='allow');held.pop().continue_();expect(p.locator('.mk-reports-board')).to_be_visible();p.wait_for_timeout(150);p.screenshot(path=OUT/f'reports-ready-{width}.png',animations='disabled')
   marks=p.evaluate('stopTrace()');(OUT/f'frames-{width}.json').write_text(json.dumps(marks,ensure_ascii=False));groups=[]
   for x in marks:
    sig=(x['root'],x['viewport'],x['scroll'],x['appHeight'],x['overlay'])
    if not groups or groups[-1][1]!=sig:groups.append((x['t'],sig))
   print(width,groups,flush=True)
   waiting=[x for x in marks if not x['root'].startswith('mk-purchase mk-reports-board')];first=waiting[0]
   assert any(x['overlay'] for x in waiting) and all((x['root'],x['viewport'],x['scroll'],x['appHeight'])==(first['root'],first['viewport'],first['scroll'],first['appHeight']) for x in waiting),(width,groups)
   assert marks[-1]['scroll']==0 and not marks[-1]['overlay'];assert p.locator('.mk-route-placeholder').count()==0
   assert not errs and not ops,(errs,ops);c.close()
  # Header layout remains stable on the narrower purchase subtabs where the lead can wrap.
  for width in (320,390,1280):
   c,p,calls,errs,ops,*_=base.setup(b,origin,width=width,role='buyer',height=844);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');p.evaluate('scrollTo(0,0)')
   tabs=p.locator('.mk-purchase-workspace .mp-tabs');first=tabs.bounding_box();p.locator('#mp-tab-list').click();expect(p.locator('#mp-tab-list')).to_have_attribute('aria-selected','true');expect(p.locator('#mp-tab-list')).to_be_visible();second=tabs.bounding_box();p.locator('#mp-tab-new').click();third=tabs.bounding_box();assert abs(first['y']-second['y'])<.5 and abs(second['y']-third['y'])<.5,(width,first,second,third);assert not errs and not ops;c.close()
  b.close()
 print('Route geometry passes: no intermediate empty/legacy frames, viewport and scroll unchanged during wait, actual Reports mounts once, purchase tab rail fixed at 320/390/1280. Synthetic only.')
finally:server.shutdown()
