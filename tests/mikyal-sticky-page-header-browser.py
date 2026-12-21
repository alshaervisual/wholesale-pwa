"""Sticky page headers, device language in Settings and no real data."""
import importlib.util,functools,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('fixture',root/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
selectors={
 'purchases':('.mk-purchase-workspace','.mp-brandbar'), 'dashboard':('.mk-home-board','.mk-header'),
 'sales':('.mk-sale-board','.ms-header'), 'sales/list':('.mk-sale-register-board','.mk-reg-header'),
 'reports':('.mk-reports-board','.mp-brandbar'), 'invoices/sale':('.mk-invoice-finder','.mp-brandbar'),
 'invoices/classic/sale':('.mk-classic-finder','.mp-brandbar'), 'reports/classic/summary':('.mk-classic-dated-paper','.mp-brandbar'),
 'pricing':('.mk-pricing-board','.mp-brandbar'), 'settings':('#main','#statusbar'),
}
def hook(route,method,args,url,perms,writes,tstate):
 if method=='report_summary':route.fulfill(json=dict({'from':args['p_from'],'to':args['p_to']},net_sales=5200,gross_profit=1900,net_profit=1700,cash_total=950,receivables=560,payables=750));return True
 if method=='sync_apply':raise AssertionError('Header test must be read-only')
 if method in ('my_businesses','sync_pull','report_debts','report_stock','report_item_movement','product_supplier_summary','report_cash_movement'):return False
 payload=dict(business_id=t.BIZ,store_name='Mikyal fixture') if method=='get_store_settings' else dict(counts=[],damage=[]) if method=='report_counts_damage' else []
 route.fulfill(json=payload);return True

def tap(p,control):
 box=control.bounding_box();assert box and box['y']>=0,box
 p.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)

def open_route(p,path):
 selector,bar=selectors[path];p.evaluate('x=>location.hash="#/"+x',path);view=p.locator(selector);expect(view).to_be_visible()
 head=p.locator(bar+'.mk-pinned-page-header:visible');expect(head).to_have_count(1);expect(head.locator('.mk-pinned-page-title')).not_to_be_empty();expect(head.locator('.mk-pinned-language,#settings-language')).to_have_count(0)
 return view,head

themeControl='.mp-theme,.mk-reg-icon,.mk-icon-btn,#themebtn,.mcf-icon,.rdp-action,.pricing-button'

def pin(p,head,view):
 p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');
 if p.evaluate('document.documentElement.scrollHeight-innerHeight')<360:
  view.evaluate("e=>{const n=e.querySelector('main,.mp-body,.mk-reg-main')||e;n.style.minHeight='1200px'}")
 for y in [310,145]:
  p.evaluate('y=>scrollTo(0,y)',y)
  p.wait_for_function('y=>Math.abs(scrollY-y)<3',arg=y);g=head.bounding_box();assert (-1<=g['y']<=(16 if p.viewport_size['width']>=960 else 1)),(g,y,p.url)
  assert head.evaluate("e=>getComputedStyle(e).position==='sticky'"),p.url
  if p.viewport_size['width']<500 and head.evaluate("e=>!!e.closest('.mk-purchase')"):assert abs(g['width']-p.viewport_size['width'])<=1,(g,p.url)
  b=head.locator(themeControl).last.bounding_box(timeout=4000);assert b['y']>=0 and b['height']>=44 and b['x']>=0 and b['x']+b['width']<=p.viewport_size['width'],(b,p.url)
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  cases=[(320,'dark',('purchases','dashboard','sales','reports','invoices/sale','sales/list','settings')),(390,'light',('purchases','invoices/classic/sale','reports/classic/summary','pricing','settings')),(1280,'dark',('purchases','dashboard','sales','reports','sales/list'))]
  for width,theme,paths in cases:
   c,p,calls,errors,writes,*_=t.setup(b,origin,width,theme,role='manager',height=780,extra_perms=['sales.create','reports.view_cost']+(['users.manage'] if width==390 else []),hook=hook);expect(p.locator('#mk-launch')).to_be_hidden()
   for path in paths:
    view,head=open_route(p,path);pin(p,head,view)
    if path=='purchases':
     themer=head.locator('.mp-theme');tap(p,themer);expect(p.locator('html')).to_have_attribute('data-theme','light' if theme=='dark' else 'dark');tap(p,themer);expect(p.locator('html')).to_have_attribute('data-theme',theme)
     if width==320:p.screenshot(path=out/'purchase-header-ar-dark.png',animations='disabled')
    elif path=='dashboard' and width==1280:
     hbox=head.bounding_box();rail=view.locator('.mk-rail [aria-current=page]').bounding_box();assert rail and rail['y']>=hbox['y']+hbox['height'],(rail,hbox)
    elif path=='settings':
     p.evaluate('scrollTo(0,0)');switch=view.locator('#settings-language');expect(switch).to_have_text('EN');expect(switch).to_have_attribute('lang','en');expect(switch).to_have_accessible_name('تبديل لغة التطبيق إلى الإنجليزية');expect(view.locator('.mk-settings-language')).to_contain_text('العربية')
     field=view.locator('#m-email')
     if width==390:expect(field).to_be_visible();field.fill('fixture@example.test')
     if width==390:p.screenshot(path=out/'settings-language-ar-light.png',animations='disabled')
     switch.press('Enter');expect(view.locator('.mk-settings-workspace')).to_have_attribute('dir','ltr');expect(head.locator('.mk-pinned-page-title')).to_have_text('Settings');expect(switch).to_have_text('ع');expect(switch).to_have_attribute('lang','ar');expect(switch).to_be_focused();expect(view.locator('.mk-settings-language')).to_contain_text('English');assert p.evaluate("localStorage.getItem('mikyal.home.language')")=='en'
     if width==390:
      expect(field).to_have_value('fixture@example.test');p.screenshot(path=out/'settings-language-en-light.png',animations='disabled')
     _,enPurchase=open_route(p,'purchases');expect(enPurchase.locator('.mk-pinned-page-title')).to_have_text('New purchase invoice');pin(p,enPurchase,p.locator('.mk-purchase-workspace'))
     _,newSettings=open_route(p,'settings');switch=p.locator('#settings-language');expect(switch).to_have_text('ع');switch.click();expect(newSettings.locator('.mk-pinned-page-title')).to_have_text('الإعدادات');assert p.evaluate("localStorage.getItem('mikyal.home.language')")=='ar'
    print('Pinned',width,path,flush=True)
   assert not errors and not writes,(errors,writes);c.close()
  b.close()
finally:server.shutdown()
