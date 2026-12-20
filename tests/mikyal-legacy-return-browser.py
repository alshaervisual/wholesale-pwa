"""Return/reverse legacy client contract, scoped to loopback stubs and synthetic documents."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ; sale='11111111-0000-4000-8000-000000000001';purchase='11111111-0000-4000-8000-000000000002';replacement='11111111-0000-4000-8000-000000000003'; line1='22222222-0000-4000-8000-000000000001';line2='22222222-0000-4000-8000-000000000002';pline='22222222-0000-4000-8000-000000000003';day='2026-12-19'

def run(browser,theme,role,lang):
    en=lang=='en'
    L=lambda ar,en_text:en_text if en else ar
    state=dict(old=False,sold=[0,0],purchased=0,revoked=False,outage=False,actions=[],reads=0)
    adds=['documents.reverse']+(['sales.create'] if role in ['seller','outage'] else []);
    sales=dict(id=sale,kind='sale',doc_no='S-404',date=day,party='متجر تجريبي',party_id='customer',total=66,outstanding=66,subtotal=66,discount=0,items=[dict(name='أرز',unit='كيس',qty=3,price=15,total=45,discount=0,line_id=line1),dict(name='عدس',unit='عبوة',qty=2,price=10.5,total=21,discount=0,line_id=line2)])
    buy=dict(id=purchase,kind='purchase',doc_no='P-404',date=day,party='مورّد تجريبي',party_id='supplier',supplier_invoice_no='SYN-P-1',total=40,outstanding=40,subtotal=40,discount=0,items=[dict(name='أرز',unit='كيس',qty=2,price=20,total=40,discount=0,line_id=pline)])
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',[x for x in perms if not(state['revoked'] and x=='sales.create')]);r.fulfill(json=reply);return True
        if k=='list_documents':
            assert d['p_business']==B and d['p_kind'] in ['sale','purchase'];row=sales if d['p_kind']=='sale' else buy;r.fulfill(json=[row] if d['p_from']<=day<=d['p_to'] else []);return True
        if k=='get_invoice':
            assert d['p_business']==B;row=sales if d['p_kind']=='sale' else buy;assert d['p_id']==row['id'];r.fulfill(json=row);return True
        if k in ['sales_invoices','purchase_invoices']:
            q=parse_qs(u.query);row=sales if k=='sales_invoices' else buy
            equality=q['id']==['eq.'+row['id']]
            assert q['business_id']==['eq.'+B] and (equality and q['limit']==['2'] or q['id']==['in.('+row['id']+')'] and q['limit']==['1']),q
            ask=q['select'][0];assert ask in ['id,business_id,doc_no,status,superseded_by','id,business_id,doc_no,status,currency_code,superseded_by'],q
            if equality and 'currency_code' not in ask:state['reads']+=1
            r.fulfill(json=[dict(id=row['id'],business_id=B,doc_no=row['doc_no'],status='posted',currency_code='ILS',superseded_by=replacement if state['old'] else None)]);return True
        if k=='sync_apply':
            assert role in ['seller','outage'] and d['p_business']==B
            result=[]
            for op in d['p_ops']:
                sent.append(op);x=op['payload'];ty=op['type'];state['actions'].append((ty,x))
                if state['outage']:r.abort();return True
                if ty=='sales_return':
                    assert x['sales_invoice_id']==sale and len(x['items'])==1 and x['items'][0]['sales_invoice_item_id']==line1,x
                    qty=x['items'][0]['qty']
                    if qty+state['sold'][0]>3:result.append(dict(op_id=op['op_id'],status='conflict',reason='RETURN_EXCEEDS_SOLD'));continue
                    state['sold'][0]+=qty;sales['outstanding']=round(66-state['sold'][0]*15,2)
                elif ty=='reverse_sale':
                    assert 'sales.create' in perms and 'documents.reverse' in perms and x['id']==sale and x['reason']=='اختبار العكس بعد جزء',x
                    assert state['sold']==[1.5,0];state['sold']=[3,2];sales['outstanding']=0
                elif ty=='purchase_return':
                    assert x['purchase_invoice_id']==purchase and x['items']==[dict(purchase_invoice_item_id=pline,qty=1)],x
                    state['purchased']+=1;buy['outstanding']=20
                else:raise AssertionError(op)
                result.append(dict(op_id=op['op_id'],status='processed',result=dict(id='33333333-0000-4000-8000-000000000001',doc_no='R-404')))
            r.fulfill(json=result);return True
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=theme,role='buyer',height=840,extra_perms=adds,hook=hook);p.set_default_timeout(6500)
    p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess")
    p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang)
    def shot(name):p.screenshot(path=out/f'legacy-{name}-{lang}-{theme}.png',animations='disabled')
    def route(kind,id):
        p.evaluate("k=>location.hash='#/invoices/classic/'+k",kind);p.locator('[data-open="'+id+'"]').click();inv=p.locator('#invoice');expect(inv).to_be_visible();return inv
    def again(id):p.locator('[data-open="'+id+'"]').click();inv=p.locator('#invoice');expect(inv).to_be_visible();return inv
    def confirm():p.locator('#confirm-yes').click()
    inv=route('sale',sale)
    if role=='observer':
        expect(inv.locator('#return-toggle,#reverse-toggle')).to_have_count(0);assert not ops and not errors;c.close();return
    inv.locator('#return-toggle').click();qty=inv.locator('[data-line="'+line1+'"]');qty.fill('4');inv.locator('#save-return').click();expect(p.locator('#toasts')).to_contain_text(L('ما لازم تزيد','no greater than the invoice line quantity'));expect(p.locator('#confirm-yes')).to_have_count(0)
    shot('invalid-return')
    if role=='outage':
        expect(p.locator('#toasts .toast')).to_have_count(0,timeout=10500)
        qty.fill('1');inv.locator('#save-return').click();state['outage']=True;confirm();expect(inv.locator('[role=status]').first).to_contain_text(L('لسه ما تسجّل','it has not been recorded'));expect(inv.locator('#save-return')).to_be_disabled();assert len(ops)==1;inv.locator('[role=status]').first.scroll_into_view_if_needed();shot('pending-return')
        inv.get_by_role('button',name=L('إغلاق','Close'),exact=True).click();inv=again(sale);inv.locator('#return-toggle').click();inv.locator('[data-line="'+line1+'"]').fill('1');inv.locator('#save-return').click();confirm();expect(inv.locator('[role=status]').first).to_contain_text(L('لسه ما تسجّل','it has not been recorded'));assert len(ops)==1 and state['reads']==1,(len(ops),state['reads'])
        assert not errors,errors;c.close();return
    qty.fill('١٫٥');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=7500);inv.locator('#save-return').click();dialog=p.get_by_role('dialog').filter(has_text=L('تأكيد المرتجع؟','A posted return cannot be deleted'));expect(dialog).to_contain_text('S-404');expect(dialog).to_contain_text('1.5');expect(dialog).to_have_attribute('dir','ltr' if en else 'rtl');shot('partial-return')
    state['old']=True;confirm();expect(p.locator('#toasts')).to_contain_text(L('ما حفظنا العملية','Nothing was submitted'));expect(qty).to_have_value('١٫٥');assert not ops
    state['old']=False;inv.locator('#save-return').click();state['revoked']=True;p.evaluate("import('/js/sync.js').then(m=>m.pull())");confirm();expect(qty).to_have_value('١٫٥');assert not ops
    state['revoked']=False;p.evaluate("import('/js/sync.js').then(m=>m.pull())");inv.locator('#save-return').click();confirm();expect(inv).to_be_hidden();assert state['sold']==[1.5,0] and len(ops)==1
    inv=again(sale);inv.locator('#return-toggle').click();qty=inv.locator('[data-line="'+line1+'"]');qty.fill('2');inv.locator('#save-return').click();confirm();expect(inv.locator('[role=status]').first).to_contain_text(L('رفض العملية','The server rejected the operation'));expect(qty).to_have_value('2');assert state['sold']==[1.5,0]
    if en:expect(inv.locator('[role=status]').first).to_contain_text('RETURN_EXCEEDS_SOLD')
    expect(p.locator('#toasts .toast')).to_have_count(0,timeout=10500);inv.locator('[role=status]').first.scroll_into_view_if_needed();shot('rejected-return')
    inv.locator('#reverse-toggle').click();inv.locator('#reverse-reason').fill('اختبار العكس بعد جزء');inv.locator('#save-reverse').click();expect(p.get_by_text(L('عكس الفاتورة S-404 بالكامل؟','Reverse all of invoice'),exact=False)).to_be_visible();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=10000)
    if en:expect(p.locator('dialog[open]')).to_contain_text('اختبار العكس بعد جزء')
    shot('full-reversal');p.get_by_role('button',name=L('إلغاء','Cancel'),exact=True).click();assert len(ops)==2
    inv.locator('#save-reverse').click();confirm();expect(inv).to_be_hidden();assert state['sold']==[3,2] and sales['outstanding']==0
    if not en:
        p.evaluate('id=>location.hash="#/purchases/detail/"+id',purchase);p.get_by_role('button',name='إجراءات').click();p.get_by_role('button',name='المرتجع',exact=True).click();expect(p.locator('.mp-detail-action-content .ret-qty')).to_be_visible();p.keyboard.press('Escape')
    inv=route('purchase',purchase);inv.locator('#return-toggle').click()
    inv.locator('.ret-qty').fill('1');inv.locator('#save-return').click();expect(p.locator('#confirm-yes')).to_be_visible();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=7500);shot('purchase-return');p.keyboard.press('Escape');expect(p.locator('#confirm-yes')).to_have_count(0);expect(inv.locator('.ret-qty')).to_have_value('1');inv.locator('#save-return').click();confirm();expect(inv).to_be_hidden();assert buy['outstanding']==20 and state['purchased']==1
    assert [ty for ty,x in state['actions']]==['sales_return','sales_return','reverse_sale','purchase_return'];assert state['reads']==5 and not errors,(state,errors);c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme in (sys.argv[2:3] or ['light','dark']):
            for lang in (sys.argv[3:4] or ['ar','en']):
                for role in ['seller','observer','outage']:run(b,theme,role,lang)
        b.close()
    print('Legacy returns: partial/more-than-remaining/reverse-existing/purchase/permission/stale and pending duplicate suppression, per requested theme and locale. No real posting.')
finally:server.shutdown()
