"""Verify the cashier UI against a synthetic server for the staged access contract."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools,types,sys,threading
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
base=root/'tests/mikyal-purchase-browser.py';source=base.read_text();before="p.goto(origin+'/index.html#/purchases'+('/list' if register else ''));expect(p.locator('.mk-purchase'))";after="p.goto(origin+'/index.html#/dashboard');expect(p.locator('.mk-home-board'))";assert source.count(before)==1
fixture=types.ModuleType('cashier_fixture');fixture.__file__=str(base);exec(compile(source.replace(before,after),str(base),'exec'),fixture.__dict__)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(fixture.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
BIZ=fixture.BIZ;DOC='fe92b7c6-43e2-4871-ae37-82e1c1334253';OTHER='fe92b7c6-43e2-4871-ae37-82e1c1334254';copy_reads=[]
def hook(r,k,d,u,perms,writes,tstate):
 if k=='sync_pull':
  x=fixture.old.pull('ar',['sales.create','sync.use','cashier.workspace']);x['product_units']=[{a:b for a,b in q.items() if a!='default_purchase_price'} for q in x['product_units']];r.fulfill(json=x);return True
 if k=='cashier_daily_sales_v1':
  assert d=={'p_business':BIZ};r.fulfill(json={'date':'2026-12-19','currency':'ILS','posted_count':2,'posted_total':420});return True
 if k=='sales_invoices':
  q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ];other=q.get('id')==['eq.'+OTHER];r.fulfill(json=[] if other else [dict(id=DOC,business_id=BIZ,doc_no='S-0042',status='posted',currency_code='ILS',superseded_by=None,supersedes=None,edit_revision=0,document_date='2026-12-19',posted_at='2026-12-19T10:00:00+02:00',grand_total=420,customer=None)]);return True
 if k=='get_invoice':
  assert d['p_business']==BIZ and d['p_kind']=='sale'
  if d['p_id']==OTHER:r.fulfill(status=404,json={'code':'P0002','message':'No data'});return True
  assert d['p_id']==DOC;r.fulfill(json={'kind':'sale','id':DOC,'doc_no':'S-0042','date':'2026-12-19','party':None,'party_id':None,'subtotal':420,'discount':0,'total':420,'paid':420,'outstanding':0,'items':[{'line_id':'953ffcbe-99a2-4d14-ab1c-311bb8844042','name':'أرز بسمتي','unit':'كيس','qty':2,'price':210,'discount':0,'total':420}]});return True
 if k=='get_store_settings':r.fulfill(json={'store_name':'ساحة الاختبار','phone':'','address':'','stamp_text':'معتمد','invoice_footer':'','thermal_default':False});return True
 if k=='get_sale_copy_signature_v1':
  assert d=={'p_business':BIZ,'p_invoice':DOC};copy_reads.append(d);r.fulfill(json={'state':'unsigned'});return True
 if k=='list_documents':
  assert d['p_kind']=='sale' and d['p_business']==BIZ;r.fulfill(json=[{'id':DOC,'doc_no':'S-0042','date':'2026-12-19','party':None,'total':420,'outstanding':0}]);return True
 return False
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,calls,errs,writes,*_=fixture.setup(b,origin,390,'dark',height=844,role='buyer',hook=hook)
  p.evaluate("location.hash='#/dashboard'");home=p.locator('.mk-home-board[data-workspace=cashier]');expect(home).to_be_visible();expect(home.locator('h1')).to_have_text('شغلي');expect(home.locator('.mk-summary-body')).to_contain_text('420.00');expect(home.locator('.mk-summary-body')).to_contain_text('الفواتير المسجّلة');expect(home.get_by_text('مجمل الربح')).to_have_count(0)
  expect(home.get_by_role('link',name='ابحث أو امسح فاتورة بيع')).to_be_visible();expect(home.locator('a[href="#/inventory"]')).to_have_count(0);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');p.screenshot(path=out/'Cashier-home-ar.png',animations='disabled')
  home.get_by_role('button',name='المزيد').click();more=home.locator('dialog.mk-shared-more');expect(more).to_be_visible();expect(more.get_by_role('link',name='الحاسبة وكاشف الأسعار')).to_be_visible();expect(more.locator('a[href="#/finance"],a[href="#/items"],a[href="#/reports"]')).to_have_count(0)
  more.get_by_role('link',name='الحاسبة وكاشف الأسعار').click();tools=p.locator('.mk-pricing-board');expect(tools).to_be_visible();expect(tools.get_by_role('button',name='حاسبة المنتجات')).to_be_visible();tools.get_by_role('button',name='كاشف الأسعار').click();expect(tools.get_by_role('heading',name='أسعار الكتالوج')).to_be_visible()
  p.evaluate("""()=>{window.fixtureScanned=null;Object.defineProperty(window,'BarcodeDetector',{configurable:true,value:class {static async getSupportedFormats(){return ['code_128'];}async detect(){return window.fixtureScanned?[{rawValue:window.fixtureScanned}]:[];}}});Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{const c=document.createElement('canvas');c.width=32;c.height=32;const x=c.getContext('2d');const s=c.captureStream(10);let n=0;const t=setInterval(()=>{x.fillStyle=(++n%2?'black':'white');x.fillRect(0,0,32,32)},75);const tr=s.getVideoTracks()[0],stop=tr.stop.bind(tr);tr.stop=()=>{clearInterval(t);stop()};return s;}});}""")
  p.evaluate("location.hash='#/invoices/sale'");finder=p.locator('.mk-invoice-finder');expect(finder).to_be_visible();expect(finder.get_by_text('S-0042')).to_be_visible();p.screenshot(path=out/'Cashier-own-invoices-ar.png',animations='disabled')
  camera=finder.get_by_role('button',name='مسح باركود الفاتورة');expect(camera).to_be_visible();camera.click();expect(p.get_by_role('heading',name='وجّه الكاميرا نحو الباركود')).to_be_visible();p.evaluate("window.fixtureScanned='S-0042'");p.wait_for_function("x=>location.hash.startsWith('#/invoices/current/sale/'+x)",arg=DOC)
  detail=p.locator('.mk-invoice-correction-page');expect(detail.get_by_role('heading',name='نسخة للزبون')).to_be_visible();expect(detail.get_by_role('link',name='تعديل السعر والكمية والوحدة')).to_have_count(0)
  detail.get_by_role('button',name='نسخة الفاتورة').click();doc=p.locator('#invoice-doc');expect(doc).to_be_visible();expect(doc.locator('#inv-pdf')).to_be_enabled(timeout=12000);expect(doc.locator('.mk-copy-amounts')).to_contain_text('420.00 ILS')
  with p.expect_download() as dl:doc.locator('#inv-pdf').click()
  dl.value.save_as(out/'Cashier-test-invoice-S-0042.pdf');assert (out/'Cashier-test-invoice-S-0042.pdf').read_bytes().startswith(b'%PDF-')
  p.evaluate("""()=>{window.fixtureShared=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async x=>fixtureShared.push(x.files.map(f=>[f.name,f.type,f.size]))});window.print=()=>{window.fixturePrinted=true;window.dispatchEvent(new Event('afterprint'));};}""")
  doc.locator('#inv-print').click();assert p.evaluate('window.fixturePrinted')
  p.evaluate('document.fonts.ready');p.screenshot(path=out/'Cashier-Invoice-Copy-ar.png',animations='disabled');doc.locator('#inv-share').click();share=p.get_by_role('dialog',name='مشاركة الفاتورة');expect(share).to_be_visible();p.screenshot(path=out/'Cashier-Invoice-Share-ar.png',animations='disabled');p.locator('#mk-share-pdf').click();expect(share).to_be_hidden();assert p.evaluate('fixtureShared[0][0][1]')=='application/pdf'
  doc.locator('#inv-share').click();p.locator('#mk-share-png').click();expect(share).to_be_hidden();assert p.evaluate('fixtureShared[1][0][1]')=='image/png';p.keyboard.press('Escape');expect(doc).to_be_hidden()
  p.evaluate("x=>location.hash='#/invoices/current/sale/'+x",OTHER);expect(detail).to_contain_text('ما قدرنا');expect(detail.locator('#current-sale-copy')).to_have_count(0);assert len(copy_reads)==1
  p.evaluate("location.hash='#/finance'");expect(p.locator('h1').last).to_have_text('هالقسم مش ضمن صلاحيتك');expect(p.locator('.mk-dock-menu a[href="#/finance"]')).to_have_count(0)
  assert not errs and not writes,(errs,writes);assert not any(name=='report_summary' for name,_ in calls),calls
  c.close();b.close()
 print('Cashier synthetic UI: own daily metrics, sale-only Finder, permitted pricing tools, share/download/print own invoice only, no writes.')
finally:server.shutdown()
