"""Loopback-only coverage for unchanged legacy workflows and local scope checks."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,io,sys,threading,zipfile
from xml.sax.saxutils import escape

spec=importlib.util.spec_from_file_location('sales',Path(__file__).with_name('mikyal-sale-browser.py'))
fx=importlib.util.module_from_spec(spec);spec.loader.exec_module(fx)
BIZ=fx.BIZ; A='owner-fixture'; B='cashier-fixture'; OLD='other-member-fixture'; DEV='dev-owner'; BD='dev-cashier'
EMAIL='owner@example.invalid'; OTHER='cashier@example.invalid'; NEW='join@example.invalid'; EMP='10000000-0000-4000-8000-000000000071'
P=['sales.create','reports.view','sync.use','users.manage','catalog.manage','inventory.adjust','finance.manage']


def workbook(*,missing=False,blank_cost=False):
    grids={'الأصناف':{'A6':'صنف افتتاحي تجريبي','D6':'حبة','K6':12,'Q6':'001101'},'الزبائن':{'A6':'زبون تجريبي','C6':25},'الموردين':{},'العمال':{},'الصناديق':{},'جرد_فعلي':{'B3':'2026-12-17','C6':'صنف افتتاحي تجريبي','D6':'افتتاحي','E6':3,'J6':4,'C7':'صنف افتتاحي تجريبي','D7':'دوري','E7':500}}
    if missing: grids.pop('الموردين')
    if blank_cost: grids['جرد_فعلي'].pop('J6')
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('xl/workbook.xml','<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+''.join(f'<sheet name="{s}" r:id="r{i}"/>' for i,s in enumerate(grids))+'</sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels','<Relationships>'+''.join(f'<Relationship Id="r{i}" Target="worksheets/sheet{i}.xml"/>' for i in range(len(grids)))+'</Relationships>')
        for i,g in enumerate(grids.values()):
            cells=''.join(f'<c r="{k}" t="inlineStr"><is><t>{escape(v)}</t></is></c>' if isinstance(v,str) else f'<c r="{k}"><v>{v}</v></c>' for k,v in g.items())
            z.writestr(f'xl/worksheets/sheet{i}.xml',f'<worksheet><sheetData>{cells}</sheetData></worksheet>')
    return b.getvalue()


def suite(chrome,origin,theme):
    c=chrome.new_context(viewport={'width':390,'height':880},is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce',timezone_id='Asia/Hebron')
    errors=[]; calls=[]; writes=[]; expenses=[]; imported=set(); people=[{'email':EMAIL,'user_id':A,'roles':['owner'],'active':True},{'email':OTHER,'user_id':B,'roles':['cashier'],'active':True}]
    st={'new':True,'signup':False,'store':'صالة التجربة','deny_members':False,'remove_adjust':False,'device_proof':False,'membership_offline':False,'catalogue':[]}
    def handle(r):
        u=urlsplit(r.request.url)
        if not r.request.url.startswith(origin+'/'):errors.append('non-loopback');r.abort();return
        if u.path=='/config.json': r.fulfill(json={'supabaseUrl':origin+'/mock','supabaseAnonKey':'fixture-only','passwordRecoveryEnabled':True});return
        if not u.path.startswith('/mock/'):r.continue_();return
        name=u.path.rsplit('/',1)[-1]; raw=r.request.post_data_json or {}; key=r.request.headers.get('authorization',''); actor=A if key=='Bearer '+A else B if key=='Bearer '+B else None
        calls.append((name,actor,raw)); perms=P if actor==A else ['sales.create','sync.use']; perms=[x for x in perms if x!='inventory.adjust' or not st['remove_adjust']]
        if name=='token':
            who={EMAIL:A,OTHER:B}.get(raw.get('email'))
            if not who or raw.get('password')!='synthetic-password':r.fulfill(status=400,json={'message':'بيانات الدخول غير صحيحة','code':'invalid_credentials'});return
            result={'user':{'id':who},'access_token':who,'refresh_token':who,'expires_in':3600}
        elif name=='recover':result={}
        elif name=='logout':assert actor and parse_qs(u.query)=={'scope':['local']};r.fulfill(status=204,body='');return
        elif name=='signup':
            if not st['signup']:r.fulfill(status=422,json={'message':'إنشاء الحساب غير متاح الآن'});return
            result={'user':{'id':'signup-fixture'}}
        elif not actor:errors.append(('no session',name));r.fulfill(status=401,json={'message':'لا جلسة'});return
        elif name=='my_businesses':
            if st['membership_offline']:r.abort();return
            result=[] if st['new'] and actor==A else [{'id':BIZ,'name':'ساحة الاختبار','currency':'ILS'}]
        elif name=='create_business':assert actor==A and st['new'] and raw=={'p_name':'محل تجريبي'};st['new']=False;result=BIZ
        elif name=='devices':
            q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['user_id']==['eq.'+actor]
            result=[{'id':DEV,'user_id':A,'business_id':BIZ,'is_active':True,'revoked_at':None}] if actor==A and st['device_proof'] else []
        elif name=='register_device':
            assert raw['p_business']==BIZ and len(raw['p_fingerprint'])==36
            result=DEV if actor==A else BD
        elif name=='sync_pull':
            assert raw['p_business']==BIZ
            result=fx.pull('ar',perms)
            result['products']+=st['catalogue']
            for product in st['catalogue']:
                for i,unit in enumerate(product['mock_units']):
                    result['product_units'].append({'id':f"{product['id']}-{i}",'business_id':BIZ,'product_id':product['id'],'conversion_to_base':unit['conv_to_base'],'level_no':i+1,'unit_name':unit['name'],'is_base':i==len(product['mock_units'])-1,'default_sale_price':unit['price']})
        elif name=='report_cash_movement':assert actor==A and raw['p_business']==BIZ;result=[{'cash_account_id':'cash','closing':500}]
        elif name=='employees':
            q=parse_qs(u.query);assert actor==A and q['business_id']==['eq.'+BIZ] and q['is_active']==['eq.true'];result=[{'id':EMP,'business_id':BIZ,'name':'عامل التجربة','is_active':True}]
        elif name=='sync_apply':
            assert raw['p_device']==(DEV if actor==A else BD)
            for op in raw['p_ops']:
                assert not op['op_id'].startswith('preserve-') or op['op_id']=='preserve-owner' and actor==A, (actor,op)
                expenses.append((actor,op))
            result=[{'op_id':op['op_id'],'status':'processed'} for op in raw['p_ops']]
        elif name=='list_members':
            assert actor==A
            if st['deny_members']:r.fulfill(status=403,json={'message':'Permission denied'});return
            result=people
        elif name=='add_member':
            assert actor==A and raw=={'p_business':BIZ,'p_email':NEW,'p_role_code':'manager'},raw
            people.append({'email':NEW,'user_id':OLD,'roles':['manager'],'active':True});result={}
        elif name=='deactivate_member':
            assert actor==A and raw=={'p_business':BIZ,'p_user':OLD},raw
            people[-1]['active']=False;result={}
        elif name=='get_store_settings':assert actor==A and raw=={'p_business':BIZ};result={'store_name':st['store'],'thermal_default':False}
        elif name=='save_store_settings':assert actor==A and raw['p_business']==BIZ;st['store']=raw['p_cfg']['store_name'];result=raw['p_cfg']
        elif name=='get_sale_signature_setting_v1':result={'active_asset_id':None}
        elif name=='import_opening_data':
            assert set(P[4:]).issubset(perms) and raw['p_business']==BIZ
            payload=raw['p_payload'];assert payload['opening_date'] and len(payload['source_hash'])==64
            dry=raw['p_dry_run']; signature=payload['source_hash']; duplicate=signature in imported
            summary={'products':len(payload['products']),'units':sum(len(x['units']) for x in payload['products']),'barcodes':sum(len(u['barcodes']) for x in payload['products'] for u in x['units']),'customers':len(payload.get('customers',[])),'suppliers':0,'employees':0,'cash_accounts':0,'opening_stock_lines':len(payload['opening_stock']),'opening_stock_value':sum(x['qty_base']*x['unit_cost_base'] for x in payload['opening_stock'])}
            if not dry:
                prior=[args['p_payload'] for method,by,args in calls if method==name and by==actor and args['p_dry_run'] and args['p_payload']==payload];assert prior
                assert not duplicate
                imported.add(signature);writes.append(payload)
                for p in payload['products']:
                    st['catalogue'].append({'id':'new-'+str(len(st['catalogue'])),'business_id':BIZ,'name':p['name'],'mock_units':p['units']})
            result={'ok':not duplicate,'summary':summary,'errors':[{'message':'هذا الملف مستورد سابقاً'}] if duplicate else [],'warnings':[]}
        elif name in {'report_debts','sales_invoices','purchase_invoices'}:result=[]
        else:errors.append(('unexpected',name));r.abort();return
        r.fulfill(json=result)
    c.route('**/*',handle);p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(origin+'/fixture-boot');p.evaluate('(theme)=>localStorage.setItem("theme", theme)',theme)
    p.goto(origin+'/index.html#/settings');expect(p.get_by_role('heading',name='تسجيل الدخول')).to_be_visible()
    expect(p.locator('#email')).to_have_attribute('autocomplete','username');expect(p.locator('#pw')).to_have_attribute('autocomplete','current-password')
    p.evaluate('document.fonts.ready');p.screenshot(path=out/f'legacy-entry-{theme}.png',animations='disabled')
    expect(p.locator('.mk-entry-brand')).to_have_text('مكيال')
    expect(p.locator('.mk-entry input')).to_have_count(2)
    toggle=p.locator('.mk-entry-theme');toggle.click();expect(p.locator('html')).to_have_attribute('data-theme','dark' if theme=='light' else 'light');toggle.click()
    p.set_viewport_size({'width':320,'height':640});assert p.evaluate('document.documentElement.scrollWidth <= innerWidth');expect(p.locator('#loginbtn')).to_be_in_viewport();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'entry-narrow-{theme}.png',animations='disabled')
    p.set_viewport_size({'width':1180,'height':840});expect(p.locator('#loginbtn')).to_be_in_viewport();p.screenshot(path=out/f'entry-wide-{theme}.png',animations='disabled');p.set_viewport_size({'width':390,'height':880})
    p.locator('#pw-eye').click();expect(p.locator('#pw')).to_have_attribute('type','text');p.locator('#pw-eye').click();expect(p.locator('#pw')).to_have_attribute('type','password')
    p.locator('#forgot').click();assert not [x for x in calls if x[0]=='recover'];p.locator('#email').fill(EMAIL);p.locator('#forgot').click();expect(p.get_by_text('إذا البريد مسجّل',exact=False)).to_be_visible()
    p.locator('#authswitch').click();expect(p.locator('#pw')).to_have_attribute('autocomplete','new-password');p.locator('#email').fill(NEW);p.locator('#pw').fill('synthetic-password');p.locator('#loginbtn').click();expect(p.get_by_text('ما قدرنا نكمل الطلب.',exact=False)).to_be_visible()
    st['signup']=True;p.locator('#loginbtn').click();expect(p.get_by_role('heading',name='تسجيل الدخول')).to_be_visible();expect(p.get_by_text('تم إنشاء الحساب.',exact=False)).to_be_visible()
    def login(em,pw='synthetic-password'):
        p.locator('#email').fill(em);p.locator('#pw').fill(pw);p.locator('#loginbtn').click()
    login(EMAIL,'wrong-password');expect(p.get_by_text('البريد أو كلمة المرور غير صحيحة.',exact=False)).to_be_visible();login(EMAIL)
    expect(p.get_by_role('heading',name='إعداد منشأتك')).to_be_visible();expect(p.locator('.mk-entry-setup')).to_be_visible();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'legacy-setup-{theme}.png',animations='disabled');p.locator('#bname').fill('   ');p.locator('#createbiz').click();assert not [x for x in calls if x[0]=='create_business'];p.locator('#bname').fill('محل تجريبي');p.locator('#createbiz').click()
    expect(p.locator('#store-card')).to_be_visible();expect(p.locator('.mk-settings-workspace')).to_be_visible();expect(p.get_by_text('الجهاز: '+DEV)).to_be_visible();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'legacy-settings-{theme}.png',animations='disabled')
    nav=p.get_by_role('navigation',name='التنقل الرئيسي');expect(nav).to_be_visible();expect(nav.locator(':scope > *')).to_have_count(4)
    assert nav.locator(':scope > *').evaluate_all('nodes=>nodes.every(n=>{const r=n.getBoundingClientRect();return r.height>=44&&r.width>=44})')
    more=nav.get_by_role('button',name='المزيد');expect(more).to_have_class('morebtn on');more.click();expect(more).to_have_attribute('aria-expanded','true',timeout=800)
    menu=p.get_by_role('dialog',name='أقسام مكيال');expect(menu.get_by_role('link',name='الأصناف والجهات')).to_be_visible();expect(menu.get_by_role('link',name='الإعدادات')).to_have_attribute('aria-current','page');expect(menu.get_by_role('link',name='المبيعات')).to_be_visible();expect(menu.get_by_role('link',name='المال والحسابات')).to_be_visible();expect(menu.get_by_role('link',name='المشتريات')).to_have_count(0)
    p.screenshot(path=out/f'dock-more-{theme}.png',animations='disabled');p.keyboard.press('Escape');expect(menu).not_to_be_visible();expect(more).to_be_focused()
    nav.get_by_role('link',name='الرئيسية').click();home=p.locator('.mk-home-board');expect(home).to_be_visible();homeNav=home.locator('.mk-bottom.mk-mobile-dock');expect(homeNav.get_by_role('link',name='الرئيسية')).to_have_attribute('aria-current','page');expect(homeNav).to_be_visible();assert homeNav.locator(':scope > *').count()==4
    p.evaluate('document.fonts.ready');p.screenshot(path=out/f'dock-home-{theme}.png',animations='disabled');p.evaluate("location.hash='#/settings'");expect(p.locator('#store-card')).to_be_visible()
    p.locator('#st-name').fill('متجر محلي من الإعدادات');p.locator('#store-save').click();expect(p.get_by_text('حُفظت بيانات المحل')).to_be_visible()
    p.locator('#m-email').fill(NEW);p.locator('#m-role').select_option('manager');p.locator('#add-member').click();expect(p.get_by_text(NEW,exact=True)).to_be_visible()
    p.locator(f'[data-user="{OLD}"]').click();p.keyboard.press('Escape');assert not [x for x in calls if x[0]=='deactivate_member'];p.locator(f'[data-user="{OLD}"]').click();p.locator('#confirm-yes').click();expect(p.locator(f'[data-user="{OLD}"]')).to_have_count(0)
    st['deny_members']=True;p.reload();expect(p.get_by_text('ما قدرنا نتحقق من المستخدمين.',exact=False)).to_be_visible();st['deny_members']=False

    def upload(selector,name,buffer):p.locator(selector).set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':buffer})
    upload('#imp-file','broken.xlsx',b'not a workbook');p.locator('#imp-check').click();expect(p.get_by_text('ما قدرنا نفحص الملف.',exact=False)).to_be_visible()
    upload('#imp-file','missing.xlsx',workbook(missing=True));p.locator('#imp-check').click();expect(p.get_by_text('غير موجودة',exact=False)).to_be_visible()
    upload('#imp-file','cost.xlsx',workbook(blank_cost=True));p.locator('#imp-check').click();expect(p.get_by_text('تكلفة الوحدة 1 مطلوبة',exact=False)).to_be_visible()
    assert not [x for x in calls if x[0]=='import_opening_data']
    data=workbook();upload('#imp-file','opening.xlsx',data);p.locator('#imp-check').click();expect(p.locator('#imp-run')).to_be_visible();expect(p.locator('#imp-out')).to_contain_text('جرد دوري لم يُستورد');p.locator('#imp-out .mk-work-check').evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-72)}");p.screenshot(path=out/f'legacy-v74-check-{theme}.png',animations='disabled')
    p.locator('#imp-run').click();p.keyboard.press('Escape');expect(p.locator('#imp-run')).to_be_enabled();assert not writes
    p.locator('#imp-date').fill('2026-12-18');expect(p.locator('#imp-run')).to_have_count(0);p.locator('#imp-check').click();p.locator('#imp-run').click();p.locator('#confirm-yes').click();expect(p.locator('#imp-done')).to_be_visible();assert len(writes)==1
    assert writes[0]['opening_date']=='2026-12-18' and writes[0]['opening_stock']==[{'product':'صنف افتتاحي تجريبي','qty_base':3,'unit_cost_base':4}] and writes[0]['products'][0]['units'][0]['barcodes']==['001101']
    p.locator('#imp-check').click();expect(p.locator('#imp-blocked')).to_be_visible();expect(p.locator('#imp-out')).to_contain_text('هذا الملف مستورد سابقاً')

    p.evaluate("location.hash='#/items'");p.locator('[data-tab=import]').click();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=9000)
    csv='اسم الصنف,وحدة,سعر الشراء,سعر البيع,الكمية\nصنف عام تجريبي,كرتونة,7,12,3\nصنف عام تجريبي,كرتونة,5,9,1\n'.encode()
    upload('#si-file','general.csv',csv);expect(p.locator('#si-sheet')).to_have_value('CSV');p.locator('#si-preview').click();expect(p.locator('#si-problems')).to_contain_text('اسم مكرر');p.locator('.si-inc').last.uncheck()
    p.locator('#si-check').click();expect(p.locator('#si-run')).to_be_visible();p.locator('#si-server').evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-72)}");p.screenshot(path=out/f'legacy-general-check-{theme}.png',animations='disabled')
    p.locator('#si-date').fill('2026-12-16');expect(p.locator('#si-run')).to_have_count(0);p.locator('#si-check').click();p.locator('#si-run').click();p.locator('#confirm-yes').click();expect(p.locator('#si-done')).to_be_visible();expect(p.get_by_text('1 مؤكدة',exact=False)).to_be_visible();assert len(writes)==2 and len(writes[1]['products'])==1 and writes[1]['opening_date']=='2026-12-16'
    upload('#si-file','opening.xlsx',data);expect(p.locator('#si-sheet')).to_have_value('الأصناف');p.locator('#si-sheet').select_option('الزبائن');expect(p.locator('#si-head')).to_be_visible()

    p.evaluate("location.hash='#/finance'");p.locator('#fin-choose').click();p.locator('[data-tab=opening]').click();p.locator('#op-kind').select_option('employee');expect(p.locator(f'#op-entity option[value="{EMP}"]')).to_have_text('عامل التجربة');p.locator('#op-entity').select_option(EMP);p.locator('#op-amount').fill('35');p.locator('.mk-ops-panel .mk-work-section-head').click();p.evaluate('scrollTo(0,0);document.fonts.ready');p.screenshot(path=out/f'finance-opening-{theme}.png',animations='disabled');p.locator('#save-opening').click();expect(p.locator('#op-amount')).to_have_value('');opened=[op['payload'] for actor,op in expenses if op['type']=='opening_balance'];assert len(opened)==1 and opened[0]['entity_id']==EMP and opened[0]['kind']=='employee' and opened[0]['amount']==35 and 'direction' not in opened[0]
    p.evaluate("location.hash='#/settings'");expect(p.locator('#logout')).to_be_visible()
    p.evaluate('''async ([biz,actor,device])=>{const d=await import('/js/idb.js');const base={business_id:biz,actor_id:actor,device_id:device,type:'upsert',status:'pending',seq:1,payload:{id:'fixture-only'},created_at:'2026-12-19T12:00:00Z',attempts:0};await d.putMany('outbox',[{...base,op_id:'preserve-owner'},{...base,actor_id:null,device_id:null,op_id:'preserve-old'},{...base,device_id:'another-device',op_id:'preserve-other-device'},{...base,business_id:'another-biz',op_id:'preserve-other-business'}]);}''',[BIZ,A,DEV]);p.locator('#logout').click();expect(p.get_by_role('dialog')).to_contain_text('1 عملية');p.keyboard.press('Escape');expect(p.locator('#logout')).to_be_visible();p.locator('#logout').click();p.locator('#confirm-yes').click();expect(p.get_by_role('heading',name='تسجيل الدخول')).to_be_visible()
    p.evaluate("location.hash='#/settings'");login(OTHER);expect(p.get_by_text('الجهاز: '+BD)).to_be_visible();expect(p.locator('#import-card, #store-card, #add-member')).to_have_count(0)
    assert not any(op['op_id'].startswith('preserve-') for _,op in expenses)
    assert p.evaluate("async()=>await(await import('/js/sync.js')).list()")==[]
    p.evaluate("location.hash='#/finance'");expect(p.get_by_role('alert')).to_contain_text('ما عندك صلاحية لعرض عمليات الحسابات.');expect(p.locator('[data-tab=expense]')).to_have_count(0)
    p.evaluate("location.hash='#/items'");expect(p.locator('[data-tab=import]')).to_have_count(0)
    p.evaluate("location.hash='#/settings'");p.locator('#logout').click();expect(p.get_by_role('heading',name='تسجيل الدخول')).to_be_visible();p.evaluate("location.hash='#/settings'");login(EMAIL);expect(p.locator('#store-card')).to_be_visible();assert [op['op_id'] for who,op in expenses if who==A and op['op_id'].startswith('preserve-')]==['preserve-owner']
    assert len({args['p_fingerprint'] for n,_,args in calls if n=='register_device'})==2
    assert set(p.evaluate("async()=>(await(await import('/js/idb.js')).all('outbox')).filter(x=>x.op_id.startsWith('preserve-')&&x.status==='pending').map(x=>x.op_id)"))=={'preserve-old','preserve-other-business','preserve-other-device'}
    p.set_viewport_size({'width':320,'height':760}); assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'); p.set_viewport_size({'width':390,'height':880});
    st['remove_adjust']=True;p.reload();expect(p.locator('#store-card')).to_be_visible();expect(p.locator('#import-card')).to_have_count(0);p.evaluate("location.hash='#/items'");expect(p.locator('[data-tab=products]')).to_be_visible();expect(p.locator('[data-tab=import]')).to_have_count(0)
    # An older device is reused only with a current owner match; no creating a second device for that actor.
    p.evaluate('''async ([biz,actor,dev])=>{const d=await import('/js/idb.js');await d.kvSet('device_'+biz+':'+actor,null);await d.kvSet('device_'+biz,dev);await d.kvSet('fingerprint','legacy-fixture-fingerprint');}''',[BIZ,A,DEV]);st['device_proof']=True
    p.evaluate("location.hash='#/settings'");p.reload();expect(p.get_by_text('الجهاز: '+DEV)).to_be_visible();assert any(n=='devices' and who==A for n,who,_ in calls) and len([n for n,_,_ in calls if n=='register_device'])==2
    # Network loss cannot restore another actor's cached settings/catalog.
    p.evaluate("""async actor=>{const d=await import('/js/idb.js');await d.kvSet('session',{access_token:actor,expires_at:Date.now()+3600000,user:{id:actor}});}""",B);st['membership_offline']=True
    p.reload();expect(p.get_by_role('heading',name='تسجيل الدخول')).to_be_visible();expect(p.get_by_text('لا توجد بيانات محلية لهذا الحساب.',exact=False)).to_be_visible();expect(p.locator('#store-card')).to_have_count(0)
    assert not errors,errors;c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(fx.Handler,directory=str(fx.ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); origin=f'http://127.0.0.1:{server.server_port}'
            for theme in ['light','dark']:suite(b,origin,theme)
            b.close()
        print('Legacy loopback passed in both themes: auth, setup, owner and cashier, scopes and preserved queue, store settings, XLSX v7.4 dry-run/commit, CSV row exclusion and XLSX sheet selection.')
    finally:server.shutdown()
