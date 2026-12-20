"""Purchase pilot against loopback only; no external traffic or real data."""
from pathlib import Path
import functools,importlib.util,sys,threading
from datetime import datetime,timezone
from http.server import ThreadingHTTPServer
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('sale',Path(__file__).with_name('mikyal-sale-browser.py'));old=importlib.util.module_from_spec(sp);sp.loader.exec_module(old)
BIZ=old.BIZ

def setup(b,origin,width=390,mode='light',role='buyer',register=False,supplier_pay=False,accounts=False,inventory=False,profile=False,height=920,hook=None,extra_perms=None,inventory_reports=False):
    inventory=inventory or profile
    c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,service_workers='allow',reduced_motion='reduce',timezone_id='Asia/Hebron');calls=[];errors=[];sent=[];known={};harness={'reject':False,'drop':False,'zero':False,'list_error':False,'detail_currency':'ILS','detail_status':'posted','revision_error':False,'debts_error':False,'debts_empty':False,'statement_error':False,'statement_empty':False,'statement_metadata_error':False,'inventory_error':False,'inventory_cost_error':False,'inventory_quantity_changed':False,'inventory_report_error':False,'inventory_report_link_error':False,'receipt_open_error':False,'receipt_open':260,'receipt_two':False,'reject_payment':False,'mark_revisions':False,'meta_error':False,'catalog':{k:{} for k in ('products','product_units','product_barcodes','product_suppliers')}}
    perms=['purchases.create','sync.use','reports.view'] if role=='buyer' else (['purchases.create','sync.use','reports.view','catalog.manage'] if role=='manager' else ['sync.use'])
    if inventory and role!='denied':perms+=['inventory.adjust']+(['reports.view_cost'] if role=='manager' else [])
    if supplier_pay:perms+=['finance.manage','documents.edit']
    if accounts and supplier_pay:perms+=['sales.create']
    if extra_perms:perms+=extra_perms
    def route(r):
        u=urlparse(r.request.url)
        if not r.request.url.startswith(origin+'/'):
            errors.append('external');r.abort();return
        if u.path=='/config.json':r.fulfill(json={'supabaseUrl':origin+'/stub','supabaseAnonKey':'fixture-only'});return
        if not u.path.startswith('/stub/'):r.continue_();return
        k=u.path.rsplit('/',1)[-1];d=r.request.post_data_json or {};calls.append((k,d))
        if hook and hook(r,k,d,u,perms,sent,tstate=harness):return
        if k=='my_businesses':reply=[{'id':BIZ,'name':'ساحة الاختبار','currency':'ILS'}]
        elif k=='sync_pull':
            if inventory and harness['inventory_error']:r.fulfill(status=503,json={'message':'inventory unavailable'});return
            reply=old.pull('ar',perms);reply['parties'][1].update(name='توريد الوادي',phone='05X XXX XXXX');reply['product_units'][0]['default_purchase_price']=16;reply['product_units'][-1]['default_purchase_price']=96;reply['product_units'][1]['default_purchase_price']=28
            if accounts:
                reply['parties'] += [{'id':'c4959ea7-cc03-4919-9484-99028f08ac3b','name':'توريدات الوادي','party_type':'supplier','business_id':BIZ},{'id':'750bab42-0986-40b6-b720-921127f33715','name':'متجر الساحة','party_type':'customer','business_id':BIZ}];reply['cash_accounts'][0]['name']='الصندوق الرئيسي'
            if inventory:
                reply['products']=[{**row,'reorder_level_base':0} for row in reply['products'] if row['id'] in ('rice','oil','lentils','foreign')]
                for row in reply['products']:
                    if row['id']=='rice':row.update(sku='RCE-001',category_id='food',reorder_level_base=5)
                    if row['id']=='oil':row.update(name='زيت زيتون',sku='OIL-004',category_id='food',reorder_level_base=12)
                    if row['id']=='lentils':row.update(name='طحين أبيض',sku='FLR-012',category_id='food',reorder_level_base=2)
                for unit in reply['product_units']:
                    if unit['id']=='rice-base':unit['default_sale_price']=24
                    if unit['id']=='rice-case':unit.update(conversion_to_base=5,default_sale_price=120)
                    if unit['id']=='oil-base':unit['unit_name']='عبوة'
                reply['stock']=[dict(product_id=i,warehouse_id=w,qty_base=q) for i,w,q in [('rice','warehouse',48),('oil','warehouse',12),('lentils','warehouse',24),('rice','secondary',7)]]
                reply['product_barcodes']=[dict(id='barcode-1',business_id=BIZ,product_id='rice',product_unit_id='rice-base',barcode='629000000123')]
                reply['product_categories']=[dict(id='food',business_id=BIZ,name='مواد غذائية')];reply['warehouses'].append(dict(id='secondary',business_id=BIZ,name='المستودع الثاني',is_default=False))
            if profile:
                reply['warehouses']=reply['warehouses'][:1];reply['stock']=[v for v in reply['stock'] if v['warehouse_id']=='warehouse'];reply['product_barcodes'].append(dict(id='barcode-2',business_id=BIZ,product_id='rice',product_unit_id='rice-case',barcode='629000000130',barcode_kind='supplier'));reply['product_barcodes'][0]['barcode_kind']='standard'
                for u in reply['product_units']:
                    if u['id']=='rice-case':u['conversion_to_base']=12
                    if u['id']=='rice-base':u['default_sale_price']=10
            for table,rows in harness['catalog'].items():reply.setdefault(table,[]).extend(rows.values())
        elif k=='report_debts' and accounts:
            assert d=={'p_business':BIZ},d
            if harness['debts_error']:r.fulfill(status=500,json={'message':'fixture debts failed'});return
            reply=[] if harness['debts_empty'] else [{'party_id':'750bab42-0986-40b6-b720-921127f33715','name':'متجر الساحة','type':'customer','balance':1180},{'party_id':'261bf78e-f88a-4dae-ab47-1a0c9557ef64','name':'متجر النخيل','type':'customer','balance':450},{'party_id':'c4959ea7-cc03-4919-9484-99028f08ac3b','name':'توريدات الوادي','type':'supplier','balance':-1056},{'party_id':'c1209ffb-c90a-4360-9f4a-7fe8645516d5','name':'توريدات الشمال','type':'supplier','balance':-620},{'party_id':'ffcf62c3-9b9c-470a-97ec-65bb387e2e49','name':'مؤسسة مشتركة','type':'both','balance':30}]
        elif k=='parties' and accounts:
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['select']==['id,business_id,name,party_type'],q
            pid=q['id'][0].removeprefix('eq.');parties={'c4959ea7-cc03-4919-9484-99028f08ac3b':('توريدات الوادي','supplier'),'750bab42-0986-40b6-b720-921127f33715':('متجر الساحة','customer')};reply=[{'id':pid,'business_id':BIZ,'name':parties[pid][0],'party_type':parties[pid][1]}] if pid in parties else []
        elif k=='report_profit_by_product' and profile:
            assert 'reports.view_cost' in perms and d['p_business']==BIZ
            reply=[dict(product_id='rice',qty_base=38,sales=380,cogs=286,profit=94)] if d['p_to']=='2026-12-19' else []
        elif k=='report_item_movement' and profile:
            assert 'reports.view_cost' in perms and d['p_business']==BIZ and d['p_product']=='rice',d
            reply=dict(opening_qty=40,rows=[dict(date='2026-12-19',type='purchase_receipt',qty=24,source='purchase_invoices',source_id='953ffcbe-99a2-4d14-ab1c-311bb8844042'),dict(date='2026-12-19',type='sale_issue',qty=-24,source='sales_invoices',source_id='fe92b7c6-43e2-4871-ae37-82e1c1334253'),dict(date='2026-12-19',type='customer_return',qty=10,source='sales_returns'),dict(date='2026-12-19',type='damage',qty=-2,source='inventory_damages')] if d['p_from']<='2026-12-19'<=d['p_to'] else [])
        elif k=='product_supplier_summary' and profile:
            assert d=={'p_business':BIZ,'p_product':'rice'},d
            reply=[dict(supplier='توريدات الوادي',last_supply_date='2026-12-19',last_unit_price=96,last_unit_id='rice-case',last_price_per_base=8,total_qty_base=72,invoice_count=2)]
        elif k in ('sales_invoices','purchase_invoices') and profile and parse_qs(u.query).get('select')==['id,business_id,status,doc_no,document_date']:
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['limit']==['1'];sale=k=='sales_invoices';ident='fe92b7c6-43e2-4871-ae37-82e1c1334253' if sale else '953ffcbe-99a2-4d14-ab1c-311bb8844042';assert q['id']==['in.('+ident+')'],q
            reply=[dict(id=ident,business_id=BIZ,status='posted',doc_no='S-01042' if sale else 'P-00322',document_date='2026-12-19')]
        elif k=='report_counts_damage' and inventory:
            assert 'reports.view_cost' in perms and d['p_business']==BIZ,d
            if harness['inventory_report_error']:r.fulfill(status=503,json={'message':'counts failed'});return
            reply=dict(counts=[dict(count_no='CNT-018',date='2026-12-16',type='periodic',product='طحين أبيض',system=25,counted=24,diff=-1)] if d['p_from']<='2026-12-16'<=d['p_to'] else [],damage=[dict(date='2026-12-19',product='أرز بسمتي',qty=2,type='damage',reason='تلف عبوة داخل المخزن')] if d['p_from']<='2026-12-19'<=d['p_to'] else [])
        elif k=='damage_events' and inventory:
            q=parse_qs(u.query);assert 'reports.view_cost' in perms and q['business_id']==['eq.'+BIZ] and q['and']==['(event_date.gte.2026-12-01,event_date.lte.2026-12-19)'],q
            if harness['inventory_report_link_error']:r.fulfill(status=503,json={'message':'damage links failed'});return
            pr='b4ab0d9a-71e2-4e72-bba7-9b9322c95c82';reply=[dict(id='47f4496f-7002-467f-bf6c-438ba18a270d',business_id=BIZ,product_id=pr,event_date='2026-12-19',quantity_base=2,event_type='damage',reason='تلف عبوة داخل المخزن',products=dict(id=pr,business_id=BIZ,name='أرز بسمتي',is_active=True))]
        elif k=='report_stock' and inventory:
            assert 'reports.view_cost' in perms and d['p_business']==BIZ and d['p_warehouse'] in ('warehouse','secondary',None),d
            if harness['inventory_cost_error']:r.fulfill(status=502,json={'message':'cost unavailable'});return
            scope=d['p_warehouse'] or ('warehouse' if profile else None);oil_cost=(288,24) if inventory_reports else (28000,2333.333333);rows=([('rice',48,888,18.5),('oil',12,*oil_cost),('lentils',24,2352,98)] if scope=='warehouse' else [('rice',7,140,20),('oil',0,0,None),('lentils',0,0,None)] if scope=='secondary' else [('rice',55,1028,18.690909),('oil',12,*oil_cost),('lentils',24,2352,98)])
            reply=[dict(product_id=i,qty_base=q+(1 if harness['inventory_quantity_changed'] else 0),value=v,avg_unit_cost=a) for i,q,v,a in rows]
        elif k=='report_cash_movement' and accounts:reply=[{'cash_account_id':'cash','closing':500,'account':'الصندوق الرئيسي','opening':500,'in':0,'out':0}]
        elif k=='report_party_statement' and accounts:
            assert d['p_business']==BIZ and d['p_party'] in ('c4959ea7-cc03-4919-9484-99028f08ac3b','750bab42-0986-40b6-b720-921127f33715'),d
            if harness['statement_error']:r.fulfill(status=500,json={'message':'fixture ledger failed'});return
            supplier=d['p_party']=='c4959ea7-cc03-4919-9484-99028f08ac3b';a=-860 if supplier else 920;b=-1056 if supplier else 1180
            sale_id='fe92b7c6-43e2-4871-ae37-82e1c1334253';purchase_id='953ffcbe-99a2-4d14-ab1c-311bb8844042';pay_id='171af117-6372-4790-a2c7-5108521e2692' if supplier else '3748caac-411d-4524-9db2-12ed468851fe'
            rows=[{'date':'2026-12-19','memo':'فاتورة شراء P-00322' if supplier else 'فاتورة بيع S-01042','source':'purchase_invoices' if supplier else 'sales_invoices','source_id':purchase_id if supplier else sale_id,'debit':0 if supplier else 360,'credit':276 if supplier else 0,'balance':-1136 if supplier else 1280},{'date':'2026-12-19','memo':'دفع PAY-0105' if supplier else 'قبض REC-0012','source':'payments','source_id':pay_id,'debit':80 if supplier else 0,'credit':0 if supplier else 100,'balance':b}]
            if harness.get('statement_custom_memo') and not supplier:rows[1]['memo']='ملاحظة يدوية MIX-08'
            ranged=[] if harness['statement_empty'] or not d['p_from']<='2026-12-19'<=d['p_to'] else rows
            reply={'party_id':d['p_party'],'opening_balance':a,'closing_balance':b if ranged else a,'note':'الرصيد الموجب = الطرف مدين لنا، السالب = نحن مدينون له (أو رصيد دائن للزبون)','rows':ranged}
        elif k in ('payments','purchase_invoices','sales_invoices') and accounts and parse_qs(u.query).get('id',[''])[0].startswith('in.(') and any(x in parse_qs(u.query) for x in ('supplier_id','customer_id','party_id')):
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['limit']==['1'],q
            if harness['statement_metadata_error']:r.fulfill(status=500,json={'message':'fixture linked metadata failed'});return
            pid=q['id'][0][4:-1];part='c4959ea7-cc03-4919-9484-99028f08ac3b' if k=='purchase_invoices' else '750bab42-0986-40b6-b720-921127f33715';
            if k=='payments':
                incoming=pid=='3748caac-411d-4524-9db2-12ed468851fe';party='750bab42-0986-40b6-b720-921127f33715' if incoming else 'c4959ea7-cc03-4919-9484-99028f08ac3b';assert q['party_id']==['eq.'+party] and 'payments_cash_account_id_business_id_fkey' in q['select'][0],q
                reply=[{'id':pid,'business_id':BIZ,'party_id':party,'doc_no':'REC-0012' if incoming else 'PAY-0105','direction':'in' if incoming else 'out','ledger':'customer' if incoming else 'supplier','reversal_of':None,'cash_accounts':{'name':'الصندوق الرئيسي'}}]
            else:
                col='supplier_id' if k=='purchase_invoices' else 'customer_id';assert q[col]==['eq.'+part],q
                reply=[{'id':pid,'business_id':BIZ,col:part,'doc_no':'P-00322' if k=='purchase_invoices' else 'S-01042','status':'posted'}]
        elif k=='report_debts':reply=[] if harness['zero'] else [{'party_id':'supplier','name':'توريد الوادي','type':'supplier','balance':-45}]
        elif k=='sync_apply':
            sent.extend(d['p_ops']);reply=[]
            for op in d['p_ops']:
                assert d['p_business']==BIZ
                x=op['payload'];cat=harness['catalog'];result=None
                if op['type']=='upsert':
                    row={**x['row'],'business_id':BIZ};cat[x['table']][row['id']]=row;result={'id':row['id']}
                elif op['type']=='barcode_add':
                    u=cat['product_units'][x['unit']];row={'id':x['id'],'business_id':BIZ,'product_unit_id':u['id'],'product_id':u['product_id'],'barcode':x['barcode']};cat['product_barcodes'][row['id']]=row;result={'id':row['id'],'status':'ok'}
                if result:
                    reply.append({'op_id':op['op_id'],'status':'processed','result':result});continue
                if supplier_pay and op['type']=='payment':
                    if harness['reject_payment']:reply.append({'op_id':op['op_id'],'status':'conflict','reason':'OVER_ALLOCATION'});continue
                    result={'id':x['id'],'doc_no':'REC-0013' if x['ledger']=='customer' else 'PAY-0105'};known[op['op_id']]=result;reply.append({'op_id':op['op_id'],'status':'processed','result':result});continue
                assert op['type']=='purchase',op
                was=op['op_id'] in known
                if harness['reject']:reply.append({'op_id':op['op_id'],'status':'rejected','reason':'INSUFFICIENT_CASH'});continue
                known[op['op_id']]={'id':x['id'],'doc_no':'P-0091','total':sum(i['qty']*i['price']-i['discount'] for i in x['items'])}
                if harness['drop'] and not was:r.abort();return
                reply.append({'op_id':op['op_id'],'status':'processed','result':known[op['op_id']]})
        elif k=='list_documents':
            assert d['p_kind']=='purchase' and d['p_limit']==15
            if harness['list_error']:r.fulfill(status=500,json={'message':'fixture list failed'});return
            reply=([{'id':'953ffcbe-99a2-4d14-ab1c-311bb8844042','doc_no':'P-00322','date':'2026-12-19','party':'توريدات الوادي','total':276,'outstanding':196},{'id':'c3206d3e-0a18-45fe-a517-a29dd8e85108','doc_no':'P-00321','date':'2026-12-18','party':'توريدات الشمال','total':310,'outstanding':0}] if register else [{'id':'953ffcbe-99a2-4d14-ab1c-311bb8844042','doc_no':'P-0090','date':'2026-12-18','party':'توريد الوادي','total':130,'outstanding':50}]);reply=[x for x in reply if d['p_from']<=x['date']<=d['p_to']];
            if harness['mark_revisions']:
                for x in reply:
                    if x['doc_no']=='P-00321':x.update(doc_no='P-00322~1',party='توريدات الوادي')
        elif k=='open_invoices' and supplier_pay:
            assert d['p_business']==BIZ and d['p_ledger'] in ('supplier','customer')
            reply=[{'id':'953ffcbe-99a2-4d14-ab1c-311bb8844042','doc_no':'P-00322','date':'2026-12-19','total':276,'outstanding':196},{'id':'c3206d3e-0a18-45fe-a517-a29dd8e85108','doc_no':'P-00321','date':'2026-12-18','total':50,'outstanding':50}] if d['p_party'] in ('supplier','c4959ea7-cc03-4919-9484-99028f08ac3b') else []
            if d['p_ledger']=='customer':
                assert d['p_party']=='750bab42-0986-40b6-b720-921127f33715',d
                if harness['receipt_open_error']:r.fulfill(status=502,json={'message':'fixture read unavailable'});return
                reply=([{'id':'60e785a0-d8c8-4331-a77a-94ecd7b96a1e','doc_no':'S-01041','date':'2026-12-18','total':110,'outstanding':45}] if harness['receipt_two'] else [])+([{'id':'fe92b7c6-43e2-4871-ae37-82e1c1334253','doc_no':'S-01042','date':'2026-12-19','total':360,'outstanding':harness['receipt_open']}] if harness['receipt_open'] else [])
        elif k=='get_invoice':
            assert d['p_kind']=='purchase' and d['p_business']==BIZ
            two=d['p_id']=='c3206d3e-0a18-45fe-a517-a29dd8e85108'
            reply={'kind':'purchase','id':d['p_id'],'doc_no':(('P-00322~1' if harness['mark_revisions'] else 'P-00321') if two else 'P-00322') if register else 'P-0090','date':'2026-12-19' if register and not two else '2026-12-18','party':('توريدات الشمال' if two else 'توريدات الوادي') if register else 'توريد الوادي','party_id':'supplier','supplier_invoice_no':None if two else 'SUP-216','subtotal':310 if two else 282 if register else 130,'discount':0 if two or not register else 6,'total':310 if two else 276 if register else 130,'outstanding':0 if two else 196 if register else 50,
                   'items':[{'line_id':'44444444-0000-4000-8000-000000000003','name':'أرز بسمتي','unit':'كرتونة','qty':2,'price':96,'discount':6,'total':186},{'line_id':'44444444-0000-4000-8000-000000000004','name':'زيت زيتون','unit':'عبوات','qty':3,'price':30,'discount':0,'total':90}] if register and not two else [{'line_id':'44444444-0000-4000-8000-000000000003','name':'أرز بسمتي','unit':'كرتونة','qty':2,'price':155 if two else 65,'discount':0,'total':310 if two else 130}]}
        elif k=='purchase_invoices':
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ],q
            first='953ffcbe-99a2-4d14-ab1c-311bb8844042'; second='c3206d3e-0a18-45fe-a517-a29dd8e85108';rows={first:'P-00322' if register else 'P-0090',second:'P-00322~1' if harness['mark_revisions'] else 'P-00321'}
            if q['select']==['id,business_id,doc_no,status,superseded_by']:
                assert q['id'][0].startswith('in.(') and q['id'][0].endswith(')'),q
                if harness['meta_error']:r.fulfill(status=500,json={'message':'fixture metadata failed'});return
                ids=q['id'][0][4:-1].split(',');assert q['limit']==[str(len(ids))]
                reply=[{'id':i,'business_id':BIZ,'doc_no':rows[i],'status':'posted','superseded_by':first if i==second and harness['mark_revisions'] else None} for i in ids if i in rows]
            elif q['select']==['id,business_id,doc_no,document_date,status,currency_code,supersedes,superseded_by,edit_revision']:
                i=q['id'][0].removeprefix('eq.');assert q['limit']==['2']
                reply=[dict(id=i,business_id=BIZ,doc_no=rows[i],status=harness['detail_status'],currency_code=harness['detail_currency'],document_date='2026-12-19',supersedes=None,superseded_by=None,edit_revision=0)]
            else:
                assert q['select']==['id,business_id,doc_no,status,currency_code,superseded_by'] and q['limit']==['2'],q
                i=q['id'][0].removeprefix('eq.');reply=[{'id':i,'business_id':BIZ,'doc_no':rows[i],'status':harness['detail_status'],'currency_code':harness['detail_currency'],'superseded_by':first if i==second and harness['mark_revisions'] else None}] if i in rows else []
        elif k=='list_invoice_revisions':
            if harness['revision_error']:r.fulfill(status=500,json={'message':'fixture history failed'});return
            reply=[]
        elif k=='get_store_settings':reply={'store_name':'ساحة الاختبار','currency_symbol':'ILS'}
        elif k=='get_invoice_for_edit' and supplier_pay:
            reply={'id':d['p_id'],'doc_no':'P-00322','date':'2026-12-19','warehouse_id':'warehouse','party_id':'supplier','notes':None,'invoice_no':'SUP-216','edit_revision':0,'superseded_by':None,'total':276,'has_returns':False,'consumed':False,'items':[{'product_id':'rice','unit_id':'rice-case','qty':2,'price':96,'discount':6},{'product_id':'oil','unit_id':'oil-base','qty':3,'price':30,'discount':0}]}
        else:errors.append(k);r.abort();return
        r.fulfill(json=reply)
    c.route('**/*',route);p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(origin+'/fixture-boot');p.evaluate('''async ([b,t])=>{const d=await import('/js/idb.js');await d.kvSet('session',{access_token:'fixture',expires_at:Date.now()+3600000,user:{id:'fixture-purchase'}});await d.kvSet('device_'+b+':fixture-purchase','purchase-pilot-device');localStorage.setItem('theme',t);}''',[BIZ,mode]);p.clock.set_fixed_time(datetime(2026,12,19,12,tzinfo=timezone.utc));p.goto(origin+'/index.html#/purchases'+('/list' if register else ''));expect(p.locator('.mk-purchase')).to_be_visible(timeout=15000);return c,p,calls,errors,sent,known,harness

