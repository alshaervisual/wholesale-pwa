"""UI rules across shared surfaces. Loopback fixtures only, no business data or writes."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('purchase',ROOT/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def hook(r,k,d,u,perms,sent,tstate):
 if k=='sync_pull':reply=dict(server_time='2026-12-20T12:00:00Z',permissions=perms,products=[],product_units=[],product_barcodes=[],product_categories=[],parties=[],warehouses=[],cash_accounts=[],stock=[])
 elif k=='report_summary':reply={**dict.fromkeys('net_sales cogs gross_profit damage_and_count_loss operating_expenses salaries transfer_fees supplier_discounts supplier_return_difference net_profit purchases unitemized_pending_amount unitemized_estimated_profit stock_value_now receivables payables cash_total'.split(),0),'from':d['p_from'],'to':d['p_to']}
 elif k=='report_counts_damage':reply=dict(counts=[],damage=[])
 elif k in ('report_debts','sales_invoices','purchase_invoices','list_documents'):reply=[]
 elif k=='sync_apply':raise AssertionError('No writes allowed')
 else:return False
 r.fulfill(json=reply);return True
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,theme in ((320,'light'),(390,'dark'),(1280,'dark')):
   c,p,calls,err,ops,*_=t.setup(b,origin,width,theme,role='manager',height=844,hook=hook,extra_perms=['reports.view_cost','sales.create','finance.manage']);p.set_default_timeout(7200)
   def snap(name):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1');p.evaluate('document.fonts.ready');p.screenshot(path=OUT/f'{name}-{width}-{theme}.png',animations='allow')
   p.evaluate("location.hash='#/dashboard'");h=p.locator('.mk-home-board');expect(h.locator('.mk-summary-body')).to_have_attribute('data-state','ok');expect(h.locator('.mk-board-latest')).to_contain_text('ما في فواتير');expect(h.locator('.mk-board-queue-banner.quiet')).to_be_visible();assert h.locator('.mk-content').evaluate("e=>{const c=[...e.children],i=s=>c.findIndex(x=>x.matches(s));return i('.mk-summary')+1===i('.mk-board-balances')&&i('.mk-board-balances')<i('.mk-board-latest')&&i('.mk-board-latest')<i('.mk-board-stock')&&i('.mk-board-stock')<i('.mk-board-queue')}")
   hero=h.locator('.mk-hero');assert hero.evaluate("e=>{const bg=getComputedStyle(e).backgroundImage;return bg.startsWith('linear-gradient(120deg')&&!bg.includes('repeating')}");expect(hero.locator('.mk-board-hero-trend')).to_have_count(0);expect(h.locator('.mk-board-dock-actions .mk-primary')).to_have_count(1);assert h.locator('.mk-board-dock-actions .mk-primary').evaluate('e=>getComputedStyle(e).borderRadius')=='10px'
   expected='#96e6c6' if theme=='dark' else '#006452';assert p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()") == expected;snap('home')
   other=h.locator('.mk-board-dock-actions>button');other.click();other_sheet=h.locator('.mk-board-sheet[open]');expect(other_sheet).to_be_visible();assert other_sheet.locator('a[href="#/finance/customer-receipt"] svg').get_attribute('data-icon')=='arrow-down-left';assert other_sheet.locator('a[href="#/finance/supplier-pay"] svg').get_attribute('data-icon')=='arrow-up-right';p.keyboard.press('Escape');expect(other).to_be_focused()
   # Desktop hover only. Press feedback is checked without a click or navigation.
   if width==1280:
    p.emulate_media(reduced_motion='no-preference');other.scroll_into_view_if_needed();other.hover();p.mouse.down();p.wait_for_function("getComputedStyle(document.querySelector('.mk-board-dock-actions>button')).scale==='0.97'");snap('press');p.mouse.move(2,2);p.mouse.up();assert not other_sheet.is_visible()
    more=h.locator('.mk-rail .mk-nav-main button');more.click();more_sheet=p.locator('.mk-shared-more[open]');tile=more_sheet.locator('.mk-more-grid>a').first;tile.hover();expect(tile).to_be_visible();p.wait_for_function("getComputedStyle(document.querySelector('.mk-more-grid>a:hover')).translate==='0px -8px'");snap('hover');p.emulate_media(reduced_motion='reduce');assert tile.evaluate('e=>getComputedStyle(e).translate')=='none';p.keyboard.press('Escape')
   if width<500:
    glyph=h.locator('nav.mk-mobile-dock>a>svg').first;assert glyph.evaluate("e=>{const s=getComputedStyle(e);return e.getBoundingClientRect().width-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)>=20}")
   p.evaluate("location.hash='#/invoices/classic/sale'");finder=p.locator('.mk-classic-finder');expect(finder.locator('#fnd-list')).to_contain_text('لا توجد فواتير');assert finder.locator('.mcf-query').evaluate('e=>getComputedStyle(e).borderStyle')=='none';assert finder.locator('.mcf-field').first.evaluate('e=>getComputedStyle(e).borderStyle')=='solid';snap('finder');p.emulate_media(reduced_motion='no-preference');trigger=finder.locator('#fnd-status');trigger.click();sheet=finder.locator('#fnd-status-picker');expect(sheet).to_be_visible();assert sheet.evaluate('e=>getComputedStyle(e).animationDuration')=='0.24s';assert sheet.locator('[data-status-choice] svg').first.evaluate('e=>getComputedStyle(e).strokeWidth')=='1.5px';p.emulate_media(reduced_motion='reduce');assert sheet.evaluate('e=>getComputedStyle(e).animationName')=='none';snap('chooser');p.keyboard.press('Escape');expect(trigger).to_be_focused();
   if width==390:
    held=[];p.route('**/stub/rest/v1/rpc/list_documents',lambda route:held.append(route));p.evaluate("location.hash='#/invoices/classic/purchase'");expect(finder.locator('.mk-content-skeleton[aria-hidden=true]>i')).to_have_count(4);expect(finder.locator('#fnd-list [role=status]')).to_contain_text('جارٍ');assert not finder.locator('#fnd-list tr').count();snap('data-loading');assert len(held)==1;held.pop().fulfill(json=[]);expect(finder.locator('.mk-content-skeleton')).to_have_count(0);expect(finder.locator('#fnd-list')).to_contain_text('لا توجد فواتير')
   if width==320:
    p.evaluate("localStorage.setItem('mikyal.home.language','en');location.hash='#/finance'");panel=p.locator('.mk-classic-finance .mk-ops-panel');expect(panel.get_by_text('Customer receipt',exact=True)).to_be_visible();expect(panel.get_by_role('link',name='Customer receipt with manual allocation')).to_have_class('btn sec mk-finance-manual');assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll('input,select,button,a')].filter(x=>x.offsetWidth).every(x=>x.getBoundingClientRect().right<=e.getBoundingClientRect().right)");snap('finance')
   assert not err and not ops,(err,ops);c.close()
  b.close()
 print('UI rules passed: retained palette/hero gradient and icon docking, Home order/actions, no fake loading content, Finder focus/field boundaries and shared motion, desktop press/hover, reduced motion and narrow finance controls. No writes.')
finally:server.shutdown()
