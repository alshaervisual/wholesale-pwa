"""Local visual test for shared More, actor-scoped badges, locale controls and the sign-in action."""
import functools, importlib.util, sys, threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('purchase',ROOT/'tests/mikyal-purchase-browser.py')
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
s=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(ROOT)))
origin=f'http://127.0.0.1:{s.server_port}';threading.Thread(target=s.serve_forever,daemon=True).start()
def photo(p,name):p.screenshot(path=OUT/name,animations='disabled')
def check(p,lang):
 sheet=p.locator('.mk-shared-more[open]');expect(sheet).to_be_visible();assert sheet.get_attribute('dir')==('rtl' if lang=='ar' else 'ltr');assert sheet.locator('.mk-more-grid a > svg').count()==sheet.locator('.mk-more-grid a').count()
 assert sheet.locator('.mk-more-grid').evaluate('e=>getComputedStyle(e).gridTemplateColumns.trim().split(/\\s+/).length===2');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');return sheet
def hook(r,k,d,u,perms,sent,tstate):
 if k=='list_documents' and d.get('p_kind')=='sale':r.fulfill(json=[]);return True
 if k in ('list_members','sales_invoices','inventory_limits'):r.fulfill(json=[]);return True
 if k=='purchase_invoices' and ('posted_at' in u.query or 'grand_total' in u.query):r.fulfill(json=[]);return True
 if k=='report_summary':r.fulfill(json={**d,'net_sales':5200,'purchases':1200,'gross_profit':1900,'net_profit':1700,'operating_expenses':200,'stock_value_now':7520,'cash_total':950,'receivables':560,'payables':750});return True
 if k=='get_sale_signature_setting_v1':r.fulfill(json={'active_asset_id':None});return True
 return False
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme in ('light','dark'):
   c,p,err,logs=None,None,None,None
   c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce'); p=c.new_page();errors=[]
   c.route('**/*',lambda x:x.continue_() if x.request.url.startswith(origin+'/') and not x.request.url.endswith('/config.json') else x.abort());p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(origin+'/fixture-boot');p.evaluate('t=>localStorage.setItem("theme",t)',theme);p.goto(origin+'/index.html');expect(p.get_by_role('button',name='دخول',exact=True)).to_be_visible();
   p.evaluate('document.fonts.ready');photo(p,f'01-sign-in-ar-{theme}.png');p.locator('#email').fill('example@example.invalid');p.locator('#pw').fill('synthetic-placeholder');p.get_by_role('button',name='English',exact=True).click();expect(p.get_by_role('button',name='Sign in',exact=True)).to_be_visible();assert p.locator('#pw').get_attribute('type')=='password';expect(p.locator('#email')).to_have_value('example@example.invalid');expect(p.locator('#pw')).to_have_value('synthetic-placeholder');p.locator('#email').fill('');p.locator('#pw').fill('');photo(p,f'02-sign-in-en-{theme}.png');assert not errors,errors;c.close()
   c,p,calls,err,sent,*_=t.setup(b,origin,390,mode=theme,role='manager',register=True,inventory=True,accounts=True,supplier_pay=True,height=844,hook=hook)
   p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("location.hash='#/inventory'");expect(p.locator('.mk-stock-board h1')).to_have_text('المخزون');
   p.evaluate('''async biz=>{const d=await import('/js/idb.js');const a={business_id:biz,actor_id:'fixture-purchase',device_id:'purchase-pilot-device',type:'sale',payload:{},created_at:'2026-12-19T12:31:00Z'};await d.putMany('outbox',[{...a,op_id:'test-pending',status:'pending',seq:1},{...a,op_id:'test-failed',status:'rejected',seq:2},{...a,op_id:'foreign-failed',status:'rejected',seq:3,actor_id:'other'}]);}''',t.BIZ)
   inv=p.locator('.mk-stock-board .mk-mobile-dock').get_by_role('button',name='المزيد');inv.click();sheet=check(p,'ar');expect(sheet.locator('.mk-more-badge.pending')).to_have_text('1');expect(sheet.locator('.mk-more-badge.failed')).to_have_text('1');assert sheet.locator('.mk-more-grid a:not([href="#/sync"]) .mk-more-badge').count()==0;photo(p,f'03-inventory-more-ar-{theme}.png');p.keyboard.press('Escape');expect(inv).to_be_focused();
   p.locator('#mp-stock-query').fill('أرز');inv.click();check(p,'ar').get_by_role('button',name='عرض القائمة بالإنجليزية').click();expect(p.locator('.mk-stock-board h1')).to_have_text('Inventory');expect(p.locator('#mp-stock-query')).to_have_value('أرز');p.locator('#mp-stock-query').fill('');expect(p.locator('.mp-stock-row')).not_to_have_count(0);photo(p,f'04-inventory-en-{theme}.png');
   p.locator('.mk-stock-board .mk-mobile-dock').get_by_role('button',name='More').click();check(p,'en');photo(p,f'05-inventory-more-en-{theme}.png');p.keyboard.press('Escape');p.get_by_role('button',name='Filter inventory').click();expect(p.get_by_role('dialog',name='Filter inventory')).to_be_visible();photo(p,f'06-stock-filter-en-{theme}.png');p.keyboard.press('Escape');
   p.locator('.mk-stock-board .mp-stock-row').first.click();expect(p.get_by_role('link',name='Full product profile')).to_be_visible();photo(p,f'07-stock-quick-en-{theme}.png');
   p.evaluate("location.hash='#/sales/list'");expect(p.locator('.mk-register')).to_be_visible();p.locator('.mk-register .mk-mobile-dock').get_by_role('button',name='More').click();check(p,'en');photo(p,f'08-register-more-en-{theme}.png');p.keyboard.press('Escape');
   p.evaluate("location.hash='#/settings'");expect(p.locator('#morebtn')).to_be_visible();p.locator('#morebtn').click();check(p,'en');photo(p,f'09-legacy-more-en-{theme}.png');p.keyboard.press('Escape');
   p.evaluate("location.hash='#/dashboard'");expect(p.locator('.mk-home-board')).to_be_visible();p.locator('.mk-home-board .mk-mobile-dock').get_by_role('button',name='More').click();check(p,'en');photo(p,f'10-home-more-en-{theme}.png');assert not sent and not err,(sent,err);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,390,mode='light',role='denied',register=True,inventory=True,height=844,hook=hook)
  p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("location.hash='#/inventory'");expect(p.get_by_role('alert')).to_contain_text('ما عندك صلاحية');p.locator('#morebtn').click(); sheet=check(p,'ar');assert sheet.locator('a[href="#/reports"],a[href="#/reports/accounts"],a[href="#/finance"]').count()==0;assert not sent and not err,(sent,err);c.close()
 print('Shared More: Home, stock, register and legacy settings; two-column icons, two themes/RTL-LTR, no reports/finance leak for denied role, same-scope pending/failed badges only, focus return, English stock and sign-in. No writes.')
finally:s.shutdown()