def fill(p):
    p.locator('.mp-extra-options summary').first.click();p.locator('#supplier-q').fill('الوادي');p.get_by_role('option',name='توريد الوادي',exact=False).click();expect(p.locator('#purchase-party-balance')).to_contain_text('45.00 ILS');p.locator('.mp-extra-options summary').first.click();p.locator('#invno').fill('SUP-214')
    for code,qty in [('000123450001','2'),('MK-102','3')]:
        p.locator('#mp-open-pick').click();p.locator('#prodsearch').fill(code);p.locator('#prodsearch').press('Enter');p.locator('.mk-purchase .f-qty').last.fill(qty)
    expect(p.locator('#mp-total')).to_have_text('276.00 ILS')
    p.locator('.mp-pay-options summary').click();p.locator('#pay-mode').get_by_role('button',name='دفع جزئي').click();p.locator('.p-cash').first.select_option('cash');p.locator('.p-amt').first.fill('30');p.locator('#add-pay').click();p.locator('.p-cash').last.select_option('bank');p.locator('.p-amt').last.fill('50');expect(p.locator('#mp-paid')).to_have_text('80.00 ILS');expect(p.locator('#mp-due')).to_have_text('196.00 ILS')

def product(b,origin,out,mode):
    c,p,calls,err,sent,known,check=setup(b,origin,mode=mode,role='manager');fill(p)
    p.evaluate("import('/js/sync.js').then(s=>s.flush())");expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.locator('#mp-open-pick').click();p.locator('#pick-new').scroll_into_view_if_needed();p.evaluate('document.activeElement.blur()');p.screenshot(path=out/f'add-cta-{mode}.png',animations='disabled')
    p.locator('#prodsearch').fill('0629000000130');p.locator('#prodsearch').press('Enter');dlg=p.get_by_role('dialog',name='صنف جديد');expect(dlg).to_be_visible();expect(dlg.locator('.u-bc')).to_have_value('0629000000130');expect(dlg.locator('#p-name')).to_have_value('')
    dlg.locator('#p-name').fill('عدس بلدي');dlg.locator('.mp-product-more summary').click();dlg.locator('#p-brand').fill('الوادي');dlg.locator('.mp-product-more summary').click();dlg.locator('#p-notes').fill('حبة صغيرة، عبوة 1 كغ');dlg.locator('#p-buyprice').fill('8');dlg.locator('#p-buyqty').fill('3');dlg.locator('.u-name').first.fill('كيس');dlg.locator('.u-price').first.fill('12');dlg.locator('.u-buy').first.fill('9');dlg.locator('#add-unit').click()
    dlg.locator('.u-name').nth(1).fill('كرتونة');dlg.locator('.u-conv').fill('12');dlg.locator('.u-price').nth(1).fill('132');dlg.locator('.u-bc').nth(1).fill('0629000000131');dlg.locator('#add-supplier').click();expect(dlg.locator('.ps-sup')).to_have_value('supplier');dlg.locator('.ps-unit').select_option(label='كرتونة');dlg.locator('.ps-price').fill('96');dlg.locator('.ps-sku').fill('VAL-101')
    p.evaluate('document.activeElement.blur()');dlg.evaluate('(d) => { d.scrollTop=0 }');p.screenshot(path=out/f'product-identity-{mode}.png',animations='disabled');dlg.evaluate("d=>{const a=d.querySelector('.u-bc');d.scrollTop+=a.getBoundingClientRect().top-d.getBoundingClientRect().top-415}");p.screenshot(path=out/f'product-units-{mode}.png',animations='disabled');dlg.locator('.ps-price').scroll_into_view_if_needed();p.screenshot(path=out/f'product-supplier-{mode}.png',animations='disabled')
    assert dlg.locator('.ps-row').evaluate("""row=>{const a=row.querySelector('.ps-sku'),b=row.querySelector('.ps-price');return Math.abs(a.getBoundingClientRect().top-b.getBoundingClientRect().top)<=1;}""")
    assert dlg.locator('#save-product').evaluate("e=>e.getBoundingClientRect().bottom <= innerHeight-8")
    selected_unit=dlg.locator('.ps-unit').input_value();dlg.locator('#save-product').click();expect(dlg).to_be_hidden(timeout=12000);expect(p.locator('#invno')).to_have_value('SUP-214');expect(p.locator('.mp-board-line').last).to_contain_text('عدس بلدي');expect(p.locator('.f-price').last).to_have_value('8.00');expect(p.locator('.f-qty').last).to_have_value('3');expect(p.locator('#mp-total')).to_have_text('300.00 ILS');expect(p.locator('#mp-paid')).to_have_text('80.00 ILS')
    p.wait_for_function("import('/js/sync.js').then(async s => !s.state.flushing && !(await s.list()).some(o=>o.status==='pending' || o.status==='sending'))")
    stored=check['catalog'];pr=next(iter(stored['products'].values()));assert pr['notes']=='حبة صغيرة، عبوة 1 كغ' and pr['brand']=='الوادي',pr
    u=stored['product_units'][selected_unit];assert u['default_sale_price']==132 and u['conversion_to_base']==12,u
    assert next(v for v in stored['product_units'].values() if v['is_base'])['default_purchase_price']==9,stored['product_units']
    supplier=next(iter(stored['product_suppliers'].values()));assert supplier['contract_price']==96 and supplier['preferred_unit_id']==selected_unit,supplier
    assert {v['barcode'] for v in stored['product_barcodes'].values() if v['product_id']==pr['id']}=={'0629000000130','0629000000131'},stored['product_barcodes']
    assert not known and not err,err
    expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.locator('.mp-board-line').last.scroll_into_view_if_needed();p.screenshot(path=out/f'product-added-{mode}.png',animations='disabled');c.close()

