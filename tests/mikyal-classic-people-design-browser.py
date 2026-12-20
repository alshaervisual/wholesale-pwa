"""Classic Employees and owners: exact read and exports, no backend outside loopback."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,sys,threading,zipfile
sp=importlib.util.spec_from_file_location('r',Path(__file__).with_name('mikyal-classic-reports-locale-browser.py'));r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r);t=r.t
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda a,e:e if lang=='en' else a
out=Path(sys.argv[4]);out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
expected={'p_business':t.BIZ,'p_from':r.START,'p_to':r.DAY};calls=[];phase='ready';e1='نهى منصور';e2='سليم أبو حسن';o1='عمر كمال';o2='Leila Saleh';payload={'employees':[{'name':e1,'due_to_employee':'325.125','period_accrued':1200,'period_paid':874.875},{'name':e2,'due_to_employee':80,'period_accrued':490,'period_paid':410}],'owners':[{'name':o1,'contributions':'6500.125','withdrawals':1225.25},{'name':o2,'contributions':0,'withdrawals':1200}]}
def hook(route,method,args,url,perms,ops,tstate):
 if method!='report_workers_owners':return False
 assert 'finance.manage' in perms and args==expected,(args,perms);calls.append(args.copy())
 if phase=='error':route.fulfill(status=503,json={'message':'fixture failure'});return True
 data={'employees':[],'owners':[]} if phase=='empty' else {**payload,'owners':[{'name':o1,'contributions':'unverified','withdrawals':0}]} if phase=='invalid' else payload
 route.fulfill(json=data);return True
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,rc,err,ops,*_=t.setup(b,origin,width,mode=theme,role='manager',extra_perms=['finance.manage'],height=1230 if width<=390 else 1080,hook=hook);p.set_default_timeout(6500)
 root=p.locator('.mk-classic-dated-paper');R=root.locator('#report-out');sheet=root.locator('.mp-report-filter-sheet')
 p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic/people'}",lang);expect(root).to_have_attribute('data-report-key','people');expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden(timeout=8000);assert not calls
 def run():root.locator('#run-report').click()
 def capture(label):
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.evaluate('window.scrollTo(0,0);document.activeElement.blur()');p.screenshot(path=out/f'{label}-{lang}-{theme}-{width}.png',animations='disabled')
 def open_period():root.locator('#rdp-filter-period').click();expect(sheet).to_be_visible();expect(root.locator('.chips')).to_have_count(0)
 def apply():sheet.locator('#report-filter-apply').click();expect(sheet).to_be_hidden()
 run();expect(R.get_by_role('table')).to_have_count(2);expect(R.get_by_text(e1,exact=True)).to_be_visible();expect(R.get_by_text(o2,exact=True)).to_be_visible();expect(R.get_by_text('325.125',exact=True)).to_be_visible();capture('people');open_period();capture('people-period');p.keyboard.press('Escape');expect(sheet).to_be_hidden()
 with p.expect_download() as d:p.locator('#classic-report-export-trigger').click();root.locator('#exp-csv').click()
 file=d.value;assert file.suggested_filename==L('تقرير','report')+'-people.csv';assert list(csv.reader(file.path().open(encoding='utf-8-sig')))==[[L('المالك','Owner'),L('إيداعات','Contributions'),L('سحوبات','Withdrawals')],[o1,'6500.125','1225.25'],[o2,'0','1200']]
 with p.expect_download() as d:p.locator('#classic-report-export-trigger').click();root.locator('#exp-xlsx').click()
 with zipfile.ZipFile(d.value.path()) as z:
  text=z.read('xl/worksheets/sheet1.xml').decode();assert o1 in text and e1 not in text
 p.evaluate('window.print=()=>window.didPrint=true');p.locator('#classic-report-export-trigger').click();root.locator('#exp-pdf').click();assert p.evaluate('window.didPrint');p.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();expect(R.get_by_role('table').nth(0)).to_be_visible();expect(R.get_by_role('table').nth(1)).to_be_visible();p.emulate_media(media='screen')
 before=len(calls);open_period();sheet.locator('[aria-labelledby="filter-quick-dates-label"] [data-date-choice="0"]').click();apply();expect(R.get_by_role('table')).to_have_count(0);assert len(calls)==before;expected['p_from']=r.DAY;run();expect(R.get_by_text(e1,exact=True)).to_be_visible();assert len(calls)==before+1
 open_period();sheet.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="range"]').click();sheet.locator('#filter-from').fill('2026-12-03');sheet.locator('#filter-to').fill('2026-12-05');apply();expect(R.get_by_role('table')).to_have_count(0);assert len(calls)==before+1;expected.update(p_from='2026-12-03',p_to='2026-12-05');run();expect(R.get_by_text(o1,exact=True)).to_be_visible()
 before=list(calls);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(R.get_by_text(o1,exact=True)).to_be_visible();assert before==calls;p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
 for phase in ('empty','invalid','error'):
  run();expect(R).to_contain_text(L('لا توجد بيانات','No data.') if phase=='empty' else L('ما قدرنا نتحقق','Could not verify'));expect(R).not_to_contain_text(o1)
 c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';run();expect(R.get_by_text(o1,exact=True)).to_be_visible();p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view','reports.view_cost']};window.dispatchEvent(new Event('syncstate'));}");expect(R.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(R).not_to_contain_text(o1)
 assert not err and not ops,(err,ops);c.close();b.close()
srv.shutdown();print('Classic Employees and owners: separate current and period values, manual date changes, precise Owners-only export and both tables in print, locale/access/error passed',lang,theme,width)
