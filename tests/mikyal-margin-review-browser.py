"""Two fictional browser contexts; staging separately verifies the database policy."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools,types,sys,threading
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
base=root/'tests/mikyal-purchase-browser.py';source=base.read_text();before="p.goto(origin+'/index.html#/purchases'+('/list' if register else ''));expect(p.locator('.mk-purchase'))";assert source.count(before)==1
fixture=types.ModuleType('margin_fixture');fixture.__file__=str(base);exec(compile(source.replace(before,"p.goto(origin+'/index.html#/sales');expect(p.locator('.mk-sale-board'))"),str(base),'exec'),fixture.__dict__)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(fixture.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
BIZ=fixture.BIZ;story={'state':None,'sent':[],'decision':None};when='2026-12-19T10:00:00+02:00'
def hook(owner=False):
 def handle(r,k,d,u,perms,writes,tstate):
  if k=='my_businesses':r.fulfill(json=[dict(id=BIZ,name='ساحة الاختبار',currency='ILS',roles=['owner' if owner else 'cashier'])]);return True
  if k=='sync_pull':
   x=fixture.old.pull('ar',['purchases.create','sales.create','reports.view','reports.view_cost','sync.use','users.manage'] if owner else ['sales.create','sync.use','cashier.workspace']);x['product_units']=[{**q,'default_sale_price':20} for q in x['product_units']];r.fulfill(json=x);return True
  if k=='sync_apply':
   assert not owner and len(d['p_ops'])==1;op=d['p_ops'][0];story['sent'].append(op)
   if story['state']=='approved':
    assert op['payload']==story['sent'][0]['payload'] and op['op_id']!=story['sent'][0]['op_id'];story['state']='consumed';r.fulfill(json=[dict(op_id=op['op_id'],status='processed',result=dict(id=op['payload']['id'],doc_no='S-0047',total=7))]);return True
   story['state']='needs_request';r.fulfill(json=[dict(op_id=op['op_id'],status='rejected',reason='BELOW_COST_APPROVAL_REQUIRED',error_code='BELOW_COST_APPROVAL_REQUIRED')]);return True
  if k=='cashier_margin_status_v1':
   assert not owner and d['p_sale']==story['sent'][0]['payload']['id']
   if d['p_request'] and story['state']=='needs_request':story['state']='pending'
   r.fulfill(json={'state':story['state']});return True
  if k=='list_cashier_margin_reviews_v1':
   assert owner;r.fulfill(json=[dict(sale_id=story['sent'][0]['payload']['id'],cashier='كاشير التجربة',device='جهاز الفرع التجريبي',requested_at=when,currency='ILS',shop_timezone='Asia/Hebron',payment_total=0,lines=[dict(product='أرز بسمتي',unit='حبة',quantity=1,net=7,cost=8,discount=13)])] if story['state']=='pending' else []);return True
  if k=='decide_cashier_margin_review_v1':
   assert owner and d['p_sale']==story['sent'][0]['payload']['id'] and d['p_approve'] is True and d['p_requested_at']==when and d['p_reason']=='موافقة تجريبية';story['decision']=d;story['state']='approved';r.fulfill(json={'state':'approved'});return True
  if k in ('list_members','get_sale_signature_setting_v1'):
   r.fulfill(json=[] if k=='list_members' else {'active_asset_id':None});return True
  return False
 return handle
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,calls,errors,*_=fixture.setup(b,origin,390,'dark',height=844,role='buyer',hook=hook())
  expect(p.locator('#mk-launch')).to_be_hidden();sale=p.locator('.mk-sale-board');expect(sale.locator('h1')).to_have_text('فاتورة بيع جديدة')
  sale.locator('.ms-detail-fields select').first.select_option('customer');sale.get_by_role('button',name='إضافة صنف').click();picker=sale.get_by_role('dialog',name='إضافة صنف');q=picker.locator('#ms-search');q.fill('أرز');q.press('Enter');expect(sale.locator('.ms-line')).to_have_count(1);sale.locator('.ms-line-fields input').nth(2).fill('13')
  sale.locator('.ms-pay-options summary').click();sale.locator('[data-mode=debt]').click();sale.locator('#ms-save').click();expect(sale.get_by_role('dialog',name='راجع الفاتورة قبل الحفظ')).to_be_visible();sale.locator('#ms-confirm').click()
  receipt=sale.locator('.ms-result');expect(receipt).to_contain_text('موافقة المالك مطلوبة');expect(receipt).not_to_contain_text('8.00');receipt.get_by_role('button',name='اطلب موافقة صاحب المحل').click();expect(receipt).to_contain_text('الطلب عند صاحب المحل');p.evaluate('document.fonts.ready');p.screenshot(path=out/'Cashier-waiting-margin-ar.png',animations='disabled');assert len(story['sent'])==1
  o,owner,oc,oe,*_=fixture.setup(b,origin,390,'light',height=950,role='manager',hook=hook(True));expect(owner.locator('#mk-launch')).to_be_hidden();owner.evaluate("location.hash='#/settings'");panel=owner.locator('.mk-margin-owner');expect(panel).to_be_visible();panel.get_by_role('button',name='حدّث الطلبات').click();expect(panel).to_contain_text('كاشير التجربة');expect(panel).to_contain_text('8.00');expect(panel).to_contain_text('7.00');panel.locator('textarea').fill('موافقة تجريبية');panel.scroll_into_view_if_needed();owner.evaluate('document.fonts.ready');owner.screenshot(path=out/'Owner-approve-exact-margin-ar.png',animations='disabled');panel.get_by_role('button',name='وافق على هالفاتورة').click();expect(panel).to_contain_text('ما في طلبات خصم بانتظارك');assert story['state']=='approved' and len(story['sent'])==1
  p.evaluate("location.hash='#/sync/local'");log=p.locator('.mk-operation-logs');expect(log.get_by_role('button',name='عرض سبب الرفض')).to_be_visible();log.get_by_role('button',name='عرض سبب الرفض').click();review=log.get_by_role('dialog',name='مراجعة عملية محلية');review.get_by_role('button',name='تحقّق من الموافقة').click();expect(review).to_contain_text('صاحب المحل وافق');review.get_by_role('button',name='أعد إرسال نفس الفاتورة').click();expect(review).to_be_hidden()
  p.wait_for_function("async()=>{const d=await import('/js/idb.js');return (await d.all('outbox')).some(x=>x.type==='sale'&&x.status==='processed'&&x.result.doc_no==='S-0047')}")
  assert story['state']=='consumed' and len(story['sent'])==2 and not errors and not oe,(story,errors,oe);o.close();c.close();b.close()
 print('Below-cost draft: request, owner review and exact approved retry from Device activity. Synthetic UI only.')
finally:server.shutdown()
