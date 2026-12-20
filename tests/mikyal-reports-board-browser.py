"""Permission-scoped report candidates on a synthetic read-only loopback fixture."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
from mikyal_report_toolbar_check import toolbar
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
biz=t.BIZ;first='953ffcbe-99a2-4d14-ab1c-311bb8844042';second='c3206d3e-0a18-45fe-a517-a29dd8e85108';third='802f4120-5ef1-4b0d-ba7a-4a952d762377';fourth='b4ab0d9a-71e2-4e72-bba7-9b9322c95c82';flags={}
def money_summary(a,b):return dict(**{'from':a,'to':b},net_sales=18420 if b=='2026-12-19' else 16200,cogs=11440,gross_profit=6980,operating_expenses=680,damage_and_count_loss=210,salaries=700,transfer_fees=50,supplier_discounts=0,supplier_return_difference=0,net_profit=5340 if b=='2026-12-19' else 4820,unitemized_pending_amount=0,unitemized_cost_from_count=0,unitemized_estimated_profit=0,purchases=999999)
def hook(r,k,d,u,perms,sent,tstate):
 q=parse_qs(u.query);reply=None
 if k=='report_summary':
  assert 'reports.view_cost' in perms and d['p_business']==biz
  if flags.get('fail'):r.fulfill(status=503,json={'message':'summary unavailable'});return True
  reply=money_summary(d['p_from'],d['p_to']);
  if flags.get('bad_range'):reply['from']='2020-01-01'
 elif k=='report_period_comparison':
  assert 'reports.view_cost' in perms and d['p_business']==biz
  reply={f'period{i}':money_summary(d['p_f'+str(i)],d['p_t'+str(i)]) for i in (1,2)}
 elif k=='purchase_invoices' and q.get('select',[''])[0].startswith('id,business_id,document_date'):
  assert 'reports.view_cost' in perms and q['superseded_by']==['is.null'] and q['status']==['eq.posted'] and q['business_id']==['eq.'+biz],q
  p0='2026-12-19' if '2026-12-19' in q['and'][0] else '2026-11-19';reply=[dict(id=first,business_id=biz,document_date=p0,status='posted',superseded_by=second if flags.get('old_leak') else None,grand_total=7160 if p0.endswith('12-19') else 6950,currency_code='ILS')]
 elif k=='report_profit_by_product':
  assert 'reports.view_cost' in perms and d['p_business']==biz
  reply=[] if flags.get('empty') else [dict(product_id=i,name=n,qty_base=q,sales=s,cogs=c,profit=s-c) for i,n,q,s,c in [(first,'أرز بسمتي',38,380,286),(second,'زيت زيتون',13,260,190),(third,'طحين أبيض',10,110,122)]]
 elif k=='report_cash_movement':
  assert 'reports.view' in perms and d['p_business']==biz
  reply=[dict(cash_account_id=first,name='الصندوق الرئيسي',opening=8500,closing=9850,**{'in':3250,'out':1900}),dict(cash_account_id=second,name='صندوق آخر',opening=10,closing=13,**{'in':4,'out':1})]
 elif k=='cash_accounts' and 'currency_code' in q.get('select',[''])[0]:
  assert q['business_id']==['eq.'+biz];reply=[dict(id=i,business_id=biz,currency_code=c,name=n,is_active=True) for i,c,n in [(first,'ILS','الصندوق الرئيسي'),(second,'USD','صندوق آخر')]]
 elif k=='report_expenses':
  assert 'reports.view' in perms and d['p_business']==biz
  reply=[dict(category='كهرباء',total=450,landed=False),dict(category='صيانة',total=230,landed=False),dict(category='نقل توريد',total=140,landed=True)]
 elif k=='report_workers_owners':
  assert 'finance.manage' in perms and d['p_business']==biz
  reply=dict(employees=[dict(employee_id=first,name='عامل المخزن',due_to_employee=320,period_accrued=700,period_paid=380)],owners=[dict(owner_id=second,name='مالك النشاط',contributions=2000,withdrawals=400)])
 elif k=='report_integrity_check':
  assert 'reports.view_cost' in perms and d=={'p_business':biz};reply=dict(trial_balance_diff=0,inventory_diff=0,negative_batches=0,ok=not flags.get('bad_integrity'))
 else:return False
 r.fulfill(json=reply);return True
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);spec=[('reports','المال والرقابة'),('pnl','5,340.00 ILS'),('comparison','6,950.00 ILS'),('product-profit','94.00 ILS'),('document-report','7,160.00 ILS'),('balances','إلنا'),('cash','9,850.00 ILS'),('expenses','تكلفة مرتبطة بالمخزون'),('workers','2,000.00 ILS'),('integrity','ما ظهرت فروق'),('report-unavailable','الصلاحية غير متاحة'),('product-moves','اعرض حركة الصنف')]
  for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1263,'dark')]:
   c,p,calls,err,ops,*_=t.setup(b,origin,width,theme,role='manager',inventory=True,accounts=True,supplier_pay=True,height=844 if width<900 else 909,hook=hook);p.set_default_timeout(6250);page=p.locator('.mk-reports-board');content=page.locator('.mp-report-content')
   def route(k):p.evaluate('x=>{location.hash=x;window.scrollTo(0,0);}', '#/reports'+('' if k=='reports' else '/'+k))
   def grab(k,modal=False):
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');p.evaluate('window.scrollTo(0,0)');assert p.evaluate('document.documentElement.scrollWidth <= visualViewport.width+1');assert all(page.locator('.mp-report-row .mp-bill-who > :is(strong,small)').evaluate_all('nodes=>nodes.map(n=>n.scrollWidth<=n.clientWidth+1)'));p.screenshot(path=out/f'app-{k}-{width}-{theme}.png',animations='disabled')
    if k in ('reports','reports-en'):
     p.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');p.screenshot(path=out/f'app-{k}-bottom-{width}-{theme}.png',animations='disabled');p.evaluate('window.scrollTo(0,0)')
   for k,needle in spec:
    route(k);expect(content).to_contain_text(needle);expect(content).not_to_contain_text('999,999');
    if k not in ('reports','report-unavailable'):toolbar(p,count=1 if k in ('integrity','product-moves') else 2)
    grab(k)
    if k=='pnl':
     page.locator('#report-export').click();dlg=p.get_by_role('dialog',name='معاينة التقرير');expect(dlg.locator('canvas')).to_be_visible();grab('pnl-preview',True);dlg.locator('header button').click()
    if k=='comparison':
     page.get_by_role('button',name='تصفية وفرز',exact=True).click();sheet=page.get_by_role('dialog',name='تصفية وفرز');expect(sheet).to_be_visible();grab('comparison-period',True);sheet.locator('#filter-f2').fill('2026-11-20');sheet.get_by_role('button',name='تطبيق').click();expect(sheet.get_by_role('alert')).to_contain_text('تاريخ بداية');sheet.get_by_role('button',name='إلغاء').click()
    if k=='cash':
     page.locator('#mp-report-cash').select_option(second);expect(content).to_contain_text('عملة الصندوق مختلفة');expect(content).not_to_contain_text('9,850.00 ILS');grab('cash-currency');page.locator('#mp-report-cash').select_option(first);expect(content).to_contain_text('9,850.00 ILS')
    if k=='integrity':expect(page.get_by_role('button',name='الفترة')).to_have_count(0)
   flags['old_leak']=True;route('document-report');expect(content).to_contain_text('غير متاح');expect(content).not_to_contain_text('7,160');grab('document-unavailable');flags.clear();flags['bad_range']=True;route('pnl');expect(content).to_contain_text('ما قدرنا نتحقق');expect(content).not_to_contain_text('5,340');grab('pnl-error');flags.clear();flags['empty']=True;route('product-profit');expect(content).to_contain_text('ما في نتائج مؤكدة');grab('product-profit-empty');flags.clear();flags['bad_integrity']=True;route('integrity');expect(content).to_contain_text('ما قدرنا نتحقق');expect(content).not_to_contain_text('ما ظهرت فروق');flags.clear();c.set_offline(True);expect(content).to_contain_text('التقرير المؤكد يحتاج إنترنت');grab('integrity-offline')
   assert not ops and not err,(ops,err);c.close()
  en_spec=[('reports','Reports','Finance and controls'),('pnl','Profit and loss','5,340.00 ILS'),('comparison','Compare two periods','6,950.00 ILS'),('product-profit','Product profit','94.00 ILS'),('document-report','Sales and purchases','7,160.00 ILS'),('balances','Account balances','Owed to us'),('cash','Cash account activity','9,850.00 ILS'),('expenses','Expenses','Inventory-related cost'),('workers','Employees and owners','2,000.00 ILS'),('integrity','Ledger checks','No differences above the check threshold'),('report-unavailable','Report states','Access unavailable'),('product-moves','Product movements','Show product movements')]
  for width,theme in [(320,'light'),(390,'light'),(390,'dark')]:
   c,p,calls,err,ops,*_=t.setup(b,origin,width,theme,role='manager',inventory=True,accounts=True,supplier_pay=True,height=844,hook=hook);p.set_default_timeout(6250);page=p.locator('.mk-reports-board');content=page.locator('.mp-report-content');p.evaluate("localStorage.setItem('mikyal.home.language','en')")
   for k,heading,needle in en_spec:
    route(k);expect(page.get_by_role('heading',name=heading,exact=True)).to_be_visible();expect(page).to_have_attribute('dir','ltr');expect(content).to_contain_text(needle);expect(content).not_to_contain_text('999,999');grab(k+'-en');
    if k not in ('reports','report-unavailable'):toolbar(p,count=1 if k in ('integrity','product-moves') else 2)
    if k=='reports':expect(page.get_by_role('link',name='Inventory value',exact=False)).to_be_visible();expect(page.get_by_role('link',name='Stock counts and damage',exact=False)).to_be_visible()
    if k=='pnl':
     page.get_by_role('button',name='Preview and export').click();dlg=p.get_by_role('dialog',name='Report preview');expect(dlg.locator('canvas')).to_be_visible();grab('pnl-preview-en',True)
     dlg.locator('#report-export-options').click()
     with p.expect_download() as downloaded:p.locator('#report-export-menu #report-csv').click()
     p.keyboard.press('Escape')
     data=Path(downloaded.value.path()).read_text(encoding='utf-8-sig');assert all(v in data for v in ('Profit and loss','Net sales','18420','Net profit','5340','Currency: ILS')) and '999999' not in data,data;dlg.get_by_role('button',name='Close').click()
    if k=='comparison':
     page.get_by_role('button',name='Filter and sort').click();sheet=page.get_by_role('dialog',name='Filter and sort');expect(sheet).to_be_visible();grab('comparison-period-en',True);sheet.locator('#filter-f2').fill('2026-11-20');sheet.get_by_role('button',name='Apply').click();expect(sheet.get_by_role('alert')).to_contain_text('The start date must be on or before the end date');sheet.get_by_role('button',name='Cancel').click()
     previous=[d for name,d in calls if name=='report_period_comparison'][-1];p.locator('.mk-reports-board .mp-dock .mk-pill-nav button').click();p.locator('.mk-reports-board .mk-shared-more[open] .mk-more-language').click();expect(page).to_have_attribute('dir','rtl');expect(content).to_contain_text('6,950.00 ILS');assert [d for name,d in calls if name=='report_period_comparison'][-1]==previous
     p.locator('.mk-reports-board .mp-dock .mk-pill-nav button').click();p.locator('.mk-reports-board .mk-shared-more[open] .mk-more-language').click();expect(page).to_have_attribute('dir','ltr');expect(content).to_contain_text('6,950.00 ILS');assert [d for name,d in calls if name=='report_period_comparison'][-1]==previous
    if k=='product-profit':expect(content).to_contain_text('أرز بسمتي');expect(content).to_contain_text('Loss')
    if k=='cash':
     page.locator('#mp-report-cash').select_option(second);expect(content).to_contain_text('The cash account uses a different currency');expect(page.get_by_role('button',name='Preview and export')).to_be_disabled();expect(content).not_to_contain_text('9,850.00 ILS');grab('cash-currency-en');page.locator('#mp-report-cash').select_option(first);expect(content).to_contain_text('9,850.00 ILS')
   flags['old_leak']=True;route('document-report');expect(content).to_contain_text('Unavailable');expect(content).not_to_contain_text('7,160');expect(page.get_by_role('button',name='Preview and export')).to_be_disabled();grab('document-unavailable-en');flags.clear()
   flags['bad_range']=True;route('pnl');expect(content).to_contain_text('Could not verify the report');expect(content).not_to_contain_text('5,340');grab('pnl-error-en');flags.clear()
   flags['empty']=True;route('product-profit');expect(content).to_contain_text('No verified results');grab('product-profit-empty-en');flags.clear()
   flags['bad_integrity']=True;route('integrity');expect(content).to_contain_text('Could not verify the report');expect(content).not_to_contain_text('No differences above the check threshold');flags.clear()
   c.set_offline(True);expect(content).to_contain_text('Connect to the internet to verify the report');expect(page.get_by_role('button',name='Preview and export')).to_be_disabled();grab('integrity-offline-en');assert not ops and not err,(ops,err);c.close()
  c,p,calls,err,ops,*_=t.setup(b,origin,inventory=True,hook=hook);p.evaluate("()=>{localStorage.setItem('mikyal.home.language','en');location.hash='#/reports'}");expect(p.locator('.mp-report-content')).to_contain_text('Expenses');expect(p.locator('.mp-report-content')).not_to_contain_text('Product profit');p.evaluate("location.hash='#/reports/product-profit'");expect(p.locator('.mp-report-content')).to_contain_text('Your account does not have access to this report');assert not [x for x in calls if x[0]=='report_profit_by_product'];assert not ops and not err;c.close()
  c,p,calls,err,ops,*_=t.setup(b,origin,inventory=True,hook=hook);p.evaluate("location.hash='#/reports'");expect(p.locator('.mp-report-content')).to_contain_text('المصروفات');expect(p.locator('.mp-report-content')).not_to_contain_text('ربح الأصناف');p.evaluate("location.hash='#/reports/product-profit'");expect(p.locator('.mp-report-content')).to_contain_text('صلاحية');assert not [x for x in calls if x[0]=='report_profit_by_product'];assert not ops and not err;c.close()
  ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Phase5-Apple-preview.html'
  if not file.is_file(): print("Optional design reference not present; app assertions completed.")
  for theme in (('light','dark') if file.is_file() else ()):
   for k,_ in spec:
    if k=='product-moves':continue
    ref.goto(file.as_uri()+f'?view={k}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{k}-{theme}.png',animations='disabled',full_page=True)
    if k=='comparison':ref.locator('[data-sheet="period"]').first.evaluate('el=>el.click()');ref.screenshot(path=out/f'board-comparison-period-{theme}.png',animations='disabled')
  print('Report boards passed: exact period/snapshot scope, authorized roles, malformed results and no writes.')
finally:server.shutdown()
