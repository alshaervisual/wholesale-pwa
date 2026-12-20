"""Loopback-only Classic Summary and Product profit screens."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,sys,threading,zipfile
sp=importlib.util.spec_from_file_location('r',Path(__file__).with_name('mikyal-classic-reports-locale-browser.py'));r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r);t=r.t
lang,theme,width=sys.argv[1:4];width=int(width);L=lambda ar,en:en if lang=='en' else ar
out=Path(sys.argv[4]);out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
expected={'p_business':t.BIZ,'p_from':r.START,'p_to':r.DAY};calls=[];phase='ready';name='قهوة عربية محمّصة';name2='شاي أخضر SENCHA';nums=[4200.25,3290.5,909.75,75.25,650,435,12,45.25,0,-217.25,3500,750,450,300,8850.75,1338,816,4120];summary=dict(zip(r.SUMMARY_KEYS,nums))
profit=[dict(name=name,qty_base='12.75',sales='935.25',cogs='563.85',profit='371.4',margin='0.3971'),dict(name=name2,qty_base=3,sales=0,cogs=15.25,profit=-15.25,margin=None)]
def hook(route,method,args,url,perms,ops,tstate):
 if method not in ('report_summary','report_profit_by_product'):return False
 assert 'reports.view_cost' in perms and args==expected,(method,args,expected);calls.append((method,args))
 if phase=='failed':route.fulfill(status=503,json={'message':'fixture failure'});return True
 data={**summary,'from':args['p_from'],'to':args['p_to']} if method=='report_summary' else profit
 if phase=='invalid':data={**data,'net_profit':'unverified'} if method=='report_summary' else [{'profit':'unverified'}]
 if phase=='empty':data=[]
 route.fulfill(json=data);return True
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,rc,err,ops,*_=t.setup(b,origin,width,mode=theme,role='manager',extra_perms=['reports.view_cost'],height=1250 if width<=390 else 1080,hook=hook);p.set_default_timeout(6500)
 root=p.locator('.mk-classic-dated-paper');R=root.locator('#report-out');sheet=root.locator('.mp-report-filter-sheet')
 p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic'}",lang);expect(root).to_have_attribute('data-report-key','summary');expect(root).to_have_attribute('lang',lang);expect(R.locator('[data-tone=hero]')).to_contain_text('-217.25');assert len(calls)==1
 def capture(name):
  expect(p.locator('#mk-launch')).to_be_hidden(timeout=8000)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.evaluate('window.scrollTo(0,0);document.activeElement.blur()');p.screenshot(path=out/f'{name}-{lang}-{theme}-{width}.png',animations='disabled')
 def open_period():root.locator('#rdp-filter-period').click();expect(sheet).to_be_visible();expect(root.locator('.chips')).to_have_count(0)
 def apply():sheet.locator('#report-filter-apply').click();expect(sheet).to_be_hidden()
 def set_dates(first,last):open_period();sheet.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="range"]').click();sheet.locator('#filter-from').fill(first);sheet.locator('#filter-to').fill(last);apply()
 def run():root.locator('#run-report').click()
 def download():
  with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();root.locator('#exp-csv').click()
  d=pending.value
  return d.suggested_filename,list(csv.reader(d.path().open(encoding='utf-8-sig')))
 def excel(token):
  with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();root.locator('#exp-xlsx').click()
  with zipfile.ZipFile(pending.value.path()) as z:assert token in z.read('xl/worksheets/sheet1.xml').decode()
 expect(R.locator('.rdp-performance-values dt')).to_have_count(8);expect(R.get_by_role('row')).to_have_count(len(nums)+1);capture('summary')
 f,values=download();prefix=L('تقرير','report');assert f==prefix+'-summary.csv' and len(values)==len(nums)+1 and values[0]==[L('البند','Line item'),L('القيمة','Value')] and [float(row[1]) for row in values[1:]]==nums;excel(str(nums[9]))
 msg=L('ما قدرنا نتحقق','Could not verify');before=len(calls);set_dates('2026-12-02',r.DAY);expect(R).not_to_contain_text('-217.25');assert len(calls)==before;expected['p_from']=r.DAY;open_period();sheet.locator('[aria-labelledby="filter-quick-dates-label"] [data-date-choice="0"]').click();apply();expect(R.locator('[data-tone=hero]')).to_contain_text('-217.25');assert len(calls)==before+1
 expected['p_from']=r.START;set_dates(r.START,r.DAY);assert len(calls)==before+1;phase='invalid';run();expect(R.get_by_role('alert')).to_contain_text(msg);expect(R).not_to_contain_text('-217.25');phase='ready';run();expect(R.locator('[data-tone=hero]')).to_contain_text('-217.25')
 root.locator('#rdp-report-select').click();root.locator('#rdp-report-picker [data-report-choice=profit]').click();expect(root).to_have_attribute('data-report-key','profit');before=len(calls);set_dates(r.START,r.DAY);assert len(calls)==before;run();expect(R.get_by_text(name,exact=True)).to_be_visible();expect(R.get_by_text(name2,exact=True)).to_be_visible();expect(R.get_by_text('39.7%',exact=True)).to_be_visible();expect(R.get_by_text('-15.25',exact=True)).to_be_visible();expect(R.locator('.rdp-performance-values')).to_contain_text('356.15');capture('profit')
 f,values=download();assert f==prefix+'-profit.csv';assert values[1:]==[[name,'12.75','935.25','563.85','371.4','39.7%'],[name2,'3','0','15.25','-15.25','']];excel(name)
 p.evaluate('window.print=()=>window.didPrint=true');p.locator('#classic-report-export-trigger').click();root.locator('#exp-pdf').click();assert p.evaluate('window.didPrint');p.emulate_media(media='print');expect(root.locator('#run-report')).to_be_hidden();expect(R.get_by_text(name,exact=True)).to_be_visible();p.emulate_media(media='screen')
 before=len(calls);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",L('en','ar'));expect(root).to_have_attribute('lang',L('en','ar'));expect(R.get_by_text(name,exact=True)).to_be_visible();assert len(calls)==before;p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
 for phase in ('empty','invalid','failed'):
  run();expect(R).to_contain_text(L('لا توجد بيانات','No data.') if phase=='empty' else msg);expect(R).not_to_contain_text(name)
 c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));c.set_offline(False)
 phase='ready';run();expect(R).to_contain_text(name);p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess={business:s.business,permissions:['reports.view']};window.dispatchEvent(new Event('syncstate'));}");expect(R.get_by_role('alert')).to_contain_text(L('حسابك ما معه صلاحية','Your account does not have access'));expect(R).not_to_contain_text(name)
 assert not err and not ops,(err,ops);c.close();b.close()
srv.shutdown();print('Classic Summary and Product profit: original dates, auto-run only for Summary and its presets, original signed data and exports, language, permission/error/offline passed',lang,theme,width)
