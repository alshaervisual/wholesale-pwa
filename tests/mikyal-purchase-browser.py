"""Purchase pilot against loopback only; no external traffic or real data."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('sale',Path(__file__).with_name('mikyal-sale-browser.py'));old=importlib.util.module_from_spec(sp);sp.loader.exec_module(old)
BIZ=old.BIZ

def setup(b,origin,width=390,mode='light',role='buyer'):
    c=b.new_context(viewport={'width':width,'height':920},is_mobile=width<500,service_workers='allow',reduced_motion='reduce',timezone_id='Asia/Hebron');calls=[];errors=[];sent=[];known={};harness={'reject':False,'drop':False,'zero':False}
    perms=['purchases.create','sync.use','reports.view'] if role=='buyer' else (['purchases.create','sync.use','reports.view','catalog.manage'] if role=='manager' else ['sync.use'])
    def route(r):
        u=urlparse(r.request.url)
        if not r.request.url.startswith(origin+'/'):
            errors.append('external');r.abort();return
        if u.path=='/config.json':r.fulfill(json={'supabaseUrl':origin+'/stub','supabaseAnonKey':'fixture-only'});return
        if not u.path.startswith('/stub/'):r.continue_();return
        k=u.path.rsplit('/',1)[-1];d=r.request.post_data_json or {};calls.append((k,d))
        if k=='my_businesses':reply=[{'id':BIZ,'name':'ساحة الاختبار','currency':'ILS'}]
        elif k=='sync_pull':
            reply=old.pull('ar',perms);reply['parties'][1].update(name='توريد الوادي',phone='05X XXX XXXX');reply['product_units'][0]['default_purchase_price']=16;reply['product_units'][-1]['default_purchase_price']=96;reply['product_units'][1]['default_purchase_price']=28
        elif k=='report_debts':reply=[] if harness['zero'] else [{'party_id':'supplier','name':'توريد الوادي','type':'supplier','balance':-45}]
        elif k=='sync_apply':
            sent.extend(d['p_ops']);reply=[]
            for op in d['p_ops']:
                assert op['type']=='purchase' and d['p_business']==BIZ
                x=op['payload'];was=op['op_id'] in known
                if harness['reject']:reply.append({'op_id':op['op_id'],'status':'rejected','reason':'INSUFFICIENT_CASH'});continue
                known[op['op_id']]={'id':x['id'],'doc_no':'P-0091','total':sum(i['qty']*i['price']-i['discount'] for i in x['items'])}
                if harness['drop'] and not was:r.abort();return
                reply.append({'op_id':op['op_id'],'status':'processed','result':known[op['op_id']]})
        elif k=='list_documents':
            assert d['p_kind']=='purchase' and d['p_limit']==15
            reply=[{'id':'953ffcbe-99a2-4d14-ab1c-311bb8844042','doc_no':'P-0090','date':'2026-12-18','party':'توريد الوادي','total':130,'outstanding':50}]
        elif k=='get_invoice':
            assert d['p_kind']=='purchase';reply={'kind':'purchase','id':d['p_id'],'doc_no':'P-0090','date':'2026-12-18','party':'توريد الوادي','party_id':'supplier','subtotal':130,'discount':0,'total':130,'outstanding':50,'items':[]}
        elif k=='list_invoice_revisions':reply=[]
        else:errors.append(k);r.abort();return
        r.fulfill(json=reply)
    c.route('**/*',route);p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(origin+'/fixture-boot');p.evaluate('''async ([b,t])=>{const d=await import('/js/idb.js');await d.kvSet('session',{access_token:'fixture',expires_at:Date.now()+3600000,user:{id:'fixture-purchase'}});await d.kvSet('device_'+b,'purchase-pilot-device');localStorage.setItem('theme',t);}''',[BIZ,mode]);p.goto(origin+'/index.html#/purchases');expect(p.locator('.mk-purchase')).to_be_visible(timeout=15000);return c,p,calls,errors,sent,known,harness

def fill(p):
    p.locator('#supplier-q').fill('الوادي');p.get_by_role('option',name='توريد الوادي',exact=False).click();expect(p.locator('#purchase-party-balance')).to_contain_text('45.00 ILS');p.locator('#invno').fill('SUP-214')
    for code,qty in [('000123450001','2'),('MK-102','3')]:
        p.locator('#prodsearch').fill(code);p.locator('#prodsearch').press('Enter');p.locator('.mk-purchase .f-qty').last.fill(qty)
    expect(p.locator('#mp-total')).to_have_text('276.00 ILS')
    p.locator('#pay-mode').get_by_role('button',name='دفع جزئي').click();p.locator('.p-cash').first.select_option('cash');p.locator('.p-amt').first.fill('30');p.locator('#add-pay').click();p.locator('.p-cash').last.select_option('bank');p.locator('.p-amt').last.fill('50');expect(p.locator('#mp-paid')).to_have_text('80.00 ILS');expect(p.locator('#mp-due')).to_have_text('196.00 ILS')

def main(b,origin,out):
    for width,mode in [(320,'light'),(390,'light'),(390,'dark'),(1400,'dark')]:
        c,p,calls,err,sent,known,check=setup(b,origin,width,mode);fill(p);tag=f'{width}-{mode}';expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.evaluate('document.activeElement.blur()');p.locator('.mk-purchase h1').scroll_into_view_if_needed();p.screenshot(path=out/f'draft-{tag}.png',animations='disabled');p.locator('.mp-summary').scroll_into_view_if_needed();p.screenshot(path=out/f'summary-{tag}.png',animations='disabled');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tag
        p.locator('#save-purchase').click();dlg=p.get_by_role('dialog',name='راجع فاتورة الشراء');expect(dlg).to_contain_text('SUP-214');expect(dlg).to_contain_text('196.00 ILS');expect(dlg).to_contain_text('كرتونة');expect(dlg).to_contain_text('صندوق المبيعات');expect(dlg).not_to_contain_text('null');assert not sent
        p.screenshot(path=out/f'review-{tag}.png',animations='disabled');p.keyboard.press('Escape');expect(dlg).to_be_hidden();assert not sent and not err,(tag,err);c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);p.evaluate('navigator.serviceWorker.ready');p.wait_for_function('navigator.serviceWorker.controller!==null');c.set_offline(True)
    p.locator('#save-purchase').click();p.locator('#mp-confirm').click();expect(p.locator('#mp-result')).to_have_attribute('data-state','queued');assert not sent;expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.locator('#mp-result').scroll_into_view_if_needed();p.screenshot(path=out/'queued.png',animations='disabled');check['drop']=True;c.set_offline(False)
    expect(p.locator('#mp-result')).to_have_attribute('data-state','posted',timeout=15000);expect(p.locator('#mp-result')).to_contain_text('P-0091');expect(p.locator('#mp-result')).not_to_contain_text('null');assert len(known)==1 and len(sent)>=2
    payload=sent[0]['payload'];assert payload['supplier_id']=='supplier' and payload['invoice_no']=='SUP-214' and payload['warehouse_id']=='warehouse';assert [i['unit_id'] for i in payload['items']]==['rice-case','oil-base'];assert payload['payments']==[{'cash_account_id':'cash','amount':30},{'cash_account_id':'bank','amount':50}];assert len({v['op_id'] for v in sent})==1
    p.locator('#mp-result').scroll_into_view_if_needed();p.screenshot(path=out/'posted.png',animations='disabled');p.get_by_role('button',name='عرض/طباعة').click();expect(p.locator('#invoice')).to_contain_text('P-0090');expect(p.get_by_text('تسجيل مرتجع',exact=True)).to_be_visible();expect(p.get_by_role('button',name='طباعة / مشاركة / تصدير')).to_be_visible();assert not err,err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);check['reject']=True;p.locator('#save-purchase').click();p.locator('#mp-confirm').click();expect(p.locator('#mp-result')).to_have_attribute('data-state','rejected');expect(p.locator('#invno')).to_have_value('SUP-214');assert not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin,role='denied');expect(p.locator('.mk-purchase')).to_contain_text('ما قدرنا نثبت صلاحية الشراء');expect(p.locator('#save-purchase')).to_have_count(0);assert not sent and not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin,role='manager');check['zero']=True;p.locator('#supplier-q').fill('05X');p.get_by_role('option',name='توريد الوادي',exact=False).click();expect(p.locator('#purchase-party-balance')).to_have_text('صافي رصيد الجهة: صفر حسب التقرير.');p.locator('#prodsearch').fill('000123450001');p.locator('#prodsearch').press('Enter');details=p.locator('.unit-details summary');expect(details).to_be_visible();details.click();expect(p.locator('.unit-details .ud-buyv').first).to_be_visible();assert not sent and not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);p.locator('#add-pay').click();p.locator('#save-purchase').click();expect(p.locator('#mp-validation')).to_contain_text('مبلغاً موجباً');assert not sent and not err;c.close()
    print('Purchase browser passed: mobile/desktop light/dark, review, supplier and barcode/unit, split payments, separate supplier reference, queued/posted/rejected, idempotent reconnect, permission gate and legacy actions.')

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(old.Handler,directory=str(old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);main(b,f'http://127.0.0.1:{server.server_port}',out);b.close()
    finally:server.shutdown()
