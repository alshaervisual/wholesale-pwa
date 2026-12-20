"""Bilingual classic invoice finder, loopback fixture only, no real or mock writes."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('purchase',root/'tests/mikyal-purchase-browser.py');t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
S='fe92b7c6-43e2-4d14-ab1c-311bb8844042';P='60e785a0-0000-4000-8000-000000000002';O='60e785a0-0000-4000-8000-000000000003';F='60e785a0-0000-4000-8000-000000000004';party='سوق تجريبي';supplier='توريد تجريبي';details='الخدمة غير متاحة للتجربة';d='2026-12-19'
rows={'sale':[dict(id=S,doc_no='S-01042',date=d,party=party,total=360,outstanding=260),dict(id=O,doc_no='S-01040',date=d,party=None,total=42,outstanding=0),dict(id=F,doc_no='S-01020',date='2026-07-01',party='فاتورة قديمة',total=60,outstanding=60)],'purchase':[dict(id=P,doc_no='P-00322',date=d,party=supplier,total=100,outstanding=100,supplier_invoice_no='REF-0032')]}
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for w,theme,lang in [(390,m,l) for m in ('light','dark') for l in ('ar','en')]+[(320,'light','en'),(1263,'light','en')]:
   reads=[];invoice=[];bad=[];rev_bad=[];en=lang=='en';label=f'{lang}-{w}-{theme}'
   def hook(r,k,x,u,perms,s,tstate):
    if k=='list_documents':
     assert x['p_business']==t.BIZ and x['p_limit']==500 and x['p_kind'] in rows and 'reports.view' in perms,x;reads.append(x)
     if bad:r.fulfill(status=503,json={'message':details});return True
     r.fulfill(json=[row for row in rows[x['p_kind']] if x['p_from']<=row['date']<=x['p_to']]);return True
    if k=='get_invoice':
     assert x['p_business']==t.BIZ and x['p_kind'] in rows;item=next(row for row in rows[x['p_kind']] if row['id']==x['p_id']);invoice.append(x)
     r.fulfill(json=dict(item,kind=x['p_kind'],items=[dict(name='صنف تجريبي',unit='حبة',qty=1,price=item['total'],discount=0,total=item['total'])]));return True
    if k=='list_invoice_revisions':
     assert x['p_business']==t.BIZ and x['p_kind'] in rows
     if rev_bad:r.fulfill(status=503,json={'message':details});return True
     r.fulfill(json=[dict(revision_no=2,edited_at='2026-12-19T14:00:00',reason='سبب تجريبي',old_total=69,new_total=60)] if x['p_doc_no']=='S-01020' else []);return True
    if k=='sync_apply':raise AssertionError('Finder must not write')
    return False
   c,p,calls,err,sent,*_=t.setup(b,origin,w,mode=theme,role='manager',height=844,hook=hook,extra_perms=['sales.create']);p.set_default_timeout(5500)
   work=p.locator('.mk-classic-finder');grid=work.locator('#fnd-list');tot=work.locator('#fnd-sum');query=work.locator('#fnd-q');status=work.locator('#fnd-status');sheet=work.locator('#fnd-status-picker');opts=sheet.locator('[data-status-choice]');start=work.locator('#fnd-from');end=work.locator('#fnd-to')
   def wording(ar,eng):return eng if en else ar
   def shot(name):
    if name=='finder-revision-details': p.locator('#revisions table').scroll_into_view_if_needed()
    elif name in ('finder-results','finder-filtered','finder-no-matches','finder-purchase','finder-widened'): grid.scroll_into_view_if_needed()
    else:p.evaluate('window.scrollTo(0,0)')
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=out/f'app-{name}-{label}.png',animations='disabled')
   def pick(value):
    status.click();expect(sheet).to_be_visible();sheet.locator(f'[data-status-choice={value}]').click();expect(sheet).to_be_hidden();expect(status).to_be_focused()
   def switch(l):p.evaluate("async l=>{(await import('/js/mikyal-more.js')).useLanguage(l)}",l)
   p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/invoices/classic/sale'}",lang);expect(work).to_have_attribute('dir',wording('rtl','ltr'));expect(work.locator('.mcf-types [data-tab=sale]')).to_have_attribute('aria-pressed','true');expect(work.locator('.mk-catalog-legacy-note')).to_have_count(0);expect(grid).to_contain_text('S-01042');expect(grid).to_contain_text('S-01040');expect(grid).not_to_contain_text('S-01020');expect(tot).to_contain_text('402');assert len(reads)==1;shot('finder-sale'); themeBtn=work.get_by_role('button',name=wording('تبديل الوضع الداكن','Toggle dark mode'));themeBtn.click();expect(p.locator('html')).to_have_attribute('data-theme','light' if theme=='dark' else 'dark');themeBtn.click();expect(p.locator('html')).to_have_attribute('data-theme',theme);assert len(reads)==1
   shot('finder-results');expect(start).to_have_attribute('type','date');expect(end).to_have_attribute('type','date');expect(work.locator('select#fnd-status')).to_have_count(0)
   status.focus();status.press('Enter');expect(sheet).to_have_accessible_name(wording('اختَر حالة الدفع','Choose a payment state'));expect(status).to_have_attribute('aria-expanded','true');expect(sheet.locator('header button')).to_be_focused()
   assert opts.evaluate_all('xs=>xs.map(x=>x.dataset.statusChoice)')==['all','open','partial','debt','paid'];assert opts.all_text_contents()==wording(['كل الحالات','عليها متبقي','دفع جزئي','آجلة (بلا دفع)','مدفوعة بالكامل'],['All payment states','Balance remaining','Partly unpaid','Full amount unpaid','Paid in full'])
   expect(sheet.locator('[aria-current]')).to_have_attribute('data-status-choice','all');shot('finder-sale-status');p.keyboard.press('Escape');expect(sheet).to_be_hidden();expect(status).to_be_focused();expect(status).to_have_attribute('aria-expanded','false')
   status.click();p.mouse.click(2,2);expect(sheet).to_be_hidden();expect(status).to_be_focused()
   pick('open');expect(grid).to_contain_text('S-01042');expect(grid).not_to_contain_text('S-01040');expect(tot).to_contain_text('260');pick('partial');expect(grid).to_contain_text('S-01042');expect(grid).not_to_contain_text('S-01040');pick('debt');expect(grid).not_to_contain_text('S-01042');expect(grid).not_to_contain_text('S-01040')
   pick('paid');expect(status).to_have_accessible_name(wording('الحالة مدفوعة بالكامل','Payment state Paid in full'));expect(grid).to_contain_text('S-01040');expect(grid).not_to_contain_text('S-01042');expect(tot).to_contain_text('42');shot('finder-filtered');status.click();expect(sheet.locator('[aria-current]')).to_have_attribute('data-status-choice','paid');sheet.locator('[data-status-choice=paid]').click();expect(sheet).to_be_hidden();expect(status).to_be_focused()
   if w==390:
    switch(wording('en','ar'));expect(status).to_have_accessible_name(wording('Payment state Paid in full','الحالة مدفوعة بالكامل'));switch(lang)
   assert len(reads)==1;pick('all');query.fill(party);expect(grid.get_by_role('button')).to_have_count(1);expect(grid).to_contain_text('S-01042')
   if w==390:
    switch(wording('en','ar'));expect(work).to_have_attribute('dir',wording('ltr','rtl'));expect(query).to_have_value(party);expect(grid.get_by_role('button')).to_have_count(1);assert len(reads)==1;switch(lang);expect(grid.get_by_role('button',name=wording('فتح','Open'))).to_be_visible()
   query.fill('no match');query.blur();expect(grid).to_contain_text(wording('لا توجد فواتير مطابقة','No matching invoices.'));shot('finder-no-matches');query.fill('');query.blur()
   work.locator('[data-tab=purchase]').click();expect(work.locator('[data-tab=purchase]')).to_have_attribute('aria-pressed','true');expect(work.locator('[data-tab=sale]')).to_have_attribute('aria-pressed','false');expect(grid).to_contain_text('P-00322');expect(grid).to_contain_text(supplier);expect(grid).not_to_contain_text('S-01042');expect(work.get_by_role('link',name=wording('كاشف الفواتير الجديد','New invoice finder'))).to_have_attribute('href','#/invoices/purchase');shot('finder-purchase');status.click();expect(sheet).to_be_visible();shot('finder-purchase-status');p.keyboard.press('Escape');expect(sheet).to_be_hidden();expect(status).to_be_focused(); grid.get_by_role('button',name=wording('فتح','Open')).click(); pc=p.locator('#invoice'); expect(pc.get_by_role('heading')).to_contain_text('P-00322'); expect(pc).to_contain_text(wording('مرجع المورد','Supplier reference')); expect(pc).to_contain_text('REF-0032'); expect(pc).to_have_attribute('lang',lang); shot('finder-purchase-details'); p.keyboard.press('Escape')
   work.locator('[data-tab=sale]').click();expect(grid).to_contain_text('S-01042');query.fill('S-01020');query.press('Enter');classic=p.locator('#invoice');expect(classic.get_by_role('heading')).to_contain_text('S-01020');expect(classic).to_have_attribute('lang',lang);expect(classic.get_by_role('heading')).to_contain_text(wording('فاتورة بيع','Sales invoice'));expect(classic).to_contain_text(wording('المتبقي','Balance remaining'));expect(classic.locator('#return-toggle')).to_contain_text(wording('تسجيل مرتجع','Record a return'));expect(classic.locator('#return-toggle').locator('xpath=ancestor::*[@lang][1]')).to_have_attribute('lang',lang);expect(classic.locator('#revisions')).to_contain_text(wording('سجل التعديلات','Revision history'));classic.locator('#revisions summary').click();expect(classic.locator('#revisions')).to_contain_text('سبب تجريبي');shot('finder-sales-details');shot('finder-revision-details');expect(start).to_have_value('2000-01-01');assert reads[-1]['p_from']=='2000-01-01' and invoice[-1]['p_id']==F;p.keyboard.press('Escape');expect(classic).to_have_count(0);query.fill('');query.blur();expect(grid).to_contain_text('S-01020');shot('finder-widened')
   rev_bad.append(True);query.fill('S-01020');query.press('Enter');expect(classic.get_by_role('heading')).to_contain_text('S-01020');expect(classic.locator('#rev-slot')).to_contain_text(wording('ما قدرنا نقرأ سجل التعديلات.','Could not read revision history.'));expect(classic.locator('#revisions')).to_have_count(0);shot('finder-revision-error');p.keyboard.press('Escape');query.fill('');query.blur();rev_bad.clear()
   bad.append(True);end.fill('2026-12-20');expect(grid).to_contain_text(wording('ما قدرنا نقرأ الفواتير','Could not read the invoices'));expect(grid).to_contain_text(details);expect(tot).to_be_empty();shot('finder-error');bad.clear()
   c.set_offline(True);expect(grid).to_contain_text(wording('الكاشف يحتاج اتصالاً','Connect to the internet to find invoices'));shot('finder-offline');before=len(reads);c.set_offline(False);expect(grid).to_contain_text('S-01042');assert len(reads)==before+1 and not sent and not err,(err,sent);c.close()
  def restricted(r,k,x,u,perms,s,tstate):
   if k=='sync_pull':r.fulfill(json=t.old.pull('ar',['purchases.create','sync.use']));return True
   if k=='list_documents':assert x['p_kind']=='purchase';r.fulfill(json=rows['purchase']);return True
   if k=='sync_apply':raise AssertionError('Finder must not write')
   return False
  c,p,calls,err,sent,*_=t.setup(b,origin,390,role='buyer',hook=restricted);p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");p.evaluate("localStorage.setItem('mikyal.home.language','en');location.hash='#/invoices/classic/sale'");expect(p.get_by_role('alert')).to_contain_text('Your account cannot view these invoices.');p.evaluate("location.hash='#/invoices/classic/purchase'");expect(p.locator('#fnd-list')).to_contain_text('P-00322');expect(p.locator('[data-tab=sale]')).to_have_count(0);assert not [x for k,x in calls if k=='list_documents' and x['p_kind']=='sale'] and not err and not sent;c.close()
  print('Classic finder passed: isolated scoped reads, shared status chooser, all five preserved options, keyboard/backdrop/focus, matched totals/filters, exact expanded invoice-number search, live locale without refetch, localized exact invoice details/revision labels and localized return controls, offline/error and denied invoice type.')
finally:server.shutdown()
