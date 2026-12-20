"""Classic Account balances and Ledger checks, using loopback-only records."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,sys,threading,zipfile
sp=importlib.util.spec_from_file_location('r',Path(__file__).with_name('mikyal-classic-reports-locale-browser.py'));r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r);t=r.t
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda a,e:e if lang=='en' else a
out=Path(sys.argv[4]);out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
phase='ready';calls=[];name='مؤسسة الندى';name2='Baraka Supply';name3='متجر الوادي | Alwadi';debt=[{'name':name,'type':'customer','balance':'2048.735'},{'name':name2,'type':'supplier','balance':-716.25},{'name':name3,'type':'both','balance':0}]
checks={'trial_balance_diff':'0.0049','inventory_gl':'9824.750','inventory_movements':'9824.75','inventory_diff':0,'negative_batches':0,'ok':True}
def hook(route,method,args,url,perms,ops,tstate):
 if method not in ('report_debts','report_integrity_check'):return False
 assert r.PERMS[method] in perms and args=={'p_business':t.BIZ},(method,args,perms);calls.append(method)
 if phase=='error':route.fulfill(status=503,json={'message':'fixture failure'});return True
 if method=='report_debts':data=[] if phase=='empty' else [{'name':name,'type':'unverified','balance':'10.25'}] if phase=='invalid' else debt
 else:data={**checks,'negative_batches':2,'inventory_movements':'9838.875','inventory_diff':-14.125,'ok':False} if phase=='warning' else {**checks,'inventory_gl':'unverified'} if phase=='invalid' else checks
 route.fulfill(json=data);return True
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,rc,err,ops,*_=t.setup(b,origin,width,mode=theme,role='manager',extra_perms=['reports.view_cost'],height=1140 if width<=390 else 1080,hook=hook);p.set_default_timeout(6500)
 root=p.locator('.mk-classic-dated-paper');R=root.locator('#report-out');key='#rdp-report-select'
 p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic/debts'}",lang)
 def mount(code):
  expect(root).to_have_attribute('data-report-key',code);expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden(timeout=8000)
  expect(root.locator(':is(.chips,input[type=date],#rdp-filter-period)')).to_have_count(0)
  expect(R.get_by_role('table')).to_have_count(0)
 def run():root.locator('#run-report').click()
 def capture(label):
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.evaluate('window.scrollTo(0,0);document.activeElement.blur()');p.screenshot(path=out/f'{label}-{lang}-{theme}-{width}.png',animations='disabled')
 def export(code,rows,token):
  with p.expect_download() as d:p.locator('#classic-report-export-trigger').click();root.locator('#exp-csv').click()
  file=d.value;assert file.suggested_filename==f"{L('تقرير','report')}-{code}.csv"
  assert list(csv.reader(file.path().open(encoding='utf-8-sig')))==rows
  with p.expect_download() as d:p.locator('#classic-report-export-trigger').click();root.locator('#exp-xlsx').click()
  with zipfile.ZipFile(d.value.path()) as z:assert token in z.read('xl/worksheets/sheet1.xml').decode()
  p.evaluate('window.print=()=>window.didPrint=true');p.locator('#classic-report-export-trigger').click();root.locator('#exp-pdf').click();assert p.evaluate('window.didPrint');p.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();expect(R.get_by_role('table')).to_be_visible();p.emulate_media(media='screen')
 mount('debts');assert not calls;run();expect(R.get_by_text(name,exact=True)).to_be_visible();expect(R.get_by_text('-716.25',exact=True)).to_be_visible();expect(R.get_by_text('716.25',exact=True)).to_be_visible();expect(R.get_by_text(name3,exact=True)).to_be_visible();capture('balances')
 export('debts',[[L('الطرف','Account'),L('النوع','Type'),L('الرصيد (موجب = مدين لنا)','Balance (positive means owed to us)')],[name,L('زبون','Customer'),'2048.735'],[name2,L('مورد','Supplier'),'-716.25'],[name3,L('زبون ومورد','Customer and supplier'),'0']],name3)
 for phase in ('empty','invalid','error'):
  run();expect(R).to_contain_text(L('لا توجد بيانات','No data.') if phase=='empty' else L('ما قدرنا نتحقق','Could not verify'));expect(R).not_to_contain_text(name)
 phase='ready';before=list(calls);root.locator(key).click();root.locator('#rdp-report-picker [data-report-choice=integrity]').click();mount('integrity');assert before==calls;run();result=R.locator('#integrity-result');expect(result).to_have_attribute('data-status','ok');expect(R.get_by_role('row')).to_have_count(7);expect(R.get_by_text('0.0049',exact=True)).to_be_visible();capture('checks')
 export('integrity',[[L('الفحص','Check'),L('القيمة','Value')],[L('فرق ميزان القيود','Trial balance difference'),'0.0049'],[L('المخزون في الدفتر','Inventory in the ledger'),'9824.750'],[L('قيمة حركات المخزون','Inventory movements value'),'9824.75'],[L('فرق المخزون','Inventory difference'),'0'],[L('دفعات برصيد سالب','Batches with negative stock'),'0'],[L('الفحص سليم','Check passed'),L('نعم','Yes')]],'9824.750')
 phase='warning';run();expect(result).to_have_attribute('data-status','warn');expect(R.get_by_text('-14.125',exact=True)).to_be_visible();capture('checks-warning')
 before=list(calls);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(R.get_by_text('-14.125',exact=True)).to_be_visible();assert before==calls;p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
 phase='invalid';run();expect(R.get_by_role('alert')).to_contain_text(L('ما قدرنا نتحقق','Could not verify'));expect(result).to_have_count(0)
 c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';run();expect(result).to_have_attribute('data-status','ok');p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view']};window.dispatchEvent(new Event('syncstate'));}");expect(R.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(result).to_have_count(0)
 root.locator(key).click();root.locator('#rdp-report-picker [data-report-choice=debts]').click();mount('debts');run();expect(R.get_by_text(name,exact=True)).to_be_visible();expect(root.locator('#rdp-report-picker [data-report-choice=integrity]')).to_have_count(0)
 assert not err and not ops,(err,ops);c.close();b.close()
srv.shutdown();print('Classic Account balances and Ledger checks: no date inputs, manual runs, exact arguments, signed values, status, exact exports, print, locale and permissions passed',lang,theme,width)
