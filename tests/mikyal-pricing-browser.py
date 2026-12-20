"""Loopback-only Mikyal pricing preview, never contacts a real catalog."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ

def mock_camera(p):
 p.evaluate('''()=>{window.cameraFixture={code:null,tracks:[]};Object.defineProperty(window,'BarcodeDetector',{configurable:true,value:class{static async getSupportedFormats(){return ['code_128'];}async detect(){return cameraFixture.code?[{rawValue:cameraFixture.code}]:[];}}});Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{const c=document.createElement('canvas');c.width=240;c.height=120;const g=c.getContext('2d'),stream=c.captureStream(8);const tick=()=>{g.fillStyle='#e6f0eb';g.fillRect(0,0,240,120);g.fillStyle='#075e52';g.fillRect(51,34,139,44);};tick();const timer=setInterval(tick,120);cameraFixture.tracks=stream.getTracks();const stop=cameraFixture.tracks[0].stop.bind(cameraFixture.tracks[0]);cameraFixture.tracks[0].stop=()=>{clearInterval(timer);stop();};return stream;}});}''')

def run(browser,theme,lang,width,out):
    L=lambda ar,en:en if lang=='en' else ar
    def hook(r,k,d,u,perms,sent,tstate):
        if k!='sync_pull':return False
        reply=t.old.pull('ar',perms)
        for row in reply['product_units']:
            if row['id'] in ['rice-base','rice-case']:row['default_purchase_price']=16 if row['id']=='rice-base' else 96
        reply['products'].append(dict(id='foreign',business_id='business-b',name='Cross business secret',sku='FOREIGN'))
        reply['product_units'].append(dict(id='foreign-unit',product_id='rice',business_id='business-b',unit_name='Hidden unit',conversion_to_base=8,default_sale_price=999,default_purchase_price=555))
        reply['warehouses'].append(dict(id='warehouse-2',business_id=B,name='المخزن الفرعي',code='W-2',is_active=True))
        reply['stock'].extend([dict(product_id='rice',warehouse_id='warehouse-2',qty_base=0),dict(product_id='foreign',warehouse_id='warehouse',qty_base=99,business_id='business-b')]);r.fulfill(json=reply);return True
    c,p,calls,errors,ops,*_=t.setup(browser,origin,width,mode=theme,role='manager',extra_perms=['sales.create','reports.view_cost'],height=1080 if width==390 else 920,hook=hook)
    p.set_default_timeout(7000)
    p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/pricing'}",lang)
    root=p.locator('#mk-pricing');expect(root).to_be_visible();expect(root.locator('.mp-brand-mark [data-icon=layers]')).to_be_visible();expect(p.locator('#statusbar,.mk-legacy-dock-host, .mk-workspace.mk-pricing')).to_have_count(0);expect(root.locator('.mp-dock [aria-current=page]')).to_be_visible();expect(p.locator('#mk-launch')).to_be_hidden();expect(root).to_have_attribute('dir',L('rtl','ltr'))
    def snap(name):
        if not out:return
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('[document.documentElement.scrollWidth,innerWidth]');p.evaluate('document.fonts.ready')
        p.evaluate('window.scrollTo(0,0)');p.mouse.move(2,2)
        if p.locator(':focus').count():p.locator(':focus').evaluate('e=>e.blur()')
        p.screenshot(path=out/f'pricing-{name}-{lang}-{theme}-{width}.png',animations='disabled')
    assert p.evaluate('''()=>{const x=[...document.querySelectorAll('.pricing-field-grid input')];return x[0].getBoundingClientRect().bottom===x[1].getBoundingClientRect().bottom&&x.every(i=>i.closest('.pricing-field').getBoundingClientRect().height>=48)}''')
    fill=lambda key,v:root.locator('#price-'+key).fill(v)
    fill('buy','120');fill('sell','15');fill('unitsPerPack','12');fill('packCount','4');root.locator('#price-sellBy').select_option('unit');expect(root.locator('#price-profit')).to_have_text('240 ILS');expect(root).to_contain_text('33.33%');expect(root).to_contain_text('50%');snap('gain')
    fill('sell','9');expect(root.locator('#price-profit')).to_have_text('-48 ILS');snap('loss');fill('packCount','2.5');expect(root.locator('#price-profit')).to_have_count(0);fill('packCount','4')
    lookup=root.get_by_role('button',name=L('كاشف الأسعار','Price checker'),exact=True)
    back=root.get_by_role('button',name=L('حاسبة المنتجات','Product calculator'),exact=True)
    lookup.click();q=root.locator('#price-query');q.fill('FOREIGN');expect(root.locator('.mk-price-item')).to_have_count(0);q.fill('MK-101');rice=root.locator('[data-pricing-product=rice]');expect(rice).to_be_visible();expect(rice).to_contain_text('26');expect(rice).not_to_contain_text('Hidden unit');expect(rice).to_contain_text(L('شراء افتراضي','Default purchase price'));snap('lookup-cost')
    warehouse=root.locator('#price-warehouse');warehouse.select_option('warehouse-2');expect(rice).to_have_count(0);snap('empty-warehouse');warehouse.select_option('warehouse');expect(rice).to_be_visible()
    if width==390:
        mock_camera(p);root.get_by_role('button',name=L('امسح الباركود','Scan barcode')).click();expect(p.locator('.pricing-camera')).to_be_visible();snap('camera-sheet');p.evaluate("cameraFixture.code='000123450001'");p.wait_for_function("cameraFixture.tracks.length&&cameraFixture.tracks.every(t=>t.readyState==='ended')")
    else:q.fill('000123450001');q.press('Enter')
    expect(rice.locator('.mk-price-unit')).to_have_count(1);expect(rice.locator('[data-pricing-unit=rice-case]')).to_be_visible();snap('exact-barcode')
    rice.get_by_role('button',name=L('استخدم في الحاسبة','Use in calculator')).click();expect(root.locator('#price-buy')).to_have_value('96');expect(root.locator('#price-sell')).to_have_value('145');expect(root.locator('#price-unitsPerPack')).to_have_value('6');expect(root.locator('#price-profit')).to_have_text('196 ILS')
    p.evaluate("async()=>{const s=await import('/js/sync.js');s.state.pullAccess={...s.state.pullAccess,permissions:s.state.pullAccess.permissions.filter(x=>x!=='reports.view_cost')};window.dispatchEvent(new CustomEvent('syncstate'));}");expect(root.locator('#price-buy')).to_have_value('');expect(root.locator('#price-profit')).to_have_count(0);lookup.click();expect(rice).not_to_contain_text(L('شراء افتراضي','Default purchase price'));expect(rice).not_to_contain_text('96');snap('lookup-no-cost')
    rice.get_by_role('button',name=L('استخدم في الحاسبة','Use in calculator')).click();expect(root.locator('#price-buy')).to_have_value('');expect(root.locator('#price-sell')).to_have_value('145')
    p.wait_for_function('navigator.serviceWorker.controller!==null');c.set_offline(True);lookup.click();expect(rice).to_be_visible();expect(root.get_by_role('status').first).to_contain_text(L('بدون إنترنت','Offline'));expect(rice).not_to_contain_text('96');snap('offline');assert not ops and not errors,(ops,errors)
    if width==390:
        # A cold offline installed shell still reads the last known sale catalog, never purchase defaults.
        p.reload(wait_until='domcontentloaded');expect(root).to_be_visible(timeout=15000);lookup.click();root.locator('#price-query').fill('MK-101');expect(rice).to_be_visible();expect(rice).not_to_contain_text('96')
    c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);lang,theme,width=sys.argv[2],sys.argv[3],int(sys.argv[4]);
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);run(b,theme,lang,width,out);b.close()
    finally:server.shutdown()
