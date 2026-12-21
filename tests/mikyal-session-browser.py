"""Loopback browser confirmation for queued refresh and simple same-browser session isolation."""
import asyncio, base64, functools, hashlib, importlib.util, threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from playwright.async_api import async_playwright
root=Path(__file__).resolve().parents[1];f=root/'tests/mikyal-sale-browser.py';spec=importlib.util.spec_from_file_location('old',f);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(m.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path('/downloads/Mikyal-Activity');out.mkdir(exist_ok=True)
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=await b.new_context(service_workers='block');held=asyncio.Event();release=asyncio.Event();calls=[];recovery={};enable_recovery=False
  async def route(r):
   u=urlsplit(r.request.url);qs=parse_qs(u.query);data=r.request.post_data_json or {};auth=r.request.headers.get('authorization');calls.append((u.path,qs,auth))
   if u.path=='/config.json':return await r.fulfill(json=dict(supabaseUrl=origin+'/mock',supabaseAnonKey='fixture-only',passwordRecoveryEnabled=enable_recovery))
   if u.path=='/mock/auth/v1/recover':
    assert data['email']=='r@fixture.invalid' and data['code_challenge_method']=='s256' and qs=={'redirect_to':[origin+'/index.html?recovery=1']};recovery['challenge']=data['code_challenge'];return await r.fulfill(json={})
   if u.path=='/mock/auth/v1/user':
    assert r.request.method=='PUT' and auth=='Bearer fixture-recovery' and data=={'password':'fixture-reset-string'};recovery['updated']=True;return await r.fulfill(json={'id':'R'})
   if u.path=='/mock/auth/v1/token':
    if qs['grant_type']==['pkce']:
     assert data['auth_code']=='fixture-code' and base64.urlsafe_b64encode(hashlib.sha256(data['code_verifier'].encode()).digest()).decode().rstrip('=')==recovery['challenge'];recovery['exchange']=True
     return await r.fulfill(json=dict(user={'id':'R','email':'r@fixture.invalid'},access_token='fixture-recovery'))
    if qs['grant_type']==['refresh_token']:
     held.set();await release.wait();return await r.fulfill(json=dict(user={'id':'A'},access_token='lateA',refresh_token='late',expires_in=3600))
    assert qs['grant_type']==['password'] and data['email']=='b@fixture.invalid';return await r.fulfill(json=dict(user={'id':'B'},access_token='activeB',refresh_token='refreshB',expires_in=3600))
   if u.path=='/mock/auth/v1/logout':
    if qs=={'scope':['global']}:
     assert auth=='Bearer fixture-recovery' and recovery.get('updated');recovery['global']=True
    else:assert qs=={'scope':['local']} and auth in ['Bearer expiredA','Bearer activeB']
    return await r.fulfill(status=204,body='')
   if u.path=='/mock/rest/v1/rpc/who':return await r.fulfill(json={'user':auth})
   await r.continue_()
  await c.route('**/*',route);a=await c.new_page();same=await c.new_page();await a.goto(origin+'/fixture-boot');await same.goto(origin+'/fixture-boot');
  await a.evaluate("async()=>{const d=await import('/js/idb.js'),api=await import('/js/api.js');await d.kvSet('session',{user:{id:'A'},access_token:'expiredA',refresh_token:'refreshA',expires_at:1000,local_session_id:'sameA'});await api.loadSession();}")
  await same.evaluate("async()=>await(await import('/js/api.js')).loadSession()")
  late=asyncio.create_task(same.evaluate("async()=>{try{return await(await import('/js/api.js')).rpc('who');}catch(e){return e.code;}}"));await asyncio.wait_for(held.wait(),5)
  assert await a.evaluate("async()=>await(await import('/js/api.js')).logout()") == {'revoked':True}
  await same.wait_for_function("async()=>!(await import('/js/api.js')).getSession()")
  await a.evaluate("async()=>await(await import('/js/api.js')).login('b@fixture.invalid','fixture-only')");release.set();assert await late=='SESSION_CHANGED'
  assert await a.evaluate("async()=>await(await import('/js/api.js')).rpc('who')") == {'user':'Bearer activeB'}
  assert await same.evaluate("async()=>{const d=await import('/js/idb.js');return (await d.kvGet('session')).user.id}")=='B'
  assert [auth for path,_,auth in calls if path.endswith('/who')]==['Bearer activeB']
  await a.evaluate("async()=>await(await import('/js/api.js')).logout()")
  await a.set_viewport_size({'width':390,'height':844});await a.goto(origin+'/index.html');await a.locator('#mk-recovery-hold').wait_for();assert await a.locator('#forgot').count()==0
  assert await a.evaluate("async()=>{try{await(await import('/js/api.js')).recover('r@fixture.invalid');return false;}catch(e){return e.code==='RECOVERY_DISABLED';}}")
  assert not [x for x in calls if x[0].endswith('/recover')]
  await a.locator('#mk-launch').wait_for(state='hidden');await a.evaluate('document.fonts.ready');await a.screenshot(path=Path('/downloads/Mikyal-Security-Live/Password-Recovery-Held-ar.png'),animations='disabled')
  enable_recovery=True;await a.reload();await a.locator('#email').fill('r@fixture.invalid');await a.locator('#forgot').click();await a.get_by_text('إذا البريد مسجّل',exact=False).wait_for()
  await a.goto(origin+'/index.html?recovery=1&code=fixture-code');await a.get_by_role('heading',name='تعيين كلمة مرور جديدة').wait_for();assert a.url==origin+'/index.html'
  assert await a.evaluate("async()=>!(await (await import('/js/idb.js')).kvGet('session'))")
  await a.locator('#mk-launch').wait_for(state='hidden');await a.evaluate('document.fonts.ready');await a.screenshot(path=out/'Mikyal-Password-Reset-ar.png',animations='disabled')
  await a.locator('#reset-password').fill('fixture-reset-string');await a.locator('#reset-repeat').fill('fixture-reset-string');await a.get_by_role('button',name='احفظ كلمة المرور الجديدة').click();await a.get_by_text('تم تغيير كلمة المرور وإنهاء الجلسات.',exact=False).wait_for();assert all(recovery.get(x) for x in ('exchange','updated','global'))
  await a.goto(origin+'/index.html?recovery=1&code=fixture-code');await a.get_by_role('heading',name='تسجيل الدخول').wait_for();assert len([x for x in calls if x[1]=={'grant_type':['pkce']}])==1
  await b.close()
 print('Local logout revocation path, other-tab lock and late refresh rejection; different login preserved. Password reset tested: challenge, URL cleanup, update, sign-out, no saved recovery session, no second exchange. Mock network only.')
try:asyncio.run(main())
finally:server.shutdown()
