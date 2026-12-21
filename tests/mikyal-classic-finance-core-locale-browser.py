"""Localized retained core finance. Writes reach only known browser fixtures."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading
spec=importlib.util.spec_from_file_location('legacy',Path(__file__).with_name('mikyal-legacy-finance-browser.py'));f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(f.t.old.Handler,directory=str(f.t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for theme in sys.argv[3:4] or ('light','dark'):
   for lang in sys.argv[2:3] or ('ar','en'):
    c,p,calls,errors,ops,state=f.setup(b,origin,theme,'owner',lang);p.set_default_timeout(8000);en=lang=='en';T=lambda ar,eng:eng if en else ar
    root=p.locator('.mk-classic-finance');expect(root).to_have_attribute('dir',T('rtl','ltr'));expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden();expect(root.locator('h1')).to_have_text(T('المال والحسابات','Money and accounts'))
    def shot(key):
     expect(p.locator('#mk-launch')).to_be_hidden()
     p.evaluate('async()=>{await document.fonts.ready;window.scrollTo(0,0)}');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'core-{key}-{lang}-{theme}.png',animations='disabled')
    def clear_toasts():
     if sys.argv[4:5]==['quick']:return
     expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500)
    def tab(code):p.locator('#fin-choose').click();expect(p.get_by_role('dialog',name=T('اختَر الحركة','Choose a transaction'))).to_have_attribute('dir',T('rtl','ltr'));p.locator(f'[data-tab={code}]').click()
    def choose(key,value):p.locator('#'+key).select_option(value)
    def fill(key,value):p.locator('#'+key).fill(value)
    def click(key):p.locator('#'+key).click()
    def blank(key):expect(p.locator('#'+key)).to_have_value('')
    click('fin-choose');shot('menu');p.get_by_role('button',name=T('إغلاق','Close'),exact=True).click();p.wait_for_function("!document.querySelector('dialog[open]')")
    for customer in (True,False):
     key='receive' if customer else 'pay';tab(key);party=p.locator('#pay-party');expect(root.get_by_role('button',name=T('اليوم','Today'),exact=True)).to_be_visible();values=party.locator('option').evaluate_all('o=>o.filter(x=>x.value).map(x=>x.value)');assert values;choose('pay-party',values[0]);choose('pay-cash','cash');fill('pay-amount','30');expect(root.get_by_text('S-041' if customer else 'P-041',exact=True)).to_be_visible();expect(root.locator('.hint').filter(has_text=T('سيُوزَّع على','Will be allocated to:'))).to_contain_text('20');clear_toasts();shot(key)
     assert root.get_by_role('link',name=T('قبض من عميل للتوزيع اليدوي','Customer receipt with manual allocation') if customer else T('دفعة بتوزيع يدوي','Supplier payment with manual allocation')).get_attribute('href')==('#/finance/customer-receipt' if customer else '#/finance/supplier-pay')
     if customer:
      click('save-payment');blank('pay-amount');assert ops[-1]['payload']['allocations']==[{'sales_invoice_id':'sale-open','amount':20}]
     else:
      state['invoices_available']=False;party.dispatch_event('change');expect(root.locator('#mk-classic-open-invoices')).to_contain_text(T('ما قدرنا نتحقق','Could not verify open invoices'));before=len(ops);click('save-payment');expect(p.locator('#save-payment + .mk-action-error')).to_contain_text(T('أوقف التوزيع التلقائي','turn off automatic allocation'));assert len(ops)==before;clear_toasts();shot('allocation-unavailable');p.locator('#pay-auto').uncheck();click('save-payment');blank('pay-amount');assert ops[-1]['payload']['allocations']==[];state['invoices_available']=True
    tab('expense');choose('exp-cat','transport');expect(p.locator('#exp-cat option:checked')).to_have_text('مواصلات');expect(root.locator('#exp-cost-hint')).to_contain_text(T('يُوزّع على تكلفة البضاعة','Allocated to stock cost'));p.locator('summary').filter(has_text=T('كيف تُحسب المواصلات؟','How are transport costs recorded?')).click();expect(root).to_contain_text(T('حصة المبيع أو الفاقد','Shares for sold or lost units'));clear_toasts();shot('expense-details');choose('exp-cat','operating');choose('exp-cash','cash');fill('exp-amount','30');fill('exp-notes','فاتورة تجريبية');click('save-expense');blank('exp-amount');assert ops[-1]['payload']['notes']=='فاتورة تجريبية'
    tab('transfer');choose('tr-from','cash');choose('tr-to','cash');fill('tr-amount','20');fill('tr-fee','2');expect(root.locator('.mk-transfer-hint')).to_contain_text(T('الرصيد المتاح','Available balance'));click('save-transfer');expect(p.locator('#save-transfer + .mk-action-error')).to_contain_text(T('اختر حسابين مختلفين','Choose two different accounts.'));choose('tr-to','bank');clear_toasts();shot('transfer');click('save-transfer');expect(p.locator('#save-transfer + .mk-action-error')).to_contain_text(T('خفّض المبلغ','Lower the amount'));expect(p.locator('#tr-amount')).to_have_value('20');click('save-transfer');blank('tr-amount')
    tab('unitemized');choose('un-cash','cash');fill('un-amount','45');fill('un-desc','دفعة تجريبية');clear_toasts();shot('unitemized');click('save-unitemized');blank('un-amount')
    tab('discount');choose('ds-sup','supplier');fill('ds-amount','15');clear_toasts();shot('discount');click('save-discount');blank('ds-amount')
    tab('expense');choose('exp-cat','transport');choose('exp-cash','cash');fill('exp-amount','41');fill('exp-notes','بيان أصلي');p.evaluate("async l=>(await import('/js/mikyal-more.js')).useLanguage(l)",'ar' if en else 'en');expect(root).to_have_attribute('dir','rtl' if en else 'ltr');expect(p.locator('#exp-cat')).to_have_value('transport');expect(p.locator('#exp-cash')).to_have_value('cash');expect(p.locator('#exp-amount')).to_have_value('41');expect(p.locator('#exp-notes')).to_have_value('بيان أصلي');expect(p.locator('#exp-notes')).to_have_attribute('placeholder','ملاحظات (اختياري)' if en else 'Notes (optional)')
    assert [x['type'] for x in ops]==['payment','payment','expense','transfer','transfer','unitemized_sale','supplier_discount'] and not errors,(ops,errors);c.close()
    c,p,calls,errors,ops,state=f.setup(b,origin,theme,'denied',lang);expect(p.get_by_role('alert')).to_contain_text(T('ما عندك صلاحية لعرض عمليات الحسابات.','You do not have access to finance transactions.'));assert not ops and not any(x[0]=='open_invoices' for x in calls);shot('denied');c.close()
  b.close();print('Classic finance core: both languages/themes, exact isolated mutations, guarded allocation, cash source, permissions and retained inputs verified.')
finally:server.shutdown()
