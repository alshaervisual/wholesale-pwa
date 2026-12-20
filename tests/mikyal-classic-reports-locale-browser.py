"""Bilingual Classic reports with exact business, range and permissions in synthetic fixtures."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,importlib.util,sys,threading,csv,zipfile
sp=importlib.util.spec_from_file_location('p',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
DAY='2026-12-19';START='2026-12-01';NAME='أرز تجربة الكلاسيك';REASON='خبطة << بلا ترجمة';PARTY='مؤسسة التجربة';CASH='الصندوق التجريبي';EMP='عامل تجريبي';OWNER='مالك تجريبي'
SUMMARY_KEYS='net_sales cogs gross_profit damage_and_count_loss operating_expenses salaries transfer_fees supplier_discounts supplier_return_difference net_profit purchases unitemized_pending_amount unitemized_cost_from_count unitemized_estimated_profit stock_value_now receivables payables cash_total'.split()
PERMS={'report_summary':'reports.view_cost','report_period_comparison':'reports.view_cost','report_profit_by_product':'reports.view_cost','report_stock':'reports.view_cost','report_counts_damage':'reports.view_cost','report_item_movement':'reports.view_cost','report_integrity_check':'reports.view_cost','report_debts':'reports.view','report_cash_movement':'reports.view','report_expenses':'reports.view','report_workers_owners':'finance.manage'}

def setup(b,origin,lang,theme,denied=False):
    state={'status':'ready'}
    def summary(f,to):return {**{k:2+i for i,k in enumerate(SUMMARY_KEYS)},'from':f,'to':to}
    def hook(route,method,args,url,perms,ops,tstate):
        if method=='purchase_invoices' and 'document_date,status,superseded_by,grand_total,currency_code' in url.query.replace('%2C',','):
            route.fulfill(json=[]);return True
        if method in ('stock_count_items','damage_events'):
            route.fulfill(status=403,json={'message':'No fixture for optional unit details'});return True
        if method not in PERMS:return False
        assert PERMS[method] in perms and args['p_business']==t.BIZ,args
        if state['status']=='failed':route.fulfill(status=503,json={'message':'fixture unavailable'});return True
        if method=='report_stock':
            assert args=={'p_business':t.BIZ,'p_warehouse':None};payload=[] if state['status']=='empty' else [{'name':NAME,'qty_base':20,'value':42.5,'avg_unit_cost':2.125,'below_reorder':True}]
        elif method=='report_counts_damage':
            assert args=={'p_business':t.BIZ,'p_from':START,'p_to':DAY};payload={'counts':[{'count_no':'CNT-SYNTH','date':DAY,'product':NAME,'system':20,'counted':19,'diff':-1,'disposition':'adjust_stock','cost':2.125}],'damage':[{'date':DAY,'product':NAME,'qty':1,'reason':REASON,'cost':2.125}]}
        elif method=='report_item_movement':
            assert args=={'p_business':t.BIZ,'p_from':START,'p_to':DAY,'p_product':'rice'};payload={'opening_qty':20,'rows':[{'date':DAY,'type':'sale_issue','qty':-1,'cost':-2.125}]}
        elif method=='report_summary':payload=summary(args['p_from'],args['p_to'])
        elif method=='report_period_comparison':payload={'period1':summary(args['p_f1'],args['p_t1']),'period2':summary(args['p_f2'],args['p_t2'])}
        elif method=='report_profit_by_product':payload=[{'name':NAME,'qty_base':3,'sales':50,'cogs':40,'profit':10,'margin':0.2}]
        elif method=='report_debts':payload=[{'name':PARTY,'type':'customer','balance':20}]
        elif method=='report_cash_movement':payload=[{'name':CASH,'opening':20,'in':10,'out':3,'closing':27}]
        elif method=='report_expenses':payload=[{'category':'مصاريف تجريبية','total':10,'landed':True}]
        elif method=='report_workers_owners':payload={'employees':[{'name':EMP,'due_to_employee':12,'period_accrued':18,'period_paid':6}],'owners':[{'name':OWNER,'contributions':40,'withdrawals':8}]}
        else:payload={'ok':True,'trial_balance_diff':0,'inventory_gl':54,'inventory_movements':54,'inventory_diff':0,'negative_batches':0}
        route.fulfill(json=payload);return True
    c,p,calls,errors,ops,*_=t.setup(b,origin,390,theme,role='denied' if denied else 'manager',extra_perms=[] if denied else ['reports.view_cost','finance.manage'],hook=hook)
    p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/classic/stock'}",lang)
    return c,p,calls,errors,ops,state

def suite(b,origin,lang,theme,out):
    c,p,calls,errors,ops,state=setup(b,origin,lang,theme);root=p.locator('.mk-classic-dated-paper');R=p.locator('#report-out');en=lang=='en';L=lambda ar,eng:eng if en else ar
    expect(root).to_have_attribute('lang',lang);expect(p.locator('#mk-launch')).to_be_hidden()
    def tab(code):
        p.locator('#rdp-report-select').click();p.locator(f'#rdp-report-picker [data-report-choice={code}]').click()
        expect(root).to_have_attribute('data-report-key',code)
    def run():p.locator('#run-report').click()
    def screenshot(key):
        p.evaluate("async key=>{await document.fonts.ready;if(['stock','counts','item','summary','people','empty'].includes(key)){document.querySelector('#run-report').scrollIntoView({block:'start'});window.scrollBy(0,-72);}else window.scrollTo(0,0);}",key);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'classic-report-{key}-{lang}-{theme}.png',animations='disabled')
    def toggle(lang):p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);window.dispatchEvent(new CustomEvent('mikyal:language',{detail:{language:l}}))}",lang)
    def dates():
        if p.locator('#rdp-filter-period').count():
            p.locator('#rdp-filter-period').click();p.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="range"]').click();p.locator('#filter-from').fill(START);p.locator('#filter-to').fill(DAY);p.locator('#report-filter-apply').click()
        else:raise AssertionError('Classic range controls must use the Mikyal sheet')
    def download(selector):
        with p.expect_download() as pending:p.locator('#classic-report-export-trigger').click();p.locator(selector).click()
        return pending.value
    run();expect(R).to_contain_text(NAME);p.evaluate('window.scrollTo(0,0)');p.screenshot(path=out/f'stock-phone-{lang}-{theme}.png',animations='disabled');expect(R).to_contain_text('2.125');expect(R).to_contain_text(L('تحت حد الطلب','At or below reorder level'));screenshot('stock');before=list(calls)
    toggle('ar' if en else 'en');expect(root).to_have_attribute('lang','ar' if en else 'en');expect(R).to_contain_text(NAME);assert calls==before;toggle(lang)
    stock=download('#exp-csv');assert stock.suggested_filename==('report-stock.csv' if en else 'تقرير-stock.csv');export=list(csv.reader(stock.path().open(encoding='utf-8-sig')));assert export[0][0]==L('الصنف','Product') and export[1][0]==NAME and export[1][2]=='42.5',export
    tab('counts');dates();run();expect(R).to_contain_text('CNT-SYNTH');expect(R).to_contain_text(REASON);expect(R).to_contain_text(L('تعديل المخزون','Stock adjustment'));screenshot('counts');d=download('#exp-csv');rows=list(csv.reader(d.path().open(encoding='utf-8-sig')));assert rows[1][3]==REASON and len(rows)==2
    tab('item');dates();p.locator('#r-prod-open').click();product_sheet=p.locator('#r-prod-sheet');expect(product_sheet).to_be_visible();expect(p.locator('#r-prod')).to_be_hidden();expect(product_sheet.locator('[data-entity-choice=foreign]')).to_have_count(0);p.screenshot(path=out/f'movements-product-picker-{lang}-{theme}.png',animations='disabled');product_sheet.locator('input[type=search]').fill('___');expect(product_sheet.get_by_role('status')).to_be_visible();product_sheet.locator('input[type=search]').fill('أرز');product_sheet.locator('[data-entity-choice=rice]').click();expect(product_sheet).to_be_hidden();expect(p.locator('#r-prod-open')).to_be_focused();run();expect(R).to_contain_text(L('صرف للبيع','Sale issue'));expect(R).to_contain_text('-2.125');p.evaluate('window.scrollTo(0,0)');p.screenshot(path=out/f'movements-phone-{lang}-{theme}.png',animations='disabled');screenshot('item');movements=download('#exp-csv');assert list(csv.reader(movements.path().open(encoding='utf-8-sig')))==[[L('التاريخ','Date'),L('النوع','Type'),L('الكمية','Quantity'),L('التكلفة','Cost')],[DAY,L('صرف للبيع','Sale issue'),'-1','-2.125']];xlsx=download('#exp-xlsx');
    with zipfile.ZipFile(xlsx.path()) as z:
        sheet1=z.read('xl/worksheets/sheet1.xml').decode();assert '<v>-2.125</v>' in sheet1 and '<v>20</v>' not in sheet1
    for code,ar,eng in [('summary','صافي الربح','Net profit'),('compare','الفترة 1','First period'),('profit','الهامش','Margin'),('debts',PARTY,PARTY),('cash',CASH,CASH),('expenses','مصاريف تجريبية','مصاريف تجريبية'),('people',EMP,EMP),('integrity','فرق ميزان القيود','Trial balance difference')]:
        tab(code);dates() if code in ('cash','expenses') else None;run();expect(R).to_contain_text(L(ar,eng));
        if code in ('summary','people'):screenshot(code)
    tab('stock');state['status']='empty';run();expect(R).to_contain_text(L('لا توجد بيانات','No data.'));screenshot('empty')
    state['status']='failed';run();expect(R.get_by_role('alert')).to_contain_text(L('ما قدرنا نتحقق','Could not verify'));expect(R).not_to_contain_text('42.5');screenshot('failed')
    c.set_offline(True);run();expect(R).to_contain_text(L('اتصل بالإنترنت','Connect to the internet'));screenshot('offline');c.set_offline(False)
    # Reach the exact old Comparison route through the actual modern report link, not a test-only UI.
    state['status']='ready'
    range_params=f'from={START}&to={DAY}&f2=2026-11-01&t2=2026-11-19'
    p.evaluate("q=>{location.hash='#/reports/comparison?'+q}",range_params)
    modern=p.locator('.mk-report-comparison');link=modern.locator('a[href^="#/reports/classic/compare"]');expect(link).to_have_attribute('href','#/reports/classic/compare?'+range_params);link.click();expect(root).to_have_attribute('data-report-key','compare');expect(R.get_by_role('row')).to_have_count(len(SUMMARY_KEYS)+1)
    assert [call for call in calls if call[0]=='report_period_comparison'][-1]==('report_period_comparison',{'p_business':t.BIZ,'p_f1':START,'p_t1':DAY,'p_f2':'2026-11-01','p_t2':'2026-11-19'}),calls[-4:]
    expect(p.locator('.mk-classic-reports,#main .tabs')).to_have_count(0)
    p.evaluate("q=>{location.hash='#/reports/classic?from='+q[0]+'&to='+q[1]}",[START,DAY]);expect(root).to_have_attribute('data-report-key','summary');expect(root.locator('#r-from')).to_have_value(START);expect(R.get_by_role('row')).to_have_count(len(SUMMARY_KEYS)+1)
    assert set(PERMS).issubset({name for name,_ in calls}) and not ops and not errors,(calls,ops,errors);c.close()
    c,p,calls,errors,ops,_=setup(b,origin,lang,theme,True);expect(p.locator('.mk-classic-dated-paper[data-report-key=unavailable]').get_by_role('alert')).to_be_visible();assert not any(name in PERMS for name,_ in calls) and not errors and not ops;c.close()

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
    srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as w:
            b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);origin=f'http://127.0.0.1:{srv.server_port}'
            for lang in sys.argv[2:3] or ('ar','en'):
                for theme in sys.argv[3:4] or ('light','dark'):suite(b,origin,lang,theme,out)
            b.close()
        print('Classic reports: all localized sources, stock data, permissions, unchanged exports, offline/failed states and switched language passed.')
    finally:srv.shutdown()
