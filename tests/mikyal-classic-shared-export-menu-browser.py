"""Check shared and duplicate Classic export surfaces with synthetic fixtures only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading
file=Path(__file__);sp=importlib.util.spec_from_file_location('t',file.with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=file.resolve().parents[1]));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
keys='net_sales cogs gross_profit damage_and_count_loss operating_expenses salaries transfer_fees supplier_discounts supplier_return_difference net_profit purchases unitemized_pending_amount unitemized_cost_from_count unitemized_estimated_profit stock_value_now receivables payables cash_total'.split()
def hook(r,k,d,url,perms,writes,tstate):
 if k not in ('report_summary','report_period_comparison','report_stock','report_cash_movement'):return False
 assert d['p_business']==t.BIZ
 def data(first,last):return {**dict.fromkeys(keys,0),'from':d[first],'to':d[last]}
 reports={'report_summary':lambda:data('p_from','p_to'),'report_period_comparison':lambda:{'period1':data('p_f1','p_t1'),'period2':data('p_f2','p_t2')},'report_stock':lambda:[{'name':'أرز تجريبي','qty_base':20,'value':42.5,'avg_unit_cost':2.125,'below_reorder':True}],'report_cash_movement':lambda:[{'name':'صندوق تجريبي','opening':20,'in':10,'out':3,'closing':27}]}
 r.fulfill(json=reports[k]());return True

def go(page,key):page.evaluate('k=>location.hash=k','#/reports/classic/'+key)
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme,lang,targets in [(390,'dark','ar',('summary','compare','profit','stock','debts','cash','expenses','counts','people','item','integrity')),(320,'light','ar',('compare','cash','stock')),(1280,'light','en',('compare','stock'))]:
   c,p,calls,err,writes,*_=t.setup(b,origin,width,theme,accounts=True,supplier_pay=True,role='manager',extra_perms=['reports.view_cost'],height=844 if width<500 else 880,hook=hook);expect(p.locator('#mk-launch')).to_be_hidden(timeout=9000);p.set_default_timeout(6000);p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang)
   for key in targets:
    go(p,key)
    want=p.locator(f'.mk-classic-dated-paper[data-report-key={key}]') if key not in ('stock','item') else p.locator(f'.mk-classic-reports [data-tab={key}].on')
    expect(want).to_be_visible();trigger=p.locator('#classic-report-export-trigger');menu=p.locator('#classic-report-export-menu');expect(trigger).to_have_count(1);expect(menu).to_be_hidden();expect(p.locator('#exp-csv')).to_be_hidden();expect(p.locator('#exp-xlsx')).to_be_hidden();expect(p.locator('#exp-pdf')).to_be_hidden()
    if key in ('cash','stock'):p.locator('#run-report').click();expect(p.locator('#report-out')).to_contain_text('صندوق تجريبي' if key=='cash' else 'أرز تجريبي')
    trigger.click();expect(menu).to_be_visible();expect(menu).to_have_accessible_name('تصدير التقرير' if lang=='ar' else 'Export report');expect(menu.get_by_role('button',name='Excel',exact=True)).to_be_visible();expect(menu.get_by_role('button',name='CSV',exact=True)).to_be_visible();expect(menu.locator('#exp-pdf')).to_have_text('طباعة / حفظ PDF' if lang=='ar' else 'Print / Save PDF');expect(menu.locator('.classic-export-choices>button')).to_have_count(3)
    assert menu.evaluate('d=>Math.abs(d.getBoundingClientRect().bottom-innerHeight)<2 && d.scrollWidth<=d.clientWidth+2')
    assert p.evaluate("()=>Math.abs(document.querySelector('#run-report').getBoundingClientRect().width-document.querySelector('#classic-report-export-trigger').getBoundingClientRect().width)<1")
    if key in ('compare','cash','stock'):p.evaluate('document.fonts.ready');p.screenshot(path=out/f'{key}-menu-{lang}-{theme}-{width}.png',animations='disabled')
    if key=='stock':
     with p.expect_download() as d:menu.locator('#exp-csv').click()
     assert 'أرز تجريبي,20,42.5' in d.value.path().read_text(encoding='utf-8-sig')
    else:p.keyboard.press('Escape')
    expect(menu).to_be_hidden();expect(trigger).to_be_focused();expect(trigger).to_have_attribute('aria-expanded','false')
   go(p,'statement');expect(p.locator('#statement-export-trigger')).to_be_visible();expect(p.locator('#classic-report-export-trigger')).to_have_count(0)
   assert not err and not writes,(err,writes);c.close()
  c,p,calls,err,writes,*_=t.setup(b,origin,390,role='denied');go(p,'compare');expect(p.get_by_role('alert')).to_contain_text('صلاحية');expect(p.locator('#classic-report-export-trigger')).to_have_count(0);assert not err and not writes,(err,writes);c.close();b.close()
 print('Shared Classic report export menu: all 11 in-scope reports, 3 unchanged capabilities, duplicate fallback, accessible focus, both languages and no writes.')
finally:server.shutdown()
