"""Read-only loopback proof of the Apple sale register and posted detail boards."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
BIZ=t.BIZ=t.old.BIZ='750bab42-0986-40b6-b720-921127f33711'; FIRST='fe92b7c6-43e2-4871-ae37-82e1c1334253'; SECOND='60e785a0-d8c8-4331-a77a-94ecd7b96a1e'; PARTY='750bab42-0986-40b6-b720-921127f33715'; OTHER='750bab42-0986-40b6-b720-921127f33716'; CASH='750bab42-0986-40b6-b720-921127f33717'
DOCS=[dict(id=FIRST,doc_no='S-01042',date='2026-12-19',party='متجر الساحة',total=360,outstanding=260),dict(id=SECOND,doc_no='S-01041',date='2026-12-18',party='متجر النخيل',total=480,outstanding=0)]
ITEMS=[dict(name='أرز بسمتي',unit='كرتونة',qty=2,price=120,discount=0,total=240,line_id='44444444-0000-4000-8000-000000000001'),dict(name='زيت زيتون',unit='عبوة',qty=3,price=40,discount=0,total=120,line_id='44444444-0000-4000-8000-000000000002')]

def launch(browser,width,theme):
  flags=dict(previous=False,wrong_party=False,no_meta=False,closed=False,empty=False,malformed=False,permission=False,legacy=False)
  def hook(r,k,d,u,perms,sent,tstate):
    if k=='sync_pull':
      reply=t.old.pull('ar',[p for p in perms if not(flags['permission'] and p=='finance.manage')]);reply['parties']+=[dict(id=PARTY,business_id=BIZ,party_type='customer',name='متجر الساحة',is_active=True)]
      reply['cash_accounts']+=[dict(id=CASH,business_id=BIZ,name='الصندوق الرئيسي',is_active=True,account_type='cash')];r.fulfill(json=reply);return True
    if k=='list_documents' and d.get('p_kind')=='sale':
      assert d['p_business']==BIZ and (d['p_limit']==20 or flags['legacy'] and d['p_limit'] in (100,500)),d
      rows=[row for row in DOCS if d['p_from']<=row['date']<=d['p_to']]
      r.fulfill(json=[dict(DOCS[0],date='2026-02-30')] if flags['malformed'] else [] if flags['empty'] else rows);return True
    if k=='get_invoice' and d.get('p_kind')=='sale':
      assert d['p_business']==BIZ and d['p_id'] in [FIRST,SECOND];row=next(x for x in DOCS if x['id']==d['p_id']);r.fulfill(json=dict(row,kind='sale',party_id=PARTY if row['id']==FIRST else OTHER,paid=100,subtotal=row['total'],discount=0,notes='تجريبي',items=ITEMS));return True
    if k=='sales_invoices':
      q=parse_qs(u.query);assert r.request.method=='GET' and q['business_id']==['eq.'+BIZ],q
      raw=q['id'][0];ids=raw[4:-1].split(',') if raw.startswith('in.(') else [raw[3:]]
      assert set(ids)<=set([FIRST,SECOND]),q
      if flags['no_meta']:r.fulfill(status=403,json={'code':'42501'});return True
      vals=[dict(id=row['id'],business_id=BIZ,status='posted',superseded_by=SECOND if flags['previous'] and row['id']==FIRST else None,currency_code='ILS',customer_id=(OTHER if flags['wrong_party'] else PARTY) if row['id']==FIRST else OTHER,document_date=row['date'],doc_no=row['doc_no']) for row in DOCS if row['id'] in ids];r.fulfill(json=vals);return True
    if k=='open_invoices':
      assert d=={'p_business':BIZ,'p_party':PARTY,'p_ledger':'customer'},d
      r.fulfill(json=([dict(DOCS[0])] if not flags['closed'] else [])+[dict(DOCS[1],outstanding=45)]);return True
    if k=='cash_accounts':
      q=parse_qs(u.query);assert q['business_id']==['eq.'+BIZ] and q['currency_code']==['eq.ILS'],q
      r.fulfill(json=[dict(id=CASH,business_id=BIZ,is_active=True,currency_code='ILS')]);return True
    if k=='get_store_settings':r.fulfill(json={'store_name':'مكيال للتجربة','thermal_default':False});return True
    if k=='get_sale_copy_signature_v1':r.fulfill(json={'state':'unsigned'});return True
    if k=='sync_apply':raise AssertionError('Read-only QA submitted a document')
    return False
  ctx,page,calls,errors,ops,*_=t.setup(browser,origin,width,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,extra_perms=['documents.edit','documents.reverse'],height=844 if width<500 else 853,hook=hook)
  page.set_default_timeout(5000);page.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");return ctx,page,calls,errors,ops,flags

def go(p,ref):p.evaluate('href=>{location.hash=href;window.scrollTo(0,0)}',ref)
def grab(p,path):p.evaluate('document.fonts.ready');p.mouse.move(2,2);p.screenshot(path=out/path,animations='disabled')

try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,theme in ((390,'light'),(390,'dark'),(1348,'light'),(1348,'dark'),(320,'dark')):
   c,p,calls,errors,ops,f=launch(browser,width,theme)
   sale=p.locator('.mk-sale-register-board');go(p,'#/sales/list')
   matches=sale.locator('.mk-reg-main .mk-reg-row');expect(matches).to_have_count(2);expect(matches.first).to_contain_text('260.00');expect(sale).not_to_contain_text('null')
   if width==390:
    p.evaluate('document.activeElement.blur()');grab(p,f'app-sales-list-{theme}.png')
   search=sale.locator('.mk-reg-search input');search.fill('S-01042');expect(matches).to_have_count(1)
   matches.first.click();pay=sale.get_by_role('link',name='تسجيل دفعة');expect(pay).to_have_attribute('href',f'#/finance/customer-receipt/{PARTY}/sale/{FIRST}');expect(sale.get_by_role('heading',name='تفاصيل فاتورة بيع')).to_be_visible()
   expect(sale.locator('.mk-reg-totals')).to_contain_text('260.00 ILS');expect(sale.locator('.mk-reg-ledger').first).to_contain_text('متجر الساحة')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   if width>=1000:
    expect(sale.locator('.mk-reg-list-aside .selected')).to_contain_text('S-01042');expect(sale.get_by_role('link',name='عرض القائمة')).to_have_attribute('href','#/sales/list');grab(p,f'app-desktop-invoice-{theme}.png')
   if width==390:
    grab(p,f'app-sales-detail-top-{theme}.png');end=round(sale.locator('.mk-reg-items').evaluate('el=>el.getBoundingClientRect().bottom'))+8;(out/f'app-sales-detail-top-{theme}.crop').write_text(str(end))
    p.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');start=round(sale.locator('.mk-reg-info').evaluate('el=>el.getBoundingClientRect().top'))-10; bottom=round(sale.locator('.mk-reg-actions').evaluate('el=>el.getBoundingClientRect().bottom'))+9
    assert 0<=start<bottom<=792,(start,bottom)
    grab(p,f'app-sales-detail-actions-{theme}.png');(out/f'app-sales-detail-actions-{theme}.crop').write_text(f'{start} {bottom}')
   actions=sale.get_by_role('button',name='إجراءات');actions.click();drawer=sale.get_by_role('dialog',name='إجراءات الفاتورة');expect(drawer.get_by_role('button',name='نسخة الفاتورة')).to_be_visible();expect(drawer).not_to_contain_text('null')
   if width==390:grab(p,f'app-sales-detail-sheet-{theme}.png')
   p.keyboard.press('Escape');expect(actions).to_be_focused()
   if width==390 and theme=='light':
    actions.click();drawer.get_by_role('button',name='نسخة الفاتورة').click();expect(p.locator('#invoice-doc')).to_be_visible();expect(p.locator('#inv-thermal')).to_be_visible();p.keyboard.press('Escape');expect(p.locator('#invoice-doc')).to_have_count(0)
    pay.click();receipt=p.locator('.mk-customer-receipt');expect(receipt.locator('#mp-sp-party')).to_be_disabled();expect(receipt.locator('#mp-sp-party')).to_have_value(PARTY)
    portion=receipt.locator('#mp-sp-allocation-'+FIRST);expect(portion).to_be_visible();expect(receipt.locator('#mp-sp-allocation-'+SECOND)).to_have_count(0)
    receipt.locator('#mp-sp-cash').select_option(CASH);receipt.locator('#mp-sp-amount').fill('50');portion.fill('50');receipt.locator('#mp-sp-review').click()
    review=p.get_by_role('dialog',name='مراجعة القبض');expect(review).to_contain_text('S-01042');expect(review).to_contain_text('معاينة فقط');expect(review.locator('#mp-sp-confirm')).to_have_count(0);assert not ops
    review.get_by_role('button',name='إغلاق').click();f['previous']=True;receipt.locator('#mp-sp-review').click();expect(receipt.locator('#mp-sp-warning')).to_contain_text('ما قدرنا نتحقق');expect(review).to_have_count(0);assert not ops;f['previous']=False;p.on('dialog',lambda d:d.accept());receipt.locator('.mp-sp-back').click();expect(pay).to_be_visible()
    sale.locator('.mk-reg-back').click()
    expect(search).to_have_value('S-01042');expect(matches).to_have_count(1);matches.first.click();expect(pay).to_be_visible()
    f['previous']=True;p.reload();expect(sale.locator('.mk-reg-intro p')).to_contain_text('نسخة سابقة');expect(pay).to_have_count(0)
    actions.click();expect(drawer.get_by_role('button',name='نسخة الفاتورة')).to_have_count(0);p.keyboard.press('Escape')
    f['previous']=False;f['wrong_party']=True;p.reload();expect(sale.locator('.mk-reg-intro p')).to_contain_text('ما قدرنا نثبت');expect(pay).to_have_count(0)
    f['wrong_party']=False;f['no_meta']=True;p.reload();expect(sale.locator('.mk-reg-intro p')).to_contain_text('ما قدرنا نثبت');expect(sale.locator('.mk-reg-totals')).to_contain_text('غير متاح');expect(pay).to_have_count(0);f['no_meta']=False
    f['closed']=True;p.reload();expect(sale.locator('.mk-reg-totals')).to_contain_text('260.00');expect(pay).to_have_count(0);f['closed']=False
    go(p,f'#/finance/customer-receipt/{OTHER}/sale/{FIRST}');expect(p.get_by_role('alert')).to_contain_text('ما قدرنا نثبت');expect(p.locator('.mk-customer-receipt')).to_have_count(0);go(p,'#/sales/detail/'+FIRST);expect(pay).to_be_visible()
   sale.locator('.mk-reg-back').click()
   if width==390 and theme=='light':search.fill('S-01042')
   expect(search).to_have_value('S-01042');expect(matches).to_have_count(1)
   period=sale.get_by_role('button',name='الفترة',exact=True);period.click();filter_dialog=sale.get_by_role('dialog',name='فترة السجل');from_box=filter_dialog.get_by_label('من',exact=True);from_box.fill('2026-12-20');filter_dialog.get_by_role('button',name='تطبيق').click();expect(filter_dialog.get_by_role('alert')).to_contain_text('حدّد');from_box.fill('2026-12-19');filter_dialog.get_by_role('button',name='تطبيق').click();expect(matches).to_have_count(1);expect(period).to_be_focused()
   if width==320:
    f['empty']=True;search.fill('');p.reload();expect(sale.locator('.mk-reg-empty')).to_contain_text('ما في فواتير مسجّلة');expect(sale.locator('.mk-reg-info')).to_contain_text('غير الرصيد الكلي');f['malformed']=True;p.reload();expect(sale.get_by_role('button',name='حاول مرة ثانية')).to_be_visible()
   if width==390:
    f['legacy']=True;go(p,'#/sales/detail/'+FIRST);expect(actions).to_be_visible();actions.click();drawer.get_by_role('link',name='فتح كاشف الفواتير').click()
    p.get_by_role('link',name='الكاشف القديم').click();p.locator('#fnd-q').fill('S-01042');p.locator(f'[data-open="{FIRST}"]').click();classic=p.locator('#invoice');expect(classic.get_by_role('heading')).to_contain_text('S-01042')
    classic.locator('#return-toggle').click();line=classic.locator('[data-line="44444444-0000-4000-8000-000000000001"]');expect(line).to_be_visible();line.fill('1');classic.locator('#save-return').click();expect(p.get_by_text('تأكيد المرتجع؟',exact=False)).to_be_visible();p.keyboard.press('Escape');expect(line).to_have_value('1')
    classic.locator('#reverse-toggle').click();classic.locator('#reverse-reason').fill('سبب تجريبي');classic.locator('#save-reverse').click();expect(p.get_by_text('عكس الفاتورة S-01042 بالكامل؟',exact=False)).to_be_visible();p.get_by_role('button',name='إلغاء',exact=True).click();expect(classic.locator('#reverse-reason')).to_have_value('سبب تجريبي');assert not ops
   assert not errors and not ops,(errors,ops);c.close()
 print('Sale register and detail passed: period and search, snapshots, stale/wrong/closed invoice handling, exact receipt preview (no confirm), copy, 320/390/1348 and both themes.')
finally:server.shutdown()
