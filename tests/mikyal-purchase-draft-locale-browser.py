"""Arabic/English purchase draft switching with synthetic data only."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme in [(320,'light'),(390,'light'),(390,'dark')]:
   c,p,calls,err,sent,known,check=t.setup(b,origin,width,theme,height=844);t.fill(p);more=p.locator('.mp-dock .mk-pill-nav button');switch=lambda:(more.click(),p.locator('.mk-shared-more[open] .mk-more-language').click())
   method=p.locator('.mp-method').first;method.fill('Bank transfer ref. A');qb=p.locator('#supplier-q');supplier=qb.input_value();qty=[v for v in p.locator('.f-qty').evaluate_all('(v)=>v.map(i=>i.value)')];switch()
   assert not err,err
   cap=lambda label:p.screenshot(path=out/f'{label}-en-{width}-{theme}.png',animations='disabled')
   expect(p.get_by_role('heading',name='New purchase invoice')).to_be_visible();expect(p.locator('.mk-purchase')).to_have_attribute('dir','ltr');expect(qb).to_have_value(supplier);expect(p.locator('#invno')).to_have_value('SUP-214');expect(method).to_have_value('Bank transfer ref. A');expect(p.locator('#mp-paid')).to_have_text('80.00 ILS');expect(p.locator('#mp-due')).to_have_text('196.00 ILS');assert p.locator('.f-qty').evaluate_all('(v)=>v.map(i=>i.value)')==qty;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');
   expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.evaluate('window.scrollTo(0,0)');cap('draft');p.locator('#mp-open-pick').click();picker=p.get_by_role('dialog',name='Add product');expect(picker.locator('#prodsearch')).to_have_attribute('placeholder','Name or barcode');button=picker.get_by_role('button',name='Scan barcode with camera');expect(button).to_be_visible();assert button.bounding_box()['width']>=picker.locator('#prodsearch').bounding_box()['width']-3;cap('picker');p.evaluate("Object.defineProperty(window,'BarcodeDetector',{configurable:true,value:class{static getSupportedFormats(){return Promise.resolve([])}}})");button.click();expect(p.get_by_role('alert')).to_contain_text('This browser cannot scan with its camera');p.locator('#toasts .toast').evaluate('(el)=>el.remove()');picker.get_by_role('button',name='Cancel',exact=True).click();
   p.locator('#save-purchase').click();dlg=p.get_by_role('dialog',name='Review purchase invoice');expect(dlg).to_contain_text('SUP-214');expect(dlg).to_contain_text('196.00 ILS');expect(dlg).to_contain_text('Bank transfer ref. A');expect(dlg).to_contain_text('كرتونة');cap('review');dlg.get_by_role('button',name='Back to editing').click();
   switch();expect(p.get_by_role('heading',name='فاتورة شراء جديدة')).to_be_visible();expect(p.locator('#mp-paid')).to_have_text('80.00 ILS');expect(method).to_have_value('Bank transfer ref. A');switch();
   p.locator('.mp-pay-options summary').scroll_into_view_if_needed();cap('payments');p.locator('#add-pay').click();p.locator('#save-purchase').click();expect(p.locator('#mp-validation')).to_contain_text('enter a positive amount');assert not sent and not err,(sent,err);c.close()
  c,p,calls,err,sent,known,check=t.setup(b,origin,390,'light',height=844);t.fill(p);p.locator('.mp-dock .mk-pill-nav button').click();p.locator('.mk-shared-more[open] .mk-more-language').click();p.wait_for_function('navigator.serviceWorker.controller!==null');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);c.set_offline(True)
  p.locator('#save-purchase').click();p.locator('#mp-confirm').click();result=p.locator('#mp-result');expect(result).to_have_attribute('data-state','queued');expect(result).to_contain_text('waiting to sync');assert not sent;result.scroll_into_view_if_needed();p.screenshot(path=out/'queued-en-390-light.png',animations='disabled')
  c.set_offline(False);expect(result).to_have_attribute('data-state','posted',timeout=15000);expect(result).to_contain_text('Purchase invoice posted');expect(result).to_contain_text('P-0091');assert len(known)==1 and len({x['op_id'] for x in sent})==1 and sent[0]['payload']['invoice_no']=='SUP-214';assert 'No products added yet.' in p.locator('.mp-board-lines').evaluate("el=>getComputedStyle(el,'::after').content");p.screenshot(path=out/'posted-en-390-light.png',animations='disabled');assert not err,err;c.close()
  b.close()
 print('Purchase draft: both languages, themes, narrow mobile, same supplier/ref/lines/payments across switches; review and validation checked; synthetic offline posting, no production writes.')
finally:server.shutdown()
