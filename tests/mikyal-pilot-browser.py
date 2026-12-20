"""Local synthetic pilot and before/after measurement. Never connects to Supabase."""
import argparse, functools, importlib.util, json, math, os, threading, time
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('sales_fixture',ROOT/'tests/mikyal-sale-browser.py'); fx=importlib.util.module_from_spec(spec); spec.loader.exec_module(fx)
UUID='10000000-0000-4000-8000-000000000042'; UUID2='10000000-0000-4000-8000-000000000043'; BIZ=fx.BIZ='10000000-0000-4000-8000-000000000091'
DATE='2026-12-19'
REPORT={'net_sales':18420,'gross_profit':6980,'net_profit':5340,'operating_expenses':680,'stock_value_now':31240,'cash_total':9850,'receivables':5600,'payables':3150,'purchases':7160}
REG=[{'id':UUID,'doc_no':'S-01042','date':DATE,'party':'متجر الساحة','total':360,'outstanding':260},{'id':UUID2,'doc_no':'S-01041','date':'2026-12-18','party':'متجر النخيل','total':480,'outstanding':0}]
DETAIL={'kind':'sale',**REG[0],'paid':100,'subtotal':360,'discount':0,'notes':'الاستلام من المحل.','items':[{'name':'أرز بسمتي','qty':2,'unit':'كرتونة','price':120,'discount':0,'total':240},{'name':'زيت زيتون','qty':3,'unit':'عبوة','price':40,'discount':0,'total':120}]}

def server(root):
    srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(fx.Handler,directory=root))
    threading.Thread(target=srv.serve_forever,daemon=True).start(); return srv, f'http://127.0.0.1:{srv.server_port}'

