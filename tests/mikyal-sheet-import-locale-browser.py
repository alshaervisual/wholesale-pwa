"""Catalog sheet import locale and exact payload/permission checks against loopback only."""
from pathlib import Path
import functools,importlib.util,re,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
def use(name):
 sp=importlib.util.spec_from_file_location(name,root/'tests'/f'mikyal-{name}-browser.py');m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m);return m
pfx=use('purchase');legacy=use('legacy-setup')
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(pfx.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
file='Catalog fixture.csv'; name='عبوة تجريبية'; packet='كرتونة'; unit='حبة'; blocked='الخادم رفض المراجعة التجريبية'; scopes=['catalog.manage','finance.manage','inventory.adjust']
csv=f'اسم الصنف,وحدة,عدد الوحدات,سعر الشراء,سعر البيع,باركود العبوة,باركود حبة,الكمية\n{name},{packet},5,40,60,001801,001802,3\n{name},{packet},5,20,30,002001,002002,3\n'.encode()
expected=dict(source_name=file,products=[dict(name=name,category=None,units=[dict(name=packet,conv_to_base=5,price=60,barcodes=['001801']),dict(name=unit,conv_to_base=1,price=12,barcodes=['001802'])])],opening_stock=[dict(product=name,qty_base=15,unit_cost_base=8)])
summary=dict(products=1,units=2,barcodes=2,opening_stock_lines=1,opening_stock_value=120)
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  widths=[(390,m,l) for m in ('light','dark') for l in ('ar','en')]+[(320,'light','en'),(1263,'dark','en')]
  for width,theme,lang in widths:
   en=lang=='en'; label=f'{lang}-{width}-{theme}'; requests=[];writes=[]; deny=[]
   def mock(r,key,d,_url,perms,sent,tstate):
    if key!='import_opening_data':return False
    assert set(scopes)<=set(perms) and d['p_business']==pfx.BIZ and set(d)=={'p_business','p_payload','p_dry_run'},d
    row=d['p_payload'];assert re.fullmatch('[0-9a-f]{64}',row['source_hash']);assert {k:v for k,v in row.items() if k not in ('opening_date','source_hash')}==expected,row
    assert row['opening_date'] in ('2026-12-17','2026-12-18'),row
    requests.append(d)
    if not d['p_dry_run']:
     assert dict(d,p_dry_run=True) in requests[:-1] and not writes and not deny;writes.append(d)
     cat=tstate['catalog'];pid='sheet-product';cat['products'][pid]=dict(id=pid,name=name,business_id=pfx.BIZ)
     for i,u in enumerate(expected['products'][0]['units']):
      uid='sheet-unit-'+str(i);cat['product_units'][uid]=dict(id=uid,business_id=pfx.BIZ,product_id=pid,conversion_to_base=u['conv_to_base'],level_no=i+1,unit_name=u['name'],is_base=i==1,default_sale_price=u['price'])
    r.fulfill(json=dict(ok=not deny,summary=summary,errors=[dict(message=blocked)] if deny else [],warnings=[]));return True
   ctx,page,calls,err,sent,*_=pfx.setup(browser,origin,width,mode=theme,role='manager',height=844,hook=mock,extra_perms=scopes[1:]);page.set_default_timeout(5500)
   app=page.locator('#sheet-import');rootView=page.locator('.mk-catalog-workspace');filebox=page.locator('#si-file');date=page.locator('#si-date');check=page.locator('#si-check');run=page.locator('#si-run');result=page.locator('#si-server')
   def words(ar,eng): return eng if en else ar
   def shot(tag,el=None):
    if el:el.evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-70)}")
    page.evaluate('document.fonts.ready');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.screenshot(path=out/f'app-{tag}-{label}.png',animations='disabled')
   def load(name,data):filebox.set_input_files({'name':name,'mimeType':'text/csv' if name.endswith('.csv') else 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':data})
   page.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/items'}",lang)
   expect(rootView).to_have_attribute('dir',words('rtl','ltr'));expect(rootView.get_by_role('heading',name=words('الأصناف والجهات','Products and contacts'))).to_be_visible()
   expect(page.locator('#morebtn')).to_have_text(words('المزيد','More'));expect(page.locator('.mk-catalog-legacy-note')).to_be_visible() if en else expect(page.locator('.mk-catalog-legacy-note')).to_be_hidden()
   page.locator('[data-tab=import]').click();expect(app.get_by_role('heading',name=words('استيراد جدول الأصناف','Import a product spreadsheet'))).to_be_visible();expect(page.locator('#si-file-name')).to_have_text(words('ما اخترت ملف','No file selected'));expect(page.locator('.mk-si-file-action')).to_have_text(words('اختَر ملف','Choose file'));shot('sheet-start',app)
   load('Catalog source.xlsx',legacy.workbook());expect(page.locator('#si-sheet')).to_have_value('الأصناف');page.locator('#si-sheet').select_option('الزبائن');expect(page.locator('#si-sheet')).to_have_value('الزبائن');expect(page.locator('#si-preview')).to_be_visible();shot('sheet-worksheet',app)
   load(file,csv);expect(page.locator('#si-file-name')).to_have_text(file);expect(page.locator('#si-sheet')).to_have_value('CSV');expect(page.get_by_label(words('اسم الصنف *','Product name *'),exact=True)).to_have_value('0');expect(page.locator('#si-small')).to_have_value(unit);date.fill('2026-12-17');date.blur();shot('sheet-mapping',page.locator('#si-body'))
   page.locator('#si-preview').click();row=page.locator('tr[data-src="2"]');expect(row.locator('[data-k=bcPack]')).to_have_value('001801');expect(row.locator('td').nth(1)).to_have_attribute('data-label',words('السطر','Row'));expect(row.get_by_label(words('الاسم، السطر 2','Name, row 2'),exact=True)).to_have_value(name)
   expect(page.locator('#si-problems')).to_contain_text(words('اسم مكرر','Duplicate name in the file.'));expect(check).to_be_disabled();shot('sheet-invalid',page.locator('#si-out'));shot('sheet-row-edit',row);assert not requests
   page.get_by_role('button',name=words('استبعاد الصفوف ذات المشاكل','Exclude rows with issues')).click();expect(page.locator('.si-inc').last).not_to_be_checked();expect(check).to_be_enabled()
   deny.append(True);check.click();expect(result).to_contain_text(blocked);expect(result).to_contain_text(words('لم يوافق الخادم على الفحص','The server did not approve the check'));expect(run).to_have_count(0);shot('sheet-server-blocked',result);deny.clear()
   check.click();expect(run).to_be_enabled();expect(result).to_contain_text('120');shot('sheet-check',result);assert len(requests)==2 and not writes
   if width==390:
    def toggle():page.locator('#morebtn').click();page.locator('#moresheet[open] .mk-more-language').click();page.keyboard.press('Escape')
    toggle();expect(run).to_have_text(words('Run import','تنفيذ الاستيراد'));expect(row.locator('td').nth(1)).to_have_attribute('data-label',words('Row','السطر'));expect(date).to_have_value('2026-12-17');expect(filebox).to_have_value(re.compile(r'Catalog fixture\.csv$'));expect(page.locator('.si-inc').last).not_to_be_checked();expect(page.locator('#si-file-name')).to_have_text(file);assert len(requests)==2
    toggle();expect(run).to_have_text(words('تنفيذ الاستيراد','Run import'));assert len(requests)==2
   run.click();dialog=page.get_by_role('dialog');expect(dialog.locator('bdi[dir=ltr]')).to_have_text('2026-12-17');expect(dialog.get_by_role('button',name=words('إلغاء','Cancel'))).to_be_focused();shot('sheet-confirm');page.keyboard.press('Escape');expect(run).to_be_enabled();assert not writes
   date.fill('2026-12-18');expect(run).to_have_count(0);check.click();expect(run).to_be_enabled();row.locator('[data-k=qty]').fill('4');expect(run).to_have_count(0);row.locator('[data-k=qty]').fill('3');row.locator('[data-k=qty]').press('Tab');expect(run).to_have_count(0);shot('sheet-stale',page.locator('#si-out'))
   ctx.set_offline(True);check.click();expect(page.locator('#toasts .toast')).to_have_attribute('dir',words('rtl','ltr'));expect(page.locator('#toasts')).to_contain_text(words('يحتاج اتصالاً بالإنترنت','requires an internet connection'));assert len(requests)==3 and not writes;shot('sheet-offline',page.locator('#si-out'))
   ctx.set_offline(False);expect(page.locator('#toasts .toast')).to_have_count(0,timeout=8500);check.click();expect(run).to_be_enabled();run.click();page.locator('#confirm-yes').click();expect(page.locator('#si-done')).to_contain_text(words('أكد الخادم الاستيراد','Import confirmed by the server'))
   expect(page.locator('#si-out [role=status]')).to_contain_text(words('2 مؤكدة','2 confirmed'));shot('sheet-done',app)
   assert len(writes)==1 and writes[0]['p_payload']['opening_date']=='2026-12-18'
   assert [(x['payload']['row']['unit_name'],x['payload']['row']['default_purchase_price']) for x in sent]==[(packet,40),(unit,8)],sent
   assert not err,err;ctx.close()
  for perms in [['finance.manage'],['inventory.adjust']]:
   ctx,page,calls,err,sent,*_=pfx.setup(browser,origin,390,role='manager',extra_perms=perms);page.evaluate("localStorage.setItem('mikyal.home.language','en');location.hash='#/items'");expect(page.locator('[data-tab=products]')).to_be_visible();expect(page.locator('[data-tab=import]')).to_have_count(0);assert not [x for x in calls if x[0]=='import_opening_data'] and not err and not sent;ctx.close()
  print('Catalog spreadsheet passed: AR/EN, light/dark, mobile and desktop; exact worksheet/CSV, barcode, quantity, prices and units; blocked, cancel, edit invalidation, offline, mock import and permission checks.')
finally:server.shutdown()
