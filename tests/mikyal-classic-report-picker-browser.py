"""Shared Classic Report switcher (all tenancies simulated, no real account access)."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading

file=Path(__file__)
s=importlib.util.spec_from_file_location('purchase',file.with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=file.resolve().parents[1]));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
all_choices=['summary','compare','profit','stock','debts','statement','cash','expenses','counts','people','item','integrity']
same_picker=['statement','summary','compare','profit','debts','cash','expenses','counts','people','integrity']
def hook(route,method,args,url,perms,writes,tstate):
 if method not in ('report_summary','report_period_comparison'):return False
 assert 'reports.view_cost' in perms and args['p_business']==t.BIZ
 keys='net_sales cogs gross_profit damage_and_count_loss operating_expenses salaries transfer_fees supplier_discounts supplier_return_difference net_profit purchases unitemized_pending_amount unitemized_cost_from_count unitemized_estimated_profit stock_value_now receivables payables cash_total'.split()
 def data(first,last):return {**dict.fromkeys(keys,0),'from':args[first],'to':args[last]}
 route.fulfill(json=data('p_from','p_to') if method=='report_summary' else {'period1':data('p_f1','p_t1'),'period2':data('p_f2','p_t2')});return True
def go(p,key):p.evaluate('k=>location.hash=k','#/reports/classic/'+key)
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,height,theme,lang in [(390,844,'dark','ar'),(320,620,'light','ar'),(1280,880,'light','en')]:
   c,p,calls,err,writes,*_=t.setup(b,origin,width,theme,role='manager',accounts=True,supplier_pay=True,extra_perms=['reports.view_cost'],height=height,hook=hook);expect(p.locator('#mk-launch')).to_be_hidden(timeout=9000)
   p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);go(p,'statement')
   root=p.locator('.mk-classic-dated-paper');trigger=root.locator('#rdp-report-select');sheet=root.locator('#rdp-report-picker');current=sheet.locator('[aria-current=page]');opts=sheet.locator('[data-report-choice]');label=f'{lang}-{theme}-{width}'
   expect(trigger).to_have_attribute('aria-expanded','false');expect(root.locator('select#rdp-report-select')).to_have_count(0);expect(root.locator('#r-party-open')).to_have_attribute('aria-haspopup','dialog');expect(trigger).to_have_accessible_name('التقرير كشف حساب' if lang=='ar' else 'Report Account statement')
   p.screenshot(path=out/f'statement-closed-{label}.png',animations='disabled');trigger.focus();trigger.press('Enter');expect(sheet).to_be_visible();expect(sheet).to_have_accessible_name('اختَر التقرير' if lang=='ar' else 'Choose a report');expect(trigger).to_have_attribute('aria-expanded','true');expect(sheet.locator('header button')).to_be_focused();expect(current).to_have_attribute('data-report-choice','statement')
   assert opts.evaluate_all('xs=>xs.map(x=>x.dataset.reportChoice)')==all_choices
   rect=sheet.evaluate('e=>({bottom:e.getBoundingClientRect().bottom,width:e.scrollWidth,viewport:innerWidth,height:e.getBoundingClientRect().height,vh:innerHeight})')
   assert abs(rect['bottom']-p.viewport_size['height'])<2 and rect['width']<=rect['viewport'] and rect['height']<=rect['vh']*.81,rect
   assert min(opts.evaluate_all('xs=>xs.map(x=>x.getBoundingClientRect().height)'))>=48
   p.evaluate('document.fonts.ready');p.screenshot(path=out/f'statement-picker-{label}.png',animations='disabled');p.keyboard.press('Escape');expect(sheet).to_be_hidden();expect(trigger).to_be_focused();expect(trigger).to_have_attribute('aria-expanded','false')
   trigger.click();before=p.url;current.click();expect(sheet).to_be_hidden();expect(trigger).to_be_focused();assert p.url==before
   trigger.click();p.mouse.click(2,2);expect(sheet).to_be_hidden();expect(trigger).to_be_focused()
   for key in same_picker[1:] if width==390 else ['cash']:
    trigger.click();sheet.locator(f'[data-report-choice={key}]').click();expect(root).to_have_attribute('data-report-key',key);expect(sheet).to_be_hidden();trigger.click();expect(current).to_have_attribute('data-report-choice',key);assert opts.evaluate_all('xs=>xs.map(x=>x.dataset.reportChoice)')==all_choices
    if key=='cash':p.screenshot(path=out/f'cash-picker-{label}.png',animations='disabled')
    p.keyboard.press('Escape')
   trigger.click();sheet.locator('[data-report-choice=stock]').click();p.wait_for_function("location.hash==='#/reports/classic/stock'",timeout=5000);expect(root).to_have_attribute('data-report-key','stock');assert not err and not writes,(err,writes);c.close()
  c,p,calls,err,writes,*_=t.setup(b,origin,390,accounts=True);expect(p.locator('#mk-launch')).to_be_hidden();go(p,'statement');p.locator('#rdp-report-select').click();sheet=p.locator('#rdp-report-picker');assert sheet.locator('[data-report-choice]').evaluate_all('xs=>xs.map(x=>x.dataset.reportChoice)')==['debts','statement','cash','expenses'];assert not err and not writes,(err,writes);c.close();b.close()
 print('Shared Classic picker: shared shell and permitted choices, all destinations/order, role-limited choices, light/dark and RTL/LTR, Escape/backdrop/selected and focus restore, no writes.')
finally:server.shutdown()
