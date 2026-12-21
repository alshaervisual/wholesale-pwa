"""Button pending, input validation and known rejection against synthetic app data."""
import importlib.util,functools,threading,sys
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
sp=importlib.util.spec_from_file_location('purchase',ROOT/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'

def snap(p,name):
 p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=OUT/name,animations='allow')
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for theme,lang,pref in [('dark','ar','no-preference'),('light','en','reduce')]:
   c,p,calls,errs,writes,*_=t.setup(b,origin,390,theme,role='buyer');p.emulate_media(reduced_motion=pref);expect(p.locator('#mk-launch')).to_be_hidden();t.fill(p)
   if lang=='en':
    p.locator('.mk-purchase .mp-dock').get_by_role('button',name='المزيد',exact=True).click();p.get_by_role('button',name='عرض القائمة بالإنجليزية').click();expect(p.locator('.mk-purchase')).to_have_attribute('dir','ltr')
   p.locator('#save-purchase').click();confirm=p.locator('#mp-confirm');sheet=p.locator('.mp-review[open]');expect(sheet).to_be_visible();held=[]
   p.route('**/stub/rest/v1/rpc/sync_apply',lambda route:held.append(route));confirm.click();expect(confirm).to_have_attribute('aria-busy','true');state=confirm.locator('.mk-action-state');expect(state).to_be_visible();expect(sheet).to_be_visible();spinner=state.locator('.mk-action-spinner');assert spinner.evaluate('e=>getComputedStyle(e).animationName')==('none' if pref=='reduce' else 'mk-action-rotate')
   for _ in range(75):
    if held:break
    p.wait_for_timeout(40)
   assert len(held)==1,(calls,errs);request=held[0].request.post_data_json;assert len(request['p_ops'])==1 and request['p_ops'][0]['type']=='purchase',request
   confirm.dispatch_event('click');p.keyboard.press('Escape');expect(sheet).to_be_visible();assert len(held)==1;snap(p,f'purchase-pending-{lang}.png')
   held.pop().fulfill(json=[dict(op_id=request['p_ops'][0]['op_id'],status='rejected',reason='INSUFFICIENT_CASH')]);expect(state).to_have_count(0);expect(confirm).to_be_enabled();expect(sheet).to_be_visible();err=sheet.locator('#mp-confirm + .mk-action-error');expect(err).to_have_attribute('dir','ltr' if lang=='en' else 'rtl');expect(err).to_contain_text('cash account balance is too low' if lang=='en' else 'رصيد الصندوق ما بكفّي');expect(err).to_contain_text('Lower the amount' if lang=='en' else 'خفّض المبلغ');expect(confirm).to_have_attribute('aria-describedby',err.get_attribute('id'));assert not writes and not errs,(writes,errs);assert err.evaluate("e=>{const s=getComputedStyle(e);return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.borderInlineStartWidth==='0px'&&s.color!==getComputedStyle(e.parentElement).color&&s.getPropertyValue('--mk-notice-accent').trim()===s.getPropertyValue('--mk-notice-error').trim()&&getComputedStyle(e,'::before').maskImage.includes('7.5v5')&&getComputedStyle(e,'::before').backgroundColor===s.color}");snap(p,f'purchase-rejected-{lang}.png');c.close()
  b.close()
 print('Purchase confirm owns the pending state, blocks repeat and Escape, restores the original button, and puts a known rejection with guidance directly below it in AR/EN. Reduced-motion verified; synthetic only.')
finally:server.shutdown()
