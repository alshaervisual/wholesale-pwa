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
    p.evaluate('x=>{location.hash=x;window.scrollTo(0,0)}',f'#/items/file/rice/{tab}');expect(board.get_by_role('heading',name=heading,exact=True)).to_be_visible();expect(board.locator('.mp-profile-content')).to_contain_text(needle);expect(board).not_to_contain_text('null');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'app-{view}-{label}.png',animations='disabled',full_page=width<900);
    if tab=='overview':
     expect(board.locator('.mp-profile-content')).to_contain_text('94.00 ILS');board.get_by_role('button',name='الفترة',exact=True).click();sheet=p.get_by_role('dialog',name='الفترة',exact=True);expect(sheet).to_be_visible();p.screenshot(path=out/f'app-product-sheet-{label}.png',animations='disabled');sheet.locator('#mp-profile-from').fill('2026-12-20');sheet.get_by_role('button',name='تطبيق').click();expect(sheet.get_by_role('alert')).to_contain_text('بالترتيب');sheet.get_by_role('button',name='إلغاء').click();
    if tab=='refs':
     expect(board.get_by_role('link',name='فاتورة بيع',exact=False)).to_have_attribute('href','#/sales/detail/fe92b7c6-43e2-4871-ae37-82e1c1334253');board.get_by_role('button',name='تاريخ مراجعة فاتورة البيع',exact=False).click();history=p.get_by_role('dialog',name='تاريخ مراجعة فاتورة البيع');expect(history).to_contain_text('ما في تعديلات مسجّلة');history.get_by_role('button',name='إغلاق').click();
   assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,known,state=t.setup(b,origin,profile=True);p.evaluate("location.hash='#/items/file/rice/moves'");expect(p.locator('.mk-product-profile')).to_contain_text('صلاحية تقارير التكلفة');assert not [args for k,args in calls if k in ('report_stock','report_profit_by_product','report_item_movement')];assert not ops and not err,(ops,err);c.close()
  ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Phase5-Apple-preview.html'
  for theme in ('light','dark'):
   for view in ('product','product-moves','product-units','product-suppliers','invoice-refs'):
    ref.goto(file.as_uri()+f'?view={view}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{view}-{theme}.png',animations='disabled',full_page=True);
    if view=='product':ref.locator('[data-sheet="period"]').first.evaluate('el=>el.click()');ref.screenshot(path=out/f'board-product-sheet-{theme}.png',animations='disabled');
  print('Product profile passed: overview/units/movement/suppliers/references, both themes and wide layout, role gating, exact links and no writes.')
finally:server.shutdown()
