"""Reports hub to detailed Account statement and back, with synthetic data only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading

file=Path(__file__)
s=importlib.util.spec_from_file_location('purchase',file.with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=file.resolve().parents[1]));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
party='750bab42-0986-40b6-b720-921127f33715'
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,height,lang,theme in [(390,920,'ar','dark'),(320,680,'ar','light'),(1280,880,'en','light')]:
   c,p,calls,err,sent,*_=t.setup(b,origin,width,theme,accounts=True,supplier_pay=True,extra_perms=['reports.view_cost'],height=height);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("lang=>{localStorage.setItem('mikyal.home.language',lang);location.hash='#/reports'}",lang)
   en=lang=='en';hub=p.locator('.mk-report-hub');detailed=p.locator('.mk-statement-paper');name='Account statement' if en else 'كشف الحساب';balances='Customer and supplier balances' if en else 'أرصدة العملاء والموردين'
   card=hub.get_by_role('link',name=name,exact=False);balance_card=hub.get_by_role('link',name=balances,exact=False);expect(hub.get_by_role('heading',name='Reports' if en else 'التقارير',exact=True)).to_be_visible();expect(card).to_have_count(1);expect(card).to_have_attribute('href','#/reports/classic/statement');expect(balance_card).to_have_attribute('href','#/reports/balances');assert card.bounding_box()['y']<balance_card.bounding_box()['y'];tag=f'{lang}-{theme}-{width}';card.scroll_into_view_if_needed();p.screenshot(path=out/f'01-reports-{tag}.png',animations='disabled')
   card.click();expect(detailed).to_be_visible();back=p.get_by_role('link',name='All reports' if en else 'كل التقارير',exact=True);expect(back).to_have_attribute('href','#/reports');expect(detailed.locator('#statement-export-trigger')).to_be_disabled();p.screenshot(path=out/f'02-statement-{tag}.png',animations='disabled');detailed.locator('#r-party').select_option(party);detailed.locator('#run-report').click();expect(detailed.locator('#statement-export-trigger')).to_be_enabled();back.click();expect(card).to_be_visible();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not err and not sent,(err,sent);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,390,role='denied',extra_perms=['reports.view_cost']);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("location.hash='#/reports'");hub=p.locator('.mk-report-hub');expect(hub.get_by_role('heading',name='الأداء',exact=True)).to_be_visible();expect(hub.locator('a[href="#/reports/classic/statement"]')).to_have_count(0);assert not any(k=='report_party_statement' for k,_ in calls) and not sent and not err,(err,sent);c.close();b.close()
 print('Reports hub links directly to Account statement and returns via All reports. Arabic/English, mobile/desktop, balances unchanged, hidden without reports.view, no writes.')
finally:server.shutdown()
