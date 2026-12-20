"""Loopback-only dated Classic report visual and behavior check."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,threading,sys,csv,zipfile
p=Path(__file__).with_name('mikyal-classic-reports-locale-browser.py');sp=importlib.util.spec_from_file_location('reports',p);r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r)
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda ar,en:en if lang=='en' else ar
output=Path(sys.argv[4]) if len(sys.argv)>4 else None
if output:output.mkdir(parents=True,exist_ok=True)
phase='ready';requests=[];count='CNT-SYNTH';sku='خبطة في النقل، على الكرتونة من الجنب';start='2026-12-01';end='2026-12-19'
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(r.t.old.Handler,directory=str(r.t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def hook(route,method,args,url,perms,ops,tstate):
 if method!='report_counts_damage':return False
 assert 'reports.view_cost' in perms and args=={'p_business':r.t.BIZ,'p_from':start,'p_to':end};requests.append(args)
 if phase=='fail':route.fulfill(status=503,json={'message':'fixture unavailable'});return True
 counts=[dict(count_no=count,date=start,product=r.NAME,system=20,counted=19,diff=-1,disposition='adjust_stock',cost=2.125)]
 damage=[dict(date=start,product='عدس أحمر',qty=3,reason=sku,cost=6.375)]
 if phase=='empty':counts=[];damage=[]
 if phase=='invalid':counts[0]['date']='2026-11-30'
 route.fulfill(json={'counts':counts,'damage':damage});return True
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,page,calls,errors,ops,*_=r.t.setup(browser,origin,width,theme,height=1250 if width<=390 else 950,role='manager',extra_perms=['reports.view_cost'],hook=hook);page.set_default_timeout(6000)
 page.evaluate("([l,f,t])=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic/counts?from='+f+'&to='+t}",[lang,start,end]);root=page.locator('.mk-classic-dated-paper');data=root.locator('#report-out');expect(root).to_be_visible();assert not requests;expect(root).to_have_attribute('lang',lang);expect(page.locator('#statusbar,.mk-legacy-dock-host,.mk-classic-reports')).to_have_count(0);expect(root.locator('#r-from')).to_have_value(start);expect(root.locator('#r-to')).to_have_value(end)
 expect(root.locator('#rdp-period-value')).not_to_be_empty();expect(root.get_by_role('button',name=L('اليوم','Today'),exact=True)).to_have_count(0)
 sheet=root.locator('.mp-report-filter-sheet')
 def open_period():
  root.locator('#rdp-filter-period').click();expect(sheet).to_be_visible();expect(sheet).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
 def range_values(f,t):
  sheet.locator('#filter-mode').select_option('range');sheet.locator('#filter-from').fill(f);sheet.locator('#filter-to').fill(t)
 def apply():sheet.locator('#report-filter-apply').click()
 def show():root.locator('#run-report').click()
 def download(sel):
  with page.expect_download() as pending:root.locator(sel).click()
  return pending.value
 def capture(label):
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.evaluate('document.fonts.ready');page.mouse.move(2,2);page.evaluate('window.scrollTo(0,0);document.activeElement.blur()')
  if output:page.screenshot(path=output/f'dated-counts-{label}-{lang}-{theme}-{width}.png',animations='disabled')
 open_period();expect(sheet.locator('#filter-from')).to_have_value(start);expect(sheet.locator('#filter-to')).to_have_value(end)
 sheet.locator('#filter-quick-dates').select_option('0');expect(sheet.locator('#filter-mode')).to_have_value('day');expect(sheet.locator('#filter-from')).to_have_value(end);expect(sheet.locator('#filter-to')).to_be_hidden();assert not requests;page.set_viewport_size({'width':width,'height':844 if width<=390 else 950});capture('period');page.set_viewport_size({'width':width,'height':1250 if width<=390 else 950})
 apply();expect(sheet).to_be_hidden();expect(root.locator('#r-from')).to_have_value(end);expect(root.locator('#r-to')).to_have_value(end);assert not requests
 open_period();range_values('2026-12-20',end);apply();expect(sheet.get_by_role('alert')).to_contain_text(L('اختَر تاريخ بداية','The start date'));assert not requests
 range_values(start,end);apply();expect(sheet).to_be_hidden();assert not requests;show();expect(data).to_contain_text(count);expect(data).to_contain_text(sku);expect(data).to_contain_text('-1');expect(data).to_contain_text(L('تعديل المخزون','Stock adjustment'));expect(data).to_contain_text('6.375');assert len(requests)==1;capture('report')
 if width==390:
  page.set_viewport_size({'width':width,'height':844});page.locator('.rdp-table-part').last.evaluate("e=>e.scrollIntoView({block:'start'})");page.evaluate('document.activeElement.blur()');assert page.locator('.rdp-table-part').last.bounding_box()['y']+page.locator('.rdp-table-part').last.bounding_box()['height']<page.locator('.mp-dock').bounding_box()['y'];page.wait_for_timeout(40)
  if output:page.screenshot(path=output/f'dated-counts-detail-{lang}-{theme}-{width}.png',animations='disabled')
  page.set_viewport_size({'width':width,'height':1250})
 before=len(requests);page.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(data).to_contain_text(sku);assert len(requests)==before;page.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
 d=download('#exp-csv');assert d.suggested_filename==L('تقرير-counts.csv','report-counts.csv');matrix=list(csv.reader(d.path().open(encoding='utf-8-sig')));assert len(matrix)==2 and matrix[1]==[start,'عدس أحمر','3',sku,'6.375'],matrix
 d=download('#exp-xlsx');assert d.suggested_filename==L('تقرير-counts.xlsx','report-counts.xlsx');
 with zipfile.ZipFile(d.path()) as z:
  xml=z.read('xl/worksheets/sheet1.xml').decode();assert sku in xml and count not in xml
 page.evaluate('()=>{window.print=()=>window.timesPrinted=(window.timesPrinted??0)+1}');root.locator('#exp-pdf').click();assert page.evaluate('window.timesPrinted')==1
 page.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();expect(data.locator('thead')).to_have_count(2);expect(data.get_by_text(count)).to_be_visible();expect(data.get_by_text(sku)).to_be_visible()
 if output and (lang,theme,width)==('en','light',1280):page.pdf(path=output/'dated-counts-print.pdf',format='A4',prefer_css_page_size=True)
 page.emulate_media(media='screen');open_period();sheet.locator('#filter-quick-dates').select_option('0');apply();expect(data).not_to_contain_text(sku);assert len(requests)==before;open_period();range_values(start,end);apply();assert len(requests)==before
 for phase,msg in [('empty',L('لا توجد بيانات','No data.')),('invalid',L('ما قدرنا نتحقق','Could not verify')),('fail',L('ما قدرنا نتحقق','Could not verify'))]:
  show();expect(data).to_contain_text(msg);expect(data).not_to_contain_text(count)
 c.set_offline(True);show();expect(data).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';show();expect(data).to_contain_text(count);page.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view']};window.dispatchEvent(new Event('syncstate'));}");expect(data.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(data).not_to_contain_text(count);assert not errors and not ops,(errors,ops);c.close();browser.close()
server.shutdown();print('Counts and damage role, exact range, dual sections, exact legacy exports, print, locale, offline and denial passed.',lang,theme,width)
