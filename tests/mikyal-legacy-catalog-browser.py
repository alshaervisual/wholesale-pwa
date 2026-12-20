"""Catalog editor, pricing and owner review on a local synthetic instance only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ; SUP='supplier'; ALT='supplier-alt'

def run(browser,theme,owner):
    state={}; conflicts={k:{'id':k,'status':'open','barcode':str(123450000000+kx),'source':'manual','existing_product':'أرز بسمتي','existing_unit':'كيس','attempted_product':'عدس أحمر','attempted_unit':'كيس','attempted_supplier':'المورد الثاني','attempted_kind':'supplier','created_at':'2026-12-19'} for kx,k in enumerate(['keep','move','dismiss'])}; responses=[]
    def hook(r,k,d,url,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',perms);reply['product_categories']=[dict(id='cat-food',name='مواد غذائية',business_id=B)];reply['parties'].extend([dict(id=ALT,name='المورد الثاني',party_type='both',business_id=B)])
            next(row for row in reply['parties'] if row['id']==SUP)['name']='مورد الأرز'
            for row in reply['products']:
                if row['id']=='rice':row.update(category_id='cat-food',status='active',updated_at='2026-12-19T10:01:00Z')
            reply['product_suppliers']=[dict(id='link-1',product_id='rice',supplier_id=SUP,supplier_sku='S-RICE',business_id=B,preferred_unit_id='rice-case',contract_price=85,is_active=True,is_default=True),dict(id='link-2',product_id='rice',supplier_id=ALT,supplier_sku='A-RICE',business_id=B,preferred_unit_id='rice-base',contract_price=18,is_active=True,is_default=False)]
            for key,revised in state.items():
                by_id={row['id']:row for row in reply.get(key,[])}
                for i,row in revised.items():by_id[i]={**by_id.get(i,{}),**row}
                reply[key]=list(by_id.values())
            r.fulfill(json=reply);return True
        if k=='product_supplier_summary':
            assert d==dict(p_business=B,p_product='rice'),d
            r.fulfill(json=[dict(supplier_id=SUP,last_supply_date='2026-12-19',last_unit_id='rice-case',last_unit_price=99,total_qty_base=12,invoice_count=1)]);return True
        if k=='list_barcode_conflicts':
            assert d['p_business']==B and d['p_status'] in ['open','all'];r.fulfill(json=[v for v in conflicts.values() if d['p_status']=='all' or v['status']=='open']);return True
        if k=='resolve_barcode_conflict':
            assert owner and 'users.manage' in perms and d['p_business']==B and d['p_note']=='سبب تجريبي',d
            action=d['p_action'];assert d['p_conflict'] in conflicts and not any(x['p_conflict']==d['p_conflict'] for x in responses),d
            responses.append(d);v=conflicts[d['p_conflict']];v['status']={'keep_existing':'kept_existing','move_to_attempted':'moved','dismiss':'dismissed'}[action];v['resolution_note']=d['p_note'];r.fulfill(json={'status':v['status']});return True
        if k=='sync_apply':
            assert owner and d['p_business']==B;reply=[]
            for op in d['p_ops']:
                sent.append(op);x=op['payload']
                if op['type']=='upsert':
                    assert x['table'] in ['products','product_units','product_suppliers'],x
                    table=state.setdefault(x['table'],{});i=x['row']['id'];candidate={**table.get(i,{}),**x['row'],'business_id':B}
                    if x['table']=='product_units' and 'level_no' in candidate:
                        assert 1 <= candidate['level_no'] <= 12
                        assert not any(other_id!=i and row.get('product_id')==candidate['product_id'] and row.get('level_no')==candidate['level_no'] for other_id,row in table.items()),(candidate,table)
                    table[i]=candidate;result={'id':i}
                elif op['type']=='barcode_add':
                    assert x['kind']=='supplier' or x['kind']=='internal',x
                    u=state['product_units'][x['unit']];row={'id':x['id'],'business_id':B,'product_id':u['product_id'],'product_unit_id':u['id'],'barcode':x['barcode'],'supplier_id':x['supplier'],'barcode_kind':x['kind']};state.setdefault('product_barcodes',{})[row['id']]=row;result={'status':'ok','id':row['id']}
                else:raise AssertionError(op)
                reply.append({'op_id':op['op_id'],'status':'processed','result':result})
            r.fulfill(json=reply);return True
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=theme,role='manager' if owner else 'buyer',extra_perms=['users.manage'] if owner else [],height=880,hook=hook)
    p.set_default_timeout(6000);p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("location.hash='#/items'");q=p.locator('#plist-q');expect(q).to_be_visible();q.fill('أرز')
    edit=p.locator('tr').filter(has=p.get_by_role('link',name='أرز بسمتي',exact=True)).get_by_role('button',name='تعديل',exact=True);expect(edit).to_have_count(int(owner))
    if owner:
        edit.click();dlg=p.get_by_role('dialog').filter(has_text='تعديل صنف');expect(dlg.locator('#p-name')).to_have_value('أرز بسمتي');expect(dlg.locator('.ps-info').first).to_contain_text('99');expect(dlg.locator('.ps-price').first).to_have_value('85')
        # Gate UI-001/002/003. Exercise clipped/long Arabic copy and both paired rows.
        for width in (320,390,1024):
            p.set_viewport_size(dict(width=width,height=880))
            result=dlg.evaluate("""d=>{
              const pairs=[...d.querySelectorAll('.mk-vendor-grid')].map(g=>{
                const [code,price,unit,barcode]=g.querySelectorAll('input,select');
                const label=price.parentElement.querySelector('label'),old=label.textContent;
                label.textContent='سعر المورد الخاص (للوحدة المشمولة باتفاق الشراء)';
                const y=x=>x.getBoundingClientRect().top;
                const got=[Math.abs(y(code)-y(price)),Math.abs(y(unit)-y(barcode))];label.textContent=old;return got;
              });
              return {pairs,width:d.querySelector('.mk-catalog-editor-content').scrollWidth,area:d.querySelector('.mk-catalog-editor-content').clientWidth,
                nativeHeader:getComputedStyle(d.querySelector('header')).backgroundColor===getComputedStyle(d).backgroundColor,
                bad:[...d.querySelectorAll('svg')].filter(x=>!x.dataset.icon||x.getAttribute('viewBox')!=='0 0 24 24'||!x.querySelector('path')||parseFloat(getComputedStyle(x).strokeWidth)!==1.5).length};
            }""")
            assert all(max(pair)<=1 for pair in result['pairs']) and result['width']<=result['area']+1 and result['nativeHeader'] and not result['bad'],(width,theme,result)
        p.set_viewport_size(dict(width=390,height=880))

        for index,name,scale,buy,sell in [(2,'ربطة',12,'36','45'),(3,'طبليّة',48,'120','165')]:
            dlg.locator('#add-unit').click();unit=dlg.locator(f'[data-unit="{index}"]');unit.locator('.u-name').fill(name);unit.locator('.u-conv').fill(str(scale));unit.locator('.u-buy').fill(buy);unit.locator('.u-price').fill(sell)
        expect(dlg.locator('.mk-catalog-unit-index button')).to_have_count(4)
        dlg.locator('.mk-catalog-editor-content').evaluate('(e)=>e.scrollTo(0,0)');dlg.locator('#mk-catalog-editor-title').click();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'catalog-four-units-{theme}.png',animations='disabled')
        dlg.locator('.u-buy').first.fill('20');dlg.locator('.u-price').first.fill('15');expect(dlg.locator('.u-profit').first).to_contain_text('-25');expect(dlg.locator('.u-profit').first).to_contain_text('أقل من الشراء')
        dlg.locator('[data-ps=link-2] .ps-del').click();expect(dlg.locator('.ps-inactive')).to_contain_text('المورد الثاني');dlg.locator('.ps-restore').click();expect(dlg.locator('.ps-price').nth(1)).to_have_value('18')
        dlg.locator('.ps-row').nth(1).get_by_text('المورد الافتراضي').click();dlg.locator('.ps-bc').nth(1).fill('5678900000150')
        dlg.locator('#mk-catalog-editor-title').click();dlg.locator('.mk-catalog-editor-content').evaluate("e=>{const t=e.querySelector('.mk-catalog-suppliers').parentElement;e.scrollTop+=t.getBoundingClientRect().top-e.getBoundingClientRect().top-4}");p.screenshot(path=out/f'legacy-catalog-supplier-{theme}.png',animations='disabled')
        dlg.locator('#save-product').click();expect(dlg).to_be_hidden();p.wait_for_function("async()=>!(await (await import('/js/sync.js')).list()).some(o=>['pending','sending'].includes(o.status))")
        assert state['product_suppliers']['link-1']['is_default'] is False and state['product_suppliers']['link-2']['is_default'] is True,state
        new_units={u['unit_name']:u for u in state['product_units'].values()};assert len(new_units)==4 and new_units['ربطة']['conversion_to_base']==12 and new_units['طبليّة']['conversion_to_base']==48 and new_units['طبليّة']['product_id']=='rice' and new_units['طبليّة']['default_purchase_price']==120 and new_units['طبليّة']['default_sale_price']==165,state
        assert any(b['product_unit_id']==new_units['طبليّة']['id'] and b['barcode_kind']=='internal' for b in state['product_barcodes'].values()),state
        assert state['product_units']['rice-base']['default_sale_price']==15 and state['product_units']['rice-base']['default_purchase_price']==20,state
        assert any(x['supplier_id']==ALT and x['barcode']=='5678900000150' for x in state['product_barcodes'].values()),state
        expect(q).to_be_visible();q.fill('أرز');edit.click();dlg=p.get_by_role('dialog').filter(has_text='تعديل صنف');dlg.locator('.mk-catalog-more summary').click();dlg.locator('#p-status').select_option('no_sale');dlg.locator('[data-ps=link-2] .ps-del').click();dlg.locator('[data-unit="2"]').get_by_role('button',name='حذف الوحدة').click();dlg.locator('#add-unit').click();unit=dlg.locator('[data-unit="3"]');unit.locator('.u-name').fill('صندوق');unit.locator('.u-conv').fill('24');dlg.locator('#save-product').click();expect(dlg).to_be_hidden();p.wait_for_function("async()=>!(await (await import('/js/sync.js')).list()).some(o=>['pending','sending'].includes(o.status))")
        assert state['products']['rice']['is_active'] and state['products']['rice']['status']=='no_sale',state['products']['rice'];assert not state['product_suppliers']['link-2']['is_active'],state['product_suppliers']
        final={u['unit_name']:u for u in state['product_units'].values()};assert final['ربطة']['is_active'] is False and final['ربطة']['level_no']==3 and final['طبليّة']['level_no']==4 and final['صندوق']['level_no']==5,final
    p.locator('[data-tab=conflicts]').click();listing=p.locator('.cf-row');expect(listing).to_have_count(3)
    if owner:
        expect(p.locator('#toasts .toast')).to_have_count(0,timeout=7500)
        row=p.locator('[data-cf=move]');row.locator('.cf-note').fill('سبب تجريبي');row.locator('.cf-move').click();confirm=p.get_by_role('dialog').filter(has_text='لا تتغير الفواتير السابقة');expect(confirm).to_be_visible();confirm.get_by_role('button',name='إلغاء').click();assert not responses
        row.locator('.cf-move').click();expect(confirm).to_be_visible();p.screenshot(path=out/f'legacy-catalog-conflict-{theme}.png',animations='disabled');confirm.locator('#confirm-yes').click();expect(listing).to_have_count(2)
        for key in ['keep','dismiss']:
            row=p.locator(f'[data-cf={key}]');row.locator('.cf-note').fill('سبب تجريبي');row.locator(f'.cf-{key}').click();expect(row).to_have_count(0)
        p.locator('#cf-status').select_option('all');expect(listing).to_have_count(3);assert [x['p_action'] for x in responses]==['move_to_attempted','keep_existing','dismiss']
    else:
        expect(p.locator('.cf-move,.cf-keep,.cf-dismiss')).to_have_count(0);assert not ops and not responses
    assert not errors,errors;c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme in ['light','dark']:
            for owner in [True,False]:run(b,theme,owner)
        b.close()
    print('Catalog: two suppliers and defaults, disabled links, contract vs. last price, status/price, supplier code, owner conflict controls and non-owner denial, both themes.')
finally:server.shutdown()
