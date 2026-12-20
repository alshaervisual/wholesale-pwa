"""Classic sales editor with synthetic ledger, role changes and captured mock submissions."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ; S='11111111-0000-4000-8000-000000000011'; new='11111111-0000-4000-8000-000000000022'; day='2026-12-18'; no='S-811';party='متجر الساحة'; item=dict(product_id='rice',unit_id='rice-base',qty=1,price=66,discount=0)

def run(b,lang,theme,width):
 T=lambda ar,en:en if lang=='en' else ar
 state=dict(outcome='rejected',revoked=False,blocked=None,walkin=False,approved=[],attempts=[])
 def hook(r,k,d,u,perms,ops,tstate):
  if k=='sync_pull':
   r.fulfill(json=t.old.pull('ar',[p for p in perms if not(state['revoked'] and p=='documents.edit')]));return True
  if k=='list_documents':
   assert d['p_business']==B and d['p_kind']=='sale';r.fulfill(json=[dict(id=S,doc_no=no,date=day,party=party,total=66,outstanding=66)]);return True
  if k=='get_invoice':
   assert d==dict(p_business=B,p_kind='sale',p_id=S);r.fulfill(json=dict(id=S,kind='sale',doc_no=no,date=day,party=party if not state['walkin'] else None,party_id='customer' if not state['walkin'] else None,total=66,outstanding=66,items=[dict(name='أرز بسمتي',unit='كيس',qty=1,price=66,discount=0,total=66)]));return True
  if k=='get_invoice_for_edit':
   assert d==dict(p_business=B,p_kind='sale',p_id=S)
   data=dict(id=S,doc_no=no,date=day,warehouse_id='warehouse',party_id='customer' if not state['walkin'] else None,notes='ملاحظة',edit_revision=0,superseded_by=new if state['blocked']=='stale' else None,total=66,has_returns=state['blocked']=='return',items=[dict(item,unit_id='missing') if state['blocked']=='unknown-unit' else item]);r.fulfill(json=data);return True
  if k=='list_invoice_revisions':r.fulfill(json=[]);return True
  if k=='sync_apply':
   assert d['p_business']==B and d['p_device']=='purchase-pilot-device' and not state['revoked']; payloads=[]
   for op in d['p_ops']:
    v=op['payload'];doc=v['doc'];assert op['type']=='sale_edit' and v['invoice']==S and len(v['reason'])>=3,op
    assert (doc['base_revision'],doc['date'],doc['warehouse_id'],doc['items'])==(0,day,'warehouse',[dict(item,qty=2,price=70)]),doc
    if state['walkin']:assert doc['payments']==[dict(cash_account_id='bank',amount=140,method='cash')]
    else:assert 'payments' not in doc
    state['attempts'].append(op['op_id'])
    if state['outcome']=='queued':r.abort();return True
    if state['outcome']=='processed':state['approved'].append(op['op_id'])
    payloads.append(dict(op_id=op['op_id'],status=state['outcome'],reason='FIXTURE_DENIED',result=dict(id=new,doc_no=no) if state['outcome']=='processed' else None));
   r.fulfill(json=payloads);return True
  return False
 c,p,calls,errors,sent,*_=t.setup(b,origin,width,mode=theme,role='buyer',height=880,extra_perms=['sales.create','documents.edit'],hook=hook);p.set_default_timeout(7000)
 p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess")
 p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/invoices/classic/sale'}",lang)
 def detail():
  p.locator('[data-open="'+S+'"]').click();d=p.locator('#invoice');expect(d).to_be_visible();return d
 def edit():
  detail().get_by_role('button',name=T('تعديل الفاتورة','Edit invoice'),exact=True).click();d=p.get_by_role('dialog',name=T('تعديل فاتورة','Edit invoice'));expect(d).to_be_visible();return d
 def shot(name,d):
  p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.locator('#toasts .toast').evaluate_all('nodes=>nodes.forEach(n=>n.remove())');
  if name=='form':d.evaluate('e=>{e.scrollTop=0;document.activeElement.blur();}');
  if name in ('queued','rejected'):d.locator('#edit-status').scroll_into_view_if_needed();
  d.screenshot(path=out/f'classic-sale-edit-{name}-{lang}-{theme}.png',animations='disabled')
 def fill(d):
  d.locator('.f-qty').fill('2');d.locator('.f-price').fill('70');d.locator('#edit-reason').fill(T('تصحيح السعر','Correct price'));expect(d.locator('#edit-diff')).to_contain_text('140')
 def review(d):
  d.locator('#edit-save').click();q=p.get_by_role('dialog',name=T('راجع تعديل الفاتورة','Review invoice edit'));expect(q).to_be_visible();expect(q).to_contain_text('140');return q
 d=edit();expect(d.locator('#edit-invoice')).to_have_attribute('dir',T('rtl','ltr'));expect(d.get_by_text(T('ملاحظات','Notes'),exact=True)).to_be_visible();expect(d.get_by_role('button',name=T('اليوم','Today'))).to_be_visible();d.locator('#edit-save').click();expect(p.locator('#toasts')).to_contain_text(T('اكتب سبب التعديل','Enter a reason for editing.'));assert not state['attempts']
 fill(d);shot('form',d);q=review(d);shot('review',q);q.get_by_role('button',name=T('إلغاء','Cancel')).click();expect(q).to_be_hidden();expect(d.locator('.f-price')).to_have_value('70');assert not state['attempts']
 q=review(d);q.locator('#confirm-yes').click();expect(d.locator('#edit-status')).to_contain_text(T('الخادم رفض التعديل','The server rejected the edit'));assert len(state['attempts'])==1;shot('rejected',d)
 q=review(d);state['revoked']=True;p.evaluate("import('/js/sync.js').then(m=>m.pull())");q.locator('#confirm-yes').click();expect(p.locator('#toasts')).to_contain_text(T('تغيّر الحساب أو صلاحية التعديل','The account or edit access changed'));assert len(state['attempts'])==1;d.get_by_role('button',name=T('إلغاء','Cancel')).click();expect(d).to_be_hidden();a=detail();expect(a.locator('#inv-edit')).to_have_count(0);a.get_by_role('button',name=T('إغلاق','Close')).click();state['revoked']=False;p.evaluate("import('/js/sync.js').then(m=>m.pull())")
 for block,message in [('return',T('على الفاتورة مرتجع','This invoice has a return')),('stale',T('هذه نسخة قديمة','This version was replaced')),('unknown-unit',T('ما قدرنا نتحقق','Could not verify'))]:
  state['blocked']=block;detail().locator('#inv-edit').click();expect(p.locator('#toasts')).to_contain_text(message);assert not p.locator('#edit-invoice').count();assert len(state['attempts'])==1
 state['blocked']=None;state['walkin']=True;d=edit();fill(d);d.locator('#edit-cash').select_option('bank');q=review(d);q.get_by_role('button',name=T('إلغاء','Cancel')).click();expect(q).to_be_hidden();shot('cash',d);state['outcome']='processed';q=review(d);q.locator('#confirm-yes').click();expect(d).to_be_hidden();expect(p.locator('#toasts')).to_contain_text(T('تم تعديل الفاتورة','Invoice edited'));assert len(state['approved'])==1
 state['walkin']=False;state['outcome']='queued';d=edit();fill(d);q=review(d);q.locator('#confirm-yes').click();expect(d.locator('#edit-status')).to_contain_text(T('لسّه ما تسجّل','has not posted yet'));expect(d.locator('#edit-save')).to_be_disabled();shot('queued',d);assert len(set(state['attempts']))==3 and not errors,errors;c.close()

try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for theme in ('light','dark'):
   for lang in ('ar','en'):run(b,lang,theme,320 if (lang,theme)==('en','light') else 390)
  b.close()
finally:server.shutdown()
print('Classic sales edit: AR/EN light/dark, exact cash/credit payloads, no writes before review, cancellation, permission changes, blocked returns/stale/missing units, rejected and queued states.')
