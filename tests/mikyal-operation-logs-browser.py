"""Device, server, audit and exact invoice revisions, using loopback with synthetic data."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
biz=t.BIZ;prev='fe92b7c6-43e2-4871-ae37-82e1c1334253';new='60e785a0-d8c8-4331-a77a-94ecd7b96a1e';line='953ffcbe-99a2-4d14-ab1c-311bb8844042';cust='c3206d3e-0a18-45fe-a517-a29dd8e85108';flags={};date='2026-12-19';ts='2026-12-19T12:20:00Z'
def hook(r,k,d,u,perms,sent,tstate):
 q=parse_qs(u.query);reply=None
 if k=='list_sync_log':
  assert 'users.manage' in perms and d=={'p_business':biz,'p_limit':100}
  if flags.get('server_broken'):r.fulfill(status=503,json={'message':'server unavailable'});return True
  reply=[dict(received_at='2026-12-19T12:29:00Z',device='جهاز المكتب',type='sales_invoices',status='accepted'),dict(received_at='2026-12-19T12:32:00Z',device='جهاز المخزن',type='stock_counts',status='rejected'),dict(received_at='2026-12-19T12:30:00Z',device='جهاز آخر',type='payments',status='processed')]
 elif k=='audit_logs':
  assert ('reports.view_cost' in perms or 'users.manage' in perms) and q['business_id']==['eq.'+biz] and q['limit']==['100'] and 'before_data' not in q['select'][0] and 'after_data' not in q['select'][0]
  reply=[dict(id=1,business_id=biz,occurred_at=ts,action='edit_sale',entity_table='sales_invoices',entity_id=new,reason='تصحيح وحدة بند'),dict(id=2,business_id=biz,occurred_at='2026-12-18T11:50:00Z',action='manual_batch_override',entity_table='sales_invoice_items',entity_id=line,reason='اختار الدفعة بعد المراجعة'),dict(id=3,business_id=biz,occurred_at='2026-12-17T08:30:00Z',action='deactivate_member',entity_table='business_members',entity_id=cust)]
 elif k=='get_invoice':
  assert d=={'p_business':biz,'p_kind':'sale','p_id':new};reply=dict(kind='sale',id=new,doc_no='S-01042',date=date,party='متجر الساحة',party_id=cust,total=360,outstanding=260,items=[dict(line_id=line,name='أرز بسمتي',unit='كيس',qty=24,price=15,discount=0,total=360)])
 elif k=='sales_invoices':
  assert q['business_id']==['eq.'+biz] and q['id']==['eq.'+new];reply=[dict(id=new,business_id=biz,doc_no='S-01042',document_date=date,status='posted',currency_code='ILS',supersedes=prev,superseded_by=None,edit_revision=1)]
 elif k=='invoice_revisions':
  assert q['business_id']==['eq.'+biz] and q['doc_kind']==['eq.sale'] and q['replacement_invoice_id']==['eq.'+new] and 'old_snapshot' not in q['select'][0]
  reply=[dict(business_id=biz,doc_kind='sale',doc_no='S-01042',revision_no=1,original_invoice_id=prev,replacement_invoice_id=new,edited_at=ts,reason='تصحيح وحدة بند',old_total=320,new_total=500 if flags.get('bad_total') else 360)]
 elif k=='sync_apply':raise AssertionError('Log read must not send operations')
 else:return False
 r.fulfill(json=reply);return True
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1263,'dark')]:
   c,p,calls,err,ops,*_=t.setup(b,origin,width,theme,role='manager',inventory=True,accounts=True,supplier_pay=True,height=844 if width<900 else 909,extra_perms=['users.manage'],hook=hook);p.set_default_timeout(6250);page=p.locator('.mk-operation-logs');content=page.locator('.mp-logs-content')
   def route(k):p.evaluate('x=>{location.hash=x;window.scrollTo(0,0);}', '#/sync'+('/'+k if k else ''))
   def grab(k,modal=False):p.evaluate('document.fonts.ready');p.evaluate('window.scrollTo(0,0)');assert p.evaluate('document.documentElement.scrollWidth <= visualViewport.width+1');p.screenshot(path=out/f'app-{k}-{width}-{theme}.png',animations='disabled',full_page=not modal and width<900)
   p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate('''async biz=>{const db=await import('/js/idb.js');const scope={business_id:biz,actor_id:'fixture-purchase',device_id:'purchase-pilot-device'};const items=[{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c598',seq:2,type:'sale',status:'pending',created_at:'2026-12-19T12:35:00Z'},{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c599',seq:1,type:'stock_count',status:'rejected',created_at:'2026-12-19T12:32:00Z',error_code:'STOCK_COUNT_STALE'},{...scope,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c600',seq:0,type:'private-fixture-from-others',status:'rejected',created_at:'2026-12-19T12:32:00Z',actor_id:'another-account'},{business_id:biz,op_id:'0746a43b-ee87-48d6-abca-b41d8cc7c601',seq:0,type:'old-fixture-no-identity',status:'rejected',created_at:'2026-12-19T12:32:00Z'}];for(const x of items)await db.put('outbox',x);}''',biz)
   route('');expect(content).to_contain_text('تاريخ نسخة الفاتورة');grab('history');route('local');expect(content).to_contain_text('بانتظار الإرسال');expect(content).to_contain_text('تعديل جرد');expect(content).not_to_contain_text('private-fixture');expect(content).not_to_contain_text('old-fixture');expect(content).not_to_contain_text('null');grab('sync-local');
   page.get_by_role('button',name='عرض سبب الرفض').click();sheet=page.get_by_role('dialog',name='مراجعة عملية محلية');expect(sheet).to_contain_text('رصيد الصنف تغيّر');grab('sync-local-reason',True);sheet.get_by_role('button',name='إغلاق').click()
   route('server');expect(content).to_contain_text('مقبولة للإجراء');expect(content).to_contain_text('سجّلها مكيال');expect(content).to_contain_text('مرفوضة');grab('sync-server');
   route('audit');expect(content).to_contain_text('إيقاف مستخدم');grab('audit');content.get_by_role('link',name='تعديل فاتورة بيع',exact=False).click();expect(content).to_contain_text('320.00 ILS');expect(content).to_contain_text('360.00 ILS');grab('revisions');
   flags['bad_total']=True;route('');expect(content).to_contain_text('هذا الجهاز');route('revisions/sale/'+new);expect(content).to_contain_text('ما قدرنا نتحقق');expect(content).not_to_contain_text('500.00');flags.clear();flags['server_broken']=True;route('server');expect(content).to_contain_text('ما قدرنا نتحقق');expect(content).not_to_contain_text('مقبولة');flags.clear()
   if width==390:
    route('');expect(content).to_contain_text('هذا الجهاز');page.get_by_role('button',name='المزيد').click();page.get_by_role('button',name='عرض القائمة بالإنجليزية').click();expect(page).to_have_attribute('dir','ltr');expect(content).to_contain_text('Invoice revision history');grab('history-en');
    route('local');expect(content).to_contain_text('Waiting to send');expect(content).to_contain_text('Stock count adjustment');expect(content).not_to_contain_text('private-fixture');grab('local-en');page.get_by_role('button',name='View rejection reason').click();sheet=page.get_by_role('dialog',name='Review a local operation');expect(sheet).to_contain_text('The stock balance changed before posting');grab('reason-en',True);sheet.get_by_role('button',name='Close').click();
    route('server');expect(content).to_contain_text('Accepted for processing');expect(content).to_contain_text('Recorded by Mikyal');expect(content).to_contain_text('Rejected');grab('server-en');route('audit');expect(content).to_contain_text('User deactivated');grab('audit-en');content.get_by_role('link',name='Sales invoice edit',exact=False).click();expect(content).to_contain_text('Revised total');expect(content).to_contain_text('360.00 ILS');grab('revisions-en');
    flags['server_broken']=True;route('server');expect(content).to_contain_text('Could not verify the log.');expect(content).not_to_contain_text('Accepted for processing');grab('server-unavailable-en');flags.clear()
   assert not ops and not err and not [x for x in calls if x[0]=='sync_apply'],(ops,err);c.close()
  c,p,calls,err,ops,*_=t.setup(b,origin,inventory=True,hook=hook);p.evaluate("location.hash='#/sync/server'");expect(p.locator('.mp-logs-content')).to_contain_text('صلاحية');p.evaluate("location.hash='#/sync/audit'");expect(p.locator('.mp-logs-content')).to_contain_text('صلاحية');assert not [x for x in calls if x[0] in ('list_sync_log','audit_logs')];assert not ops and not err;c.close()
  ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Phase5-Apple-preview.html'
  for theme in ('light','dark'):
   for k in ('history','sync-local','sync-server','audit','revisions'):
    ref.goto(file.as_uri()+f'?view={k}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{k}-{theme}.png',animations='disabled',full_page=True)
    if k=='sync-local':ref.locator('[data-sheet="reject"]').first.evaluate('el=>el.click()');ref.screenshot(path=out/f'board-sync-local-reason-{theme}.png',animations='disabled')
  print('Operation logs passed: device/account scoping, server accepted vs processed, gated audit, exact immutable invoice revisions, unavailable and no writes.')
finally:server.shutdown()
