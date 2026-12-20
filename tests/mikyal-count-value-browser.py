"""Synthetic browser proof for the count-value design, never a live posting."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'

def exercise(browser,theme,role,lang='ar'):
    L=lambda ar,en:en if lang=='en' else ar
    state={'mismatch':False};sent=[]
    def hook(r,k,params,url,perms,ops,tstate):
        if k=='sync_pull':
            data=t.old.pull('ar',perms);data['server_time']='2026-12-19T12:00:00Z'
            data['products']=[{**v,'reorder_level_base':0} for v in data['products'] if v['id'] in ('rice','oil','lentils','foreign')];data['product_categories']=[]
            expected={'rice-base':(16,24),'rice-case':(96,135),'oil-base':(27,35),'lentils-base':(15,None)}
            for u in data['product_units']:
                if u['id'] in expected:u['default_purchase_price'],u['default_sale_price']=expected[u['id']]
            for uid,label,factor,buy,sale,barcode in [('rice-bundle','ربطة',12,180,260,'071100000012'),('rice-pallet','طبليّة',48,700,950,'071100000048')]:
                data['product_units'].append(dict(id=uid,business_id=t.BIZ,product_id='rice',unit_name=label,conversion_to_base=factor,is_base=False,default_purchase_price=buy,default_sale_price=sale,level_no=3 if factor==12 else 4));data['product_barcodes'].append(dict(id='b-'+uid,business_id=t.BIZ,product_id='rice',product_unit_id=uid,barcode=barcode))
            data['stock']=[dict(product_id=pid,warehouse_id='warehouse',qty_base=q) for pid,q in [('rice',90),('oil',12),('lentils',6)]]
            r.fulfill(json=data);return True
        if k=='report_stock':
            assert role=='manager' and 'reports.view_cost' in perms and params==dict(p_business=t.BIZ,p_warehouse='warehouse'),(role,params)
            r.fulfill(json=[dict(product_id=pid,qty_base=q,value=q*cost,avg_unit_cost=cost) for pid,q,cost in [('rice',91 if state['mismatch'] else 90,16),('oil',12,27),('lentils',6,15)] ]);return True
        if k=='list_stock_count_drafts':r.fulfill(json=[]);return True
        if k=='sync_apply':raise AssertionError(params)
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=theme,role=role,inventory=True,height=920,hook=hook)
    p.set_default_timeout(6500);p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/inventory/count'}",lang);p.locator('#cnt-start').click()
    rice=p.locator('.mk-count-line[data-pid=rice]');oil=p.locator('.mk-count-line[data-pid=oil]');lentils=p.locator('.mk-count-line[data-pid=lentils]');scan=p.locator('#prodsearch');dialog=p.get_by_role('dialog')
    scan.fill('071100000048');scan.press('Enter');expect(rice).to_have_count(1);expect(rice.locator('[data-unit=rice-pallet]')).to_be_focused();expect(rice.locator('.c-qty')).to_have_count(4)
    expect(rice.locator('.mk-count-scan-prices')).to_contain_text('950');expect(rice.locator('.mk-count-scan-prices')).to_contain_text('700' if role=='manager' else L('غير متاح','Unavailable'));assert role=='manager' or not any(k=='report_stock' for k,_ in calls)
    for uid,value in [('rice-pallet','1'),('rice-bundle','1'),('rice-case','2'),('rice-base','3')]:rice.locator(f'[data-unit={uid}]').fill(value)
    expect(rice.locator('.c-tot')).to_have_text('75');rice.locator('header strong').click();rice.scroll_into_view_if_needed();p.evaluate('document.fonts.ready')
    if role=='manager':p.screenshot(path=out/f'count-scan-four-units-{lang}-{theme}.png',animations='disabled')
    if role=='buyer':
        rice.locator('.cnt-item-prices').click();expect(dialog).to_contain_text(L('بيع افتراضي','Default sale price'));expect(dialog).not_to_contain_text('700');expect(dialog).not_to_contain_text('768');dialog.locator('#cnt-value-close').click();assert not ops and not errors;c.close();return
    lentils.locator('.c-qty').fill('2')
    oil.locator('.cnt-out').click();expect(dialog).to_contain_text(L('إحصائيات النفاد','Stockout estimate'));expect(dialog).to_contain_text('420');expect(dialog).to_contain_text('324');expect(dialog).to_contain_text('96');expect(dialog).to_contain_text('22.86%');expect(dialog.locator('#cnt-sold-price')).to_have_value('35')
    p.screenshot(path=out/f'count-stockout-estimate-{lang}-{theme}.png',animations='disabled');dialog.locator('#cnt-sold-price').fill('20');expect(dialog).to_contain_text('84');expect(dialog).to_contain_text('-35%');dialog.locator('#cnt-value-close').click();expect(oil.locator('.c-qty')).to_have_value('0');expect(oil.locator('.mk-count-out-flag')).to_be_visible()
    p.locator('#cnt-value-jump').click();estimate=p.locator('.mk-count-value-figures');expect(estimate.locator('[data-value=cost]')).to_contain_text('1,230');expect(estimate.locator('[data-value=retail]')).to_contain_text('1,552');expect(estimate.locator('[data-value=retail]')).to_contain_text(L('مجموع جزئي','Partial total'));p.screenshot(path=out/f'count-value-totals-{lang}-{theme}.png',animations='disabled')
    state['mismatch']=True;p.locator('#cnt-value-refresh').click();expect(estimate.locator('[data-value=cost]')).to_contain_text(L('غير متاح','Unavailable'));expect(estimate.locator('[data-value=retail]')).to_contain_text('1,552')
    p.locator('#save-count').click();expect(p.locator('#toasts')).to_contain_text(L('الاعتماد لهالسطور','these lines cannot be approved'));assert not ops
    p.locator('#cnt-save-draft').click();expect(p.locator('#toasts')).to_contain_text(L('انحفظت المسودة على هالجهاز','Draft saved on this device.'));assert not ops and not sent and not errors,errors
    p.locator('#cnt-back').click();p.locator('#cnt-local-drafts [data-draft]').click();expect(p.locator('.mk-count-line[data-pid=oil] .mk-count-out-flag')).to_be_visible();assert not ops
    c.close()

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for lang in sys.argv[2:3] or ('ar','en'):
            for theme in sys.argv[3:4] or ('light','dark'):
                for role in ['manager','buyer']:exercise(browser,theme,role,lang)
        browser.close()
    print('Count value: four-unit exact scan, scoped prices and valuation, missing data/permissions, estimated gain/loss, zero, draft persistence without new postings; both themes.')
finally:server.shutdown()
