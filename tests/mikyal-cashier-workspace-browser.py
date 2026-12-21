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
BIZ=fixture.BIZ;DOC='fe92b7c6-43e2-4871-ae37-82e1c1334253'
def hook(r,k,d,u,perms,writes,tstate):
 if k=='sync_pull':
  x=fixture.old.pull('ar',['sales.create','sync.use','cashier.workspace']);x['product_units']=[{a:b for a,b in q.items() if a!='default_purchase_price'} for q in x['product_units']];r.fulfill(json=x);return True
 if k=='cashier_daily_sales_v1':
  assert d=={'p_business':BIZ};r.fulfill(json={'date':'2026-12-19','currency':'ILS','posted_count':2,'posted_total':420});return True
 if k=='sales_invoices':
  q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ];r.fulfill(json=[dict(id=DOC,business_id=BIZ,doc_no='S-0042',status='posted',currency_code='ILS',superseded_by=None,document_date='2026-12-19',posted_at='2026-12-19T10:00:00+02:00',grand_total=420,customer=None)]);return True
 if k=='get_invoice':
  assert d['p_business']==BIZ and d['p_kind']=='sale' and d['p_id']==DOC;r.fulfill(json={'kind':'sale','id':DOC,'doc_no':'S-0042','date':'2026-12-19','party':None,'party_id':None,'subtotal':420,'discount':0,'total':420,'paid':420,'outstanding':0,'items':[]});return True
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
  p.evaluate("location.hash='#/finance'");expect(p.locator('h1').last).to_have_text('هالقسم مش ضمن صلاحيتك');expect(p.locator('.mk-dock-menu a[href="#/finance"]')).to_have_count(0)
  assert not errs and not writes,(errs,writes);assert not any(name=='report_summary' for name,_ in calls),calls
  c.close();b.close()
 print('Cashier synthetic UI: own daily metrics, sale-only Finder, permitted pricing tools, no owner routes, no writes.')
finally:server.shutdown()
