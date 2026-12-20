"""Legacy inventory operations against synthetic loopback. No real inventory writes."""
from pathlib import Path
from http.server import ThreadingHTTPServer
import functools,importlib.util,sys,threading
from playwright.sync_api import sync_playwright,expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
BIZ=t.BIZ=t.old.BIZ; DAY='2026-12-19'; ACTOR='fixture-purchase'; DEVICE='purchase-pilot-device'; COUNT='10000000-0000-4000-8000-000000000071'; SHARED='10000000-0000-4000-8000-000000000072'
REASON='تلف تجريبي دون تغيير مخزون حقيقي'; UNITS={'rice-case':5,'rice-base':1,'oil-base':1}


def setup(b,origin,theme,denied=False):
    state={'drafts':{SHARED:{'id':SHARED,'date':DAY,'warehouse_id':'warehouse','type':'periodic','scope_type':'manual','scope_ref':None,'scope_label':'مسودة الخادم التجريبية','notes':'من جهاز آخر','status':'draft','updated_at':DAY+'T08:00:00Z','items':[{'product_id':'rice','parts':[{'unit_id':'rice-base','qty':2}],'disposition':'informational'}]}},'checks':[],'check_error':False,'changed_check_qty':False,'only_device':False}
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_apply':
            assert not denied and d['p_business']==BIZ and d['p_device']==DEVICE
            results=[]
            for op in d['p_ops']:
                key=op['type'];p=op['payload'];sent.append(op)
                if key=='stock_count_save':
                    assert p['warehouse_id']=='warehouse' and p['date']==DAY and p['scope_ref'] is None,p
                    assert p['type'] in ('periodic','opening') and p['scope_type'] in ('manual','all')
                    if p['id']==SHARED:assert p['notes']=='من جهاز آخر';
                    state['drafts'][p['id']]={**p,'status':'draft','updated_at':DAY+'T10:03:00Z'}
                    result={'id':p['id'],'items':len(p['items']),'status':'draft'}
                elif key=='stock_count_approve':
                    assert state['checks'][-1]==p['id'] and p['confirm_moved'] is True,p
                    assert state['drafts'][p['id']]['status']=='draft'
                    state['drafts'][p['id']]['status']='approved';result={'id':COUNT,'draft_id':p['id']}
                elif key=='stock_count_discard':
                    assert p=={'id':SHARED} and state['drafts'][SHARED]['status']=='draft'
                    state['drafts'][SHARED]['status']='void';result={'id':SHARED,'status':'void'}
                elif key=='damage':
                    assert {k:v for k,v in p.items() if k!='id'}==dict(date=DAY,warehouse_id='warehouse',product_id='rice',unit_id='rice-case',qty=2,event_type='breakage',reason=REASON),p
                    result={'id':p['id'],'cost':55}
                else:raise AssertionError(op)
                results.append(dict(op_id=op['op_id'],status='processed',result=result));
            r.fulfill(json=results);return True
        if k in ('list_stock_count_drafts','get_stock_count_draft','stock_count_draft_check'):
            assert d['p_business']==BIZ and 'inventory.adjust' in perms,(d,perms)
            if k=='list_stock_count_drafts':
                if state['only_device']:r.abort();return True
                assert d['p_status']=='draft';reply=[{**x,'items':len(x['items'])} for x in state['drafts'].values() if x['status']=='draft']
            elif k=='get_stock_count_draft':reply=state['drafts'][d['p_id']]
            else:
                if state['check_error']:r.fulfill(status=503,json={'message':'synthetic unavailable'});return True
                draft=state['drafts'][d['p_id']];state['checks'].append(d['p_id']);reply={'id':draft['id'],'status':'draft','items':[dict(product_id=x['product_id'],name='أرز بسمتي' if x['product_id']=='rice' else 'زيت زيتون',moved_after=x['product_id']=='rice',counted_base=sum(UNITS[pt['unit_id']]*pt['qty'] for pt in x['parts'])+(1 if state['changed_check_qty'] else 0),system_base=48) for x in draft['items']]}
            r.fulfill(json=reply);return True
        return False
    c,p,calls,err,ops,*_=t.setup(b,origin,390,theme,role='denied' if denied else 'manager',inventory=not denied,hook=hook)
    p.set_default_timeout(6500);return c,p,calls,err,ops,state


