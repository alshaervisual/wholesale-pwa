"""Classic finance control localization. Only synthetic writes inside a loopback harness."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading
s=importlib.util.spec_from_file_location('fixture',Path(__file__).with_name('mikyal-legacy-finance-browser.py'));f=importlib.util.module_from_spec(s);s.loader.exec_module(f)

def suite(b,origin,lang,theme,out,quick=False):
    c,p,calls,errors,ops,state=f.setup(b,origin,theme,'owner',lang);root=p.locator('.mk-classic-finance');en=lang=='en';T=lambda ar,eng:eng if en else ar
    expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden()
    def shot(key):
        if not quick:expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500)
        p.evaluate('async()=>{await document.fonts.ready;window.scrollTo(0,0)}');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'controls-{key}-{lang}-{theme}.png',animations='disabled')
    def tab(key):p.locator('#fin-choose').click();p.locator(f'[data-tab={key}]').click()
    def choose(key,value):p.locator('#'+key).select_option(value)
    def click(key):p.locator('#'+key).click()
    def fill(key,value):p.locator('#'+key).fill(value)
    def action(id):return p.locator(f'button[data-id="{id}"]')
    def toggle(code):p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",code)
    def dialog(title):return p.get_by_role('dialog',name=title)
    tab('opening');expect(p.locator('#op-kind option:checked')).to_have_text(T('زبون/مورد','Customer or supplier'));expect(p.locator('#op-dir')).to_have_value('');shot('opening')
    choose('op-kind','employee');expect(p.locator(f'#op-entity option[value="{f.EMP}"]')).to_have_text('عامل التجربة');choose('op-entity',f.EMP);fill('op-amount','35');
    toggle('ar' if en else 'en');expect(root).to_have_attribute('lang','ar' if en else 'en');expect(p.locator('#op-amount')).to_have_value('35');expect(p.locator('#op-entity')).to_have_value(f.EMP);toggle(lang)
    shot('opening-employee');click('save-opening');expect(p.locator('#op-amount')).to_have_value('');assert ops[-1]['type']=='opening_balance' and 'direction' not in ops[-1]['payload']
    state['employee_available']=False;choose('op-kind','cash');choose('op-kind','employee');expect(p.get_by_text(T('ما قدرنا نتحقق من قائمة العمال.','Could not verify the employee list.'),exact=False)).to_be_visible();expect(p.locator('#save-opening')).to_be_disabled();shot('opening-unavailable')
    state['settlement_available']=False;tab('settle');p.get_by_text(T('ما قدرنا نحمّل القائمة.','Could not load the list.'),exact=True).wait_for();shot('settle-unavailable');state['settlement_available']=True;p.get_by_role('button',name=T('حاول من جديد','Try again')).click();expect(action(f.UN)).to_be_visible();shot('settle-list')
    action(f.UN).click();sheet=dialog(T('تسوية مبيعات غير مفصلة','Settle unitemized sales'));expect(sheet).to_have_attribute('dir',T('rtl','ltr'));expect(sheet).to_contain_text('دفعة تجريبية');expect(sheet).to_contain_text(T('يخفض رصيد الصندوق','reduces its cash account balance'));shot('settle-confirm')
    click('rv-ok');expect(p.locator('#rv-reason')).to_have_class('invalid');assert len(ops)==1;fill('rv-reason',f.REASON);p.keyboard.press('Escape');expect(sheet).to_have_count(0);assert len(ops)==1
    action(f.UN).click();fill('rv-reason',f.REASON);click('rv-ok');expect(sheet).to_have_count(0);choose('un-status','settled');expect(root.get_by_text(f.REASON,exact=True)).to_be_visible();expect(root.get_by_text(T('مسوّى','Settled'),exact=True).last).to_be_visible();shot('settled')
    tab('reverse');choose('rv-kind','expenses');expect(root.get_by_text(T('موزَّع على التكلفة: لا يُعكس','Allocated to stock cost: cannot reverse'))).to_be_visible();expect(action(f.LANDED)).to_have_count(0);expect(action(f.REV)).to_have_count(0);shot('reversal-list')
    action(f.DOC).click();sheet=dialog(T('عكس المستند','Reverse document'));expect(sheet).to_contain_text('مصروف تشغيل تجريبي');expect(sheet).to_contain_text(T('يبقى الأصل في السجل','The original stays in the records'));fill('rv-reason',f.REASON);shot('reversal-confirm')
    original=p.evaluate("async()=>[...(await import('/js/sync.js')).state.pullAccess.permissions]");p.evaluate("async()=>{const s=(await import('/js/sync.js')).state;s.pullAccess.permissions=s.pullAccess.permissions.filter(p=>p!=='documents.reverse')}");click('rv-ok');expect(sheet).to_have_count(0);assert len(ops)==2
    p.evaluate("async a=>{(await import('/js/sync.js')).state.pullAccess.permissions=a}",original);action(f.DOC).click();fill('rv-reason',f.REASON);click('rv-ok');expect(sheet).to_have_count(0);expect(action(f.DOC)).to_have_count(0)
    assert state['checks']==['opening_balance','settle_unitemized','reverse_document'] and not errors,(state,errors);c.close()
    c,p,calls,errors,ops,state=f.setup(b,origin,theme,'reverse',lang);expect(p.locator('#rv-kind')).to_be_visible();expect(p.locator('#fin-choose')).to_have_count(0);p.locator('#rv-kind').select_option('expenses');action(f.DOC).click();fill('rv-reason',f.REASON);click('rv-ok');expect(action(f.DOC)).to_have_count(0);assert state['checks']==['reverse_document'] and not errors;c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(f.t.old.Handler,directory=str(f.t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);origin=f'http://127.0.0.1:{server.server_port}'
            for lang in sys.argv[2:3] or ('ar','en'):
                for theme in sys.argv[3:4] or ('light','dark'):suite(b,origin,lang,theme,out,sys.argv[4:5]==['quick'])
            b.close()
        print('Classic finance controls: scoped opening balance, settlement and reversal, exact mutations, unavailable states and review permission passed.')
    finally:server.shutdown()