def setup(browser,origin,width=390,height=920,mode='light',delay=0,original=False,worker_block=True):
    ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce',service_workers='block' if worker_block else 'allow',timezone_id='Asia/Hebron')
    calls=[]; sent=[]; failures=[]; saved={}; state={'deny_read':False,'lose_first_ack':False,'sale_status':'posted','replaced':None,'with_many_items':False,'deny_metadata':False,'role':'owner','signature_active':None,'signature_response':{'state':'unsigned'},'signature_writes':[],'signature_settings':False}
    def handle(route):
        path=urlsplit(route.request.url).path
        if not route.request.url.startswith(origin+'/'):
            failures.append('external');route.abort();return
        if path=='/config.json':route.fulfill(json={'supabaseUrl':origin+'/stub','supabaseAnonKey':'ONLY-TEST'});return
        if not path.startswith('/stub/'):route.continue_();return
        name=path.rsplit('/',1)[-1]; raw=route.request.post_data_json or {}; calls.append((name,raw))
        if delay:time.sleep(delay/1000)
        if name=='my_businesses': result=[{'id':BIZ,'name':'تجارة الساحة · بيانات تجريبية','currency':'ILS'}]
        elif name=='sync_pull':result=fx.pull('ar',fx.PERMS+(['users.manage'] if state['signature_settings'] and state['role']=='owner' else []))
        elif name=='list_members':result=[]
        elif name=='get_sale_signature_setting_v1':
            if state['role']!='owner':route.fulfill(status=403,json={'code':'42501','message':'Signature setting denied'});return
            result={'active_asset_id':state['signature_active']}
        elif name=='mikyal-sale-signature':
            assert set(raw)=={'business','expected','image'} and raw['business']==BIZ
            assert state['role']=='owner' and state['signature_active']==raw['expected']
            assert 'fixture-test-only' in route.request.headers.get('authorization','')
            state['signature_writes'].append(raw)
            state['signature_active']=None if raw['image'] is None else '30000000-0000-4000-8000-000000000001'
            result={'active_asset_id':state['signature_active']}
        elif name=='get_sale_copy_signature_v1':
            assert raw['p_business']==BIZ and raw['p_invoice'] in {UUID,UUID2,*[k['id'] for k in saved.values()]}
            if state['replaced'] or state['sale_status']!='posted':route.fulfill(status=404,json={'code':'P0002','message':'Sale copy not found or ineligible'});return
            if state['signature_response'].get('state')=='signed' and state['role'] not in {'owner','cashier'}:route.fulfill(status=403,json={'code':'42501','message':'Signed sale copy denied'});return
            result=state['signature_response']
        elif name=='report_summary':result={'from':raw['p_from'],'to':raw['p_to'],**REPORT}
        elif name in ('purchase_invoices','report_debts'):result=[]
        elif name=='report_counts_damage':result={'counts':[],'damage':[]}
        elif name in {'list_documents','get_invoice'}:
            assert raw['p_business']==BIZ and raw['p_kind']=='sale',raw
            if state['deny_read']:route.fulfill(status=403,json={'message':'Permission denied','code':'42501'});return
            if name=='list_documents':
                assert original or raw['p_limit']==20,raw
                result=[d for d in REG if raw['p_from']<=d['date']<=raw['p_to']]
            else:
                result=dict(DETAIL) if raw['p_id']==UUID else dict(DETAIL,id=raw['p_id'],doc_no='S-01043')
                if state['with_many_items']:
                    result.update(items=[dict(DETAIL['items'][i%2],name=f'صنف تجريبي برقم {i + 1}: ' + DETAIL['items'][i%2]['name']) for i in range(55)])
                    result['subtotal']=result['total']=sum(i['total'] for i in result['items']);result['outstanding']=result['total']-result['paid']
        elif name=='sales_invoices':
            q=parse_qs(urlsplit(route.request.url).query)
            assert q['business_id']==[f'eq.{BIZ}'],q
            assert route.request.method=='GET'
            if state['deny_metadata']:route.fulfill(status=403,json={'message':'Permission denied','code':'42501'});return
            if 'id' not in q:route.fulfill(json=[]);return
            rid=q['id'][0];ids=rid[4:-1].split(',') if rid.startswith('in.(') else [rid[3:]]
            result=[]
            for docid in ids:
                row=next((d for d in REG if d['id']==docid),REG[0])
                result.append({'id':docid,'business_id':BIZ,'status':state['sale_status'],'superseded_by':state['replaced'],'currency_code':'ILS','document_date':row['date'],'doc_no':row['doc_no'],'customer_id':None})
        elif name=='sync_apply':
            assert raw.get('p_business')==BIZ and raw.get('p_device')=='fixture-device'
            result=[]
            for op in raw['p_ops']:
                sent.append(op); key=op['op_id']; p=op['payload']; fresh=key not in saved
                if fresh:saved[key]={'id':p['id'],'doc_no':'S-01043','total':sum(float(i['qty'])*float(i['price'])-float(i['discount']) for i in p['items'])}
                if state['lose_first_ack'] and fresh:route.abort();return
                result.append({'op_id':key,'status':'processed','result':saved[key]})
        elif name=='get_store_settings': result={'store_name':'متجر الساحة التجريبي','phone':'05X XXX XXXX','address':'الشارع التجاري · بيانات تجريبية','stamp_text':'معتمد','invoice_footer':'شكراً لتعاملكم معنا','currency_symbol':'₪','thermal_default':False}
        else:failures.append(name);route.abort();return
        route.fulfill(json=result)
    ctx.route('**/*',handle); p=ctx.new_page();p.on('pageerror',lambda e:failures.append(str(e)))
    p.goto(origin+'/fixture-boot');p.evaluate('''async ([b,t,original])=>{const d=await import('/js/idb.js');await d.kvSet('session',{access_token:'fixture-test-only',expires_at:Date.now()+3600000,user:{id:'fixture-owner'}});await d.kvSet('device_'+b+(original?'':':fixture-owner'),'fixture-device');localStorage.setItem('theme',t);}''',[BIZ,mode,original]);
    return ctx,p,calls,sent,saved,failures,state

