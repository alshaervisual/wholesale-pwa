"""Barcode product resolution in browser UI with simulated camera and local fixtures."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer
import importlib.util,functools,threading,sys
root=Path(__file__).resolve().parent.parent
s=importlib.util.spec_from_file_location('purchase',root/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
v=importlib.util.spec_from_file_location('pilot',root/'tests/mikyal-pilot-browser.py');a=importlib.util.module_from_spec(v);v.loader.exec_module(a)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=root));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);code='000123450001'

def mock_camera(p):
 p.evaluate('''()=>{window.cameraFixture={code:null,tracks:[]};Object.defineProperty(window,'BarcodeDetector',{configurable:true,value:class{static async getSupportedFormats(){return ['code_128'];}async detect(){return cameraFixture.code?[{rawValue:cameraFixture.code}]:[];}}});Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{const c=document.createElement('canvas');c.width=240;c.height=120;const g=c.getContext('2d'),stream=c.captureStream(8);const tick=()=>{g.fillStyle='#e6f0eb';g.fillRect(0,0,240,120);g.fillStyle='#075e52';g.fillRect(51,34,139,44);};tick();const timer=setInterval(tick,120);cameraFixture.tracks=stream.getTracks();const stop=cameraFixture.tracks[0].stop.bind(cameraFixture.tracks[0]);cameraFixture.tracks[0].stop=()=>{clearInterval(timer);stop();};return stream;}});}''')

def paste(element,value):
 return element.evaluate('''(node,v)=>{const d=new DataTransfer();d.setData('text/plain',v);return node.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));}''',value)

def support_count_drafts(r,k,d,u,perms,sent,tstate):
 if k=='list_stock_count_drafts':
  r.fulfill(json=[]);return True
 return False

def emit(p,value):
 p.evaluate('v=>cameraFixture.code=v',value)
 p.wait_for_function("cameraFixture.tracks.length && cameraFixture.tracks.every(t=>t.readyState==='ended')",timeout=6500)

try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for lang in (sys.argv[2:3] or ['ar','en']):
   for theme in (sys.argv[3:4] or ['light','dark']):
    T=lambda x,y:y if lang=='en' else x
    c,p,calls,err,sent,*_=t.setup(b,origin,390,mode=theme,role='buyer');p.set_default_timeout(6000);mock_camera(p)
    if lang=='en':p.locator('.mp-dock .mk-pill-nav button').click();p.locator('.mk-shared-more[open] .mk-more-language').click()
    q=p.locator('#prodsearch');picker=p.locator('dialog.mp-purchase-picker');line=p.locator('.mp-board-line');details=p.locator('.mp-board-lines')
    p.locator('#mp-open-pick').click();expect(picker).to_be_visible();picker.locator('.mk-product-scan').click();expect(p.get_by_role('dialog',name=T('مسح باركود','Scan barcode'))).to_be_visible();emit(p,code)
    expect(picker).to_be_hidden();expect(line).to_have_count(1);expect(line.locator('.f-unit')).to_have_value('rice-case');expect(line.locator('.f-qty')).to_have_value('1');p.evaluate('document.fonts.ready');details.screenshot(path=out/f'purchase-direct-{lang}-{theme}.png')
    p.locator('#mp-open-pick').click();assert not paste(q,code);expect(picker).to_be_hidden();expect(line.locator('.f-qty')).to_have_value('2');expect(line).to_have_count(1)
    p.locator('#mp-open-pick').click();q.fill(code);q.press('Enter');expect(picker).to_be_hidden();expect(line.locator('.f-qty')).to_have_value('3');expect(line).to_have_count(1)
    p.locator('#mp-open-pick').click();assert paste(q,'000123450009');p.evaluate('()=>cameraFixture.code=null');picker.locator('.mk-product-scan').click();emit(p,'000123450009');expect(p.locator('#toasts .toast.error')).to_contain_text(T('باركود غير مسجّل','Unregistered barcode'));expect(line.locator('.f-qty')).to_have_value('3');assert not err and not sent,(err,sent);c.close()
    c,p,calls,sent,saved,err,state=a.setup(b,origin,390,920,theme);p.set_default_timeout(6500);p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);p.goto(origin+'/index.html#/sales');mock_camera(p)
    p.locator('.ms-fast summary').click();q=p.locator('#ms-search');sales=p.locator('.ms-lines');line=sales.locator('.ms-line');p.locator('.ms-fast .ms-selector button.mk-secondary').click();expect(p.locator('dialog.ms-dialog[open]')).to_be_visible();emit(p,code)
    expect(line).to_have_count(1);expect(line.locator('select')).to_have_value('rice-case');expect(line.locator('input').first).to_have_value('1');expect(p.locator('.ms-matches')).to_be_hidden();sales.screenshot(path=out/f'sales-direct-{lang}-{theme}.png')
    assert not paste(q,code);q.fill(code);q.press('Enter');expect(line.locator('input').first).to_have_value('3');expect(line).to_have_count(1);assert not sent and not err,(sent,err);c.close()
    c,p,calls,err,sent,*_=t.setup(b,origin,390,mode=theme,role='buyer',inventory=True);p.set_default_timeout(7000)
    p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/inventory';}",lang)
    query=p.locator('#mp-stock-query');expect(query).to_be_enabled();assert paste(query,'OUTSIDE'), 'unknown lookup should not navigate'
    query.fill('629000000123');query.press('Enter');expect(p.locator('.mp-stock-quick')).to_contain_text('629000000123');assert '/quick/rice' in p.url,p.url
    p.evaluate('history.back()');expect(query).to_have_value('629000000123');expect(query).to_be_enabled()
    assert not paste(query,'629000000123'), 'exact paste should navigate after inventory is ready'
    expect(p.locator('.mp-stock-quick')).to_be_visible();p.locator('.mp-stock-quick').screenshot(path=out/f'stock-direct-{lang}-{theme}.png');assert not err and not sent,(err,sent);c.close()
    c,p,calls,err,sent,*_=t.setup(b,origin,390,mode=theme,role='manager',inventory=True,profile=True,hook=support_count_drafts);p.set_default_timeout(7000)
    p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/items';}",lang)
    q=p.locator('#plist-q');expect(q).to_be_enabled();assert paste(q,'000123450009');q.fill('629000000130');q.press('Enter');item=p.locator('[data-p360=rice]');expect(item).to_contain_text('629000000130');item.get_by_role('button',name='إغلاق').click()
    assert not paste(q,'629000000130');expect(item).to_be_visible();item.get_by_text('629000000130',exact=True).scroll_into_view_if_needed();p.screenshot(path=out/f'catalog-direct-{lang}-{theme}.png');item.get_by_role('button',name='إغلاق').click()
    p.evaluate("location.hash='#/inventory/count'");p.locator('#cnt-scope').select_option('manual');p.locator('#cnt-start').click();mock_camera(p)
    p.locator('.mk-product-scan').click();emit(p,'629000000130');case=p.locator('[data-pid=rice] input[data-unit=rice-case]');expect(case).to_be_focused();expect(p.locator('.picker-row .suggest')).to_be_hidden();expect(case).to_have_value('');expect(p.locator('.mk-count-line')).to_have_count(1);p.locator('.mk-count-line').screenshot(path=out/f'count-direct-{lang}-{theme}.png')
    p.evaluate("location.hash='#/inventory/damage'");expect(p.locator('#dmg-prod')).to_be_visible();mock_camera(p)
    p.locator('.mk-product-scan').click();emit(p,'629000000130');expect(p.locator('#dmg-unit')).to_have_value('rice-case');expect(p.locator('#dmg-prod')).to_contain_text('أرز');expect(p.locator('.picker-row .suggest')).to_be_hidden();expect(p.locator('#dmg-qty')).to_have_value('');p.screenshot(path=out/f'damage-direct-{lang}-{theme}.png');assert not err and not sent,(err,sent);c.close()
  b.close()
finally:server.shutdown()
print('Direct camera, paste and Enter passed in sales/purchases; direct stock and catalog; count/damage matched unit; unknown unchanged; no posts. Matrix: '+','.join(sys.argv[2:3] or ['ar','en'])+' / '+','.join(sys.argv[3:4] or ['light','dark']))
