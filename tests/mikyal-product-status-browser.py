"""Five stored product statuses across invoice entry, search, inventory and exact history.
Loopback-only fixtures. Never post an invoice, inventory change, or catalog edit.
"""
import functools, importlib.util, sys, threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec); spec.loader.exec_module(t)
out=Path(sys.argv[1]); out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
DAY='2026-12-19'; BIZ=t.BIZ
CASES=[
    ('rice','active','أرز بسمتي','000123450001',True,True,True),
    ('oil','no_sale','زيت زيتون بكر','5900100000012',False,True,True),
    ('lentils','no_purchase','عدس أحمر','5900100000013',True,False,True),
    ('sugar','paused','سكر أبيض','5900100000014',False,False,False),
    ('retired','discontinued','قمح قديم','5900100000015',False,False,False),
]
REASONS={'no_purchase':'الصنف ممنوع الشراء','paused':'الصنف موقوف مؤقتاً','discontinued':'الصنف متوقف نهائياً'}
MOVEMENT={'opening_qty':12,'rows':[dict(date=DAY,type='sale_issue',qty=-3,source=None,source_id=None)]}

def setup(browser,theme,role='manager'):
    flags={'rice_blocked':False}
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_pull':
            answer=t.old.pull('ar',perms)
            answer['product_categories']=[]
            known={x['id']:x for x in answer['products'] if x['business_id']==BIZ}
            for pid,status,name,code,_,_,active in CASES:
                row=known.get(pid,dict(id=pid,business_id=BIZ,name=name,sku='WHT-401'))
                row.update(status='no_purchase' if pid=='rice' and flags['rice_blocked'] else status,is_active=active,reorder_level_base=0)
                if pid not in known:
                    answer['products'].append(row)
                    answer['product_units'].append(dict(id=pid+'-base',product_id=pid,business_id=BIZ,unit_name='كيس',conversion_to_base=1,is_base=True,level_no=1,default_sale_price=9))
                if pid!='rice':answer['product_barcodes'].append(dict(id='bc-'+pid,business_id=BIZ,product_id=pid,product_unit_id=pid+'-base',barcode=code))
            answer['stock']=[dict(product_id=pid,warehouse_id='warehouse',qty_base=12) for pid,*_ in CASES]
            answer['parties'][1].update(name='توريد الوادي')
            r.fulfill(json=answer);return True
        if k=='report_item_movement':
            assert 'reports.view_cost' in perms and d['p_business']==BIZ and d['p_product'] in {x[0] for x in CASES},d
            r.fulfill(json=MOVEMENT);return True
        if k=='report_stock':
            assert 'reports.view_cost' in perms and d['p_business']==BIZ,d
            r.fulfill(json=[dict(product_id=pid,qty_base=12,value=24,avg_unit_cost=2) for pid,_,_,_,_,_,active in CASES if active]);return True
        if k=='report_profit_by_product':
            assert 'reports.view_cost' in perms and d['p_business']==BIZ,d
            r.fulfill(json=[]);return True
        if k=='list_stock_count_drafts':
            assert 'inventory.adjust' in perms and d=={'p_business':BIZ,'p_status':'draft'},d
            r.fulfill(json=[]);return True
        if k=='sync_apply':
            sent.extend(d['p_ops']);r.fulfill(status=503,json={'message':'Unexpected fixture write'});return True
        return False
    c,p,calls,err,ops,*_=t.setup(browser,origin,mode=theme,role=role,inventory=True,extra_perms=['sales.create'],hook=hook)
    p.set_default_timeout(7200)
    return c,p,calls,err,ops,flags

def go(p,path):
    p.evaluate('route=>{location.hash=route;window.scrollTo(0,0)}',path)

def sales(b,theme):
    c,p,_,err,ops,_=setup(b,theme)
    go(p,'#/sales'); sale=p.locator('.mk-sale-board');add=sale.get_by_role('button',name='إضافة صنف',exact=True)
    lines=sale.locator('.ms-line');picker=sale.locator('.ms-item-picker');n=0
    for pid,_,name,code,allowed,_,_ in CASES:
        add.click(); q=picker.locator('#ms-search');q.fill(name)
        if allowed:expect(picker.get_by_role('button',name=name,exact=False)).to_be_visible()
        else:
            expect(picker.get_by_text('هذا الصنف مش متاح للبيع.')).to_be_visible()
            expect(picker.get_by_role('button',name='صنف جديد في الكتالوج')).to_have_count(0)
        q.fill(code);q.press('Enter')
        if allowed:
            n+=1;expect(lines).to_have_count(n);expect(lines.last).to_contain_text(name)
        else:
            expect(lines).to_have_count(n)
            if pid=='retired':
                p.screenshot(path=out/f'sale-discontinued-block-{theme}.png',animations='disabled')
                # The Lucide skin retains the browser's actual clear action and input event.
                box=q.bounding_box();p.mouse.click(box['x']+22,box['y']+box['height']/2)
                expect(q).to_have_value('')
                expect(picker.get_by_text('هذا الصنف مش متاح للبيع.')).to_have_count(0)
            picker.locator('[data-sheet-close]').click()
    assert not err and not ops,(err,ops)
    c.close()

