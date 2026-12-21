"""Loading skeleton motion and lifecycle. Reads/writes intercepted; fixture records only."""
import functools,importlib.util,re,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
sp=importlib.util.spec_from_file_location('purchase',ROOT/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
selector='.mk-content-skeleton[aria-hidden=true]'

def inspect(p,bars,lang,moving=True):
 expect(bars).to_have_count(4);a=bars.nth(1);expect(a).to_be_visible();s=[]
 for _ in range(15):
  s=a.evaluate("e=>{const c=getComputedStyle(e,'::after');return [c.animationName,c.animationDuration,c.animationIterationCount,c.getPropertyValue('--mk-skeleton-start').trim()]}")
  if s[0]:break
  p.wait_for_timeout(40)
 assert s==(['mk-skeleton-sweep','2.15s','2','110%' if lang=='ar' else '-110%'] if moving else ['none','0s','1','']),s
 if moving:
  p.wait_for_function("selector=>[...document.querySelectorAll(selector)].some(e=>e.getAnimations({subtree:true}).some(a=>a.animationName==='mk-skeleton-sweep'&&a.currentTime>220))",arg=selector)
  snapshot=lambda:a.evaluate("e=>getComputedStyle(e,'::after').transform")
  first=snapshot();p.wait_for_timeout(150);assert snapshot()!=first

def phases(p,tag,clip=False):
 def pause(ms):return p.evaluate("t=>document.getAnimations().filter(a=>a.animationName==='mk-skeleton-sweep').forEach(a=>{a.pause();a.currentTime=t;})",ms)
 def shot(path):p.screenshot(path=path,animations='allow',scale='css')
 for phase,ms in [('near',850),('center',1255),('far',1680)]:pause(ms);shot(OUT/f'{tag}-{phase}.png')
 if clip:
  frames=OUT/'frames';frames.mkdir(exist_ok=True)
  for i in range(43):pause(round(180+2150*i/42));shot(frames/f'{i:03}.png')

def cycle(p,dest,root,path,reply,lang,tag=None,failed=False):
 held=[];match=re.compile(r'/stub/rest/v1/(rpc/)?'+re.escape(path)+r'(\?.*)?$');p.route(match,lambda r:held.append(r))
 p.evaluate('x=>location.hash=x',dest);area=p.locator(root);bars=area.locator(selector+' > i');inspect(p,bars,lang)
 copy=area.locator('.mk-wireframe-status,[data-wireframe-status]').first
 assert copy.evaluate("e=>getComputedStyle(e).clipPath==='inset(50%)'")
 if tag:phases(p,tag,clip=tag=='finder-ar-dark')
 assert len(held)==1,(dest,len(held));held.pop().fulfill(status=503 if failed else 200,json=reply);expect(area.locator(selector)).to_have_count(0);p.unroute(match)

try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for theme,lang in [('dark','ar'),('light','en')]:
   def hook(r,k,d,u,perms,sent,tstate):
    if k in ('report_summary','report_counts_damage','report_debts'):
     result=({**dict.fromkeys('net_sales cogs gross_profit damage_and_count_loss operating_expenses salaries transfer_fees supplier_discounts supplier_return_difference net_profit purchases unitemized_pending_amount unitemized_estimated_profit stock_value_now receivables payables cash_total'.split(),0),'from':d['p_from'],'to':d['p_to']} if k=='report_summary' else dict(counts=[],damage=[]) if k=='report_counts_damage' else []);r.fulfill(json=result);return True
    if k in ('sales_invoices','purchase_invoices') and 'grand_total' in u.query:r.fulfill(json=[]);return True
    if k=='sync_apply':raise AssertionError('No production or simulated writes expected')
    return False
   c,p,calls,errs,writes,*_=t.setup(b,origin,390,theme,role='manager',inventory=True,register=True,inventory_reports=True,accounts=True,supplier_pay=True,hook=hook,extra_perms=['sales.create','reports.view_cost']);p.emulate_media(reduced_motion='no-preference');p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);expect(p.locator('#mk-launch')).to_be_hidden()
   probe=p.evaluate("""async()=>{const {loadingSkeleton,WIREFRAME_DELAY}=await import('/js/util.js');const slot=document.createElement('aside');document.body.append(slot);const early=loadingSkeleton();slot.append(early);const before=early.hidden&&early.children.length===0&&getComputedStyle(early).display==='none';await new Promise(r=>setTimeout(r,80));const during=early.hidden&&early.children.length===0;early.remove();await new Promise(r=>setTimeout(r,WIREFRAME_DELAY+20));const cancelled=early.hidden&&early.children.length===0;const slow=loadingSkeleton('report');slot.append(slow);await new Promise(r=>setTimeout(r,WIREFRAME_DELAY+35));const after=!slow.hidden&&slow.children.length===4;slot.remove();return {before,during,cancelled,after,delay:WIREFRAME_DELAY};}""")
   assert probe==dict(before=True,during=True,cancelled=True,after=True,delay=340),probe
   cycle(p,'#/dashboard','.mk-summary-body','report_summary',{'message':'test failure'},lang,f'home-{lang}-{theme}',failed=True)
   cycle(p,'#/invoices/sale','.mp-find-results','list_documents',[],lang,f'finder-{lang}-{theme}');expect(p.locator('.mp-find-results [role=status]')).to_be_visible()
   cycle(p,'#/invoices/classic/purchase','#fnd-list','list_documents',[],lang)
   cycle(p,'#/reports/stock-report','.mk-inventory-report','sync_pull',{'message':'test failure'},lang,f'report-{lang}-{theme}',failed=True)
   held=[];p.route('**/stub/rest/v1/rpc/list_documents',lambda r:held.append(r));p.evaluate("location.hash='#/invoices/purchase'");finder=p.locator('.mp-find-results');bars=finder.locator(selector+' > i');inspect(p,bars,lang)
   p.emulate_media(reduced_motion='reduce');inspect(p,bars,lang,False);assert finder.locator('[role=status]').count();phases(p,f'reduced-{lang}-{theme}')
   assert len(held)==1;held.pop().fulfill(json=[]);expect(finder.locator(selector)).to_have_count(0)
   assert not errs and not writes,(errs,writes);c.close()
  b.close()
 print('Identical shared sweep: AR RTL and EN LTR, dark and light, Home failure recovery, current and Classic Finder empty recovery, stock report failure recovery, plus static skeleton under live reduced-motion change. No writes.')
finally:server.shutdown()
