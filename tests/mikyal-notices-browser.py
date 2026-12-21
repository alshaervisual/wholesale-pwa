"""Error, warning, guidance and toast tones remain legible without filled inline cards."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
sp=importlib.util.spec_from_file_location('purchase',ROOT/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
shape="e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderInlineStartWidth,s.color!==getComputedStyle(e.parentElement).color,s.color]}"
def hook(route,method,args,url,perms,writes,tstate):
 if method=='list_documents':route.fulfill(json=[]);return True
 return False
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme in ('dark','light'):
   c,p,calls,errs,ops,*_=t.setup(b,origin,390,theme,role='manager',height=844,hook=hook,extra_perms=['sales.create']);expect(p.locator('#mk-launch')).to_be_hidden()
   p.evaluate("location.hash='#/invoices/sale'");guide=p.locator('.mk-invoice-finder .mp-info').last;expect(guide).to_be_visible();style=guide.evaluate(shape);assert style[:3]==['rgba(0, 0, 0, 0)','0px',True] and guide.locator('svg').count()==1,style
   p.evaluate("document.fonts.ready");p.screenshot(path=OUT/f'finder-guidance-{theme}.png',animations='disabled')
   p.evaluate("location.hash='#/invoices/classic/sale'");expect(p.locator('.mk-classic-finder')).to_be_visible();c.set_offline(True);notice=p.locator('.mcf-notice[data-phase=offline]');expect(notice).to_be_visible();offline=notice.evaluate(shape);assert offline[:3]==['rgba(0, 0, 0, 0)','0px',True] and offline[3]!=style[3] and notice.locator('.mcf-mark>svg path[d^=M21]').count()==1,offline
   p.screenshot(path=OUT/f'classic-offline-{theme}.png',animations='disabled');p.evaluate("import('/js/util.js').then(({toast})=>toast('Fixture error','error','en'))");toast=p.locator('.toast.error');expect(toast).to_be_visible();toastStyle=toast.evaluate(shape);assert toastStyle[0]!='rgba(0, 0, 0, 0)' and toastStyle[0]!=toastStyle[3] and toastStyle[1]=='1px' and toast.evaluate("e=>getComputedStyle(e.firstElementChild).color===getComputedStyle(e).color"),toastStyle
   assert not errs and not ops,(errs,ops);c.close()
  b.close()
 print('Compact shared notices: actual Finder guidance and Classic offline states plus accessible floating alert, light and dark. No writes.')
finally:server.shutdown()
