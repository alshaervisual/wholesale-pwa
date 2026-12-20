"""Synthetic workbook only. Exercises exact check/commit handling in a loopback stub."""
from pathlib import Path
import functools,hashlib,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
def use(name):
 sp=importlib.util.spec_from_file_location(name,root/'tests'/f'mikyal-{name}-browser.py');m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m);return m
t=use('purchase');legacy=use('legacy-setup');workbook=legacy.workbook
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
file='Opening fixture.xlsx';payload=workbook();scopes=['catalog.manage','finance.manage','inventory.adjust'];product='صنف افتتاحي تجريبي';duplicate='هذا الملف مستورد سابقاً';summary=dict(products=1,units=1,barcodes=1,customers=1,suppliers=0,employees=0,cash_accounts=0,opening_stock_lines=1,opening_stock_value=12)
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme,lang in [(390,m,l) for m in ('light','dark') for l in ('ar','en')]+[(320,'light','en'),(1263,'dark','en')]:
   imports=[];write=[]
   def mock(r,k,d,u,perms,sent,tstate):
    if k!='import_opening_data':return False
    assert set(scopes)<=set(perms) and set(d)=={'p_business','p_payload','p_dry_run'} and d['p_business']==t.BIZ
    x=d['p_payload'];assert x['source_hash']==hashlib.sha256(payload).hexdigest() and x['source_name']==file and x['opening_date'] in ['2026-12-17','2026-12-18'];assert x['opening_stock']==[dict(product=product,qty_base=3,unit_cost_base=4)] and x['products'][0]['units'][0]['barcodes']==['001101'];assert x['products'][0]['units'][0]['name']=='حبة';imports.append(d)
    if not d['p_dry_run']:
     assert dict(d,p_dry_run=True) in imports[:-1] and not write;write.append(d)
    denied=d['p_dry_run'] and len(write)>0
    r.fulfill(json=dict(ok=not denied,summary=summary,errors=[dict(message=duplicate)] if denied else [],warnings=[]));return True
   c,p,calls,err,sent,*_=t.setup(b,origin,width,mode=theme,role='manager',height=844,extra_perms=scopes[1:],hook=mock);p.set_default_timeout(5500)
   app=p.locator('#import-card');check=app.locator('#imp-check');result=app.locator('#imp-out');filebox=app.locator('#imp-file');date=app.locator('#imp-date');en=lang=='en';label=f'{lang}-{width}-{theme}'
   def load(name,data):filebox.set_input_files({'name':name,'mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':data})
   def shot(tag,el=None):
    if el:el.evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-70)}")
    p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=out/f'app-{tag}-{label}.png',animations='disabled')
   p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/settings'}",lang);expect(app.get_by_role('heading',name='Import opening balances' if en else 'استيراد الأرصدة الافتتاحية')).to_be_visible();expect(p.locator('#mk-launch')).to_be_hidden();expect(p.locator('#morebtn')).to_have_text('More' if en else 'المزيد');shot('import-start',app)
   load('missing.xlsx',workbook(missing=True));check.click();expect(result).to_contain_text('Required sheet' if en else 'غير موجودة');expect(result).to_contain_text('الموردين');shot('import-missing',app);assert not imports
   load('cost.xlsx',workbook(blank_cost=True));check.click();expect(result).to_contain_text('unit 1 cost is required' if en else 'تكلفة الوحدة 1 مطلوبة');expect(result).to_contain_text(product);assert not imports
   load(file,payload);check.click();run=app.locator('#imp-run');expect(run).to_be_enabled();expect(result).to_contain_text('Skipped 1 periodic count row' if en else '1 صف جرد دوري لم يُستورد');expect(date).to_have_value('2026-12-17');assert len(imports)==1 and not write;shot('import-check',result)
   if width==390:
    def toggle():p.locator('#morebtn').click();p.locator('#moresheet[open] .mk-more-language').click();p.keyboard.press('Escape')
    toggle();expect(run).to_have_text('تنفيذ الاستيراد' if en else 'Run import');expect(result).to_contain_text('الأصناف' if en else 'Products');expect(date).to_have_value('2026-12-17');expect(filebox).to_have_value(__import__('re').compile('Opening fixture.xlsx$'));assert len(imports)==1
    toggle();expect(run).to_have_text('Run import' if en else 'تنفيذ الاستيراد');assert len(imports)==1
   run.click();dialog=p.get_by_role('dialog');expect(dialog).to_contain_text(file);expect(dialog.locator('bdi[dir=ltr]')).to_have_text('2026-12-17');expect(dialog.get_by_role('button',name='Cancel' if en else 'إلغاء')).to_be_focused();shot('import-confirm');p.keyboard.press('Escape');expect(run).to_be_enabled();assert not write
   date.fill('2026-12-18');expect(run).to_have_count(0);expect(result).to_contain_text('The file or date changed' if en else 'تغيّر الملف أو التاريخ');shot('import-stale',app);check.click();expect(run).to_be_enabled();run.click();p.locator('#confirm-yes').click();expect(app.locator('#imp-done')).to_have_text('Import complete.' if en else 'تم الاستيراد بنجاح');assert len(write)==1 and write[0]['p_payload']['opening_date']=='2026-12-18';shot('import-done',result)
   check.click();expect(app.locator('#imp-blocked')).to_be_visible();expect(result).to_contain_text(duplicate);expect(result).to_contain_text('Details from the server (original text).' if en else 'تفاصيل الخادم');expect(p.locator('#toasts .toast')).to_have_count(0);assert len(write)==1;shot('import-duplicate',result)
   c.set_offline(True);check.click();expect(p.locator('#toasts .toast')).to_have_attribute('dir','ltr' if en else 'rtl');expect(p.locator('#toasts')).to_contain_text('Import requires an internet connection.' if en else 'الاستيراد يحتاج اتصالاً بالإنترنت');assert len(imports)==4;shot('import-offline',app)
   assert not err and not sent,(err,sent);c.close()
  c,p,calls,err,sent,*_=t.setup(b,origin,390,role='manager',extra_perms=['finance.manage']);p.evaluate("location.hash='#/settings'");expect(p.locator('#logout')).to_be_visible();expect(p.locator('#import-card')).to_have_count(0);assert not [x for x in calls if x[0]=='import_opening_data'] and not err and not sent;c.close()
  print('Opening workbook passed: exact sheet/product/barcode/stock and source identity, bidirectional language without new read or loss of selection, missing/cost, dry-run guard, edit invalidates review, cancel, one isolated mock commit, duplicate, offline and denied.')
finally:server.shutdown()
