"""Bilingual standalone money forms with exact, synthetic, local-only movements."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading

sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
customer='750bab42-0986-40b6-b720-921127f33715';sale='fe92b7c6-43e2-4871-ae37-82e1c1334253';supplier='c4959ea7-cc03-4919-9484-99028f08ac3b';purchase='953ffcbe-99a2-4d14-ab1c-311bb8844042'

def visit(p,url,lang):
    p.evaluate('([lang,url])=>{localStorage.setItem("mikyal.home.language",lang);location.hash=url}',[lang,url]);expect(p.locator('#mk-launch')).to_be_hidden()

def screenshot(p,prefix,lang,theme):
    p.evaluate('document.fonts.ready');p.screenshot(path=out/f'{prefix}-{lang}-{theme}.png',animations='disabled')

def assert_uncovered(result):
    assert result.evaluate('el=>{const b=el.getBoundingClientRect();return b.top>=0 && b.bottom<=innerHeight && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}')

def review(p,customer_form,en):
    p.locator('#mp-sp-review').click();d=p.get_by_role('dialog',name=('Review receipt' if customer_form else 'Review supplier payment') if en else ('مراجعة القبض' if customer_form else 'راجع دفعة المورّد'));expect(d).to_be_visible();expect(d).to_have_attribute('dir','ltr' if en else 'rtl');return d

def setup(b,theme,width=390,role='manager'):
    c,p,calls,errors,sent,known,state=t.setup(b,origin,width,theme,role=role,register=True,accounts=True,supplier_pay=role!='denied');p.set_default_timeout(7000);return c,p,calls,errors,sent,known,state

try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme in sys.argv[3:4] or ('light','dark'):
   for lang in sys.argv[2:3] or ('ar','en'):
    en=lang=='en';direction='ltr' if en else 'rtl'
    for ledger,acct,doc,number,path,party_name,ref,back in [
      ('customer',customer,sale,'S-01042',f'#/finance/receive/{customer}/statement/2026-12-01/2026-12-19','متجر الساحة','REC-0013',f'#/reports/statement/{customer}/customers/2026-12-01/2026-12-19'),
      ('supplier',supplier,purchase,'P-00322',f'#/finance/supplier-pay/{supplier}/{purchase}/statement/2026-12-01/2026-12-19','توريدات الوادي','PAY-0105',f'#/reports/statement/{supplier}/suppliers/2026-12-01/2026-12-19')]:
     rc=ledger=='customer';c,p,calls,errors,ops,known,state=setup(b,theme);visit(p,path,lang)
     shell=p.locator('.mk-supplier-pay');expect(shell).to_have_attribute('dir',direction);expect(shell).to_have_attribute('lang',lang);expect(shell.locator('h1')).to_have_text(('Customer receipt' if rc else 'Supplier payment') if en else ('قبض من عميل' if rc else 'دفعة لمورد'));expect(shell.locator('.mp-sp-back')).to_have_attribute('href',back)
     party=shell.locator('#mp-sp-party');expect(party).to_have_value(acct);assert party.locator('option:checked').inner_text()==party_name
     cash=shell.locator('#mp-sp-cash');cash.select_option('cash');assert cash.locator('option:checked').inner_text()=='الصندوق الرئيسي'
     amount=shell.locator('#mp-sp-amount');amount.fill('100');allocation=shell.locator('#mp-sp-allocation-'+doc);allocation.fill('50');expect(shell.locator('#mp-sp-on')).to_contain_text('50.00 ILS');expect(shell.locator('#mp-sp-unallocated')).to_contain_text('50.00 ILS')
     p.evaluate('document.activeElement.blur();window.scrollTo(0,0)');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');screenshot(p,ledger+'-form',lang,theme)
     d=review(p,rc,en);expect(d).to_contain_text(number);expect(d).to_contain_text(party_name);expect(d).to_contain_text('الصندوق الرئيسي');expect(d).to_contain_text('50.00 ILS');assert not ops;screenshot(p,ledger+'-review',lang,theme)
     if rc:
      state['receipt_open']=40;d.locator('#mp-sp-confirm').click();expect(d.get_by_role('alert')).to_contain_text('The balance or allocation changed' if en else 'تغيّر المتبقي');assert not ops;screenshot(p,'customer-stale',lang,theme);d.get_by_role('button',name='Close' if en else 'إغلاق').click();expect(d).to_have_count(0);allocation.fill('30');d=review(p,rc,en)
     else:state['reject_payment']=True
     d.locator('#mp-sp-confirm').click();result=shell.locator('.mp-status')
     if not rc:
      expect(result).to_have_attribute('data-state','rejected');expect(result).to_contain_text('An allocation exceeds the current invoice balance' if en else 'ما قدرنا نسجّل الدفعة');result.scroll_into_view_if_needed();assert_uncovered(result);screenshot(p,'supplier-rejected',lang,theme);expect(result.get_by_role('link')).to_have_attribute('href','#/sync');state['reject_payment']=False
      # A changed draft gets a new identity, and the rejected operation is never counted as posted.
      allocation.fill('40');d=review(p,rc,en);d.locator('#mp-sp-confirm').click()
     expect(result).to_have_attribute('data-state','posted');expect(result).to_contain_text(ref);result.scroll_into_view_if_needed();assert_uncovered(result);screenshot(p,ledger+'-posted',lang,theme)
     assert len(known)==1 and len(ops)==(1 if rc else 2) and not errors,(known,ops,errors)
     payload=ops[-1]['payload'];assert payload['party_id']==acct and payload['cash_account_id']=='cash' and payload['ledger']==ledger and payload['direction']==('in' if rc else 'out') and payload['amount']==100,(payload,acct)
     assert payload['allocations']==[{('sales' if rc else 'purchase')+'_invoice_id':doc,'amount':30 if rc else 40}],payload
     assert all(args['p_business']==t.BIZ and args['p_party']==acct and args['p_ledger']==ledger for name,args in calls if name=='open_invoices');c.close()
    c,p,calls,errors,ops,known,state=setup(b,theme);state['receipt_open_error']=True;visit(p,f'#/finance/receive/{customer}/statement/2026-12-01/2026-12-19',lang)
    shell=p.locator('.mk-customer-receipt');expect(shell.locator('.mp-sp-allocations')).to_contain_text("Couldn't load invoices" if en else 'ما قدرنا نحمّل');screenshot(p,'customer-unavailable',lang,theme)
    shell.locator('#mp-sp-cash').select_option('cash');shell.locator('#mp-sp-amount').fill('100');p.locator('#mp-sp-review').click();expect(shell.locator('#mp-sp-warning')).to_contain_text('explicitly choose no allocation' if en else 'بلا توزيع على الفواتير');assert not ops
    shell.locator('.mp-receipt-options summary').click();expect(shell.locator('.mp-receipt-options a')).to_have_attribute('href','#/finance');shell.locator('#mp-receipt-mode').select_option('none');c.set_offline(True);d=review(p,True,en);d.locator('#mp-sp-confirm').click()
    result=shell.locator('.mp-status');expect(result).to_have_attribute('data-state','queued');expect(result).to_contain_text('waiting to sync' if en else 'بانتظار المزامنة');result.scroll_into_view_if_needed();assert_uncovered(result);screenshot(p,'customer-queued',lang,theme);assert not ops;c.close()
    c,p,calls,errors,ops,known,state=setup(b,theme,role='denied');visit(p,'#/finance/customer-receipt',lang);expect(p.get_by_role('alert')).to_contain_text('Could not verify permission' if en else 'صلاحية القبض');assert not [x for x in calls if x[0]=='open_invoices'] and not ops;screenshot(p,'customer-denied',lang,theme);visit(p,'#/finance/supplier-pay',lang);expect(p.get_by_role('alert')).to_contain_text('require purchases and finance access' if en else 'صلاحية المشتريات والحسابات');assert not [x for x in calls if x[0]=='open_invoices'] and not ops;screenshot(p,'supplier-denied',lang,theme);c.close()
  c,p,calls,errors,ops,known,state=setup(b,'light',320);visit(p,f'#/finance/receive/{customer}/statement/2026-12-01/2026-12-19','ar');shell=p.locator('.mk-customer-receipt');cash=shell.locator('#mp-sp-cash');cash.select_option('cash');amt=shell.locator('#mp-sp-amount');amt.fill('100');allocation=shell.locator('#mp-sp-allocation-'+sale);allocation.fill('50');shell.get_by_role('button',name='المزيد').click();p.get_by_role('button',name='عرض القائمة بالإنجليزية').click();p.get_by_role('button',name='Close',exact=True).click();expect(shell).to_have_attribute('dir','ltr');expect(amt).to_have_value('100.00');expect(allocation).to_have_value('50.00');expect(cash).to_have_value('cash');expect(shell.locator('#mp-sp-party')).to_have_value(customer);assert not ops and not errors and p.evaluate('document.documentElement.scrollWidth<=innerWidth');screenshot(p,'customer-narrow','en','light');c.close();b.close()
 print('Standalone receipts and supplier payments: AR/EN, Light/Dark, full exact fixture payloads, retain draft on language change, review/stale/reject/queue/post and permissions verified only on synthetic data.')
finally:server.shutdown()