def gallery(browser,origin,out,axe_path):
    for width,height,mode,tag in [(390,920,'light','mobile-light'),(390,920,'dark','mobile-dark'),(1440,1024,'dark','desktop-dark'),(320,680,'light','narrow-light')]:
        c,p,calls,sent,saved,failures,state=setup(browser,origin,width,height,mode,worker_block=False)
        p.goto(origin+'/index.html');expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','ok');expect(p.locator('.mk-hero')).to_contain_text('5,340.00');expect(p.locator('.mk-board-balances')).to_contain_text('9,850.00')
        p.evaluate('document.fonts.ready');p.screenshot(path=out/f'home-{tag}.png',animations='disabled')
        visible=lambda path:p.locator(path+':visible').first
        visible('a[href="#/sales/list"]').click();expect(p.locator('.mk-reg-row').first).to_be_visible();p.screenshot(path=out/f'list-{tag}.png',animations='disabled')
        p.locator('.mk-reg-search input').fill('S-01042');expect(p.locator('.mk-reg-row')).to_have_count(1)
        before=sum(k=='list_documents' for k,_ in calls)
        expect(p.locator('.mk-reg-row').first).to_contain_text('متجر الساحة');p.locator('.mk-reg-row').first.click();expect(p.get_by_role('heading',name='تفاصيل فاتورة بيع')).to_be_visible();expect(p.locator('.mk-reg-totals')).to_contain_text('260.00')
        if width>=1000:expect(p.locator('.mk-reg-list-aside [aria-current]')).to_be_visible()
        assert sum(k=='get_invoice' for k,_ in calls)==1
        p.screenshot(path=out/f'detail-{tag}.png',full_page=width>=1000,animations='disabled')
        if axe_path:
            p.add_script_tag(path=axe_path); v=p.evaluate("async()=>(await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(x=>[x.id,x.nodes.map(n=>n.target)])");assert not v,(tag,'detail',v)
        p.locator('.mk-reg-back').click();expect(p.locator('.mk-reg-search input')).to_have_value('S-01042');expect(p.locator('.mk-reg-row')).to_have_count(1)
        p.get_by_role('button',name='الفترة',exact=True).click();expect(p.get_by_role('dialog')).to_be_visible();p.screenshot(path=out/f'period-{tag}.png',animations='disabled');p.keyboard.press('Escape');expect(p.get_by_role('button',name='الفترة',exact=True)).to_be_focused()
        state['deny_read']=True;p.reload();expect(p.locator('main .mk-reg-note')).to_contain_text('ما عندك صلاحية');assert not p.locator('.mk-reg-row').count();state['deny_read']=False
        p.locator('.mk-reg-board-tabs a').click();p.locator('.ms-fast summary').click();expect(p.locator('#ms-search')).to_be_visible()
        for code in ['MK-101','MK-102']:
            p.locator('#ms-search').fill(code);p.locator('#ms-search').press('Enter')
        p.get_by_role('textbox',name='الكمية: أرز بسمتي · 1',exact=True).fill('2')
        p.get_by_role('textbox',name='الخصم: أرز بسمتي · 1',exact=True).fill('1')
        p.get_by_role('textbox',name='الكمية: زيت زيتون بكر · 2',exact=True).fill('3')
        p.locator('.ms-pay-options summary').click();p.locator('button[aria-controls="ms-adjustment"]').click();p.locator('#ms-adjustment input').fill('140');p.locator('#ms-account-0').select_option('cash');expect(p.locator('.ms-totals')).to_contain_text('140.00');p.screenshot(path=out/f'new-{tag}.png',animations='disabled')
        p.locator('.ms-board-tabs a').click();expect(p.get_by_role('dialog')).to_contain_text('تغييرات ما انحفظت');p.screenshot(path=out/f'unsaved-{tag}.png',animations='disabled');p.get_by_role('button',name='كمّل التعديل').click();expect(p.locator('.ms-line')).to_have_count(2)
        p.locator('#ms-save').click();expect(p.get_by_role('button',name='إلغاء',exact=True)).to_be_focused();p.keyboard.press('Escape');expect(p.locator('#ms-save')).to_be_focused();assert not sent
        p.evaluate('navigator.serviceWorker.ready');p.wait_for_function('navigator.serviceWorker.controller !== null');c.set_offline(True)
        p.locator('#ms-save').click();sheet=p.get_by_role('dialog');expect(sheet).to_be_visible()
        items=sheet.locator('.ms-review-item');expect(items).to_have_count(2)
        for item,name,fields in [(items.nth(0),'أرز بسمتي',['كيس','2','24.50 ILS','46.67 ILS']),(items.nth(1),'زيت زيتون بكر',['زجاجة','3','32.00 ILS','93.33 ILS'])]:
            expect(item.locator('strong')).to_have_text(name);expect(item.locator('dd')).to_have_text(fields);expect(item.locator('dt')).to_have_text(['الوحدة','الكمية','سعر الوحدة','إجمالي البند'])
        assert sheet.evaluate('(el) => getComputedStyle(el).direction === "rtl"'),tag
        expect(sheet.locator('.ms-review-balance .ms-amount').first).to_have_text('140.00 ILS')
        assert sheet.evaluate('(el) => el.scrollWidth <= el.clientWidth'),tag
        if axe_path:
            p.add_script_tag(path=axe_path);v=p.evaluate("async()=>(await axe.run('dialog[open]',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(x=>[x.id,x.nodes.map(n=>n.target)])");assert not v,(tag,'review',v)
        p.screenshot(path=out/f'review-{tag}.png',animations='disabled');p.locator('#ms-confirm').click();expect(p.locator('.ms-result')).to_have_attribute('data-state','queued');assert not sent;assert 'null' not in p.locator('.ms-result').inner_text()
        p.screenshot(path=out/f'queued-{tag}.png',animations='disabled');state['lose_first_ack']=True;c.set_offline(False);expect(p.locator('.ms-result')).to_have_attribute('data-state','posted',timeout=13000);assert len(sent)>=2 and len(saved)==1;assert 'null' not in p.locator('.ms-result').inner_text()
        assert len({x['op_id'] for x in sent})==len({x['payload']['id'] for x in sent})==1
        assert [(i['unit_id'],i['qty'],i['price'],i['discount']) for i in sent[0]['payload']['items']]==[('rice-base',2,24.5,2.33),('oil-base',3,32,2.67)]
        p.screenshot(path=out/f'posted-{tag}.png',animations='disabled');assert not failures,(tag,failures);assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),tag;c.close()

