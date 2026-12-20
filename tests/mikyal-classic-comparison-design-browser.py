"""Classic Compare: two independent effective ranges, read-only production-shaped fixture."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,re,sys,threading,zipfile
sp=importlib.util.spec_from_file_location('r',Path(__file__).with_name('mikyal-classic-reports-locale-browser.py'));r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r);t=r.t
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda ar,en:en if lang=='en' else ar
out=Path(sys.argv[4]);out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
start='2026-12-01';stop='2026-12-19';prior1='2026-11-01';prior2='2026-11-19';calls=[];phase='ready';expected=(start,stop,start,stop)
a=[4860.25,3490,1370.25,73.25,355,280,14,33.25,28,644.25,2620,165,105,60,8250,1185.75,745,4110];b=[5170.5,3920,1250.5,55.25,425,280,15,11,0,486.25,3050,100,75,25,8250,1185.75,745,4110]
def hook(route,method,args,url,perms,ops,tstate):
 if method!='report_period_comparison':return False
 names=['p_f1','p_t1','p_f2','p_t2'];assert args==dict(zip(names,expected),p_business=t.BIZ) and 'reports.view_cost' in perms,(args,expected);calls.append(args)
 if phase=='failed':route.fulfill(status=503,json={'message':'fixture failure'});return True
 p1={**dict(zip(r.SUMMARY_KEYS,a)),'from':args['p_f1'],'to':args['p_t1']};p2={**dict(zip(r.SUMMARY_KEYS,a if expected[:2]==expected[2:] else b)),'from':args['p_f2'],'to':args['p_t2']}
 if phase=='invalid':p2['from']='2026-10-01'
 route.fulfill(json={'period1':p1,'period2':p2});return True
with sync_playwright() as w:
 browser=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,rc,err,ops,*_=t.setup(browser,origin,width,mode=theme,role='manager',extra_perms=['reports.view_cost','finance.manage'],height=1160 if width<=390 else 1000,hook=hook);p.set_default_timeout(6500)
 root=p.locator('.mk-classic-dated-paper');R=root.locator('#report-out');sheet=root.locator('.mp-report-filter-sheet');row=R.get_by_role('row').nth(1)
 p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic/compare'}",lang);expect(root).to_have_attribute('data-report-key','compare');expect(root).to_have_attribute('lang',lang);expect(R.get_by_role('row')).to_have_count(len(a)+1);expect(row.get_by_text('0',exact=True)).to_be_visible();assert len(calls)==1
 def capture(name,height=None):
  expect(p.locator('#mk-launch')).to_be_hidden(timeout=8000);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.evaluate('window.scrollTo(0,0);document.activeElement.blur()');p.screenshot(path=out/f'{name}-{lang}-{theme}-{width}.png',animations='disabled')
 def open_period():root.locator('#rdp-filter-period').click();expect(sheet).to_be_visible();expect(root.locator('.chips')).to_have_count(0)
 def apply():sheet.locator('#report-filter-apply').click();expect(sheet).to_be_hidden()
 def dates(first,last,second_start,second_end):
  sheet.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="range"]').click();sheet.locator('#filter-from').fill(first);sheet.locator('#filter-to').fill(last);sheet.locator('#filter-f2').fill(second_start);sheet.locator('#filter-t2').fill(second_end)
 def run():root.locator('#run-report').click()
 a_label=root.locator('#rdp-period-value');b_label=root.locator('#rdp-period-second-value');assert a_label.inner_text()==b_label.inner_text();before=len(calls)
 open_period();expect(sheet.locator('#filter-f2')).to_have_value('');expect(sheet.locator('#filter-t2')).to_have_value('');dates(start,stop,'2026-12-20','');sheet.locator('#report-filter-apply').click();expect(sheet.get_by_role('alert')).to_contain_text(L('اختَر تاريخ بداية','The start date'));assert len(calls)==before
 dates(start,stop,'', '2026-12-12');apply();expect(R).not_to_contain_text('4,860.25');assert len(calls)==before;expected=(start,stop,start,'2026-12-12');run();expect(row.get_by_text('-310.25',exact=True)).to_be_visible();assert len(calls)==before+1
 open_period();dates(start,stop,prior1,prior2);apply();expected=(start,stop,prior1,prior2);run();expect(row.get_by_text('5,170.5',exact=True)).to_be_visible();assert a_label.inner_text()!=b_label.inner_text();capture('compare')
 root.locator('#rdp-report-select').click();menu=root.locator('#rdp-report-picker');expect(menu.locator('[aria-current=page]')).to_have_attribute('data-report-choice','compare');expect(menu.locator('[data-report-choice]')).to_have_count(12);expect(menu.locator('[data-report-choice=people]')).to_be_visible();p.set_viewport_size({'width':width,'height':844 if width<=390 else 880});capture('compare-report-picker');p.keyboard.press('Escape');expect(menu).to_be_hidden();p.set_viewport_size({'width':width,'height':1160 if width<=390 else 1000})
 root.locator('#classic-report-export-trigger').click();export_menu=root.locator('#classic-report-export-menu');expect(export_menu).to_be_visible();p.set_viewport_size({'width':width,'height':844 if width<=390 else 880});capture('compare-export-picker');p.keyboard.press('Escape');expect(export_menu).to_be_hidden();p.set_viewport_size({'width':width,'height':1160 if width<=390 else 1000})
 open_period();expect(sheet.locator('select')).to_have_count(0);expect(sheet.locator('#filter-f2')).to_have_value(prior1);expect(sheet.locator('#filter-t2')).to_have_value(prior2);p.set_viewport_size({'width':width,'height':844 if width<=390 else 950});capture('compare-filter');sheet.get_by_role('button',name=L('إلغاء','Cancel')).click();p.set_viewport_size({'width':width,'height':1160 if width<=390 else 1000})
 with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();root.locator('#exp-csv').click()
 d=pending.value;rows=list(csv.reader(d.path().open(encoding='utf-8-sig')));assert d.suggested_filename==L('تقرير','report')+'-compare.csv';assert rows[0]==[L('البند','Line item'),L('الفترة 1','First period'),L('الفترة 2','Second period'),L('الفرق','Difference')];assert [[float(x) for x in row[1:]] for row in rows[1:]]==[[x,y,x-y] for x,y in zip(a,b)]
 with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();root.locator('#exp-xlsx').click()
 with zipfile.ZipFile(pending.value.path()) as z:assert '-310.25' in z.read('xl/worksheets/sheet1.xml').decode()
 p.evaluate('window.print=()=>window.printed=true');p.locator('#classic-report-export-trigger').click();root.locator('#exp-pdf').click();assert p.evaluate('window.printed');p.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();scope=root.locator('.rdp-comparison-print-scope');expect(scope).to_be_visible();expect(scope).to_contain_text(start+' / '+stop);expect(scope).to_contain_text(prior1+' / '+prior2);expect(row.get_by_text('-310.25',exact=True)).to_be_visible();pdf=p.pdf(path=out/f'compare-print-{lang}-{theme}-{width}.pdf',format='A4',print_background=True,prefer_css_page_size=True);assert pdf.startswith(b'%PDF-') and len(pdf)>10000 and len(re.findall(rb'/Type\s*/Page\b',pdf))==1;p.emulate_media(media='screen')
 before=len(calls);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(row.get_by_text('-310.25',exact=True)).to_be_visible();assert len(calls)==before;p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
 expected=(stop,stop,prior1,prior2);open_period();sheet.locator('[aria-labelledby="filter-quick-dates-label"] [data-date-choice="0"]').click();apply();expect(row.get_by_text('-310.25',exact=True)).to_be_visible();assert len(calls)==before+1
 open_period();sheet.locator('#report-filter-reset').click();expect(sheet).to_be_hidden();expect(R).not_to_contain_text('4,860.25');assert len(calls)==before+1
 expected=(start,stop,start,stop);run();expect(row.get_by_text('0',exact=True)).to_be_visible();msg=L('ما قدرنا نتحقق','Could not verify')
 for phase in ('invalid','failed'):
  run();expect(R.get_by_role('alert')).to_contain_text(msg);expect(R).not_to_contain_text('4,860.25')
 c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';run();expect(row.get_by_text('0',exact=True)).to_be_visible();p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view']};window.dispatchEvent(new Event('syncstate'));}");expect(R.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(R).not_to_contain_text('4,860.25');assert not err and not ops,(err,ops);c.close();browser.close()
srv.shutdown();print('Classic Compare original automatic/manual workflow, optional endpoints, first minus second, exact CSV/XLSX and date/cost scopes passed',lang,theme,width)
