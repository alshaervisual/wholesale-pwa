"""Loopback-only classic sync, Settings server log and audit locale/state regression."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('purchase',root/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
output=Path(sys.argv[1]);output.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
actor='fixture-purchase';device='purchase-pilot-device';stamp='2026-12-20T10:30:00Z';error='السبب التجريبي من الخادم';note='تفاصيل تجربة محفوظة';made='S-01042';oldA='5081aeef-0a0e-45fd-a0a8-e35d8434a200';oldB='5081aeef-0a0e-45fd-a0a8-e35d8434a201';other='5081aeef-0a0e-45fd-a0a8-e35d8434a202';pid='5e26a1c5-216b-4a71-ab66-e85d428e39c7'
base=dict(seq=5,business_id=t.BIZ,actor_id=actor,device_id=device,created_at=stamp,attempts=1)
fixtures=[dict(base,op_id=oldA,type='expense',label=note,payload=dict(id=pid,amount=24),status='rejected',error_code='INSUFFICIENT_STOCK'),dict(base,op_id=oldB,type='sale',label='بيع تجريبي',payload=dict(id='never-submit'),status='conflict',error=error),dict(base,op_id=other,type='private-other-actor',actor_id='another-user',status='rejected',error='private-original')]
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme,lang in [(390,m,l) for m in ('light','dark') for l in ('ar','en')]+[(320,'light','en'),(1263,'dark','en')]:
   seen=[];apply=[];bad=[];en=lang=='en';tag=f'{lang}-{width}-{theme}'
   def hook(r,k,d,u,permissions,s,tstate):
    if k in ('list_members','get_sale_signature_setting_v1','get_store_settings'):
     assert 'users.manage' in permissions and d=={'p_business':t.BIZ};r.fulfill(json=[] if k=='list_members' else {'active_asset_id':None} if k=='get_sale_signature_setting_v1' else {'store_name':'متجر الاختبار'});return True
    if k=='list_sync_log':
     assert 'users.manage' in permissions and d=={'p_business':t.BIZ,'p_limit':100};seen.append(k)
     if bad:r.fulfill(status=503,json={'message':error});return True
     r.fulfill(json=[dict(received_at=stamp,device='جهاز المكتب',type='sales_invoices',status='accepted'),dict(received_at=stamp,device='جهاز آخر',type='payments',status='processed'),dict(received_at=stamp,device='جهاز المخزن',type='stock_counts',status='rejected',reason=error)]);return True
    if k=='audit_logs':
     q=parse_qs(u.query);assert 'users.manage' in permissions and q['business_id']==['eq.'+t.BIZ] and q['limit']==['100'];seen.append(k);r.fulfill(json=[dict(business_id=t.BIZ,occurred_at=stamp,action='import_opening_data',entity_table='operations',reason=note)]);return True
    if k=='sync_apply':
     assert d['p_business']==t.BIZ and d['p_device']==device and len(d['p_ops'])==1,d
     op=d['p_ops'][0]; assert op['type']=='expense' and op['payload']==dict(id=pid,amount=24) and op['op_id'] not in (oldA,oldB,other) and not apply,op
     apply.append(op);r.fulfill(json=[dict(op_id=op['op_id'],status='processed',result={'doc_no':made})]);return True
    return False
   c,p,calls,err,sent,*_=t.setup(b,origin,width,mode=theme,role='manager',height=844,hook=hook,extra_perms=['users.manage']);p.set_default_timeout(6000)
   rootView=p.locator('.mk-classic-sync');box=p.locator('#mk-classic-outbox');settings=p.locator('.mk-settings-workspace');sl=settings.locator('#server-log');al=settings.locator('#audit-log');sync=p.locator('#sync-now')
   def text(ar,eng):return eng if en else ar
   def shot(k,el=None):
    if el:el.evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-70)}")
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=output/f'app-{k}-{tag}.png',animations='disabled')
   def choose(locale):p.evaluate("async l=>{(await import('/js/mikyal-more.js')).useLanguage(l)}",locale)
   p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/sync/classic'}",lang);expect(rootView).to_have_attribute('dir',text('rtl','ltr'));expect(sync).to_have_text(text('مزامنة الآن','Sync now'));expect(box).to_contain_text(text('لا توجد عمليات','No operations on this device.'));shot('classic-empty')
   p.evaluate("async rows=>{const d=await import('/js/idb.js');for(const r of rows)await d.put('outbox',r);window.dispatchEvent(new Event('syncstate'));}",fixtures)
   expect(box).to_contain_text(note);expect(box).not_to_contain_text('private-original');expect(box).not_to_contain_text('null');expect(p.locator('#conn')).to_have_text(text('متصل','Online'));expect(box).to_contain_text(text('مرفوضة','Rejected'));expect(box).to_contain_text(text('رصيد الصنف ما بكفّي','There is not enough stock'));expect(box.locator('.mk-log-retry')).to_have_count(2);shot('classic-rejected',box)
   if width==390:
    choose(text('en','ar'));expect(rootView).to_have_attribute('dir',text('ltr','rtl'));expect(box).to_contain_text(note);expect(box.locator('.mk-log-retry')).to_have_count(2);choose(lang);expect(sync).to_have_text(text('مزامنة الآن','Sync now'));assert not apply
   match=box.locator('tr').filter(has_text=error);match.locator('.mk-log-discard').click();dialog=p.get_by_role('dialog');expect(dialog.get_by_role('button',name=text('إلغاء','Cancel'))).to_be_focused();shot('classic-discard',None);p.keyboard.press('Escape');expect(match.locator('.mk-log-discard')).to_be_enabled();assert not apply
   match.locator('.mk-log-discard').click();p.locator('#confirm-yes').click();expect(match.locator('[data-status=discarded]')).to_be_visible();assert not apply
   box.locator('tr').filter(has_text=note).locator('.mk-log-retry').click();expect(box).to_contain_text(made);shot('classic-retried',box);assert len(apply)==1
   expect(box.locator('.mk-log-retry')).to_have_count(0)
   persisted=p.evaluate("async ids=>{const d=await import('/js/idb.js');return Promise.all(ids.map(async id=>(await d.get('outbox',id)).status));}",[oldA,oldB,other,apply[0]['op_id']]);assert persisted==['discarded','discarded','rejected','processed'],persisted
   c.set_offline(True);sync.click();expect(p.locator('#toasts .toast')).to_have_attribute('dir',text('rtl','ltr'));expect(p.locator('#toasts')).to_contain_text(text('المزامنة تحتاج إنترنت','Connect to the internet to sync.'));assert len(apply)==1;shot('classic-offline',box);c.set_offline(False);expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000)
   p.evaluate("location.hash='#/settings'");expect(sl.locator('summary')).to_have_text(text('سجل المزامنة على الخادم','Server sync log'));expect(al.locator('summary')).to_have_text(text('سجل التدقيق','Audit log'));assert not seen
   bad.append(True);sl.locator('summary').click();expect(sl.get_by_role('alert')).to_contain_text(error);shot('settings-log-unavailable',sl);bad.clear()
   sl.locator('summary').click();sl.locator('summary').click();expect(sl.get_by_role('table')).to_contain_text(text('مقبولة للإجراء','Accepted for processing'));expect(sl).to_contain_text(text('تمت','Recorded by Mikyal'));expect(sl).to_contain_text(error);shot('settings-server',sl)
   al.locator('summary').click();expect(al.get_by_role('table')).to_contain_text(text('استيراد بيانات','Data import'));expect(al).to_contain_text(note);shot('settings-audit',al)
   if width==390:
    choose(text('en','ar'));expect(al.get_by_role('table')).to_contain_text(text('Data import','استيراد بيانات'));expect(sl.get_by_role('table')).to_contain_text(text('Accepted for processing','مقبولة للإجراء'));assert seen==['list_sync_log','list_sync_log','audit_logs'];choose(lang);expect(al.get_by_role('table')).to_contain_text(text('استيراد بيانات','Data import'))
   assert len(apply)==1 and not sent and not err,(apply,sent,err);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,390,role='denied');p.evaluate("localStorage.setItem('mikyal.home.language','en');location.hash='#/settings'");expect(p.locator('#logout')).to_have_text('Sign out');expect(p.locator('#server-log,#audit-log')).to_have_count(0);p.evaluate("location.hash='#/sync/server'");expect(p.locator('.mp-logs-content')).to_contain_text('Your account cannot read this log.');assert not [x for x in calls if x[0] in ('list_sync_log','audit_logs','sync_apply')] and not err and not sent;c.close()
  print('Classic activity passed: effective per-account/device scope; exact retry only in mock, discard and cancel; preserved status and source reasons; bilingual settings lazies, unavailable and permission denial.')
finally:server.shutdown()
