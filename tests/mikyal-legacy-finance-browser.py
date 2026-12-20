"""Retained finance workflows against a loopback-only fixture. No real transactions."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools,importlib.util,sys,threading
from playwright.sync_api import sync_playwright,expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
BIZ=t.BIZ=t.old.BIZ; DAY='2026-12-19'; EMP='10000000-0000-4000-8000-000000000071'; OWNER='10000000-0000-4000-8000-000000000072'; UN='10000000-0000-4000-8000-000000000073'; DOC='10000000-0000-4000-8000-000000000074'; LANDED='10000000-0000-4000-8000-000000000075'; REV='10000000-0000-4000-8000-000000000076'
REASON='اختبار محلي لا مرحّل فعلياً'


def setup(b,origin,theme,role,lang='ar',width=390):
    state={'settled':False,'reversed':False,'reject_transfer':True,'checks':[],'invoices_available':True,'open_invoices':True,'settlement_available':True,'employee_available':True,'people_state':'ready','people_post':'processed'}
    expected={
      'expense':dict(date=DAY,category_id='operating',cash_account_id='cash',amount=30,notes='فاتورة تجريبية'),
      'transfer':dict(date=DAY,from_account_id='cash',to_account_id='bank',amount=20,fee=2),
      'unitemized_sale':dict(date=DAY,cash_account_id='cash',amount=45,description='دفعة تجريبية'),
      'employee_tx':dict(date=DAY,employee_id=EMP,type='wage_accrual',amount=150,cash_account_id='cash'),
      'owner_tx':dict(date=DAY,owner_id=OWNER,type='capital_contribution',amount=250,cash_account_id='bank'),
      'supplier_discount':dict(date=DAY,supplier_id='supplier',amount=15),
      'settle_unitemized':dict(id=UN,reason=REASON),
      'opening_balance':dict(kind='employee',entity_id=EMP,amount=35,date=DAY),
      'reverse_document':dict(table='expenses',id=DOC,reason=REASON),
    }
    def hook(r,k,args,u,perms,sent,tstate):
        if k=='sync_pull':
            assert args=={'p_business':BIZ};reply=t.old.pull('ar',perms);reply['expense_categories']=[{'id':'operating','business_id':BIZ,'name':'مصروف تشغيلي','is_landed_cost':False},{'id':'transport','business_id':BIZ,'name':'مواصلات','is_landed_cost':True}];r.fulfill(json=reply);return True
        if k=='open_invoices':
            assert args['p_business']==BIZ and args['p_ledger'] in ('customer','supplier') and 'finance.manage' in perms
            if not state['invoices_available']:r.fulfill(status=503,json={'message':'fixture invoices unavailable'});return True
            r.fulfill(json=[{'id':'sale-open' if args['p_ledger']=='customer' else 'purchase-open','doc_no':'S-041' if args['p_ledger']=='customer' else 'P-041','date':DAY,'outstanding':20}] if state['open_invoices'] else []);return True
        if k=='report_workers_owners':
            assert args=={'p_business':BIZ,'p_from':'2000-01-01','p_to':'2999-12-31'} and 'finance.manage' in perms
            if state['people_state']=='unavailable':r.fulfill(status=503,json={'message':'fixture people unavailable'});return True
            empty=state['people_state']=='empty';r.fulfill(json={'employees':[] if empty else [{'employee_id':EMP,'name':'عامل التجربة'}],'owners':[] if empty else [{'owner_id':OWNER,'name':'مالك التجربة'}]});return True
        if k=='report_cash_movement':
            assert args['p_business']==BIZ and 'finance.manage' in perms
            r.fulfill(json=[{'cash_account_id':'cash','closing':500},{'cash_account_id':'bank','closing':1400}]);return True
        if k=='employees':
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['is_active']==['eq.true'] and 'finance.manage' in perms
            if not state['employee_available']:r.fulfill(status=503,json={'message':'fixture employees unavailable'});return True
            r.fulfill(json=[dict(id=EMP,business_id=BIZ,name='عامل التجربة',is_active=True)]);return True
        if k=='list_unitemized_sales':
            if not state['settlement_available']:r.fulfill(status=503,json={'message':'fixture list unavailable'});return True
            assert args['p_business']==BIZ and 'finance.manage' in perms
            status='settled' if state['settled'] else 'pending';r.fulfill(json=[{'id':UN,'date':DAY,'amount':45,'description':'دفعة تجريبية','account':'صندوق تجريبي','status':status,'settle_reason':REASON if state['settled'] else None}] if args['p_status'] in (None,status) else []);return True
        if k=='list_finance_documents':
            assert args['p_business']==BIZ and 'documents.reverse' in perms
            stub={'date':DAY,'amount':30,'label':'مصروف تشغيل تجريبي','account':'صندوق تجريبي','status':'posted'}
            rows=[] if args['p_kind']!='expenses' else [dict(stub,id=DOC,status='reversed' if state['reversed'] else 'posted'),dict(stub,id=LANDED,label='نقل موزّع',landed=True),dict(stub,id=REV,label='مصروف معكوس سابقاً',status='reversed')];r.fulfill(json=rows);return True
        if k=='sync_apply':
            assert args['p_business']==BIZ and args['p_device']=='purchase-pilot-device'
            reply=[]
            for op in args['p_ops']:
                name=op['type'];assert role in ('owner','reverse') and (role!='reverse' or name=='reverse_document') and (name in expected or name in ('payment','upsert')),op
                if name=='upsert':
                    body=dict(op['payload']);assert body.pop('id') and body['row']['id'];body['row']={k:v for k,v in body['row'].items() if k!='id'};assert body in ({'table':'employees','row':{'name':'عامل جديد تجريبي','monthly_salary':1500}},{'table':'owners','row':{'name':'مالك جديد تجريبي','ownership_ratio':0.4}}),body
                    sent.append(op);state['checks'].append(name);reply.append(dict(op_id=op['op_id'],status='processed'));continue
                if name=='payment':
                    body=dict(op['payload']);pid=body.pop('id');assert pid and body['date']==DAY and body['amount']==30 and body['cash_account_id']=='cash';sent.append(op);reply.append(dict(op_id=op['op_id'],status='processed',result={'id':pid,'doc_no':'PAY-QA'}));continue
                body=dict(op['payload']);pid=body.pop('id');want=dict(expected[name]);assert pid if 'id' not in want else pid==want.pop('id'),op
                assert body==want,(body,want);sent.append(op)
                if name in ('employee_tx','owner_tx') and state['people_post']=='rejected':
                    reply.append(dict(op_id=op['op_id'],status='rejected',error_code='INVALID_CASH_ACCOUNT'));continue
                if name=='transfer' and state['reject_transfer']:
                    state['reject_transfer']=False;reply.append(dict(op_id=op['op_id'],status='rejected',error_code='INSUFFICIENT_CASH'));continue
                if name=='settle_unitemized':state['settled']=True
                if name=='reverse_document':state['reversed']=True
                state['checks'].append(name);reply.append(dict(op_id=op['op_id'],status='processed',result={'id':pid}));
            r.fulfill(json=reply);return True
        return False
    more={'owner':['finance.manage','documents.reverse','sales.create'],'reverse':['documents.reverse'],'denied':[]}[role]
    c,p,calls,errors,sent,*_=t.setup(b,origin,width,theme,role='manager' if role=='owner' else 'denied',extra_perms=more,hook=hook);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/finance'}",lang);return c,p,calls,errors,sent,state


def suite(b,origin,theme,out):
    c,p,calls,errors,sent,state=setup(b,origin,theme,'owner')
    def shot(code):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth');p.evaluate('scrollTo(0,0);document.fonts.ready');p.screenshot(path=out/f'finance-{code}-{theme}.png',animations='disabled')
    def tab(code):p.locator('#fin-choose').click();p.locator(f'[data-tab={code}]').click()
    def choose(field,value):p.locator('#'+field).select_option(value)
    def fill(field,value):p.locator('#'+field).fill(value)
    def click(field):p.locator('#'+field).click()
    def cleared(field):expect(p.locator('#'+field)).to_have_value('')
    tab('expense');expect(p.locator('#exp-cat')).to_be_visible();shot('expense');choose('exp-cat','operating');choose('exp-cash','cash');fill('exp-amount','30');fill('exp-notes','فاتورة تجريبية');click('save-expense');cleared('exp-amount')
    tab('transfer');expect(p.locator('#tr-from')).to_be_visible();choose('tr-from','cash');choose('tr-to','bank');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000);shot('transfer');choose('tr-from','cash');choose('tr-to','cash');fill('tr-amount','20');fill('tr-fee','2');click('save-transfer');expect(p.get_by_text('اختر حسابين مختلفين')).to_be_visible();assert len(sent)==1
    choose('tr-to','bank');click('save-transfer');p.wait_for_function("async()=>(await(await import('/js/sync.js')).list()).some(x=>x.type==='transfer'&&x.status==='rejected')");expect(p.locator('#tr-amount')).to_have_value('20');click('save-transfer');cleared('tr-amount');assert sent[1]['op_id']!=sent[2]['op_id']
    tab('unitemized');choose('un-cash','cash');fill('un-amount','45');fill('un-desc','دفعة تجريبية');click('save-unitemized');cleared('un-amount')
    tab('settle');p.locator(f'[data-id="{UN}"]').click();click('rv-ok');expect(p.get_by_text('اكتب السبب',exact=True)).to_be_visible();fill('rv-reason',REASON);p.keyboard.press('Escape');assert len(sent)==4;p.locator(f'[data-id="{UN}"]').click();fill('rv-reason',REASON);click('rv-ok');expect(p.locator(f'[data-id="{UN}"]')).to_have_count(0);choose('un-status','settled');expect(p.get_by_text(REASON,exact=True)).to_be_visible()
    tab('workers');choose('tx-entity',EMP);choose('tx-type','wage_accrual');choose('tx-cash','cash');fill('tx-amount','150');click('save-tx');cleared('tx-amount')
    tab('owners');choose('tx-entity',OWNER);choose('tx-type','capital_contribution');choose('tx-cash','bank');fill('tx-amount','250');click('save-tx');cleared('tx-amount')
    tab('discount');choose('ds-sup','supplier');fill('ds-amount','15');click('save-discount');cleared('ds-amount')
    tab('reverse');choose('rv-kind','expenses');expect(p.get_by_text('موزَّع على التكلفة: لا يُعكس')).to_be_visible();expect(p.locator(f'[data-id="{LANDED}"], [data-id="{REV}"]')).to_have_count(0)
    p.locator(f'[data-id="{DOC}"]').click();fill('rv-reason',REASON);p.locator('dialog .mk-work-section-head').click();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000);assert p.locator('#rv-ok').evaluate('''e=>{const L=k=>{const a=k.match(/[\\d.]+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};const c=getComputedStyle(e),l=[L(c.color),L(c.backgroundColor)].sort((x,y)=>y-x);return(l[0]+.05)/(l[1]+.05)}''')>=4.5; p.screenshot(path=out/f'legacy-finance-reversal-{theme}.png',animations='disabled');click('rv-ok');expect(p.locator('#rv-ok')).to_have_count(0);expect(p.locator(f'[data-id="{DOC}"]')).to_have_count(0)
    assert state['checks']==['expense','transfer','unitemized_sale','settle_unitemized','employee_tx','owner_tx','supplier_discount','reverse_document'];assert not errors,errors;c.close()
    for role in ['reverse','denied']:
        c,p,calls,errors,sent,state=setup(b,origin,theme,role);expect(p.locator('[data-tab=expense]')).to_have_count(0)
        if role=='reverse':expect(p.locator('#rv-kind')).to_be_visible()
        else:expect(p.get_by_role('alert')).to_contain_text('ما عندك صلاحية لعرض عمليات الحسابات.')
        assert not errors and not sent,(errors,sent);c.close()

if __name__=='__main__':
 out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
     with sync_playwright() as pw:
         b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);origin=f'http://127.0.0.1:{server.server_port}'
         for theme in ['light','dark']:suite(b,origin,theme,out)
         b.close()
     print('Legacy Finance: expenses, transfers and rejects, unitemized and settlement, worker, owner, supplier discount, reversal limits and role scope passed in both themes.')
 finally:server.shutdown()
