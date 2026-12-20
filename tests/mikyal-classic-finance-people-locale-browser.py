"""Classic people localization. All mutations intercepted by a synthetic fixture."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading
spec=importlib.util.spec_from_file_location('fixture',Path(__file__).with_name('mikyal-legacy-finance-browser.py'));f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)

def suite(b,origin,lang,theme,out):
    c,p,_,errors,ops,state=f.setup(b,origin,theme,'owner',lang);root=p.locator('.mk-classic-finance');en=lang=='en';T=lambda ar,eng:eng if en else ar
    expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden()
    def shot(key):
        p.evaluate('async()=>{await document.fonts.ready;window.scrollTo(0,0)}');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'people-{key}-{lang}-{theme}.png',animations='disabled')
    def tab(key):p.locator('#fin-choose').click();p.locator(f'[data-tab={key}]').click()
    def L(key):return p.locator('#'+key)
    def toggle(code):p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",code)
    def permission(on):p.evaluate("async on=>{const s=(await import('/js/sync.js')).state;const p=s.pullAccess.permissions;s.pullAccess.permissions=on?[...new Set([...p,'sync.use'])]:p.filter(x=>x!=='sync.use')}",on)
    def check(name):expect(p.locator('#toasts .toast').filter(has_text=name)).to_be_visible()
    for owner in (False,True):
        code='owner' if owner else 'employee';tab('owners' if owner else 'workers')
        name='مالك التجربة' if owner else 'عامل التجربة';pid=f.OWNER if owner else f.EMP
        expect(L('tx-entity').locator(f'option[value="{pid}"]')).to_have_text(name);expect(root.get_by_label(T('النوع','Type'),exact=True)).to_be_visible()
        L('tx-entity').select_option(pid);L('tx-type').select_option('capital_contribution' if owner else 'wage_accrual');L('tx-cash').select_option('bank' if owner else 'cash');amount='250' if owner else '150';L('tx-amount').fill(amount)
        toggle('ar' if en else 'en');expect(L('tx-amount')).to_have_value(amount);expect(L('tx-entity')).to_have_value(pid);toggle(lang)
        expect(root.get_by_text(T('الرصيد المتاح: ','Available balance: '),exact=False)).to_be_visible();shot(code+'-transaction')
        L('save-tx').click();expect(L('tx-amount')).to_have_value('');assert ops[-1]['type']==code+'_tx'
        expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500)
        L('new-'+code).click();sheet=p.get_by_role('dialog',name=T('إضافة مالك','Add owner') if owner else T('إضافة عامل','Add employee'));expect(sheet).to_have_attribute('dir',T('rtl','ltr'))
        L('entity-save').click();expect(sheet.get_by_role('alert')).to_have_text(T('الاسم مطلوب.','Enter a name.'));p.keyboard.press('Escape');expect(sheet).to_have_count(0);L('new-'+code).click()
        newname='مالك جديد تجريبي' if owner else 'عامل جديد تجريبي';L('e-name').fill(newname);L('e-'+('ownership_ratio' if owner else 'monthly_salary')).fill('0.4' if owner else '1500')
        toggle('ar' if en else 'en');expect(p.locator('dialog[open].mk-ops-sheet')).to_have_attribute('lang','ar' if en else 'en');expect(L('e-name')).to_have_value(newname);toggle(lang);shot(code+'-create')
        L('entity-save').click();expect(sheet).to_have_count(0);assert ops[-1]['type']=='upsert';expect(L('pay-party')).to_be_visible();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500)
    tab('workers');L('tx-entity').select_option(f.EMP);L('tx-type').select_option('wage_accrual');L('tx-cash').select_option('cash');L('tx-amount').fill('150')
    permission(False);L('save-tx').click();check(T('ما قدرنا نثبت صلاحية تسجيل الحركة.','Could not verify permission to record this transaction.'));assert len(ops)==4;permission(True)
    state['people_post']='rejected';L('save-tx').click();check(T('رُفضت العملية','Transaction not recorded.'));expect(L('tx-amount')).to_have_value('150');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=8500)
    state['people_state']='empty';tab('workers');expect(root.get_by_text(T('أضف عاملاً أولاً.','Add an employee first.'),exact=True)).to_be_visible();expect(L('save-tx')).to_have_count(0);shot('empty')
    state['people_state']='unavailable';tab('owners');expect(root.get_by_text(T('ما قدرنا نتحقق من القائمة.','Could not verify the list.'),exact=False)).to_be_visible();expect(L('save-tx')).to_have_count(0);shot('unavailable')
    c.set_offline(True);tab('workers');expect(root.get_by_text(T('اتصل بالإنترنت لعرض القائمة،','Connect to the internet,'),exact=False)).to_be_visible();expect(L('save-tx')).to_have_count(0);shot('offline')
    assert state['checks']==['employee_tx','upsert','owner_tx','upsert'] and not errors,(state,errors);c.close()
    c,p,_,errors,ops,_=f.setup(b,origin,theme,'denied',lang);expect(p.locator('.mk-classic-finance').get_by_role('alert')).to_be_visible();expect(p.locator('#fin-choose')).to_have_count(0);assert not ops and not errors;c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(f.t.old.Handler,directory=str(f.t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);origin=f'http://127.0.0.1:{server.server_port}'
            for lang in sys.argv[2:3] or ('ar','en'):
                for theme in sys.argv[3:4] or ('light','dark'):suite(b,origin,lang,theme,out)
            b.close()
        print('Classic people: localized entries and exact writes, unmodified names, empty/unavailable/offline, rejected and role checks passed.')
    finally:server.shutdown()
