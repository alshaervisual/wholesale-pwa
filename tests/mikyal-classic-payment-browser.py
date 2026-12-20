"""Synthetic money only: assert Classic payment and receipt language, scope and exact payload."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ; sale='11111111-0000-4000-8000-000000000011'; purchase='11111111-0000-4000-8000-000000000012'; next_version='11111111-0000-4000-8000-000000000013';day='2026-12-18'

def run(b,theme,lang,width):
    T=lambda ar,en:en if lang=='en' else ar
    S=dict(revoked=False,old=False,changed=False,outcome='processed',approved=[],requests=[],fresh_reads=0)
    rows={kind:dict(kind=kind,id=id,doc_no=no,date=day,party=party,party_id=key,total=total,outstanding=total,subtotal=total,discount=0,items=[dict(name='أرز',unit='كيس',qty=1,price=total,total=total,discount=0)])
        for kind,id,no,party,key,total in [('sale',sale,'S-811','متجر الساحة','customer',66),('purchase',purchase,'P-822','توريدات الوادي','supplier',40)]}
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',[v for v in perms if not(S['revoked'] and v=='finance.manage')]);r.fulfill(json=reply);return True
        if k=='list_documents':
            row=rows[d['p_kind']];assert d['p_business']==B
            r.fulfill(json=[row] if d['p_from']<=day<=d['p_to'] else []);return True
        if k=='get_invoice':
            row=rows[d['p_kind']];assert d['p_id']==row['id'] and d['p_business']==B
            S['fresh_reads']+=1;r.fulfill(json=dict(row,outstanding=row['outstanding']-(1 if S['changed'] else 0)));return True
        if k=='list_invoice_revisions':
            assert d['p_business']==B;r.fulfill(json=[]);return True
        if k in ['sales_invoices','purchase_invoices']:
            q=parse_qs(u.query);row=rows['sale' if k=='sales_invoices' else 'purchase']
            assert q['business_id']==['eq.'+B] and q['id'] in (['eq.'+row['id']],['in.('+row['id']+')']),q
            r.fulfill(json=[dict(id=row['id'],business_id=B,doc_no=row['doc_no'],status='posted',currency_code='ILS',superseded_by=next_version if S['old'] else None)]);return True
        if k=='sync_apply':
            assert d['p_business']==B and d['p_device']=='purchase-pilot-device' and not S['revoked'] and not S['old'] and not S['changed'],(S,d)
            result=[]
            for op in d['p_ops']:
                x=op['payload'];assert op['type']=='payment' and x['id']
                direction=x['direction'];kind='sale' if direction=='in' else 'purchase';row=rows[kind];key='sales_invoice_id' if kind=='sale' else 'purchase_invoice_id'
                assert {k:v for k,v in x.items() if k!='id'}==dict(date=day,party_id=row['party_id'],cash_account_id='bank',amount=15.5,direction='in' if kind=='sale' else 'out',ledger='customer' if kind=='sale' else 'supplier',allocations=[{key:row['id'],'amount':15.5}]),x
                S['requests'].append(op['op_id']);state=S['outcome'];
                if state=='pending':r.abort();return True
                if state=='rejected':result.append(dict(op_id=op['op_id'],status='rejected',reason='SYNTHETIC_PAYMENT_REJECTED'));continue
                row['outstanding']-=15.5;S['approved'].append(kind)
                result.append(dict(op_id=op['op_id'],status='processed',result=dict(id='55555555-0000-4000-8000-000000000001',doc_no='PAY-811')))
            r.fulfill(json=result);return True
        return False
    c,p,calls,errors,ops,*_=t.setup(b,origin,width,mode=theme,role='buyer',height=856,extra_perms=['sales.create','finance.manage'],hook=hook);p.set_default_timeout(7500)
    p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");expect(p.locator('#mk-launch')).to_be_hidden()
    p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang)
    def open_doc(kind):
        p.evaluate("k=>location.hash='#/invoices/classic/'+k",kind);p.locator('[data-open="'+rows[kind]['id']+'"]').click();inv=p.locator('#invoice');expect(inv).to_be_visible();return inv
    def close(inv):inv.get_by_role('button',name=T('إغلاق','Close'),exact=True).click();expect(inv).to_be_hidden()
    def shot(n,selector):
        loc=p.locator(selector);loc.scroll_into_view_if_needed();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=out/f'pay-{n}-{lang}-{theme}.png',animations='disabled')
    def fill(inv,amount='١٥٫٥'):
        inv.locator('#inv-pay-amount').fill(amount);inv.locator('#inv-pay-cash').select_option('bank');inv.locator('#inv-pay-date').fill(day)
    def review(inv):
        inv.locator('#inv-pay-save').click();box=p.get_by_role('dialog',name=T('مراجعة الدفعة','Review payment'));expect(box).to_be_visible();expect(box).to_have_attribute('dir',T('rtl','ltr'));expect(box).to_contain_text('15.5');expect(box).to_contain_text(day);expect(box).to_contain_text('البنك');return box
    def confirm():p.locator('#confirm-yes').click()
    inv=open_doc('sale');payment=inv.locator('.mk-classic-pay');notice=payment.locator('#inv-pay-status');expect(payment).to_be_visible();expect(payment.get_by_role('button',name=T('اليوم','Today'))).to_be_visible();expect(payment.get_by_label(T('التاريخ','Date'))).to_be_visible()
    shot('receipt','#inv-pay-save');fill(inv,'500');inv.locator('#inv-pay-save').click();expect(notice).to_contain_text(T('أكبر من المتبقي','greater than the remaining balance'));assert not S['requests'];shot('invalid','#inv-pay-status')
    fill(inv);box=review(inv);expect(box).to_contain_text('S-811');expect(box).to_contain_text('متجر الساحة');shot('review-receipt','.mk-ops-sheet[open]');box.get_by_role('button',name=T('إلغاء','Cancel'),exact=True).click();assert not S['requests'];expect(inv.locator('#inv-pay-amount')).to_have_value('15.5')
    review(inv);S['old']=True;confirm();expect(notice).to_contain_text(T('ما حفظنا الدفعة','No payment was submitted'));assert not S['requests'];S['old']=False
    review(inv);S['changed']=True;confirm();expect(notice).to_contain_text(T('ما حفظنا الدفعة','No payment was submitted'));assert not S['requests'];S['changed']=False
    review(inv);S['revoked']=True;p.evaluate("import('/js/sync.js').then(m=>m.pull())");confirm();expect(notice).to_contain_text(T('ما حفظنا الدفعة','No payment was submitted'));assert not S['requests']
    close(inv);inv=open_doc('sale');expect(inv.locator('.mk-classic-pay')).to_have_count(0);close(inv);S['revoked']=False;p.evaluate("import('/js/sync.js').then(m=>m.pull())")
    inv=open_doc('sale');fill(inv);review(inv);S['outcome']='rejected';confirm();notice=inv.locator('#inv-pay-status');expect(notice).to_contain_text(T('الخادم رفض الدفعة','The server rejected the payment'));expect(notice).to_contain_text('SYNTHETIC_PAYMENT_REJECTED');expect(inv.locator('#inv-pay-amount')).to_have_value('15.5');shot('rejected','#inv-pay-status')
    S['outcome']='processed';review(inv);confirm();expect(inv).to_be_hidden();expect(p.locator('#toasts')).to_contain_text(T('تم تسجيل الدفعة','Payment recorded'));assert S['approved']==['sale']
    inv=open_doc('purchase');fill(inv);box=review(inv);expect(box).to_contain_text('P-822');expect(box).to_contain_text('توريدات الوادي');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=6500);shot('review-payment','.mk-ops-sheet[open]');confirm();expect(inv).to_be_hidden();assert S['approved']==['sale','purchase']
    inv=open_doc('purchase');fill(inv);review(inv);S['outcome']='pending';confirm();notice=inv.locator('#inv-pay-status');expect(notice).to_contain_text(T('لسه ما تسجّلت','has not been recorded'));expect(inv.locator('#inv-pay-save')).to_be_disabled();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=6500);shot('pending','#inv-pay-status');close(inv)
    inv=open_doc('purchase');fill(inv);review(inv);confirm();expect(inv.locator('#inv-pay-status')).to_contain_text(T('لسه ما تسجّلت','has not been recorded'));assert len(set(S['requests']))==4,S;assert not errors and S['fresh_reads']>=10,(errors,S);c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme in (sys.argv[2:3] or ['light','dark']):
            for lang in (sys.argv[3:4] or ['ar','en']):run(b,theme,lang,320 if (theme,lang)==('light','ar') else 390)
        b.close()
finally:server.shutdown()
print('Classic: exact scoped supplier payment and customer receipt, amount/date/account, no writes before confirmation, stale/denied, canceled, pending dedupe and rejected details.')
