"""Statement labels in both languages, with synthetic ledgers and no writes."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
A='c4959ea7-cc03-4919-9484-99028f08ac3b';B='750bab42-0986-40b6-b720-921127f33715'
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme in [(320,'light'),(390,'light'),(390,'dark')]:
   c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,accounts=True,supplier_pay=True,register=True,height=844);v=p.locator('.mk-party-statement');cap=lambda label:p.screenshot(path=out/f'{label}-{width}-{theme}.png',animations='disabled')
   def open_side(pid,side):p.evaluate('path=>location.hash=path',f'#/reports/statement/{pid}/{side}');return v.locator('.mp-statement-rows a')
   def switch():v.locator('.mp-dock .mk-pill-nav button').click();p.locator('.mk-shared-more[open] .mk-more-language').click()
   a=open_side(A,'suppliers');expect(a).to_contain_text('P-00322');before=len([k for k,_ in calls if k=='report_party_statement']);switch();expect(v).to_have_attribute('dir','ltr');expect(v.locator('h1')).to_have_text('توريدات الوادي');expect(v.locator('.mp-metrics')).to_contain_text('1,056.00 ILS');expect(v.locator('.mp-metrics')).to_contain_text('860.00 ILS');expect(a).to_contain_text('Purchase invoice');expect(v.locator('.mp-statement-row').first.locator('.mp-direction')).to_have_text('Credit');expect(v.locator('.mp-statement-row').last).to_contain_text('الصندوق الرئيسي');assert len([k for k,_ in calls if k=='report_party_statement'])==before;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');cap('supplier-en')
   v.get_by_role('button',name='Filter and sort').click();dlg=p.get_by_role('dialog',name='Filter and sort');expect(dlg).to_be_visible();dlg.locator('#filter-source').select_option('supplierPayments');cap('filters-en');dlg.get_by_role('button',name='Apply').click();expect(v.locator('.mp-statement-row')).to_have_count(1);expect(v.locator('.mp-info').first).to_contain_text('This is not the account balance');expect(v.locator('.mp-metrics')).to_contain_text('1,056.00 ILS');cap('filtered-en');switch();expect(v.locator('.mp-statement-row')).to_have_count(1);switch();expect(v.locator('.mp-report-chips')).to_contain_text('Original supplier payments');
   v.get_by_role('button',name='Preview and export (Arabic)').click();export=p.get_by_role('dialog',name='معاينة التقرير');expect(export.locator('canvas')).to_be_visible()
   with p.expect_download() as d:export.locator('#report-csv').click()
   doc=Path(d.value.path()).read_text(encoding='utf-8-sig');assert 'PAY-0105' in doc and 'P-00322' not in doc and '-1056.00' in doc and 'رصيد الحساب' in doc,doc;p.keyboard.press('Escape')
   a=open_side(B,'customers');expect(a).to_contain_text('Sales invoice');expect(a).to_contain_text('S-01042');expect(v.locator('.mp-metrics')).to_contain_text('1,180.00 ILS');expect(v.locator('.mp-statement-row').first.locator('.mp-direction')).to_have_text('Debit');cap('customer-en');c.set_offline(True);expect(v.locator('.mp-detail-status')).to_contain_text('Connect to the internet');expect(v.get_by_role('button',name='Preview and export (Arabic)')).to_be_disabled();assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,accounts=True,role='denied');p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/reports/statement/"+A+"/suppliers'}");expect(p.get_by_role('alert')).to_contain_text('needs report access to view statements');assert not [k for k,args in calls if k=='report_party_statement'] and not ops and not err;c.close();b.close()
 print('Verified statement labels, permissions and access, balances, scoped export, language-switch continuity and offline disabling; synthetic only.')
finally:server.shutdown()
