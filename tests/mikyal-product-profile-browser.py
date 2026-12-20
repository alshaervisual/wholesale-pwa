"""Local-only product profile, role limits and exact references, using synthetic records."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1263,'light'),(1263,'dark')]:
   c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,role='manager',profile=True);p.set_viewport_size({'width':width,'height':844 if width<900 else 909});p.evaluate('document.fonts.ready');label=f'{width}-{theme}';board=p.locator('.mk-product-profile');
   for tab,view,heading,needle in [('overview','product','أرز بسمتي','888.00 ILS'),('moves','product-moves','حركة الصنف','P-00322'),('units','product-units','الوحدات والباركود','629000000130'),('suppliers','product-suppliers','الموردون والشراء','96.00 ILS'),('refs','invoice-refs','الفواتير المرتبطة','S-01042')]:
    p.evaluate('x=>{location.hash=x;window.scrollTo(0,0)}',f'#/items/file/rice/{tab}');expect(board.get_by_role('heading',name=heading,exact=True)).to_be_visible();expect(board.locator('.mp-profile-content')).to_contain_text(needle);expect(board).not_to_contain_text('null');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');expect(p.locator('#mk-launch')).to_be_hidden();p.screenshot(path=out/f'app-{view}-{label}.png',animations='disabled',full_page=width<900);
    if tab=='overview':
     expect(board.locator('.mp-profile-content')).to_contain_text('94.00 ILS');board.get_by_role('button',name='الفترة',exact=True).click();sheet=p.get_by_role('dialog',name='الفترة',exact=True);expect(sheet).to_be_visible();p.screenshot(path=out/f'app-product-sheet-{label}.png',animations='disabled');sheet.locator('#mp-profile-from').fill('2026-12-20');sheet.get_by_role('button',name='تطبيق').click();expect(sheet.get_by_role('alert')).to_contain_text('بالترتيب');sheet.get_by_role('button',name='إلغاء').click();
    if tab=='refs':
     expect(board.get_by_role('link',name='فاتورة بيع',exact=False)).to_have_attribute('href','#/sales/detail/fe92b7c6-43e2-4871-ae37-82e1c1334253');board.get_by_role('button',name='تاريخ مراجعة فاتورة البيع',exact=False).click();history=p.get_by_role('dialog',name='تاريخ مراجعة فاتورة البيع');expect(history).to_contain_text('ما في تعديلات مسجّلة');history.get_by_role('button',name='إغلاق').click();
   assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,profile=True);p.evaluate("location.hash='#/items/file/rice/moves'");expect(p.locator('.mk-product-profile')).to_contain_text('صلاحية تقارير التكلفة');assert not [args for k,args in calls if k in ('report_stock','report_profit_by_product','report_item_movement')];assert not ops and not err,(ops,err);c.close()
  for width,theme in [(320,'light'),(320,'dark'),(390,'light'),(390,'dark'),(1263,'light'),(1263,'dark')]:
   c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,role='manager',profile=True);p.set_viewport_size({'width':width,'height':844 if width<900 else 909});p.set_default_timeout(6000);label=f'{width}-{theme}';board=p.locator('.mk-product-profile');body=board.locator('.mp-profile-content')
   p.evaluate("localStorage.setItem('mikyal.home.language','en')")
   def shot(key):
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert all(board.locator('.mp-profile-row .mp-bill-who>:is(strong,small)').evaluate_all('nodes=>nodes.map(n=>n.scrollWidth<=n.clientWidth+1)'));p.screenshot(path=out/f'app-{key}-en-{label}.png',animations='disabled')
   for tab,key,heading,needle in [('overview','product','أرز بسمتي','888.00 ILS'),('moves','product-moves','Product movements','P-00322'),('units','product-units','Units and barcodes','629000000130'),('suppliers','product-suppliers','Suppliers and purchasing','96.00 ILS'),('refs','invoice-refs','Linked invoices','S-01042')]:
    p.evaluate('x=>{location.hash=x;window.scrollTo(0,0)}',f'#/items/file/rice/{tab}');expect(board).to_have_attribute('dir','ltr');expect(board.get_by_role('heading',name=heading,exact=True)).to_be_visible();expect(body).to_contain_text(needle);
    if width<900 and tab!='refs':expect(board.locator('.mp-profile-tabs').get_by_role('link',name='Overview',exact=True)).to_be_visible()
    shot(key)
    if tab=='overview':
     expect(body).to_contain_text('94.00 ILS');board.get_by_role('button',name='Date range',exact=True).click();sheet=board.get_by_role('dialog',name='Date range',exact=True);expect(sheet.get_by_text('From',exact=False)).to_be_visible();shot('product-sheet');sheet.locator('#mp-profile-from').fill('2026-12-20');sheet.get_by_role('button',name='Apply').click();expect(sheet.get_by_role('alert')).to_contain_text('Choose a start date');sheet.get_by_role('button',name='Cancel').click()
    if tab=='moves':
     expect(body).to_contain_text('48');board.locator('#report-filters').click();sheet=board.get_by_role('dialog',name='Filter and sort');expect(sheet).to_be_visible();shot('product-move-filters');sheet.locator('#filter-moveType').select_option('sale_issue');sheet.get_by_role('button',name='Apply').click();expect(body).not_to_contain_text('P-00322');expect(body).to_contain_text('S-01042');expect(body).to_contain_text('48');
     if width<900:
      before=list(calls)
      for direction in ('rtl','ltr'):
       board.locator('.mp-dock .mk-pill-nav button').click();board.locator('.mk-shared-more[open] .mk-more-language').click();expect(board).to_have_attribute('dir',direction);p.keyboard.press('Escape');expect(body).not_to_contain_text('P-00322');expect(body).to_contain_text('S-01042')
      assert not [x for x in calls[len(before):] if x[0] in ('sync_pull','report_item_movement')]
     board.locator('#report-export').click();dlg=p.get_by_role('dialog',name='Report preview');expect(dlg.locator('canvas')).to_be_visible();shot('product-move-preview')
     dlg.locator('#report-export-options').click()
     with p.expect_download() as download:p.locator('#report-export-menu #report-csv').click()
     p.keyboard.press('Escape')
     csv=download.value.path().read_text(encoding='utf-8-sig');assert 'Product movements: أرز بسمتي' in csv and 'Sale,-24,S-01042' in csv and 'P-00322' not in csv and 'Full closing balance,48' in csv;dlg.locator('header button').click()
    if tab=='suppliers':expect(body).to_contain_text('توريدات الوادي')
    if tab=='refs':
     expect(board.get_by_role('link',name='Sales invoice',exact=False)).to_have_attribute('href','#/sales/detail/fe92b7c6-43e2-4871-ae37-82e1c1334253');board.get_by_role('button',name='Sales invoice revision history',exact=False).click();history=board.get_by_role('dialog',name='Sales invoice revision history');expect(history).to_contain_text('No revisions were recorded');shot('invoice-refs-history');history.get_by_role('button',name='Close').click();c.set_offline(True);expect(body).to_contain_text('A verified product profile needs an internet connection');shot('product-offline');
   assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,profile=True);p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/items/file/rice/moves'}");expect(p.locator('.mk-product-profile')).to_contain_text('Your account needs cost report access');assert not [args for k,args in calls if k in ('report_stock','report_profit_by_product','report_item_movement')];assert not ops and not err,(ops,err);c.close()
  for theme in ('light','dark'):
   c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,role='manager',profile=True,height=844);p.set_default_timeout(6000);label=f'390-{theme}';board=p.locator('.mk-product-profile');body=board.locator('.mp-profile-content')
   for tab,key,needle in [('overview','product','888.00 ILS'),('moves','product-moves','P-00322'),('units','product-units','629000000130'),('suppliers','product-suppliers','96.00 ILS'),('refs','invoice-refs','S-01042')]:
    p.evaluate('x=>{location.hash=x;window.scrollTo(0,0)}',f'#/items/file/rice/{tab}');expect(body).to_contain_text(needle);expect(p.locator('#mk-launch')).to_be_hidden();p.screenshot(path=out/f'app-{key}-ar-{label}.png',animations='disabled')
    if tab=='overview':
     board.get_by_role('button',name='الفترة',exact=True).click();sheet=board.get_by_role('dialog',name='الفترة',exact=True);expect(sheet).to_be_visible();p.screenshot(path=out/f'app-product-sheet-ar-{label}.png',animations='disabled');sheet.locator('header button').click()
    if tab=='moves':
     board.locator('#report-filters').click();sheet=board.get_by_role('dialog',name='تصفية وفرز');expect(sheet).to_be_visible();p.screenshot(path=out/f'app-product-move-filters-ar-{label}.png',animations='disabled');sheet.locator('#filter-moveType').select_option('sale_issue');sheet.get_by_role('button',name='تطبيق').click();expect(body).not_to_contain_text('P-00322');expect(body).to_contain_text('S-01042');board.locator('#report-export').click();dlg=p.get_by_role('dialog',name='معاينة التقرير');expect(dlg.locator('canvas')).to_be_visible();p.screenshot(path=out/f'app-product-move-preview-ar-{label}.png',animations='disabled');dlg.locator('header button').click();
    if tab=='refs':
     board.get_by_role('button',name='تاريخ مراجعة فاتورة البيع',exact=False).click();history=board.get_by_role('dialog',name='تاريخ مراجعة فاتورة البيع');expect(history).to_contain_text('ما في تعديلات مسجّلة');p.screenshot(path=out/f'app-invoice-refs-history-ar-{label}.png',animations='disabled');history.locator('header button').click();c.set_offline(True);expect(body).to_contain_text('الملف المؤكد يحتاج إنترنت');p.screenshot(path=out/f'app-product-offline-ar-{label}.png',animations='disabled');
   assert not ops and not err,(ops,err);c.close()
  file=root/'Mikyal-Phase5-Apple-preview.html'
  if file.is_file():
   ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce')
   for theme in ('light','dark'):
    for view in ('product','product-moves','product-units','product-suppliers','invoice-refs'):
     ref.goto(file.as_uri()+f'?view={view}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{view}-{theme}.png',animations='disabled',full_page=True);
     if view=='product':ref.locator('[data-sheet="period"]').first.evaluate('el=>el.click()');ref.screenshot(path=out/f'board-product-sheet-{theme}.png',animations='disabled');
  print('Product profile passed: overview/units/movement/suppliers/references, both themes and wide layout, role gating, exact links and no writes.')
finally:server.shutdown()