def compare(browser,origins,runs,baseline_pilot=False):
    all_stats={}
    # Same fixture RPC latency and CPU slowdown. Cold HTTP/cache profile per run; auth session seeded identically.
    for key,origin in origins.items():
        rows=[]
        for _ in range(runs):
            c,p,calls,_,_,failures,_=setup(browser,origin,delay=110,original=key=='before')
            client=c.new_cdp_session(p);client.send('Network.enable');client.send('Network.setCacheDisabled',{'cacheDisabled':True});client.send('Emulation.setCPUThrottlingRate',{'rate':4});client.send('Network.emulateNetworkConditions',{'offline':False,'latency':100,'downloadThroughput':200000,'uploadThroughput':80000,'connectionType':'cellular3g'})
            p.goto(origin+'/index.html',wait_until='commit')
            if key=='before' and not baseline_pilot:
                shell,numbers='.shell','#kpis .kpi'
            else:
                shell,numbers='.mk-content','.mk-summary-body[data-state="ok"] dd bdi'
            v=p.evaluate('''async ([shell,metrics])=>{const timings={};function info(){if(!timings.firstShell && document.querySelector(shell))timings.firstShell=performance.now();if(!timings.confirmedFigures&&document.querySelector(metrics))timings.confirmedFigures=performance.now();}return new Promise((resolve,reject)=>{const watcher=new MutationObserver(()=>{info();if(timings.firstShell&&timings.confirmedFigures){watcher.disconnect();resolve(timings);}});info();if(timings.firstShell&&timings.confirmedFigures){resolve(timings);return;}watcher.observe(document,{childList:true,attributes:true,subtree:true});setTimeout(()=>{watcher.disconnect();reject(Error('Timed out watching ready markers '+JSON.stringify(timings)));},14000);});}''',[shell,numbers])
            resources=p.evaluate("performance.getEntriesByType('resource').toJSON ? performance.getEntriesByType('resource').toJSON() : performance.getEntriesByType('resource').map(x=>x.toJSON())")
            js=[x for x in resources if urlsplit(x['name']).path.endswith('.js') and '/js/' in x['name']]
            v['resourcesBeforeFigures']=[{'path':urlsplit(x['name']).path,'start':round(x['startTime'],1),'end':round(x['responseEnd'],1),'bytes':x['decodedBodySize']} for x in resources if x['responseEnd']<=v['confirmedFigures']]
            v.update({'bootJsRequests':len(js),'bootJsRawBodyBytes':sum(x['decodedBodySize'] for x in js),'rpcCalls':[k for k,_ in calls]});assert not failures,failures;rows.append(v);c.close()
        metric=lambda name,q:round(sorted(v[name] for v in rows)[math.ceil(len(rows)*q)-1],1)
        all_stats[key]={'runs':rows,'p50':{k:metric(k,.5) for k in ['firstShell','confirmedFigures','bootJsRequests','bootJsRawBodyBytes']},'p95':{k:metric(k,.95) for k in ['firstShell','confirmedFigures']}}
    return all_stats

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);ap.add_argument('--baseline',type=Path);ap.add_argument('--baseline-pilot',action='store_true',help='Use the dashboard markers for a baseline that already includes the Home pilot');ap.add_argument('--runs',type=int,default=10);ap.add_argument('--gallery',action='store_true');a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=True)
    app,origin=server(ROOT)
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
            if a.gallery:gallery(b,origin,a.out,os.environ.get('MIKYAL_AXE_JS'));print('Mobile & desktop pilot tests passed.')
            if a.baseline:
                srv,before=server(a.baseline)
                try:result=compare(b,{'before':before,'pilot':origin},a.runs,a.baseline_pilot)
                finally:srv.shutdown()
                (a.out/'pilot-performance.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:{i:v for i,v in a.items() if i!='runs'} for k,a in result.items()}))
            b.close()
    finally:app.shutdown()