def purchases(b,theme):
    c,p,_,err,ops,flags=setup(b,theme)
    pick=p.locator('dialog[aria-labelledby=mp-pick-title]');lines=p.locator('.mp-board-line');n=0
    p.locator('.mp-extra-options summary').first.click();p.locator('#supplier-q').fill('الوادي');p.get_by_role('option',name='توريد الوادي',exact=False).click()
    for pid,status,name,code,_,allowed,_ in CASES:
        p.locator('#mp-open-pick').click();q=pick.locator('#prodsearch');q.fill(name)
        if allowed:
            expect(pick.locator(f'[data-pid={pid}]')).to_be_visible()
        else:
            expect(pick.get_by_text(REASONS[status],exact=True)).to_be_visible()
            expect(pick.locator('.sug-new')).to_have_count(0);expect(pick.locator('#pick-new')).to_be_disabled();q.press('Enter');expect(pick).to_be_visible()
            expect(p.get_by_role('dialog',name='صنف جديد')).to_have_count(0)
        q.fill(code);q.press('Enter')
        if allowed:
            n+=1;expect(lines).to_have_count(n);expect(lines.last).to_contain_text(name);lines.last.locator('.f-price').fill('15')
        else:
            expect(lines).to_have_count(n);expect(pick.get_by_text(REASONS[status],exact=True)).to_be_visible()
            if status=='no_purchase':p.screenshot(path=out/f'purchase-no-purchase-block-{theme}.png',animations='disabled')
            pick.get_by_role('button',name='إلغاء',exact=True).click()
    p.locator('#save-purchase').click();expect(p.locator('#mp-confirm')).to_be_visible();flags['rice_blocked']=True
    p.evaluate("import('/js/sync.js').then(s=>s.pull())");p.locator('#mp-confirm').click()
    expect(p.locator('#mp-validation')).to_contain_text('أرز بسمتي: الصنف ممنوع الشراء');expect(lines).to_have_count(2)
    assert not err and not ops,(err,ops)
    c.close()

def stocks(b,theme):
    c,p,calls,err,ops,_=setup(b,theme)
    go(p,'#/inventory');q=p.locator('#mp-stock-query');expect(q).to_be_enabled()
    for pid,_,name,code,_,_,active in CASES:
        for term in (name,code):
            q.fill(term);expect(p.locator(f'.mp-stock-row[data-product-id={pid}]')).to_have_count(int(active))
    go(p,'#/inventory/count');p.locator('#cnt-start').click();expect(p.locator('#cnt-prog')).to_contain_text('من 3')
    for pid,_,_,_,_,_,active in CASES:expect(p.locator(f'.mk-count-line[data-pid={pid}]')).to_have_count(int(active))
    p.locator('#cnt-q').fill('سكر أبيض');expect(p.locator('.mk-count-line[data-pid=sugar]')).to_have_count(0)
    # Retained inventory capability: explicit exact code can count a physically present, inactive product.
    p.locator('#prodsearch').fill(CASES[3][3]);p.locator('#prodsearch').press('Enter');expect(p.locator('.mk-count-line[data-pid=sugar]')).to_be_visible()
    for pid,status,name,_,_,_,active in CASES:
        go(p,f'#/items/file/{pid}/moves');profile=p.locator('.mk-product-profile');expect(profile.get_by_role('heading',name='حركة الصنف',exact=True)).to_be_visible()
        expect(profile.get_by_text('الرصيد آخر الفترة',exact=True)).to_be_visible();assert any(k=='report_item_movement' and d['p_product']==pid for k,d in calls)
        if not active:
            expect(profile.locator('.mp-head')).to_contain_text(name)
            if status=='discontinued':
                tools=profile.get_by_role('group',name='إجراءات حركة الصنف');f=tools.get_by_role('button',name='تصفية وفرز');e=tools.get_by_role('button',name='معاينة وتصدير')
                for w in (320,390,960):
                    p.set_viewport_size({'width':w,'height':920});expect(e).to_be_enabled()
                    x,y=f.bounding_box(),e.bounding_box()
                    assert abs(x['y']-y['y'])<=1 and abs(x['width']-y['width'])<=1 and min(x['height'],y['height'])>=44,(w,x,y)
                    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
                p.set_viewport_size({'width':390,'height':920});p.screenshot(path=out/f'product-inactive-history-{theme}.png',animations='disabled')
                f.click();s=p.get_by_role('dialog',name='تصفية وفرز');expect(s).to_be_visible();s.locator('#filter-moveOrder').select_option('oldest');s.locator('#report-filter-apply').click();expect(s).not_to_be_visible()
                expect(e).to_be_enabled();e.click();export=p.get_by_role('dialog',name='معاينة التقرير');expect(export).to_be_visible();p.keyboard.press('Escape');expect(export).not_to_be_visible()
            before=sum(k=='report_stock' for k,_ in calls);go(p,f'#/items/file/{pid}/overview')
            expect(profile.get_by_role('heading',name='الرصيد المسجّل الآن',exact=True)).to_be_visible()
            expect(profile.get_by_text('تقرير القيمة ما بيشمل الأصناف غير الفعّالة.')).to_be_visible();assert sum(k=='report_stock' for k,_ in calls)==before
    go(p,'#/items/file/foreign/moves');expect(profile.get_by_text('ما لقينا هالصنف في كتالوج المنشأة.')).to_be_visible();assert not any(k=='report_item_movement' and d['p_product']=='foreign' for k,d in calls)
    assert not err and not ops,(err,ops)
    c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
        for theme in ('light','dark'): sales(b,theme);purchases(b,theme);stocks(b,theme)
        b.close()
    print('All five product statuses verified in sale, purchase, stock search/auto count and exact history, both themes; no invoice, catalog or stock writes.')
finally:server.shutdown()
