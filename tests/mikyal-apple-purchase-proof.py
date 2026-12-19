"""Capture fixture-only running app and matching approved Apple board at 390x844."""
import functools, importlib.util, threading, sys
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
s=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));test=importlib.util.module_from_spec(s);s.loader.exec_module(test)
ROOT=Path('/downloads/Mikyal-Apple-Review');out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(test.old.Handler,directory=str(test.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
shots={'purchases-new':'Mikyal-Phase4-Apple-preview.html','product-units':'Mikyal-Phase5-Apple-preview.html','product-suppliers':'Mikyal-Phase5-Apple-preview.html','product':'Mikyal-Phase5-Apple-preview.html'}
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce')
    for theme in ['light','dark']:
      for slug,file in shots.items():
        ref.goto((ROOT/file).as_uri()+f'?view={slug}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{slug}-{theme}.png',animations='disabled');
        if slug=='purchases-new':
          ref.locator('main section').last.scroll_into_view_if_needed();ref.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');ref.screenshot(path=out/f'board-payment-{theme}.png',animations='disabled')
        if slug=='product':
          ref.locator('button[data-sheet="period"]').click();ref.screenshot(path=out/f'board-sheet-{theme}.png',animations='disabled')
      c,p,calls,err,sent,_,_=test.setup(b,origin,390,theme,'manager');p.set_viewport_size({'width':390,'height':844});p.evaluate('document.fonts.ready')
      p.locator('#supplier-q').fill('الوادي');p.get_by_role('option',name='توريد الوادي',exact=False).click();p.locator('#doc-date').fill('2026-12-19');p.locator('#invno').fill('SUP-216');
      for code,qty,price,discount in [('000123450001','2','96.00','6.00'),('MK-102','3','30.00','0.00')]:
        p.locator('#mp-open-pick').click();p.locator('#prodsearch').fill(code);p.locator('#prodsearch').press('Enter');p.locator('.f-qty').last.fill(qty);p.locator('.f-price').last.fill(price);p.locator('.f-disc').last.fill(discount)
      p.locator('.p-cash').select_option('cash');p.locator('.p-amt').fill('80.00');expect(p.locator('#mp-total')).to_have_text('276.00 ILS');expect(p.locator('#mp-due')).to_have_text('196.00 ILS');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.evaluate('document.activeElement.blur()');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=out/f'app-purchase-{theme}.png',animations='disabled');
      p.locator('.mp-metrics').scroll_into_view_if_needed();p.evaluate("document.querySelector('.mp-metrics').scrollIntoView({block:'center'})");p.screenshot(path=out/f'app-payment-{theme}.png',animations='disabled');
      p.locator('#mp-open-pick').click();p.screenshot(path=out/f'app-picker-{theme}.png',animations='disabled');p.locator('#pick-new').click();d=p.locator('.mp-product-backdrop');expect(d).to_be_visible();d.locator('#p-name').fill('عدس بلدي');d.locator('#p-notes').fill('حبة صغيرة، عبوة 1 كغ');d.locator('.u-name').first.fill('كيس');d.locator('.u-buy').first.fill('8');d.locator('.u-price').first.fill('12');d.locator('.u-bc').first.fill('0629000000130');d.locator('#add-unit').click();d.locator('.u-name').last.fill('كرتونة');d.locator('.u-conv').fill('12');d.locator('.u-price').last.fill('132');d.locator('.u-bc').last.fill('0629000000131');d.locator('#add-supplier').click();d.locator('.ps-unit').select_option(label='كرتونة');d.locator('.ps-price').fill('96');d.locator('.ps-sku').fill('VAL-101');p.evaluate('document.activeElement.blur()');d.evaluate('e=>e.scrollTop=0');p.screenshot(path=out/f'app-product-{theme}.png',animations='disabled');
      d.evaluate("e=>{const t=[...e.querySelectorAll('h4')].find(n=>n.textContent==='الوحدات الحالية');e.scrollTop+=t.getBoundingClientRect().top-e.getBoundingClientRect().top-60}");p.screenshot(path=out/f'app-units-{theme}.png',animations='disabled');
      d.evaluate("e=>{const t=[...e.querySelectorAll('h4')].find(n=>n.textContent==='الباركودات');e.scrollTop+=t.getBoundingClientRect().top-e.getBoundingClientRect().top-60}");p.screenshot(path=out/f'app-barcodes-{theme}.png',animations='disabled');
      d.evaluate("e=>{const t=[...e.querySelectorAll('h4')].find(n=>n.textContent==='المورد المرتبط بالصنف');e.scrollTop+=t.getBoundingClientRect().top-e.getBoundingClientRect().top-60}");p.screenshot(path=out/f'app-supplier-{theme}.png',animations='disabled');d.get_by_role('button',name='إلغاء').click();p.locator('.mk-pill-nav').get_by_role('link',name='الرئيسية').click();expect(p.get_by_role('dialog',name='التغييرات غير محفوظة')).to_be_visible();p.get_by_role('button',name='أكمل التعديل').click();expect(p.locator('#mp-total')).to_have_text('276.00 ILS');assert not sent and not err,err;c.close()
finally:server.shutdown()