def go(p,hash):p.evaluate('(route)=>{location.hash=route;window.scrollTo(0,0)}',hash)

def inventory(b,origin,theme,out):
    c,p,calls,err,ops,state=setup(b,origin,theme)
    go(p,'#/inventory');p.locator('.mp-stock-action').click();p.locator('dialog a[href="#/inventory/count"]').click()
    expect(p.get_by_text('مسودة الخادم التجريبية',exact=True)).to_be_visible();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'count-start-{theme}.png',animations='disabled');expect(p.locator('#cnt-local-drafts')).to_contain_text('لا توجد مسودات')
    # An older unscoped local draft remains on disk, never mixed into either list.
    p.evaluate('''([biz,id])=>localStorage.setItem('cnt-local:'+biz,JSON.stringify({[id]:{id,scope_label:'غير منسوبة',order:[],rows:{}}}))''',[BIZ,COUNT]);p.reload();expect(p.get_by_text('غير منسوبة',exact=True)).to_have_count(0)
    p.locator('#cnt-start').click();rice=p.locator('[data-pid=rice]');oil=p.locator('[data-pid=oil]')
    rice.locator('[data-unit=rice-case]').fill('2');rice.locator('[data-unit=rice-base]').fill('2');oil.locator('[data-unit=oil-base]').fill('0');expect(rice.locator('.c-tot')).to_have_text('12');expect(oil.locator('.c-tot')).to_have_text('0');expect(p.locator('#cnt-prog')).to_contain_text('عُدّ 2 من');rice.locator('.c-disp').select_option('unitemized_sales');oil.locator('.c-disp').select_option('informational');p.locator('#cnt-notes').fill('عد متعدد الوحدات');assert p.evaluate('document.documentElement.scrollWidth <= innerWidth');p.evaluate('scrollTo(0,0);document.fonts.ready');p.screenshot(path=out/f'count-entry-{theme}.png',animations='disabled')
    p.locator('#cnt-left').check();expect(rice).to_have_count(0);p.locator('#cnt-left').uncheck();expect(rice.locator('[data-unit=rice-base]')).to_have_value('2')
    # New on-device draft is visible even while the server is reachable, and remains separate.
    p.locator('#cnt-back').click();local=p.locator('#cnt-local-drafts [data-draft]');expect(local).to_have_count(1);pid=local.get_attribute('data-draft');state['only_device']=True;p.reload();expect(local).to_have_count(1);expect(p.locator('#cnt-drafts')).to_contain_text('لا اتصال');local.click();expect(rice.locator('[data-unit=rice-case]')).to_have_value('2');expect(p.locator('#cnt-notes')).to_have_value('عد متعدد الوحدات');state['only_device']=False
    p.locator('#cnt-save-draft').click();expect(p.get_by_text('حُفظت المسودة',exact=True).first).to_be_visible();assert ops[-1]['type']=='stock_count_save' and ops[-1]['payload']['id']==pid
    items=ops[-1]['payload']['items'];assert items==[dict(product_id='rice',parts=[dict(unit_id='rice-case',qty=2),dict(unit_id='rice-base',qty=2)],disposition='unitemized_sales'),dict(product_id='oil',parts=[dict(unit_id='oil-base',qty=0)],disposition='informational')],items
    state['check_error']=True;p.locator('#save-count').click();expect(p.get_by_text('المسودة محفوظة، لكن تعذّر فحص التحركات.',exact=False)).to_be_visible();assert not any(x['type']=='stock_count_approve' for x in ops);state['check_error']=False
    state['changed_check_qty']=True;p.locator('#save-count').click();expect(p.get_by_text('لم نتأكد من كل الأصناف في المسودة.',exact=False)).to_be_visible();assert not any(x['type']=='stock_count_approve' for x in ops);state['changed_check_qty']=False
    p.locator('#save-count').click();dialog=p.get_by_role('dialog');expect(dialog).to_contain_text('أصناف تحركت');expect(dialog).to_contain_text('أرز بسمتي');p.evaluate('scrollTo(0,0)');expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000);p.screenshot(path=out/f'legacy-stock-count-review-{theme}.png',animations='disabled');p.keyboard.press('Escape');expect(dialog).to_have_count(0);assert not any(x['type']=='stock_count_approve' for x in ops)
    p.locator('#save-count').click();expect(dialog).to_contain_text('أصناف تحركت');p.locator('#confirm-yes').click();expect(p.locator('#cnt-start')).to_be_visible();assert [x['payload'] for x in ops if x['type']=='stock_count_approve']==[{'id':pid,'confirm_moved':True}]
    p.locator('#cnt-drafts [data-draft="'+SHARED+'"]').click();expect(p.locator('#cnt-notes')).to_have_value('من جهاز آخر');expect(rice.locator('[data-unit=rice-base]')).to_have_value('2');p.locator('#cnt-discard').click();p.locator('#confirm-yes').click();expect(p.locator('#cnt-drafts')).to_contain_text('لا توجد مسودات');assert ops[-1]['type']=='stock_count_discard'
    p.locator('#count-type').select_option('opening');p.locator('#cnt-start').click();rice.locator('[data-unit=rice-base]').fill('1');expect(rice.locator('.c-cost')).to_have_value('');n=len(ops);p.locator('#save-count').click();expect(p.get_by_text('الجرد الافتتاحي يحتاج تكلفة الوحدة الأساسية',exact=False)).to_be_visible();assert len(ops)==n
    p.locator('#cnt-discard').click();p.locator('#confirm-yes').click();expect(p.locator('#cnt-start')).to_be_visible();assert len(ops)==n
    go(p,'#/inventory/damage');p.locator('#prodsearch').fill('629000000123');p.locator('#prodsearch').press('Enter');expect(p.locator('#dmg-prod')).to_contain_text('أرز بسمتي');expect(p.locator('#dmg-unit')).to_have_value('rice-base');p.locator('#dmg-unit').select_option('rice-case');p.locator('#dmg-qty').fill('2');p.locator('#dmg-type').select_option('breakage');p.locator('#save-damage').click();expect(p.get_by_text('اكتب السبب',exact=True)).to_be_visible();assert len(ops)==n
    p.locator('#dmg-reason').fill(REASON);p.locator('.mk-ops-panel .mk-work-section-head').click();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000);p.screenshot(path=out/f'legacy-damage-entry-{theme}.png',animations='disabled');p.locator('#save-damage').click();expect(p.locator('#dmg-qty')).to_have_value('');assert ops[-1]['type']=='damage' and not err,(ops,err)
    assert p.evaluate("biz=>localStorage.getItem('cnt-local:'+biz)",BIZ);c.close()
    c,p,calls,err,ops,state=setup(b,origin,theme,True)
    go(p,'#/inventory/count');expect(p.get_by_text('ليست لديك صلاحية الجرد والتالف')).to_be_visible();expect(p.locator('#cnt-start')).to_have_count(0);go(p,'#/inventory/damage');expect(p.locator('#save-damage')).to_have_count(0);assert not ops and not err;c.close()

out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);origin=f'http://127.0.0.1:{server.server_port}'
        for theme in ['light','dark']:inventory(b,origin,theme,out)
        b.close()
    print('Legacy count/damage: local/server drafts, true zero and multi-unit, failed movement read, cancel/approve/discard, opening costs, damage and permissions passed in both themes.')
finally:server.shutdown()
