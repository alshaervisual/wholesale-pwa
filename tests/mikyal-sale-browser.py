"""Loopback Chromium only, with synthetic config and a mock API. No live writes or credentials."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import threading
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parent.parent
BIZ='sample-business'; OTHER='another-business'; UID='sample-user'; DATE='2026-12-19T10:00:00Z'
PERMS=['sync.use','sales.create','sales.backdate','reports.view','reports.view_cost','inventory.batch_override']

def pull(lang, permissions):
    names=['أرز بسمتي','زيت زيتون بكر','عدس أحمر','سكر أبيض'] if lang=='ar' else ['Basmati rice','Extra virgin olive oil','Red lentils','White sugar']
    wh='المستودع الرئيسي' if lang=='ar' else 'Main warehouse'; customer='متجر السهل' if lang=='ar' else 'Plain Market'
    unit='كيس' if lang=='ar' else 'Bag'; bottle='زجاجة' if lang=='ar' else 'Bottle'; box='كرتونة' if lang=='ar' else 'Case'
    ids=['rice','oil','lentils','sugar']
    return dict(
        server_time=DATE, permissions=permissions, products=[dict(id=k,business_id=BIZ,name=n,sku='MK-'+str(101+i),allow_fractional=i==2) for i,(k,n) in enumerate(zip(ids,names))] + [dict(id='foreign',business_id=OTHER,name='FOREIGN SENSITIVE',sku='FOREIGN')],
        product_units=[dict(id=f'{k}-base',product_id=k,business_id=BIZ,unit_name=bottle if k=='oil' else unit, conversion_to_base=1,is_base=True,default_sale_price=[24.5,32,18.25,10][i],level_no=1) for i,k in enumerate(ids)] + [dict(id='rice-case',product_id='rice',business_id=BIZ,unit_name=box, conversion_to_base=6,is_base=False,default_sale_price=145,level_no=2)],
        product_barcodes=[dict(id='barcode-1',business_id=BIZ,product_id='rice',product_unit_id='rice-case',barcode='000123450001')],
        parties=[dict(id='customer',business_id=BIZ,name=customer,party_type='customer'),dict(id='supplier',business_id=BIZ,name='Supplier only',party_type='supplier')],
        warehouses=[dict(id='warehouse',business_id=BIZ,name=wh,is_default=True)], cash_accounts=[dict(id='cash',name='صندوق المبيعات' if lang=='ar' else 'Sales till',is_active=True),dict(id='bank',name='البنك' if lang=='ar' else 'Bank',is_active=True)],
        stock=[dict(product_id=k,warehouse_id='warehouse',qty_base=[26,18,4,0][i]) for i,k in enumerate(ids)])

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
    def do_GET(self):
        if urlparse(self.path).path=='/fixture-boot':
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Synthetic bootstrap</title>')
        else: super().do_GET()

def suite(browser,origin,output):
    def fixture(width=390,height=920,theme='light',lang='ar',allowed=True, outcome='processed', motion='no-preference', user=UID):
        c=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=width<500,has_touch=width<500,service_workers='allow',reduced_motion=motion,timezone_id='Asia/Hebron')
        calls=[];unexpected=[];err=[];sent=[];harness={'outcome':outcome,'allowed':allowed}
        def handle(r):
            url=urlparse(r.request.url)
            if not r.request.url.startswith(origin+'/'):
                unexpected.append(url.netloc);r.abort();return
            if url.path=='/config.json':
                r.fulfill(json={'supabaseUrl':origin+'/stub','supabaseAnonKey':'synthetic-only'});return
            if url.path.startswith('/stub/'):
                key=url.path.rsplit('/',1)[-1];params=r.request.post_data_json;calls.append((key,params))
                if key=='my_businesses':r.fulfill(json=[{'id':BIZ,'name':'بيانات تجريبية' if lang=='ar' else 'Synthetic business','currency':'ILS'}]);return
                if key=='sync_pull':r.fulfill(json=pull(lang,PERMS if harness['allowed'] else ['sync.use']));return
                if key=='report_summary':
                    r.fulfill(json={**{'from':params['p_from'],'to':params['p_to']},'net_sales':0,'gross_profit':0,'net_profit':0});return
                if key=='sync_apply':
                    assert params['p_business']==BIZ and params['p_device']=='device-demo';assert len(params['p_ops'])==1
                    op=params['p_ops'][0];sent.append(op);assert op['type']=='sale'
                    if harness['outcome']=='network_error': r.abort();return
                    if harness['outcome']=='conflict':r.fulfill(json=[{'op_id':op['op_id'],'status':'conflict','error_code':'INSUFFICIENT_STOCK'}]);return
                    if harness['outcome']=='rejected':r.fulfill(json=[{'op_id':op['op_id'],'status':'rejected','error_code':'INVALID_PRICE'}]);return
                    payload=op['payload'];total=round(sum(i['qty']*i['price']-i['discount'] for i in payload['items']),6)
                    r.fulfill(json=[{'op_id':op['op_id'],'status':'processed','result':{'id':payload['id'],'doc_no':'SAMPLE-0042','total':total}}]);return
                if key=='list_batches':
                    assert params['p_warehouse']=='warehouse' and params['p_business']==BIZ
                    r.fulfill(json=[{'batch_id':'demo-batch','remaining':25,'date':'2026-12-15','code':'TEST-BATCH','rank':1}]);return
                if key=='get_sale_copy_signature_v1':r.fulfill(json={'state':'unsigned'});return
                if key=='get_store_settings':r.fulfill(json={'store_name':'Synthetic store','thermal_default':False,'stamp_text':'معتمد'});return
                if key=='sales_invoices':
                    q=parse_qs(url.query); assert q['business_id']==[f'eq.{BIZ}'] and q['id']==['eq.'+sent[-1]['payload']['id']]
                    r.fulfill(json=[{'id':sent[-1]['payload']['id'],'business_id':BIZ,'status':'posted','superseded_by':None,'currency_code':'ILS'}]);return
                if key=='get_invoice':
                    assert params['p_id']==sent[-1]['payload']['id']
                    r.fulfill(json={'kind':'sale','id':params['p_id'],'discount':0,'doc_no':'SAMPLE-0042','date':'2026-12-19','total':24.5,'subtotal':24.5,'outstanding':0,'paid':24.5,'items':[{'name':'Synthetic item','unit':'Bag','qty':1,'price':24.5,'discount':0,'total':24.5}],'party':'Synthetic customer'});return
                unexpected.append(key);r.abort();return
            r.continue_()
        c.route('**/*',handle)
        p=c.new_page();p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(origin+'/fixture-boot')
        p.evaluate('''async ([biz,user,theme,lang])=>{ const d=await import('/js/idb.js'); await d.kvSet('session',{access_token:'synthetic',expires_at:Date.now()+3600000,user:{id:user}}); await d.kvSet('device_'+biz+':'+user,'device-demo'); localStorage.setItem('theme',theme); localStorage.setItem('mikyal.home.language',lang); }''',[BIZ,user,theme,lang])
        p.goto(origin+'/index.html#/sales')
        expect(p.locator('.mk-sale')).to_be_visible()
        assert not unexpected and not err,(unexpected,err)
        return c,p,calls,sent,err,unexpected,harness

    def fast(p):
        if p.locator('.ms-fast').get_attribute('open') is None:p.locator('.ms-fast summary').click()
    def partial(p):
        if p.locator('.ms-pay-options').get_attribute('open') is None:p.locator('.ms-pay-options summary').click()
    def add(p,q):fast(p);p.locator('#ms-search').fill(q);p.locator('#ms-search').press('Enter')
    def pay(p,account='cash'):p.locator('#ms-account-0').select_option(account)
    def errors(p):return p.locator('.ms-error').first
    def mark(p,lang):
        p.locator('.ms-statusrow').evaluate('''(e,t)=>{const b=document.createElement('span');b.className='mk-chip ms-sample';b.textContent=t;e.append(b)}''','بيانات تجريبية فقط' if lang=='ar' else 'Test data only')
        p.evaluate('document.fonts.ready')

    baselines={}
    # All four primary visual layouts; locally tagged screenshots, with zero write API calls.
    combos=[(390,940,'light','ar','mobile-light-ar'),(390,940,'dark','ar','mobile-dark-ar'),(1440,960,'light','ar','desktop-light-ar'),(1440,960,'dark','en','desktop-dark-en'),(320,790,'light','ar',None),(768,880,'dark','ar',None)]
    for w,h,t,l,name in combos:
        c,p,calls,sent,err,unexpected,_=fixture(w,h,t,l)
        assert p.locator('.mk-sale').get_attribute('dir')==('ltr' if l=='en' else 'rtl')
        expect(p.locator('.ms-empty')).to_be_visible()
        add(p,'MK-101');add(p,'MK-102');pay(p)
        expect(p.locator('.ms-stock').first).to_contain_text('26')
        expect(p.locator('.mk-sale')).not_to_contain_text('[object HTMLElement]')
        expect(p.locator('.ms-totals dd').first).to_have_text('56.50 ILS')
        expect(p.locator('.ms-line')).to_have_count(2)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
        marker='ملخص المسوّدة' if l=='ar' else 'Draft summary'
        expect(p.get_by_role('heading',name=marker)).to_have_count(1)
        mark(p,l)
        if os.environ.get('MIKYAL_AXE_JS'):
            p.add_script_tag(path=os.environ['MIKYAL_AXE_JS']); violations=p.evaluate('''async ()=>(await axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])''')
            assert not violations,(name,violations)
        if name:
            p.evaluate('document.activeElement.blur(); scrollTo(0,0)');
            if w<500:
                p.screenshot(path=output/(name+'-viewport.png'),animations='disabled');
                p.add_style_tag(content='.ms-commit{position:static!important}')
            p.screenshot(path=output/(name+'.png'),animations='disabled',full_page=True)
        if name in ['mobile-light-ar','desktop-light-ar']:
            durations=p.evaluate('''()=>{const q=document.querySelector('#ms-search'), rows=[];for(let i=0;i<35;i++){
              const t0=performance.now(); q.value='MK-103';q.dispatchEvent(new InputEvent('input',{bubbles:true}));
              const match=document.querySelector('.ms-match'); if(!match) throw Error('missing fixture item');
              const query=performance.now()-t0; match.click(); const add=performance.now()-t0-query;
              if(!document.querySelector('.ms-line:nth-child(3)')) throw Error('fixture line did not appear');
              document.querySelector('.ms-line:nth-child(3) .ms-remove').click(); rows.push({query,add});
            } return rows}''')
            def pct(vals,p):return round(sorted(vals)[max(0,math.ceil(len(vals)*p)-1)],2)
            baselines[name]={'runs':len(durations), **{key:{f'p{q}':pct([d[key] for d in durations],q/100) for q in [50,95,99]} for key in ['query','add']}}
        assert not sent and not err and not unexpected,(err,unexpected,sent)
        c.close()

    (output/'sales-baseline.json').write_text(json.dumps({'measure':'Warm synchronous DOM times in ms; synthetic catalog of four sellable products; excludes startup, real device, network, layout paint and SQL. No live API.', 'layout':baselines},indent=2)+'\n')
    c,p,calls,sent,err,unexpected,_=fixture(lang='en')
    fast(p);p.locator('#ms-search').fill('FOREIGN');expect(p.locator('.ms-no-matches')).to_be_visible();expect(p.get_by_text('FOREIGN SENSITIVE')).to_have_count(0)
    add(p,'000123450001');expect(p.locator('.ms-line select')).to_have_value('rice-case')
    add(p,'000123450001');expect(p.locator('.ms-line input').first).to_have_value('2');expect(p.locator('.ms-line')).to_have_count(1)
    p.locator('#ms-save').click();expect(errors(p)).to_contain_text('Choose a valid account');assert not sent
    pay(p);partial(p);p.locator('.ms-modes [data-mode=debt]').click();p.locator('#ms-save').click();expect(errors(p)).to_contain_text('walk-in invoice');assert not sent
    p.locator('.ms-detail-fields select').first.select_option('customer')
    p.locator('.ms-modes [data-mode=partial]').click();pay(p);p.locator('.ms-pay-row input').fill('300');p.locator('#ms-save').click();expect(errors(p)).to_contain_text('can’t exceed');assert not sent
    p.locator('.ms-pay-row input').fill('20');expect(p.locator('.ms-totals dd').nth(1)).to_have_text('20.00 ILS');expect(p.locator('.ms-totals dd').last).to_have_text('270.00 ILS')
    p.locator('.ms-modes [data-mode=debt]').click()
    p.locator('.ms-line select').select_option('rice-base');p.locator('.ms-line input').first.fill('1')
    p.get_by_role('button',name='Choose stock batches').click();expect(p.get_by_role('dialog')).to_be_visible()
    p.locator('dialog input').first.fill('1');p.locator('dialog input').last.fill('Test reason');p.get_by_role('button',name='Apply selection').click()
    expect(p.locator('.ms-line').get_by_text('Manual batches selected')).to_be_visible()
    p.locator('.mk-pill-nav button').click();p.get_by_role('button',name='العربية').click();expect(p.locator('.mk-sale')).to_have_attribute('dir','rtl');expect(p.locator('.ms-line')).to_have_count(1)
    p.locator('.mk-pill-nav button').click();p.get_by_role('button',name='English').click();expect(p.locator('.mk-sale')).to_have_attribute('dir','ltr')
    p.locator('#ms-save').click();expect(p.get_by_role('dialog')).to_be_visible();p.locator('#ms-confirm').click();expect(p.locator('.ms-result')).to_have_attribute('data-state','posted');assert len(sent)==1
    payload=sent[0]['payload'];assert payload['items']==[dict(product_id='rice',unit_id='rice-base',qty=1,price=24.5,discount=0,batches=[dict(batch_id='demo-batch',qty_base=1)],override_reason='Test reason')]
    assert payload['customer_id']=='customer' and payload['payments']==[] and 'invoice_no' not in payload
    p.get_by_role('button',name='View / print posted invoice').click();expect(p.locator('#invoice-doc')).to_be_visible();
    expect(p.locator('#inv-thermal')).to_be_visible();p.locator('#inv-thermal').click();expect(p.locator('#inv-thermal')).to_have_attribute('aria-pressed','true');expect(p.locator('#inv-pdf')).to_be_enabled()
    assert not unexpected and not err,(unexpected,err)
    c.close()

    # Offline: real app shell and IndexedDB; reconnect sends exactly that stored operation once.
    c,p,calls,sent,err,unexpected,harness=fixture(lang='en')
    p.evaluate('navigator.serviceWorker.ready');p.wait_for_function('navigator.serviceWorker.controller !== null')
    c.set_offline(True);p.reload();expect(p.locator('.mk-sale')).to_be_visible();expect(p.locator('.ms-tools .mk-chip')).to_have_text('Offline')
    add(p,'MK-101');pay(p);p.locator('#ms-save').click();p.locator('#ms-confirm').click()
    expect(p.locator('.ms-result')).to_have_attribute('data-state','queued');expect(p.locator('.ms-result-title')).to_be_focused();expect(p.get_by_role('button',name='View / print posted invoice')).to_have_count(0)
    records=p.evaluate('''async ()=>(await(await import('/js/idb.js')).all('outbox')).map(o=>({status:o.status,op_id:o.op_id,id:o.payload.id}))''');assert len(records)==1 and records[0]['status']=='pending' and not sent
    c.set_offline(False);expect(p.locator('.ms-result')).to_have_attribute('data-state','posted');assert len(sent)==1
    assert sent[0]['op_id']==records[0]['op_id'] and sent[0]['payload']['id']==records[0]['id']
    assert not unexpected and not err,(unexpected,err);c.close()

    for outcome in ['conflict','rejected']:
        c,p,calls,sent,err,unexpected,_=fixture(lang='en',outcome=outcome)
        add(p,'MK-101');pay(p);p.locator('#ms-save').click();p.locator('#ms-confirm').click();expect(p.locator('.ms-result')).to_have_attribute('data-state','review' if outcome=='conflict' else 'rejected')
        assert len(sent)==1;expect(p.get_by_role('link',name='Open Sync')).to_be_visible();expect(p.get_by_role('button',name='View / print posted invoice')).to_have_count(0)
        assert not unexpected and not err,(unexpected,err);c.close()
    c,p,calls,sent,err,unexpected,_=fixture(lang='en',allowed=False)
    expect(p.get_by_text('You don’t have permission',exact=False)).to_be_visible();expect(p.locator('#ms-save')).to_have_count(0);assert not sent and not err and not unexpected;c.close()
    print('Visual matrix and loopback app QA passed: role, money, barcode, manual batch, A4/thermal viewer, offline reload/idempotent reconnect, conflict/rejected.')

def main():
    a=argparse.ArgumentParser();a.add_argument('--output',default='/tmp/mikyal-sale-qa');args=a.parse_args();out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            chromium=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--disable-background-networking'])
            suite(chromium,'http://127.0.0.1:'+str(server.server_port),out);chromium.close()
    finally:server.shutdown()
if __name__=='__main__':main()
