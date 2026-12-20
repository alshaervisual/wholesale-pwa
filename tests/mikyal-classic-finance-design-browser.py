"""Loopback-only Classic cash and expense report preview and workflow parity."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,sys,threading,zipfile
sp=importlib.util.spec_from_file_location('p',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda ar,en:en if lang=='en' else ar
out=Path(sys.argv[4]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
start='2026-12-01';stop='2026-12-19';cash1='الصندوق الرئيسي';cash2='صندوق الفرع';exp1='نقل المشتريات';exp2='مصاريف تشغيلية';exp3='مستلزمات المكتب';requests=[];phase='ready';target='cash'
fixture={'cash':[dict(name=cash1,opening='1200',**{'in':'835.25','out':'410.5'},closing='1624.75'),dict(name=cash2,opening='75',**{'in':'0','out':'125'},closing='-50')],'expenses':[dict(category=exp1,total='245.50',landed=True),dict(category=exp2,total='120',landed=False),dict(category=exp3,total=0,landed=False)]}
methods={'report_cash_movement':'cash','report_expenses':'expenses'}
def hook(route,method,args,url,perms,ops,tstate):
 if method not in methods:return False
 assert methods[method]==target and 'reports.view' in perms and 'reports.view_cost' not in perms;assert args=={'p_business':t.BIZ,'p_from':start,'p_to':stop};requests.append(method)
 if phase=='failed':route.fulfill(status=503,json={'message':'fixture failure'});return True
 payload=fixture[target] if phase=='ready' else [] if phase=='empty' else [{**fixture[target][0],('opening' if target=='cash' else 'total'):'unverified'}]
 route.fulfill(json=payload);return True
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,calls,err,ops,*_=t.setup(b,origin,width,mode=theme,role='manager',extra_perms=['reports.view'],height=1100 if width<=390 else 930,hook=hook);p.set_default_timeout(6500)
 route='#/reports/classic/';p.evaluate('l=>localStorage.setItem("mikyal.home.language",l)',lang);p.evaluate('h=>location.hash=h',route+'cash?from='+start+'&to='+stop)
 root=p.locator('.mk-classic-dated-paper');R=root.locator('#report-out');sheet=root.locator('.mp-report-filter-sheet')
 def capture(name):
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.evaluate('window.scrollTo(0,0);document.activeElement.blur()');p.screenshot(path=out/f'{name}-{lang}-{theme}-{width}.png',animations='disabled')
 def run():root.locator('#run-report').click()
 def dates():
  root.locator('#rdp-filter-period').click();expect(sheet).to_be_visible();assert p.locator('.chips').count()==0
  sheet.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="range"]').click();sheet.locator('#filter-from').fill(start);sheet.locator('#filter-to').fill(stop);sheet.locator('#report-filter-apply').click();expect(sheet).to_be_hidden()
 def download(id):
  with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();root.locator(id).click()
  return pending.value
 for target,record,headers,values,metric in [('cash',cash1,[L('الحساب','Account'),L('افتتاحي','Opening balance'),L('داخل','Money in'),L('خارج','Money out'),L('ختامي','Closing balance')],[[cash1,'1200','835.25','410.5','1624.75'],[cash2,'75','0','125','-50']],'1,574.75'),('expenses',exp1,[L('التصنيف','Category'),L('الإجمالي','Total'),L('يضاف للتكلفة','Added to stock cost')],[[exp1,'245.5',L('نعم','Yes')],[exp2,'120',''],[exp3,'0','']],'365.5')]:
  phase='ready'
  if target=='expenses':root.locator('#rdp-report-select').click();root.locator(f'#rdp-report-picker [data-report-choice={target}]').click()
  expect(root).to_have_attribute('data-report-key',target);expect(root).to_have_attribute('lang',lang);expect(root).to_have_attribute('dir',L('rtl','ltr'));expect(p.locator('#statusbar,.mk-legacy-dock-host')).to_have_count(0);expect(root.locator('#rdp-report-picker [data-report-choice=counts]')).to_have_count(0)
  before=len(requests);dates();assert len(requests)==before
  dts=root.locator('#rdp-period-value');expect(dts).not_to_be_empty();run();expect(R.get_by_text(record,exact=True)).to_be_visible();assert len(requests)==before+1
  expect(R.locator('.rdp-finance-metrics')).to_contain_text(metric);expect(R.locator('.rdp-finance-metric')).to_have_count(3 if target=='cash' else 2);expect(R.get_by_role('row')).to_have_count(3 if target=='cash' else 4)
  if target=='cash':expect(R.get_by_text('-50',exact=True)).to_be_visible()
  else:expect(R.locator('.rdp-detail-badge')).to_have_count(1)
  capture(target)
  file=download('#exp-csv');assert file.suggested_filename==L('تقرير','report')+'-'+target+'.csv';assert list(csv.reader(file.path().open(encoding='utf-8-sig')))==[headers,*values]
  file=download('#exp-xlsx');assert file.suggested_filename==L('تقرير','report')+'-'+target+'.xlsx'
  with zipfile.ZipFile(file.path()) as z:
   x=z.read('xl/worksheets/sheet1.xml').decode();assert record in x and headers[0] in x
  p.evaluate('window.print=()=>window.printed=true');p.locator('#classic-report-export-trigger').click();root.locator('#exp-pdf').click();assert p.evaluate('window.printed');p.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();expect(R.get_by_text(record,exact=True)).to_be_visible();p.emulate_media(media='screen')
  p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(R.get_by_text(record,exact=True)).to_be_visible();assert len(requests)==before+1;p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
  root.locator('#rdp-filter-period').click();sheet.locator('[aria-labelledby="filter-quick-dates-label"] [data-date-choice="0"]').click();sheet.locator('#report-filter-apply').click();expect(R).not_to_contain_text(record);assert len(requests)==before+1;dates()
  for phase in ('empty','invalid','failed'):
   run();expect(R).to_contain_text(L('لا توجد بيانات','No data.') if phase=='empty' else L('ما قدرنا نتحقق','Could not verify'));expect(R).not_to_contain_text(record)
  c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';run();expect(R).to_contain_text(exp1);p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view_cost']};window.dispatchEvent(new Event('syncstate'));}");expect(R.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(R).not_to_contain_text(exp1)
 assert not err and not ops,(err,ops);c.close();b.close()
server.shutdown();print('Classic Cash and Expenses: both reports, preserved scope and signed values, exact CSV/XLSX, print, language, denial, error/empty/offline paths passed',lang,theme,width)
