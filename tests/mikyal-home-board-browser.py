"""Approved Home comparison, with isolated stand-in source tables, data and roles."""
from pathlib import Path
import functools,importlib.util,threading,sys
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
biz=t.BIZ;sale='fe92b7c6-43e2-4871-ae37-82e1c1334253';buy='953ffcbe-99a2-4d14-ab1c-311bb8844042';party='60e785a0-d8c8-4331-a77a-94ecd7b96a1e';supply='c3206d3e-0a18-45fe-a517-a29dd8e85108';fix={}
def hook(r,k,d,u,perms,sent,tstate):
 q=parse_qs(u.query);reply=None
 if k=='report_summary':
  assert 'reports.view_cost' in perms and d['p_business']==biz
  dec=d['p_to']=='2026-12-19';reply=dict(**{'from':d['p_from'],'to':d['p_to']},net_sales=18420 if dec else 16200,gross_profit=6980,net_profit=5340 if dec else 4820,operating_expenses=680,stock_value_now=31240,cash_total=9850,purchases=999999,receivables=999999,payables=999999)
 elif k=='report_counts_damage':
  assert 'reports.view_cost' in perms and d['p_business']==biz
  day=d['p_to'];row=dict(count_no='CNT-018',date=day,type='periodic',product='طحين أبيض',system=25,counted=24,diff=-1);reply=dict(counts=[row,row,row,row],damage=[dict(date=day,product='أرز بسمتي',qty=2,type='damage',reason='تلف عبوة داخل المخزن')])
 elif k=='report_debts':
  assert 'reports.view' in perms and d['p_business']==biz;reply=[dict(party_id=party,name='متجر الساحة',type='both',balance=5600),dict(party_id=supply,name='توريدات الوادي',type='supplier',balance=-3150)]
 elif k in ('purchase_invoices','sales_invoices') and 'posted_at' in q.get('select',[''])[0]:
  is_sale=k=='sales_invoices';assert ('reports.view' in perms or 'reports.view_cost' in perms or ('sales.create' if is_sale else 'purchases.create') in perms) and q['business_id']==['eq.'+biz] and q['superseded_by']==['is.null'] and q['posted_at']==['not.is.null'] and q['status']==['eq.posted'] and q['limit']==['1'] and q['order']==['posted_at.desc,id.desc'],q
  p,key,label,typ=(party,'customer_id','متجر الساحة','customer') if is_sale else (supply,'supplier_id','توريدات الوادي','supplier');reply=[dict(id=sale if is_sale else buy,business_id='foreign' if fix.get('bad_doc') and is_sale else biz,doc_no='S-01042' if is_sale else 'P-00322',document_date='2026-12-19',posted_at='2026-12-19T12:19:00Z' if is_sale else '2026-12-19T12:18:00Z',status='posted',superseded_by=None,currency_code='ILS',grand_total=360 if is_sale else 276,parties=dict(id=p,business_id=biz,name=label,party_type=typ),**{key:p})]
 elif k=='purchase_invoices' and q.get('select',[''])[0].startswith('id,business_id,document_date'):
  assert 'reports.view_cost' in perms and q['business_id']==['eq.'+biz] and q['superseded_by']==['is.null'],q
  if fix.get('buy_error'):r.fulfill(status=503,json={'message':'test purchase error'});return True
  nov='2026-11' in q['and'][0];reply=[dict(id=buy,business_id=biz,document_date='2026-11-20' if nov else '2026-12-19',status='posted',superseded_by=None,grand_total=6950 if nov else 7160,currency_code='ILS')]
 elif k=='sync_apply':raise AssertionError('Home render must not perform writes')
 else:return False
 r.fulfill(json=reply);return True
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,theme in [(320,'light'),(320,'dark'),(390,'light'),(390,'dark'),(1348,'light'),(1348,'dark')]:
   c,p,calls,err,ops,*_=t.setup(b,origin,width,theme,role='manager',inventory=True,accounts=True,supplier_pay=True,height=568 if width==320 else 844 if width<500 else 930,hook=hook);p.set_default_timeout(5500);p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");
   if width==390:
    p.evaluate('''async biz=>{const d=await import('/js/idb.js');const scope={business_id:biz,actor_id:'fixture-purchase',device_id:'purchase-pilot-device',created_at:'2026-12-19T12:32:00Z'};await d.putMany('outbox',[{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c598',seq:3,type:'sale',status:'pending'},{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c599',seq:2,type:'sale',status:'pending'},{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c600',seq:1,type:'stock_count',status:'conflict'},{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c601',seq:0,type:'foreign',status:'conflict',actor_id:'different-user'}]);}''',biz)
   p.evaluate("location.hash='#/dashboard'");home=p.locator('.mk-home-board');summary=home.locator('.mk-summary-body');expect(home.get_by_role('heading',name='لوحة التحكم')).to_be_visible();expect(summary).to_contain_text('7,160.00 ILS');expect(summary).to_contain_text('680.00 ILS');expect(home.locator('.mk-board-balances')).to_contain_text('5,600.00 ILS');expect(home.locator('.mk-board-stock')).to_contain_text('31,240.00 ILS');expect(home.locator('.mk-board-stock')).to_contain_text('4');expect(home.locator('.mk-board-latest').get_by_role('link')).to_have_count(2);expect(home.locator('.mk-board-latest').get_by_role('link').first).to_have_attribute('href','#/sales/detail/'+sale);expect(home).not_to_contain_text('999,999');expect(home).not_to_contain_text('null');
   if width==390:expect(home.locator('.mk-queue-row dd')).to_have_text(['2','1']);
   assert p.evaluate('document.documentElement.scrollWidth<=visualViewport.width+1');assert home.locator('.mk-board-dock-actions .mk-primary').evaluate('el=>el.getBoundingClientRect().top<visualViewport.height');p.evaluate('document.fonts.ready');p.screenshot(path=out/f'app-dashboard-{width}-{theme}.png',animations='disabled')
   if width==390:
    top=p.locator('.mk-board-stock').evaluate('el=>el.getBoundingClientRect().top+scrollY');p.evaluate('(y)=>window.scrollTo(0,y)',top-86)
    p.screenshot(path=out/f'app-dashboard-lower-{theme}.png',animations='disabled',clip={'x':0,'y':70,'width':width,'height':min(top-8,720)-70});p.evaluate('window.scrollTo(0,0)')
   p.evaluate('window.scrollTo(0,240)');home.get_by_role('button',name='عملية أخرى',exact=True).click();p.mouse.move(2,2);sheet=home.get_by_role('dialog',name='عملية أخرى');expect(sheet.get_by_role('link',name='فاتورة شراء')).to_have_attribute('href','#/purchases');expect(sheet.get_by_role('link',name='تسجيل قبض')).to_have_attribute('href','#/finance/customer-receipt');expect(sheet.get_by_role('link',name='تسجيل دفعة لمورد')).to_have_attribute('href','#/finance/supplier-pay');p.screenshot(path=out/f'app-dashboard-sheet-{width}-{theme}.png',animations='disabled');sheet.get_by_role('button',name='إغلاق').click();p.evaluate('window.scrollTo(0,0)');
   home.get_by_role('button',name='هذا الشهر').click();ps=home.get_by_role('dialog',name='الفترة');ps.get_by_role('button',name='الشهر الماضي').click();expect(summary).to_contain_text('6,950.00 ILS');expect(summary).to_contain_text('4,820.00 ILS');expect(home.locator('.mk-board-balances')).to_contain_text('5,600.00 ILS');assert ('report_summary',{'p_business':biz,'p_from':'2026-11-01','p_to':'2026-11-30'}) in calls;assert ('report_counts_damage',{'p_business':biz,'p_from':'2026-11-01','p_to':'2026-11-30'}) in calls
   fix.update(bad_doc=True,buy_error=True);home.locator('[data-refresh-summary]').click();expect(summary).to_contain_text('غير متاح');expect(home.locator('.mk-board-latest')).to_contain_text('ما قدرنا نتحقق');expect(home.locator('.mk-board-latest')).not_to_contain_text('S-01042');fix.clear();c.set_offline(True);expect(summary).to_have_attribute('data-state','offline');expect(home.locator('.mk-board-latest')).not_to_contain_text('P-00322');assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,*_=t.setup(b,origin,390,'light',inventory=True,hook=hook);p.evaluate("location.hash='#/dashboard'");home=p.locator('.mk-home-board');expect(home.locator('.mk-summary-body')).to_have_attribute('data-state','restricted');expect(home.locator('.mk-board-balances')).to_contain_text('5,600.00 ILS');assert not [k for k,d in calls if k in ('report_summary','report_counts_damage')];assert not ops and not err;c.close()
  print('Approved Home passed: posted current purchases, dated counts, actor/device queue, exact recent documents, range and failed-source handling, both themes and 320/390/1348, no mock or live writes.')
finally:server.shutdown()
