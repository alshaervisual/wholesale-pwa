"""Statement labels in both languages, with synthetic ledgers and no writes."""
import csv,functools,importlib.util,io,sys,threading,zipfile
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
   expect(p.locator('#mk-launch')).to_be_hidden();a=open_side(A,'suppliers');expect(a).to_contain_text('P-00322');before=len([k for k,_ in calls if k=='report_party_statement']);switch();expect(v).to_have_attribute('dir','ltr');expect(v.locator('h1')).to_have_text('توريدات الوادي');expect(v.locator('.mp-metrics')).to_contain_text('1,056.00 ILS');expect(v.locator('.mp-metrics')).to_contain_text('860.00 ILS');expect(a).to_contain_text('Purchase invoice');expect(v.locator('.mp-statement-row').first.locator('.mp-direction')).to_have_text('Credit');expect(v.locator('.mp-statement-row').last).to_contain_text('الصندوق الرئيسي');assert len([k for k,_ in calls if k=='report_party_statement'])==before;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');cap('supplier-en')
   v.get_by_role('button',name='Filter and sort').click();dlg=p.get_by_role('dialog',name='Filter and sort');expect(dlg).to_be_visible();dlg.locator('#filter-source').select_option('supplierPayments');cap('filters-en');dlg.get_by_role('button',name='Apply').click();expect(v.locator('.mp-statement-row')).to_have_count(1);expect(v.locator('.mp-info').first).to_contain_text('This is not the account balance');expect(v.locator('.mp-metrics')).to_contain_text('1,056.00 ILS');cap('filtered-en');switch();expect(v.locator('.mp-statement-row')).to_have_count(1);switch();expect(v.locator('.mp-report-chips')).to_contain_text('Original supplier payments');
   def open_export(locale):
    v.locator('#report-export').click();dlg=p.get_by_role('dialog',name='Report preview' if locale=='en' else 'معاينة التقرير');expect(dlg).to_have_attribute('dir','ltr' if locale=='en' else 'rtl');expect(dlg.locator('canvas')).to_have_count(1);return dlg
   def actions():
    menu=p.locator('#report-export-menu');
    if not menu.is_visible():p.locator('#report-export-options').click()
    return menu
   def grab(dialog,selector):
    if dialog.locator('#report-export-options').count():dialog=actions()
    with p.expect_download() as down:dialog.locator(selector).click()
    return down.value.suggested_filename,Path(down.value.path()).read_bytes()
   def records(blob):return list(csv.reader(io.StringIO(blob.decode('utf-8-sig'))))
   export=open_export('en');expect(export.get_by_text('Closing balance (full account)')).to_be_visible();assert export.locator('.mp-report-preview-summary').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==2;cap('export-en');dlg=export.locator('#report-preview-zoom');dlg.click();expect(dlg).to_have_accessible_name('Zoom out');expect(dlg).to_have_attribute('aria-pressed','true');dlg.click()
   _,blob=grab(export,'#report-csv');data=records(blob);assert ['Date','Description','Debit','Credit','Account balance'] in data and data[-1]==['2026-12-19','Payment PAY-0105','80.00','0.00','-1056.00'] and 'P-00322' not in str(data),data
   _,book=grab(export,'#report-xlsx');z=zipfile.ZipFile(io.BytesIO(book));assert 'name="Report"' in z.read('xl/workbook.xml').decode();sheet=z.read('xl/worksheets/sheet1.xml').decode();assert all(x in sheet for x in ('Payment PAY-0105','-1056.00','Account balance','توريدات الوادي')),sheet
   name,pdf=grab(export,'#report-pdf');assert name.endswith('.pdf') and pdf.startswith(b'%PDF-') and b'/Count 1' in pdf;(out/f'paper-en-{width}-{theme}.pdf').write_bytes(pdf)
   p.evaluate("window.print=()=>{window.__printedPages=document.querySelectorAll('.mp-report-print canvas').length;window.dispatchEvent(new Event('afterprint'))}");actions().locator('#report-print').click();assert p.evaluate('window.__printedPages')==1 and not p.locator('.mp-report-print').count()
   actions().locator('#report-share').click();share=p.get_by_role('dialog',name='Share report');expect(share).to_be_visible();expect(share.locator('#report-share-pdf')).to_have_accessible_name('Share PDF');cap('share-en');p.evaluate("Object.defineProperty(navigator,'canShare',{configurable:true,value:undefined})");share.locator('#report-share-pdf').click();expect(share.get_by_role('status')).to_contain_text('Direct sharing is not available here');name,png=grab(share,'#report-image-save');assert name.endswith('.png') and png[:8]==bytes.fromhex('89504e470d0a1a0a');(out/f'paper-en-{width}-{theme}.png').write_bytes(png);share.get_by_role('button',name='Cancel').click();export.get_by_role('button',name='Close').click()
   switch();export=open_export('ar');cap('export-ar');_,blob=grab(export,'#report-csv');data=records(blob);assert ['التاريخ','البيان','مدين','دائن','رصيد الحساب'] in data and data[-1]==['2026-12-19','دفع PAY-0105','80.00','0.00','-1056.00'],data;actions().locator('#report-share').click();share=p.get_by_role('dialog',name='مشاركة التقرير');expect(share).to_be_visible();cap('share-ar');share.get_by_role('button',name='إلغاء').click();export.get_by_role('button',name='إغلاق').click();switch()
   state['statement_custom_memo']=True;a=open_side(B,'customers');expect(a).to_contain_text('Sales invoice');expect(a).to_contain_text('S-01042');expect(v.locator('.mp-metrics')).to_contain_text('1,180.00 ILS');expect(v.locator('.mp-statement-row').first.locator('.mp-direction')).to_have_text('Debit');cap('customer-en');export=open_export('en');_,blob=grab(export,'#report-csv');data=records(blob);assert ['2026-12-19','ملاحظة يدوية MIX-08','0.00','100.00','1180.00'] in data and 'Sales invoice S-01042' in str(data),data
   c.set_offline(True);expect(v.locator('.mp-detail-status')).to_contain_text('Connect to the internet');actions().locator('#report-csv').click();expect(actions().get_by_role('status')).to_contain_text('The results have changed');p.keyboard.press('Escape');export.get_by_role('button',name='Close').click();expect(v.get_by_role('button',name='Preview and export',exact=True)).to_be_disabled();assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,accounts=True,role='denied');p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/reports/statement/"+A+"/suppliers'}");expect(p.get_by_role('alert')).to_contain_text('needs report access to view statements');assert not [k for k,args in calls if k=='report_party_statement'] and not ops and not err;c.close();b.close()
 print('Verified statement labels, permissions and access, balances, scoped export, language-switch continuity and offline disabling; synthetic only.')
finally:server.shutdown()
