"""Catalog actions in a live sale draft, fixture-only. No invoice is submitted."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
create='صنف جديد في الكتالوج';link='ربط الباركود بصنف موجود';title='فاتورة بيع جديدة'

def run(browser,mode,role):
    tables={}; user_can_edit=role=='manager'
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',perms)
            next(row for row in reply['parties'] if row['id']=='supplier')['name']='مورد الأرز'
            for row in reply['products']:
                row['status']={'oil':'no_sale','lentils':'no_purchase','sugar':'paused'}.get(row['id'],'active')
            reply['product_barcodes'].append(dict(id='off-code',business_id=t.BIZ,product_id='oil',product_unit_id='oil-base',barcode='1234567890123'))
            for key,updated in tables.items():
                vals={v['id']:v for v in reply.get(key,[])}
                for id,row in updated.items(): vals[id]={**vals.get(id,{}),**row}
                reply[key]=list(vals.values())
            r.fulfill(json=reply);return True
        if k=='sync_apply':
            assert user_can_edit and d['p_business']==t.BIZ
            result=[]
            for op in d['p_ops']:
                sent.append(op);p=op['payload'];x={}
                if op['type']=='upsert':
                    assert p['table'] in ['products','product_units'],p
                    assert 'default_purchase_price' not in p['row'],p
                    table=tables.setdefault(p['table'],{});i=p['row']['id'];table[i]={**table.get(i,{}),**p['row'],'business_id':t.BIZ};x={'id':i}
                elif op['type']=='barcode_add':
                    fid=p['unit'];pid='rice' if fid=='rice-case' else tables['product_units'][fid]['product_id'];i=p['id'];table=tables.setdefault('product_barcodes',{})
                    if p['barcode']=='7345600000099':x={'status':'conflict','existing_product_id':'rice'}
                    else:table[i]=dict(id=i,business_id=t.BIZ,product_id=pid,product_unit_id=fid,barcode=p['barcode'],supplier_id=p['supplier'],barcode_kind=p['kind']);x={'status':'ok','id':i}
                else:raise AssertionError(op)
                result.append({'op_id':op['op_id'],'status':'processed','result':x})
            r.fulfill(json=result);return True
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=mode,role=role,extra_perms=['sales.create'],height=880,hook=hook)
    p.set_default_timeout(5500);p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess")
    p.evaluate("location.hash='#/sales'");s=p.locator('.mk-sale-board');expect(s.get_by_role('heading',name=title)).to_be_visible()
    s.locator('.ms-detail-fields select').first.select_option('customer')
    add=s.get_by_role('button',name='إضافة صنف',exact=True)
    def query(value):
        add.click();picker=s.locator('.ms-item-picker');q=picker.locator('#ms-search');q.fill(value);return picker,q
    pick,q=query('1234567890123');expect(pick.get_by_text('هذا الصنف مش متاح للبيع.')).to_be_visible();expect(pick.get_by_role('button',name=link)).to_have_count(0);q.press('Enter');expect(s.locator('.ms-line')).to_have_count(0);pick.locator('[data-sheet-close]').click();expect(pick).to_have_count(0)
    pick,q=query('زيت زيتون بكر');expect(pick.get_by_text('هذا الصنف مش متاح للبيع.')).to_be_visible();expect(pick.get_by_role('button',name=create)).to_have_count(0);pick.locator('[data-sheet-close]').click();expect(pick).to_have_count(0)
    pick,q=query('عدس');q.press('Enter'); expect(s.locator('.ms-line').first).to_contain_text('عدس أحمر')
    first=s.locator('.ms-line').first;first.get_by_role('textbox').nth(0).fill('3');first.get_by_role('textbox').nth(1).fill('21')
    pick,q=query('مربى اختبار');expect(pick.get_by_role('button',name=create)).to_have_count(int(user_can_edit));
    if not user_can_edit:
        q.fill('7345600000001');expect(pick.get_by_role('button',name=link)).to_have_count(0);pick.locator('[data-sheet-close]').click();expect(pick).to_have_count(0);expect(first.get_by_role('textbox').nth(0)).to_have_value('3');assert not ops and not errors;c.close();return
    pick.get_by_role('button',name=create).click();dlg=p.get_by_role('dialog').filter(has_text='صنف جديد');expect(dlg.locator('#p-name')).to_have_value('مربى اختبار');expect(dlg.locator('.u-buy')).to_have_count(0)
    dlg.locator('#mk-catalog-editor-title').click();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'legacy-sale-catalog-create-{mode}.png',animations='disabled')
    dlg.locator('.u-name').fill('مرطبان');dlg.locator('.u-price').fill('15');dlg.locator('#save-product').click();expect(s.locator('.ms-line')).to_have_count(2);expect(first.get_by_role('textbox').nth(0)).to_have_value('3');expect(first.get_by_role('textbox').nth(1)).to_have_value('21')
    s.locator('.ms-fast summary').click();s.get_by_role('button',name='تعديل بيانات الصنف: مربى اختبار').click();dlg=p.get_by_role('dialog').filter(has_text='تعديل صنف');expect(dlg.locator('#p-name')).to_have_value('مربى اختبار');dlg.locator('#p-name').fill('مربى تين');dlg.locator('.u-price').fill('17');dlg.locator('#save-product').click();expect(s.locator('.ms-line').nth(1)).to_contain_text('مربى تين');expect(s.locator('.ms-line').nth(1).get_by_role('textbox').nth(1)).to_have_value('15')
    for code,conflict in [('7345600000001',False),('7345600000099',True)]:
        pick,q=query(code);pick.get_by_role('button',name=link).click();dlg=p.get_by_role('dialog').filter(has_text=link);dlg.locator('#lk-search').fill('أرز');dlg.locator('#lk-search').press('Enter');dlg.locator('#lk-unit').select_option('rice-case');dlg.locator('#lk-sup').select_option('supplier')
        if not conflict:
            expect(p.locator('#toasts .toast')).to_have_count(0,timeout=7500)
            dlg.get_by_role('heading').click();p.evaluate('scrollTo(0,0)');p.screenshot(path=out/f'legacy-sale-barcode-link-{mode}.png',animations='disabled')
        dlg.locator('#lk-save').click();expect(dlg).to_be_hidden()
        if conflict:expect(p.locator('#toasts')).to_contain_text('سُجّل');expect(s.locator('.ms-line')).to_have_count(3)
        else:expect(s.locator('.ms-line')).to_have_count(3);expect(s.locator('.ms-line').last.locator('select')).to_have_value('rice-case')
    expect(first.get_by_role('textbox').nth(0)).to_have_value('3');expect(first.get_by_role('textbox').nth(1)).to_have_value('21');expect(s.locator('.ms-detail-fields select').first).to_have_value('customer')
    codes={x['barcode_kind']:x for x in tables['product_barcodes'].values()};assert set(codes)=={'internal','supplier'},tables
    internal=codes['internal']['barcode'];assert len(internal)==13 and internal.isdigit() and sum(int(n)*(1 if i%2==0 else 3) for i,n in enumerate(internal))%10==0,internal
    supply=codes['supplier'];assert supply['barcode']=='7345600000001' and supply['supplier_id']=='supplier' and supply['product_unit_id']=='rice-case',supply
    assert len([x for x in ops if x['type']=='barcode_add'])==3 and not errors,errors
    c.close()

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for mode in ['light','dark']:
            for role in ['manager','buyer']:run(browser,mode,role)
        browser.close()
    print('Sale catalog: stock status filters, create/edit/link/collision, scoped roles and existing draft retained in both themes.')
finally:server.shutdown()
