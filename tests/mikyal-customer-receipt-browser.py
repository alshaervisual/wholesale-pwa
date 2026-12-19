"""Customer receipt board, review and submit, entirely on a synthetic loopback fixture."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
party='750bab42-0986-40b6-b720-921127f33715';doc='fe92b7c6-43e2-4871-ae37-82e1c1334253';old='60e785a0-d8c8-4331-a77a-94ecd7b96a1e';route=f'#/finance/receive/{party}/statement/2026-12-01/2026-12-19'
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def start(b,width=390,theme='light',flag=None):
 c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,role='manager',register=True,supplier_pay=True,accounts=True);p.set_viewport_size({'width':width,'height':844});p.evaluate('document.fonts.ready');
 if flag:state[flag]=True
 p.evaluate('hash=>location.hash=hash',route);expect(p.locator('.mk-customer-receipt').get_by_role('heading',name='قبض من عميل')).to_be_visible();expect(p.locator('#mp-sp-party')).to_have_value(party);expect(p.locator('#mp-sp-cash')).to_have_value('');expect(p.locator('#mp-sp-amount')).to_have_value('');return c,p,calls,err,ops,known,state

def fill(p):
 p.locator('#mp-sp-cash').select_option('cash');p.locator('#mp-sp-amount').fill('100')

def review(p):
 p.locator('#mp-sp-review').click();d=p.get_by_role('dialog',name='مراجعة القبض');expect(d).to_be_visible();return d
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1440,'dark')]:
   c,p,calls,err,ops,known,state=start(b,width,theme);fill(p);allocation=p.locator('#mp-sp-allocation-'+doc);expect(allocation).to_have_value('');allocation.fill('75');expect(p.locator('#mp-sp-on')).to_have_text('75.00 ILS');expect(p.locator('#mp-sp-unallocated')).to_have_text('25.00 ILS');p.evaluate('document.activeElement.blur();window.scrollTo(0,0)');tag=f'{width}-{theme}';assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'app-receive-{tag}.png',animations='disabled');
   d=review(p);expect(d).to_contain_text('S-01042');expect(d).to_contain_text('25.00 ILS');expect(d).to_contain_text('الصندوق الرئيسي');expect(d).to_contain_text('المراجعة ما بتسجّل');assert not ops;p.screenshot(path=out/f'app-receive-sheet-{tag}.png',animations='disabled');d.get_by_role('button',name='إغلاق').click();expect(d).to_have_count(0);assert not ops;expect(allocation).to_have_value('75.00');
   if width==390 and theme=='light':
    d=review(p);state['receipt_open']=60;d.locator('#mp-sp-confirm').click();expect(d.get_by_role('alert')).to_contain_text('تغيّر المتبقي');assert not ops;d.get_by_role('button',name='إغلاق').click();allocation.fill('50');d=review(p);d.locator('#mp-sp-confirm').click();expect(p.locator('.mk-customer-receipt .mp-status')).to_contain_text('REC-0013');assert len(ops)==1 and len(known)==1;payload=ops[0]['payload'];assert {k:v for k,v in payload.items() if k!='id'}=={'party_id':party,'cash_account_id':'cash','date':'2026-12-19','direction':'in','ledger':'customer','amount':100,'allocations':[{'sales_invoice_id':doc,'amount':50}]},payload
   assert not err,err;c.close()
  c,p,calls,err,ops,known,state=start(b,flag='receipt_two');fill(p);p.get_by_text('خيارات التوزيع',exact=True).click();p.locator('#mp-receipt-mode').select_option('oldest');d=review(p);expect(d).to_contain_text('45.00 ILS للفاتورة S-01041');expect(d).to_contain_text('55.00 ILS للفاتورة S-01042');d.locator('#mp-sp-confirm').click();expect(p.locator('.mk-customer-receipt .mp-status')).to_contain_text('REC-0013');assert len(ops)==1 and ops[0]['payload']['allocations']==[{'sales_invoice_id':old,'amount':45},{'sales_invoice_id':doc,'amount':55}] and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=start(b,flag='receipt_open_error');fill(p);expect(p.locator('.mp-sp-allocations')).to_contain_text('ما قدرنا نحمّل');p.locator('#mp-sp-review').click();expect(p.locator('#mp-sp-warning')).to_contain_text('بلا توزيع على الفواتير');assert not ops;p.get_by_text('خيارات التوزيع',exact=True).click();expect(p.get_by_role('link',name='نموذج القبض القديم')).to_have_attribute('href','#/finance');p.locator('#mp-receipt-mode').select_option('none');c.set_offline(True);d=review(p);expect(d).to_contain_text('100.00 ILS غير موزّع');d.locator('#mp-sp-confirm').click();expect(p.locator('.mk-customer-receipt .mp-status')).to_have_attribute('data-state','queued');assert not ops;c.set_offline(False);expect(p.locator('.mk-customer-receipt .mp-status')).to_have_attribute('data-state','posted',timeout=12000);assert len(known)==1 and ops[0]['payload']['allocations']==[],(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,accounts=True);p.evaluate('hash=>location.hash=hash',route);expect(p.get_by_role('alert')).to_contain_text('صلاحية القبض');assert not [args for k,args in calls if k=='open_invoices'] and not ops;c.close()
  ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Phase4-Apple-preview.html'
  for theme in ('light','dark'):
   ref.goto(file.as_uri()+f'?view=receive&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-receive-{theme}.png',animations='disabled');ref.get_by_role('button',name='مراجعة الحركة').evaluate('el=>el.click()');ref.screenshot(path=out/f'board-receive-sheet-{theme}.png',animations='disabled')
  print('Customer receipt passed: manual vs auto, exact sales allocations, stale cap blocked, unavailable explicit unallocated, queued vs posted, legacy access, permissions and both themes.')
finally:server.shutdown()
