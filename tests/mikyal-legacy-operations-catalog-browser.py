"""Party, cash account, warehouse and expense/category settings, no real records."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ

def run(browser,theme,role,lang='ar'):
    L=lambda ar,en:en if lang=='en' else ar
    def localize(code):p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",code)
    state={}; accounting={'cash':'USD','bank':'ILS','closed':'ILS'}; unavailable=False
    def hook(r,k,d,url,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',perms)
            for row in reply['products']:
                if row['id']=='rice':row['category_id']='cat-food'
            reply['warehouses'][0].update(code='WH-A',name='المخزن');reply['warehouses'].append(dict(id='secondary',business_id=B,code='WH-B',name='المخزن',is_default=False,is_active=True))
            reply['product_categories']=[dict(id='cat-food',name='مواد أساسية',business_id=B)]
            reply['expense_categories']=[dict(id='shipping',name='مواصلات',is_landed_cost=True,business_id=B),dict(id='office',name='مصاريف مكتب',is_landed_cost=False,business_id=B)]
            reply['cash_accounts'][0].update(account_type='cash');reply['cash_accounts'][1].update(account_type='bank');reply['cash_accounts'].append(dict(id='closed',name='الحساب القديم',account_type='other',is_active=False))
            for key,changes in state.items():
                rows={x['id']:x for x in reply.get(key,[])}
                for i,x in changes.items():rows[i]={**rows.get(i,{}),**{k:v for k,v in x.items() if k!='currency_code'}}
                reply[key]=list(rows.values())
            r.fulfill(json=reply);return True
        if k=='cash_accounts':
            assert 'finance.manage' in perms;q=parse_qs(url.query)
            assert q['business_id']==['eq.'+B] and q['select']==['id,business_id,currency_code'] and q['limit']==['2'],q
            i=q['id'][0].removeprefix('eq.');assert i in accounting
            if unavailable:r.fulfill(status=503,json={'message':'currency source unavailable'});return True
            r.fulfill(json=[dict(id=i,business_id=B,currency_code=accounting[i])]);return True
        if k=='sync_apply':
            assert d['p_business']==B;reply=[]
            for op in d['p_ops']:
                assert op['type']=='upsert';sent.append(op);x=op['payload'];table=x['table'];row=x['row'];i=row['id']
                assert ('finance.manage' if table in ['cash_accounts','expense_categories'] else 'catalog.manage') in perms
                if table=='expense_categories':assert type(row['is_landed_cost']) is bool,row
                if table=='cash_accounts':
                    if i in accounting:assert 'currency_code' not in row,row
                    else:assert row['currency_code']=='ILS';accounting[i]=row['currency_code']
                state.setdefault(table,{})[i]={**state.get(table,{}).get(i,{}),**row,'business_id':B};reply.append({'op_id':op['op_id'],'status':'processed','result':{'id':i}})
            r.fulfill(json=reply);return True
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=theme,role='manager' if role in ['owner','catalog'] else 'buyer',extra_perms=['sales.create']+(['finance.manage'] if role=='owner' else []),height=920,hook=hook)
    p.set_default_timeout(6000);p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/items'}",lang);expect(p.locator('#plist-q')).to_be_visible()
    def tab(name):p.locator(f'[data-tab={name}]').click()
    dlg=p.get_by_role('dialog')
    def capture(key):
        if role!='owner':return
        expect(p.locator('#toasts .toast')).to_have_count(0,timeout=7500)
        dlg.get_by_role('button',name=L('إغلاق','Close')).focus();expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'catalog-admin-{key}-{lang}-{theme}.png',animations='disabled')
    def save(table,row_id=None):
        old=len(ops);p.locator('#entity-save').click();expect(dlg).to_be_hidden();p.wait_for_function("async()=>!(await (await import('/js/sync.js')).list()).some(o=>['pending','sending'].includes(o.status))");expect(p.locator('#plist-q')).to_be_visible();assert len(ops)==old+1 and ops[-1]['payload']['table']==table,(old,len(ops),table,ops[old:]);(p.wait_for_function("!document.querySelector('.modal-bg')"));
        if row_id is not None:assert ops[-1]['payload']['row']['id']==row_id
        return ops[-1]['payload']['row']['id']
    tab('more');expect(p.get_by_text('مواد أساسية')).to_be_visible();count_row=p.get_by_role('row').filter(has_text='مواد أساسية');expect(count_row).to_contain_text('1')
    assert p.locator('#wh-new').count()==int(role!='buyer') and p.locator('#ec-new').count()==int(role=='owner')
    if role=='buyer':assert not ops and not errors;c.close();return
    p.get_by_role('row').filter(has_text='WH-B').get_by_role('button',name=L('تعديل','Edit')).click();expect(dlg.locator('#e-code')).to_have_value('WH-B');dlg.locator('#e-name').fill('المخزن الخلفي');capture('warehouse');save('warehouses','secondary')
    tab('more');expect(p.get_by_role('row').filter(has_text='WH-A')).to_contain_text('المخزن');expect(p.get_by_role('row').filter(has_text='WH-B')).to_contain_text('المخزن الخلفي')
    p.locator('#pc-new').click();dlg.locator('#e-name').fill('مستلزمات تجريبية');capture('product-category');pc=save('product_categories');assert state['product_categories'][pc]['name']=='مستلزمات تجريبية'
    tab('parties');p.locator('#party-new').click();assert dlg.evaluate("""shell=>{const a=shell.querySelector('#e-name'),b=shell.querySelector('#e-party_type'),l=a.previousElementSibling,old=l.textContent;l.textContent='الاسم الكامل للجهة التي نريد تسجيلها في الدفاتر';const same=Math.abs(a.getBoundingClientRect().top-b.getBoundingClientRect().top)<=1;l.textContent=old;return same;}""");dlg.locator('#e-name').fill('متجر السهل');expect(dlg.get_by_text(L('بنفس الاسم','already exists'),exact=False)).to_be_visible();dlg.locator('#e-name').fill('جهة اختبار مزدوجة');dlg.locator('#e-party_type').select_option('both');dlg.locator('#e-phone').fill('0000000');dlg.locator('#e-address').fill('عنوان تجريبي');dlg.locator('#e-notes').fill('ملاحظة للجهة');localize('ar' if lang=='en' else 'en');expect(dlg).to_have_attribute('lang','ar' if lang=='en' else 'en');expect(dlg.locator('#e-name')).to_have_value('جهة اختبار مزدوجة');expect(dlg.locator('#e-notes')).to_have_value('ملاحظة للجهة');expect(dlg.locator('#e-party_type')).to_have_value('both');localize(lang);capture('party');pid=save('parties');assert state['parties'][pid]['party_type']=='both'
    tab('parties');p.locator('#party-flt').select_option('both');row=p.get_by_role('row').filter(has_text='جهة اختبار مزدوجة');expect(row).to_be_visible();row.get_by_role('button',name=L('إيقاف','Deactivate')).click();p.wait_for_function("async()=>!(await (await import('/js/sync.js')).list()).some(o=>['pending','sending'].includes(o.status))");expect(p.locator('#plist-q')).to_be_visible();tab('parties');expect(row).to_have_count(0);p.get_by_text(L('عرض الموقوف','Show inactive')).click();expect(row).to_contain_text(L('موقوف','Inactive'));assert not state['parties'][pid]['is_active']
    if role=='owner':
        tab('accounts');expect(p.locator('#acct-new')).to_be_visible();p.get_by_role('row').filter(has_text='صندوق المبيعات').get_by_role('button',name=L('تعديل','Edit')).click();expect(dlg.locator('#e-currency_label')).to_have_text('USD');capture('currency')
        dlg.locator('#e-name').fill('الصندوق بعد تعديل الاسم');save('cash_accounts','cash');assert accounting['cash']=='USD'
        tab('accounts');unavailable=True;p.get_by_role('row').filter(has_text='الصندوق بعد تعديل الاسم').get_by_role('button',name=L('تعديل','Edit')).click();expect(dlg.locator('#e-currency_label')).to_have_text(L('مش مؤكدة حالياً','Not verified'));capture('currency-unavailable');dlg.locator('#e-name').fill('الصندوق بعد تعديل آمن');save('cash_accounts','cash');unavailable=False;assert accounting['cash']=='USD'
        tab('accounts');p.locator('#acct-new').click();expect(dlg.locator('#e-currency_code')).to_have_value('ILS');dlg.locator('#e-name').fill('محفظة تجريبية');dlg.locator('#e-account_type').select_option('wallet');new=save('cash_accounts');assert accounting[new]=='ILS' and state['cash_accounts'][new]['account_type']=='wallet';tab('accounts');expect(p.get_by_text('الحساب القديم')).to_have_count(0);p.get_by_text(L('عرض الموقوف','Show inactive')).click();expect(p.get_by_text('الحساب القديم')).to_be_visible()
        tab('more');p.get_by_role('row').filter(has_text='مواصلات').get_by_role('button',name=L('تعديل','Edit')).click();expect(dlg.locator('#e-is_landed_cost')).to_have_value('true');dlg.locator('#e-is_landed_cost').select_option('false');save('expense_categories','shipping');assert state['expense_categories']['shipping']['is_landed_cost'] is False
        tab('more');p.locator('#ec-new').click();expect(dlg.locator('#e-is_landed_cost')).to_have_value('false');dlg.locator('#e-name').fill('نقل تجريبي');dlg.locator('#e-is_landed_cost').select_option('true');capture('expense-category');new=save('expense_categories');assert state['expense_categories'][new]['is_landed_cost'] is True
    else:
        tab('accounts');expect(p.locator('#acct-new')).to_have_count(0);expect(p.get_by_role('button',name=L('تعديل','Edit'),exact=True)).to_have_count(0)
    tab('more');p.get_by_role('row').filter(has_text='WH-B').get_by_role('button',name=L('تعديل','Edit')).click();dlg.locator('#e-name').fill('المخزن');save('warehouses','secondary')
    p.evaluate("location.hash='#/sales'");sale=p.locator('.mk-sale-board');expect(sale.get_by_role('heading',name=L('فاتورة بيع جديدة','New sales invoice'))).to_be_visible();expect(sale.locator('.ms-detail-fields option[value=warehouse]')).to_have_text('المخزن (WH-A)');expect(sale.locator('.ms-detail-fields option[value=secondary]')).to_have_text('المخزن (WH-B)');expect(sale.locator('.ms-detail-fields option[value="'+pid+'"]')).to_have_count(0);expect(sale.locator('option[value=closed]')).to_have_count(0)
    assert not errors,errors;c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for lang in sys.argv[2:3] or ('ar','en'):
            for theme in sys.argv[3:4] or ('light','dark'):
                for role in sys.argv[4:5] or ('owner','catalog','buyer'):run(b,theme,role,lang)
        b.close()
    print('Catalog administration: party lifecycle, scoped cash currency, disabled accounts, category count, warehouse identity and landed-cost boolean. Both themes and three permission sets.')
finally:server.shutdown()