def main(b,origin,out):
    for width,mode in [(320,'light'),(390,'light'),(390,'dark'),(1400,'dark')]:
        c,p,calls,err,sent,known,check=setup(b,origin,width,mode);fill(p);tag=f'{width}-{mode}';expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.evaluate('document.activeElement.blur()');p.locator('.mk-purchase h1').scroll_into_view_if_needed();p.screenshot(path=out/f'draft-{tag}.png',animations='disabled');p.locator('.mp-metrics').scroll_into_view_if_needed();p.screenshot(path=out/f'summary-{tag}.png',animations='disabled');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tag
        p.locator('#save-purchase').click();dlg=p.get_by_role('dialog',name='راجع فاتورة الشراء');expect(dlg).to_contain_text('SUP-214');expect(dlg).to_contain_text('196.00 ILS');expect(dlg).to_contain_text('كرتونة');expect(dlg).to_contain_text('صندوق المبيعات');expect(dlg).not_to_contain_text('null');assert not sent
        p.screenshot(path=out/f'review-{tag}.png',animations='disabled');p.keyboard.press('Escape');expect(dlg).to_be_hidden();assert not sent and not err,(tag,err);c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);p.evaluate('navigator.serviceWorker.ready');p.wait_for_function('navigator.serviceWorker.controller!==null');c.set_offline(True)
    p.locator('#save-purchase').click();p.locator('#mp-confirm').click();expect(p.locator('#mp-result')).to_have_attribute('data-state','queued');assert not sent;expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5500);p.locator('#mp-result').scroll_into_view_if_needed();p.screenshot(path=out/'queued.png',animations='disabled');check['drop']=True;c.set_offline(False)
    expect(p.locator('#mp-result')).to_have_attribute('data-state','posted',timeout=15000);expect(p.locator('#mp-result')).to_contain_text('P-0091');expect(p.locator('#mp-result')).not_to_contain_text('null');assert len(known)==1 and len(sent)>=2
    payload=sent[0]['payload'];assert payload['supplier_id']=='supplier' and payload['invoice_no']=='SUP-214' and payload['warehouse_id']=='warehouse';assert [i['unit_id'] for i in payload['items']]==['rice-case','oil-base'];assert payload['payments']==[{'cash_account_id':'cash','amount':30},{'cash_account_id':'bank','amount':50}];assert len({v['op_id'] for v in sent})==1
    p.locator('#mp-result').scroll_into_view_if_needed();p.screenshot(path=out/'posted.png',animations='disabled');p.get_by_role('tab',name='الفواتير المسجّلة').click();p.get_by_role('button',name='عرض/طباعة',exact=False).click();expect(p.locator('#invoice')).to_contain_text('P-0090');p.get_by_role('button',name='إجراءات',exact=True).click();expect(p.get_by_role('button',name='المرتجع',exact=True)).to_be_visible();expect(p.get_by_role('button',name='معاينة الطباعة')).to_be_visible();assert not err,err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);check['reject']=True;p.locator('#save-purchase').click();p.locator('#mp-confirm').click();expect(p.locator('#mp-result')).to_have_attribute('data-state','rejected');expect(p.locator('#invno')).to_have_value('SUP-214');assert not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin,role='denied');expect(p.locator('.mk-purchase')).to_contain_text('ما قدرنا نثبت صلاحية الشراء');expect(p.locator('#save-purchase')).to_have_count(0);assert not sent and not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin,role='manager');check['zero']=True;p.locator('.mp-extra-options summary').first.click();p.locator('#supplier-q').fill('05X');p.get_by_role('option',name='توريد الوادي',exact=False).click();expect(p.locator('#purchase-party-balance')).to_have_text('صافي رصيد الجهة: صفر حسب التقرير.');p.locator('#mp-open-pick').click();p.locator('#prodsearch').fill('000123450001');p.locator('#prodsearch').press('Enter');p.locator('.mp-line-options').click();details=p.locator('.unit-details summary');expect(details).to_be_visible();details.click();expect(p.locator('.unit-details .ud-buyv').first).to_be_visible();assert not sent and not err;c.close()
    c,p,calls,err,sent,known,check=setup(b,origin);fill(p);p.locator('#add-pay').click();p.locator('#save-purchase').click();expect(p.locator('#mp-validation')).to_contain_text('مبلغاً موجباً');assert not sent and not err;p.locator('#mp-open-pick').click();expect(p.locator('#pick-new')).to_have_count(0);c.close()
    for mode in ('light','dark'):product(b,origin,out,mode)
    print('Purchase browser passed: mobile/desktop light/dark, review, supplier and barcode/unit, split payments, separate supplier reference, queued/posted/rejected, idempotent reconnect, permission gate and legacy actions.')

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(old.Handler,directory=str(old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);main(b,f'http://127.0.0.1:{server.server_port}',out);b.close()
    finally:server.shutdown()
