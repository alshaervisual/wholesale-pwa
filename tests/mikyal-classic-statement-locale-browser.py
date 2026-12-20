"""Exercise the retained statement, exact report scope, direct exports and print."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,io,sys,threading,zipfile
s=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
root=Path(__file__).resolve().parents[1];server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=root));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
A='c4959ea7-cc03-4919-9484-99028f08ac3b';B='750bab42-0986-40b6-b720-921127f33715'
def open_report(p,pid,kind):p.evaluate('v=>location.hash=v',f'#/reports/statement-classic/{pid}/{kind}/2026-12-01/2026-12-19');return p.locator('.mk-classic-statement')
def download(p,button):
 with p.expect_download() as d:button.click()
 return d.value.suggested_filename,Path(d.value.path()).read_bytes()
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme in ('light','dark'):
   for lang in ('ar','en'):
    en=lang=="en"
    c,p,calls,err,sent,known,state=t.setup(b,origin,390,theme,accounts=True,supplier_pay=True);p.set_default_timeout(7000)
    expect(p.locator('#mk-launch')).to_be_hidden();state['statement_custom_memo']=True;p.evaluate("x=>localStorage.setItem('mikyal.home.language',x)",lang);r=open_report(p,B,'customers');expect(r).to_have_attribute('dir','ltr' if en else 'rtl');expect(r.get_by_text('Sales invoice S-01042' if en else 'فاتورة بيع S-01042',exact=True)).to_be_visible();expect(r).to_contain_text('ملاحظة يدوية MIX-08');expect(r).to_contain_text('1,180');expect(r).to_contain_text('A positive balance means this account owes us' if en else 'الرصيد الموجب');expect(p.locator('.mk-classic-statement-layout h2')).to_contain_text('متجر الساحة');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'classic-posted-{lang}-{theme}.png');r.locator('#report-out').screenshot(path=out/f'classic-ledger-{lang}-{theme}.png')
    assert any(k=='report_party_statement' and a['p_party']==B and a['p_business']==t.BIZ and a['p_from']=='2026-12-01' and a['p_to']=='2026-12-19' for k,a in calls)
    name,data=download(p,r.locator('#exp-csv'));assert name.endswith('.csv');records=list(csv.reader(io.StringIO(data.decode('utf-8-sig'))));assert records[0]==(['Date','Description','Debit','Credit','Balance'] if en else ['التاريخ','البيان','مدين','دائن','الرصيد']);assert records[-1]==['2026-12-19','ملاحظة يدوية MIX-08','0','100','1180'],records
    name,data=download(p,r.locator('#exp-xlsx'));assert name.endswith('.xlsx');z=zipfile.ZipFile(io.BytesIO(data));sheet=z.read('xl/worksheets/sheet1.xml').decode();assert f'rightToLeft="{0 if en else 1}"' in sheet and 'ملاحظة يدوية MIX-08' in sheet and '<v>1180</v>' in sheet
    p.evaluate('window.print=()=>{window.printed=true}');r.locator('#exp-pdf').click();assert p.evaluate('window.printed');p.emulate_media(media='print');sheet=p.locator('#mk-ledger-print');expect(sheet).to_be_visible();expect(sheet).to_contain_text('متجر الساحة');expect(sheet).to_contain_text('1,180');expect(sheet).to_contain_text('MIX-08');p.pdf(path=out/f'classic-paper-{lang}-{theme}.pdf',format='A4');p.evaluate("window.dispatchEvent(new Event('afterprint'))");expect(sheet).to_have_count(0);p.emulate_media(media='screen')
    r.locator('#r-to').fill('2026-12-01');expect(r.locator('#exp-csv')).to_be_disabled();r.locator('#run-report').click();expect(r).to_contain_text('No movements were posted' if en else 'ما في حركات');expect(r.locator('#exp-csv')).to_be_enabled();p.screenshot(path=out/f'classic-empty-{lang}-{theme}.png')
    state['statement_error']=True;r.locator('#run-report').click();expect(r.get_by_role('alert')).to_contain_text('Could not verify' if en else 'ما قدرنا نتحقق');expect(r.locator('#exp-pdf')).to_be_disabled();p.screenshot(path=out/f'classic-failed-{lang}-{theme}.png');state['statement_error']=False
    r=open_report(p,A,'suppliers');expect(r.get_by_text('Purchase invoice P-00322' if en else 'فاتورة شراء P-00322',exact=True)).to_be_visible();expect(r).to_contain_text('-1,056');p.screenshot(path=out/f'classic-supplier-{lang}-{theme}.png')
    r.locator('#r-party').select_option(B);r.locator('#run-report').click();expect(p.locator('.mk-classic-statement-layout h2')).to_contain_text('متجر الساحة');expect(p.get_by_role('link',name='Back to account statement' if en else 'رجوع لكشف الحساب')).to_have_attribute('href',f'#/reports/statement/{B}/customers/2026-12-01/2026-12-19');
    c.set_offline(True);expect(r.get_by_role('status')).to_contain_text('Connect to the internet' if en else 'يحتاج إنترنت');expect(r.locator('#exp-csv')).to_be_disabled();p.screenshot(path=out/f'classic-offline-{lang}-{theme}.png');assert not sent and not err,(sent,err);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,320,accounts=True,supplier_pay=True);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/reports/classic/statement?from=2026-12-01&to=2026-12-19'}");r=p.locator('.mk-classic-statement');expect(r.locator('#r-from')).to_have_value('2026-12-01');r.locator('#r-party').select_option(A);r.locator('#run-report').click();expect(r).to_contain_text('Payment PAY-0105');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate("async()=>{(await import('/js/mikyal-more.js')).useLanguage('ar')}");expect(r.get_by_role('button',name='عرض',exact=True)).to_be_visible();expect(r).to_contain_text('دفع PAY-0105');assert not err and not sent,(err,sent);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,390,role='denied',accounts=True);p.evaluate("()=>localStorage.setItem('mikyal.home.language','en')");open_report(p,B,'customers');expect(p.get_by_role('alert')).to_contain_text('needs report access to view statements');assert not any(k=='report_party_statement' for k,_ in calls) and not sent and not err,(sent,err);c.close();b.close()
 print('Classic statement in both languages/themes: exact account and range, signed balances, native memo preserved, direct CSV/XLSX and actual print PDF, empty/error/offline, permission denial, no writes.')
finally:server.shutdown()
