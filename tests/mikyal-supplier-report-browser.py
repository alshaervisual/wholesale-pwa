from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools,importlib.util,sys,threading
from playwright.sync_api import sync_playwright,expect
from mikyal_report_toolbar_check import toolbar
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
ids=['90000000-0000-4000-8000-00000000000'+c for c in '123456789'];supplier,duplicate,wh,cash,buy1,buy2,pay1,pay2,other=ids;biz=t.BIZ
flags={'unexpected':False,'denied':False}
def hook(r,k,d,u,perms,sent,tstate):
 q=parse_qs(u.query);reply=None
 if k in ('parties','warehouses','cash_accounts') and q.get('order')==['id.asc']:
  common={'business_id':biz}
  reply={'parties':[dict(common,id=supplier,name='مورد التجربة',party_type='supplier'),dict(common,id=duplicate,name='مورد التجربة',party_type='both')], 'warehouses':[dict(common,id=wh,name='المستودع الرئيسي')], 'cash_accounts':[dict(common,id=cash,name='صندوق المبيعات')]}[k]
 elif k in ('purchase_invoices','payments') and q.get('order')==['id.asc']:
  assert q.get('status')==['eq.posted'] and 'reports.view' in perms
  if flags['denied']:r.fulfill(status=403,json={'message':'test denied'});return True
  common={'business_id':biz,'status':'posted','currency_code':'ILS'}
  if k=='purchase_invoices':
   assert q['superseded_by']==['is.null'];reply=[dict(common,id=buy1,supplier_id=supplier,warehouse_id=wh,document_date='2026-12-19',doc_no='PUR-1001',grand_total='725.50',superseded_by=None),dict(common,id=buy2,supplier_id=duplicate,warehouse_id=wh,document_date='2026-12-18',doc_no='PUR-1002',grand_total='81.75',superseded_by=None)]
  else:
   assert q['ledger']==['eq.supplier'] and q['direction']==['eq.out'] and q['reversal_of']==['is.null'];reply=[dict(common,id=pay1,party_id=supplier,cash_account_id=cash,ledger='supplier',direction='out',reversal_of=None,payment_date='2026-12-19',doc_no='PAY-1001',amount='150.25'),dict(common,id=pay2,party_id=duplicate,cash_account_id=cash,ledger='supplier',direction='out',reversal_of=None,payment_date='2026-12-18',doc_no='PAY-1002',amount='20.00')]
  key='supplier_id' if k=='purchase_invoices' else 'party_id';date='document_date' if k=='purchase_invoices' else 'payment_date'
  if key in q:reply=[x for x in reply if 'eq.'+x[key] in q[key]]
  if 'gte.2026-12-19' in q['and'][0] and 'lte.2026-12-19' in q['and'][0]:reply=[x for x in reply if x[date]=='2026-12-19']
  if flags['unexpected'] and reply:reply[0]['business_id']=other
 else:return False
 assert q.get('business_id')==['eq.'+biz],q
 if q.get('id'):reply=[x for x in reply if x['id']>q['id'][0][3:]]
 r.fulfill(json=reply[:1]);return True  # enforce short pages, not end of data
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def menu(p):
 page=p.locator('#report-export-menu')
 if not page.is_visible():p.locator('#report-export-options').click()
 return page
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for mode in ['light','dark']:
   c,p,calls,err,ops,*_=t.setup(b,origin,390,mode,role='manager',inventory=True,accounts=True,supplier_pay=True,height=880,hook=hook)
   def route(kind):p.evaluate("k=>location.hash='#/reports/supplier-'+k+'?from=2026-12-01&to=2026-12-19'",kind)
   def shot(kind):expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'{kind}-{mode}.png',animations='disabled')
   for kind,first,second,id in [('purchases','PUR-1001','PUR-1002',buy1),('payments','PAY-1001','PAY-1002',pay1)]:
    route(kind);expect(p.get_by_text(second,exact=True)).to_be_visible();shot(kind+'-all');toolbar(p,scoped=False);p.locator('#report-filters').click();sheet=p.get_by_role('dialog',name='تصفية وفرز');expect(sheet).to_be_visible();sheet.locator('#filter-mode').select_option('day');sheet.locator('#filter-from').fill('2026-12-19');sheet.locator('#filter-supplier').select_option(supplier);sheet.get_by_role('heading').click();shot(kind+'-filter');sheet.locator('#report-filter-apply').click();expect(p.locator('[data-report-id="'+id+'"]').first).to_be_visible();expect(p.get_by_text(second,exact=True)).to_have_count(0);shot(kind)
   p.locator('#report-export').click();preview=p.get_by_role('dialog',name='معاينة التقرير');expect(preview.locator('canvas')).to_be_visible();p.locator('#report-preview-zoom').click();expect(p.locator('#report-preview-zoom')).to_have_attribute('aria-pressed','true');p.locator('#report-preview-zoom').click();shot('preview');
   with p.expect_download() as d:menu(p).locator('#report-pdf').click()
   d.value.save_as(out/f'verified-report-{mode}.pdf');assert (out/f'verified-report-{mode}.pdf').read_bytes().startswith(b'%PDF')
   with p.expect_download() as d:menu(p).locator('#report-csv').click()
   csv=Path(d.value.path()).read_text(encoding='utf-8-sig');assert 'PAY-1001' in csv and 'PAY-1002' not in csv and '150.25' in csv and '2026-12-19' in csv
   with p.expect_download() as d:menu(p).locator('#report-xlsx').click()
   assert Path(d.value.path()).read_bytes().startswith(b'PK')
   menu(p).locator('#report-share').click();expect(p.get_by_role('dialog',name='مشاركة التقرير')).to_be_visible();shot('share');
   p.evaluate("() => { Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true}); Object.defineProperty(navigator,'share',{configurable:true,value:async ({files})=>{ window.shared={name:files[0].name,type:files[0].type,bytes:files[0].size}; }}); }")
   p.locator('#report-share-pdf').click();expect(p.get_by_role('dialog',name='مشاركة التقرير')).not_to_be_visible();assert p.evaluate('shared.type')=='application/pdf' and p.evaluate('shared.bytes')>10000
   menu(p).locator('#report-share').click();p.locator('#report-share-image').click();expect(p.get_by_role('dialog',name='مشاركة التقرير')).not_to_be_visible();assert p.evaluate('shared.type')=='image/png';p.keyboard.press('Escape');expect(preview).to_have_count(0)
   for key in ['unexpected','denied']:
    flags[key]=True;route('purchases');expect(p.get_by_text('ما قدرنا نتحقق من كل البيانات، التصدير غير متاح.',exact=True)).to_be_visible();expect(p.locator('#report-export')).to_be_disabled();p.evaluate("location.hash='#/reports'");flags[key]=False
   def switch():
    p.locator('.mk-report-details .mp-dock .mk-pill-nav button').click();p.locator('.mk-report-details .mk-shared-more[open] .mk-more-language').click()
   for kind,heading,first,second,id,place in [('purchases','Supplier purchases','PUR-1001','PUR-1002',buy1,'Warehouse'),('payments','Supplier payments','PAY-1001','PAY-1002',pay1,'Cash account')]:
    route(kind);expect(p.get_by_text(second,exact=True)).to_be_visible();before=len(calls);switch();expect(p.get_by_role('heading',name=heading,exact=True)).to_be_visible();expect(p.locator('.mk-report-details')).to_have_attribute('dir','ltr');expect(p.get_by_text(second,exact=True)).to_be_visible();assert len(calls)==before;assert p.locator('.mk-report-details .mp-sp-back svg').evaluate('e=>getComputedStyle(e).transform')=='none';toolbar(p,scoped=False);shot(kind+'-en')
    p.get_by_role('button',name='Filter and sort').click();sheet=p.get_by_role('dialog',name='Filter and sort');expect(sheet.get_by_role('combobox',name=place,exact=True)).to_be_visible();expect(sheet.locator('#filter-supplier option').nth(1)).to_contain_text('مورد التجربة');sheet.locator('#filter-mode').select_option('day');sheet.locator('#filter-from').fill('2026-12-19');sheet.locator('#filter-supplier').select_option(supplier);sheet.get_by_role('heading').click();shot(kind+'-filter-en');sheet.get_by_role('button',name='Apply').click();expect(p.locator('[data-report-id="'+id+'"]').first).to_be_visible();expect(p.get_by_text(second,exact=True)).to_have_count(0);shot(kind+'-scoped-en')
    p.get_by_role('button',name='Preview and export').click();preview=p.get_by_role('dialog',name='Report preview');expect(preview.locator('canvas')).to_be_visible();shot(kind+'-preview-en');
    with p.expect_download() as d:menu(p).locator('#report-csv').click()
    data=Path(d.value.path()).read_text(encoding='utf-8-sig');assert first in data and second not in data and 'مورد التجربة' in data and place in data and '2026-12-19' in data,data
    p.keyboard.press('Escape');preview.get_by_role('button',name='Close').click();switch();expect(p.get_by_text(first,exact=True)).to_be_visible();expect(p.get_by_text(second,exact=True)).to_have_count(0)
   switch();c.set_offline(True);expect(p.get_by_text('Connect to the internet to verify the report.',exact=True)).to_be_visible();expect(p.get_by_role('button',name='Preview and export')).to_be_disabled();assert p.get_by_role('button',name='Reload').evaluate("e=>parseFloat(getComputedStyle(e).columnGap)>=6&&e.getBoundingClientRect().height>=44");shot('payments-offline-en');
   assert not err and not ops,(err,ops);c.close()
  c,p,calls,err,ops,*_=t.setup(b,origin,390,'light',role='denied',height=880,hook=hook);p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/reports/supplier-payments'}");expect(p.get_by_text('You do not have access to this report.',exact=True)).to_be_visible();assert not ops and not err,(ops,err);c.close();b.close()
 print('Supplier detail exact-day/ID filtering, pagination, export downloads, candidate native share chooser and failed-scope checks passed in both themes.')
finally:server.shutdown()
