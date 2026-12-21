"""Synthetic shared sale actions, financially scoped server tests run independently."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import parse_qs
import importlib.util,sys,types
f=Path(__file__).with_name('mikyal-correction-browser.py');spec=importlib.util.spec_from_file_location('fixture',f);t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
f=Path(__file__).with_name('mikyal-purchase-browser.py');src=f.read_text();before="p.goto(origin+'/index.html#/purchases'+('/list' if register else ''));expect(p.locator('.mk-purchase'))";assert src.count(before)==1
cashier_fixture=types.ModuleType('cashier_fixture');cashier_fixture.__file__=str(f);exec(compile(src.replace(before,"p.goto(origin+'/index.html#/sales');expect(p.locator('.mk-sale-board'))"),str(f),'exec'),cashier_fixture.__dict__)
origin=t.origin;sale=t.sale;biz=t.biz;buyer=t.customer;cash='61000000-0000-4100-8000-000000000001';seen=[];tracking={'approval':'none'};when='2026-12-20T12:00:00+02:00'
base,changes,_=t.contract({'allow_write':True})

def handle(owner=False):
 def hook(r,k,d,u,perms,writes,tstate):
  if k=='my_businesses':r.fulfill(json=[{'id':biz,'name':'ساحة الاختبار','currency':'ILS','roles':['owner' if owner else 'cashier']}]);return True
  if k=='sync_pull':return base(r,k,d,u,perms if owner else ['sales.create','sync.use','cashier.workspace','cashier.sales_actions'],writes,tstate)
  if k=='cashier_daily_sales_v1':r.fulfill(json=dict(date='2026-12-19',currency='ILS',posted_count=1,posted_total=360));return True
  if k=='cashier_margin_status_v1':
   assert not owner and d['p_sale']==tracking['payload']['doc']['id']
   if d['p_request']:tracking['approval']='pending'
   r.fulfill(json={'state':tracking['approval']});return True
  if k=='list_cashier_margin_reviews_v1':
   assert owner;r.fulfill(json=[dict(sale_id=tracking['payload']['doc']['id'],kind='sale_edit',original_doc_no='S-01042',edit_reason='تصحيح تجريبي للسعر',cashier='كاشير التجربة',device='جهاز التجربة',requested_at=when,shop_timezone='Asia/Hebron',currency='ILS',payment_total=0,original_total=360,previous_paid=100,lines=[dict(product='أرز بسمتي',unit='كرتونة',quantity=2,net=16,cost=20,discount=0)])] if tracking['approval']=='pending' else []);return True
  if k=='decide_cashier_margin_review_v1':
   assert owner and d['p_sale']==tracking['payload']['doc']['id'] and d['p_approve'] is True;tracking['approval']='approved';r.fulfill(json={'state':'approved'});return True
  if k=='list_cashier_receipt_customers_v1':
   assert not owner;r.fulfill(json=[dict(id=buyer,business_id=biz,name='متجر الساحة',party_type='customer')]);return True
  if k=='list_cashier_receipt_cash_accounts_v1':
   assert not owner;r.fulfill(json=[dict(id=cash,business_id=biz,name='صندوق التجربة',is_active=True)]);return True
  if k=='open_invoices' and not owner:
   assert d['p_party']==buyer;r.fulfill(json=[]);return True
  if k=='list_members':r.fulfill(json=[]);return True
  if k=='get_sale_signature_setting_v1':r.fulfill(json={'active_asset_id':None});return True
  if k=='sync_apply':
   assert not owner and len(d['p_ops'])==1;op=d['p_ops'][0];seen.append(op);kind=op['type'];p=op['payload']
   if kind=='sale_edit':
    if tracking['approval']=='approved':
     assert p==tracking['payload'];tracking['approval']='consumed';return base(r,k,d,u,perms,writes,tstate)
    tracking.update(approval='needs_request',payload=p);r.fulfill(json=[dict(op_id=op['op_id'],status='rejected',error_code='BELOW_COST_APPROVAL_REQUIRED',reason='BELOW_COST_APPROVAL_REQUIRED')]);return True
   if kind in ('sales_return','reverse_sale'):
    assert (p.get('sales_invoice_id') if kind=='sales_return' else p['id'])==tracking['payload']['doc']['id'];r.fulfill(json=[dict(op_id=op['op_id'],status='processed',result=dict(id=p['id'],doc_no='R-0047',total=8))]);return True
   assert kind=='payment' and p['ledger']=='customer' and p['direction']=='in' and p['party_id']==buyer and p['cash_account_id']==cash and p['allocations']==[] and p['amount']==15
   r.fulfill(json=[dict(op_id=op['op_id'],status='processed',result=dict(id=p['id'],doc_no='REC-0047'))]);return True
  if k=='get_invoice_for_edit':return base(r,k,d,u,[*perms,'documents.edit'],writes,tstate)
  return base(r,k,d,u,perms,writes,tstate)
 return hook

def grab(p,name):
 expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');p.screenshot(path=out/(name+'.png'),animations='disabled')
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c,p,calls,errors,*_=cashier_fixture.setup(b,origin,390,'dark',role='manager',inventory=True,supplier_pay=True,accounts=True,height=880,hook=handle());p.set_default_timeout(7000)
  p.evaluate('id=>location.hash="#/invoices/current/sale/"+id',sale);page=p.locator('.mk-invoice-correction-page');page.get_by_role('link',name='تعديل الفاتورة',exact=True).click();expect(page.locator('#mp-edit-0-price')).to_be_visible();page.locator('#mp-edit-0-price').fill('8');page.locator('#mp-edit-why').fill('تصحيح تجريبي للسعر');page.get_by_role('button',name='مراجعة التعديل').click();review=page.get_by_role('dialog',name='راجع التعديل قبل التسجيل');expect(review).to_be_visible();grab(p,'Cashier-Edit-Review-ar');review.get_by_role('button',name='اعتماد التعديل').click();expect(page.get_by_role('heading',name='موافقة المالك مطلوبة')).to_be_visible();page.get_by_role('button',name='اطلب موافقة صاحب المحل').click();expect(page).to_contain_text('النسخة الحالية ما تغيّرت');assert len(seen)==1
  o,owner,oc,oe,*_=t.t.setup(b,origin,390,'light',role='manager',inventory=True,supplier_pay=True,accounts=True,height=940,extra_perms=['users.manage'],hook=handle(True));owner.set_default_timeout(7000);owner.evaluate("location.hash='#/settings'");panel=owner.locator('.mk-margin-owner');panel.get_by_role('button',name='حدّث الطلبات').click();expect(panel).to_contain_text('تعديل فاتورة');expect(panel).to_contain_text('S-01042');panel.locator('textarea').fill('موافقة تجريبية');panel.scroll_into_view_if_needed();grab(owner,'Owner-Edit-Approval-ar');panel.get_by_role('button',name='وافق على هالتعديل').click();expect(panel).to_contain_text('ما في طلبات خصم بانتظارك');assert len(seen)==1
  page.get_by_role('button',name='تحقّق من الموافقة').click();page.get_by_role('button',name='أعد إرسال نفس التعديل').click();expect(page.get_by_role('heading',name='تم تأكيد التعديل')).to_be_visible();assert len(seen)==2
  page.get_by_role('link',name='افتح الفاتورة الحالية').click();page.get_by_role('button',name='مرتجع أو عكس').click();modal=p.locator('#invoice');modal.locator('#return-toggle').click();modal.locator('.ret-qty').first.fill('1');modal.locator('#save-return').click();expect(p.locator('#confirm-yes')).to_be_visible();grab(p,'Cashier-Return-Review-ar');p.locator('#confirm-yes').click();expect(modal).to_be_hidden();assert seen[-1]['type']=='sales_return'
  page.get_by_role('button',name='مرتجع أو عكس').click();modal.locator('#reverse-toggle').click();modal.locator('#reverse-reason').fill('عكس تجريبي للباقي');modal.locator('#save-reverse').click();p.locator('#confirm-yes').click();expect(modal).to_be_hidden();assert seen[-1]['type']=='reverse_sale'
  p.evaluate("location.hash='#/dashboard'");home=p.locator('.mk-home-board[data-workspace=cashier]');home.locator('a[href="#/finance/customer-receipt"]').click();receipt=p.locator('.mk-customer-receipt');expect(receipt.get_by_role('heading',name='قبض من عميل')).to_be_visible();receipt.locator('#mp-sp-party').select_option(buyer);receipt.locator('#mp-sp-cash').select_option(cash);receipt.locator('#mp-sp-amount').fill('15');receipt.locator('.mp-receipt-options summary').click();receipt.locator('#mp-receipt-mode').select_option('none');receipt.locator('#mp-sp-review').click();dialog=p.get_by_role('dialog',name='مراجعة القبض');expect(dialog).to_contain_text('15.00 ILS');grab(p,'Cashier-Standalone-Receipt-ar');dialog.locator('#mp-sp-confirm').click();expect(receipt).to_contain_text('REC-0047');assert seen[-1]['type']=='payment'
  p.evaluate("location.hash='#/settings'");expect(p.locator('#logout')).to_be_visible();expect(p.get_by_role('button',name='اعرض الأجهزة المسجّلة')).to_have_count(0);
  p.evaluate("location.hash='#/finance/supplier-pay'");expect(p.get_by_role('heading',name='هالقسم مش ضمن صلاحيتك')).to_be_visible();assert not errors and not oe,(errors,oe);b.close()
 print('Shared cashier edit, owner review, own return/reversal and standalone receipt; supplier route held. Mock browser only.')
finally:t.server.shutdown()
