"""Isolated browser fixtures for approved supplier allocation and purchase-field additions."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
P='953ffcbe-99a2-4d14-ab1c-311bb8844042';Q='c3206d3e-0a18-45fe-a517-a29dd8e85108'
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
    for theme in ('light','dark'):
      c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,role='manager',register=True,supplier_pay=True);p.set_viewport_size({'width':390,'height':844});p.evaluate('document.fonts.ready');
      p.get_by_role('button',name='عرض/طباعة P-00322',exact=False).click();viewer=p.locator('#invoice');expect(viewer.locator('.mp-supplier-reference')).to_have_text('مرجع الموردSUP-216');p.screenshot(path=out/f'app-reference-{theme}.png',animations='disabled');
      viewer.get_by_role('link',name='دفعة بتوزيع يدوي').click();expect(p.get_by_role('heading',name='دفعة لمورد',exact=True)).to_be_visible();expect(p.locator('#mp-sp-party')).to_have_value('supplier');expect(p.locator('#mp-sp-cash')).to_have_value('');
      p.locator('#mp-sp-cash').select_option('cash');p.locator('#mp-sp-amount').fill('120');first=p.locator('#mp-sp-allocation-'+P);expect(first).to_be_visible();first.fill('100');expect(p.locator('#mp-sp-on')).to_have_text('100.00 ILS');expect(p.locator('#mp-sp-unallocated')).to_have_text('20.00 ILS');p.evaluate('document.activeElement.blur();window.scrollTo(0,0)');p.screenshot(path=out/f'app-supplier-{theme}.png',animations='disabled');
      p.locator('.mk-supplier-pay summary').click();p.locator(f'[data-choice="{Q}"] input').check();p.locator('#mp-sp-allocation-'+Q).fill('21');p.locator('#mp-sp-review').click();expect(p.locator('#mp-sp-warning')).to_contain_text('أكبر من مبلغ الدفعة');p.locator('#mp-sp-allocation-'+Q).fill('10');expect(p.locator('#mp-sp-unallocated')).to_have_text('10.00 ILS');p.locator('#mp-sp-allocation-'+Q).fill('0');
      p.locator('#mp-sp-review').click();d=p.get_by_role('dialog',name='راجع دفعة المورّد');expect(d).to_contain_text('P-00322');expect(d).to_contain_text('20.00 ILS');assert not ops;p.screenshot(path=out/f'app-supplier-review-{theme}.png',animations='disabled');d.locator('#mp-sp-confirm').click();expect(p.locator('.mk-supplier-pay .mp-status')).to_contain_text('PAY-0105');
      assert len(ops)==1 and len(known)==1 and not err,(ops,err);payload=ops[0]['payload'];assert {k:v for k,v in payload.items() if k!='id'}=={'party_id':'supplier','cash_account_id':'cash','date':'2026-12-19','direction':'out','ledger':'supplier','amount':120,'allocations':[{'purchase_invoice_id':P,'amount':100}]},payload;c.close()
      c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,role='manager');p.set_viewport_size({'width':390,'height':844});t.fill(p)
      p.locator('#mp-method-0').fill('نقدي');p.locator('#mp-method-1').fill('حوالة بنكية');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=6000);p.evaluate("document.activeElement.blur();document.querySelector('.mp-payment-methods').scrollIntoView({block:'center'})");p.screenshot(path=out/f'app-method-{theme}.png',animations='disabled');
      p.locator('#save-purchase').click();d=p.get_by_role('dialog',name='راجع فاتورة الشراء');expect(d).to_contain_text('طريقة الدفع: نقدي');expect(d).to_contain_text('طريقة الدفع: حوالة بنكية');assert not [o for o in ops if o['type']=='purchase'],(ops,err);p.screenshot(path=out/f'app-method-review-{theme}.png',animations='disabled');d.locator('#mp-confirm').click();expect(p.locator('#mp-result')).to_have_attribute('data-state','posted');purchases=[o for o in ops if o['type']=='purchase'];assert len(purchases)==1 and not err,(ops,err);payload=purchases[0]['payload'];assert 'notes' not in payload and all('expiry_date' not in i and 'notes' not in i for i in payload['items']);assert payload['payments']==[{'cash_account_id':'cash','amount':30,'method':'نقدي'},{'cash_account_id':'bank','amount':50,'method':'حوالة بنكية'}],payload;c.close()
    if root.exists():
      ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce')
      file=root/'Mikyal-Phase4-Apple-preview.html'
      for theme in ('light','dark'):
        for board in ('supplier-pay','purchases-detail','purchases-new'):
          ref.goto(file.as_uri()+f'?view={board}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');
          if board=='purchases-detail':ref.evaluate("[...document.querySelectorAll('dt')].find(h=>h.textContent==='مرجع المورد').scrollIntoView({block:'center'})")
          if board=='purchases-new':ref.evaluate("[...document.querySelectorAll('h2')].find(h=>h.textContent==='الدفعة الآن').scrollIntoView({block:'center'})")
          ref.screenshot(path=out/f'board-{board}-{theme}.png',animations='disabled');
    print('Supplier payment and field fixtures passed: manual allocation, exact scope, positive balance rules, required cash choice, split methods and reference, no unapproved fields, both themes.')
finally:server.shutdown()
