"""Classic product list, editor, detail and barcode conflicts, using synthetic data only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ

def run(browser,theme,lang,out,owner):
    L=lambda ar,en:en if lang=='en' else ar
    statuses=[]; changed=[]; product='صنف اختبار للتعارض'; code='9901234567890'; note='ملاحظة القرار الأصلية'; conflict='fixture-conflict'
    rows=[dict(id=conflict,barcode=code,status='open',existing_product='صنف الاختبار الحالي',existing_unit='عبوة',attempted_product=product,attempted_unit='كرتونة',attempted_kind='standard',created_at='2026-12-19T12:00:00Z')]
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='list_barcode_conflicts':
            assert d['p_business']==B and d['p_status'] in ['open','all'];statuses.append(d['p_status']);r.fulfill(json=rows if d['p_status']=='all' else [a for a in rows if a['status']=='open']);return True
        if k=='resolve_barcode_conflict':
            assert 'users.manage' in perms and d==dict(p_business=B,p_conflict=conflict,p_action='move_to_attempted',p_note=note),d
            changed.append(d);rows[0].update(status='moved',resolution_note=d['p_note']);r.fulfill(json={'status':'moved'});return True
        if k=='product_supplier_summary':
            r.fulfill(json=[]);return True
        if k=='report_item_movement':
            r.fulfill(json={'rows':[dict(type='purchase_receipt',qty=12,date='2026-12-19')]});return True
        return False
    c,p,calls,errors,ops,*_=t.setup(browser,origin,390,mode=theme,role='manager' if owner else 'buyer',extra_perms=['sales.create']+(['users.manage'] if owner else []),height=920,hook=hook)
    p.set_default_timeout(7000)
    p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/items'}",lang)
    def snap(name):
        if not owner:return
        expect(p.locator('#mk-launch')).to_be_hidden();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.evaluate('document.fonts.ready');p.screenshot(path=out/f'classic-product-{name}-{lang}-{theme}.png',animations='disabled')
    expect(p.locator('#plist-q')).to_have_attribute('placeholder',L('بحث…','Search…')); expect(p.locator('.mk-catalog-workspace')).to_have_attribute('dir',L('rtl','ltr'));expect(p.get_by_text('This catalog tool is still in Arabic.')).to_have_count(0)
    row=p.locator('.p360-link').first;expect(row).to_be_visible();snap('list');row.click();profile=p.locator('.p360');expect(profile).to_be_visible();expect(profile).to_contain_text(L('الأرصدة بالمستودعات','Stock by warehouse'));expect(profile).to_contain_text(L('شراء','Purchase receipt'));snap('detail')
    if owner:
        profile.locator('#p360-edit').click();ed=p.locator('dialog.mk-catalog-editor');expect(ed).to_have_attribute('dir',L('rtl','ltr'));expect(ed.get_by_role('heading',name=L('تعديل صنف','Edit product'),exact=True)).to_be_visible();expect(ed).to_contain_text(L('الوحدات والباركود','Units and barcodes'));expect(ed.locator('.u-bc').first).to_have_attribute('placeholder',L('اكتب الباركود','Enter the barcode'));snap('editor');ed.locator('.mk-catalog-sections').get_by_role('button',name=L('الوحدات','Units')).click();snap('units');ed.locator('.mk-catalog-close').click();expect(ed).to_be_hidden()
        p.locator('#new-product').click();expect(ed.get_by_role('heading',name=L('صنف جديد','New product'),exact=True)).to_be_visible();ed.locator('#p-name').fill('صنف محلي جديد');ed.locator('.u-name').fill('قطعة');ed.locator('.u-buy').fill('6.125');ed.locator('.u-price').fill('8.5');ed.locator('.u-bc').fill('7012340000001');ed.locator('#save-product').click();expect(ed).to_be_hidden();expect(p.locator('.p360-link').get_by_text('صنف محلي جديد')).to_be_visible()
        pr,unit,barcode=[z['payload'] for z in ops[-3:]];assert pr['table']=='products' and pr['row']['name']=='صنف محلي جديد' and pr['row']['status']=='active',pr
        assert unit['table']=='product_units' and unit['row']['unit_name']=='قطعة' and unit['row']['product_id']==pr['row']['id'] and unit['row']['conversion_to_base']==1 and unit['row']['default_purchase_price']==6.125 and unit['row']['default_sale_price']==8.5,unit
        assert {k:barcode[k] for k in ['unit','barcode','kind','source']}==dict(unit=unit['row']['id'],barcode='7012340000001',kind='standard',source='manual'),barcode
        p.evaluate("async()=>{const m=await import('/js/barcodes.js');m.linkBarcodeModal('7012340000002');}");link=p.locator('dialog[data-catalog-kind=link]');expect(link.get_by_role('heading',name=L('ربط الباركود بصنف موجود','Link barcode to an existing product'))).to_be_visible();link.locator('#lk-search').fill('صنف محلي جديد');link.locator('#lk-search').press('Enter');expect(link.locator('#lk-unit')).to_have_value(unit['row']['id']);link.locator('#lk-sup').select_option('supplier');snap('link');link.locator('#lk-save').click();expect(link).to_be_hidden();bc=ops[-1]['payload'];assert {k:bc[k] for k in ['unit','barcode','kind','supplier','source']}==dict(unit=unit['row']['id'],barcode='7012340000002',kind='supplier',supplier='supplier',source='scan'),bc
    else:
        expect(profile.locator('#p360-edit')).to_have_count(0);expect(p.locator('#new-product')).to_have_count(0);profile.get_by_role('button',name=L('إغلاق','Close')).click()
    p.locator('[data-tab=conflicts]').click();r=p.locator('.cf-row');expect(r).to_contain_text(product);expect(r).to_contain_text(L('مسجّل حالياً','Currently assigned to'));snap('conflicts')
    if owner:
        r.locator('.cf-note').fill(note);r.locator('.cf-move').click();confirm=p.locator('dialog[data-catalog-kind=transfer]');expect(confirm).to_have_attribute('dir',L('rtl','ltr'));expect(confirm).to_contain_text(L('لا تتغير الفواتير السابقة.','Past invoices stay unchanged.'));snap('move');confirm.locator('.mk-catalog-close').click();expect(confirm).to_be_hidden();assert not changed;expect(r.locator('.cf-note')).to_have_value(note)
        r.locator('.cf-move').click();confirm.locator('#confirm-yes').click();expect(r).to_have_count(0);p.locator('#cf-status').select_option('all');expect(r).to_contain_text(note);expect(r).to_contain_text(L('نُقل','Moved'));assert len(changed)==1
    else:
        expect(r.locator('button')).to_have_count(0);expect(r.locator('input')).to_have_count(0);assert not changed
    assert statuses[0]=='open' and not errors,errors
    c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);lang,theme=sys.argv[2:4]
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);run(b,theme,lang,out,True);run(b,theme,lang,out,False);b.close()
    finally: server.shutdown()
