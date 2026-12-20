"""Invoice finder and corrections on a loopback server. Never use live records or a live write."""
from pathlib import Path
import functools,importlib.util,sys,threading
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
sale='fe92b7c6-43e2-4871-ae37-82e1c1334253';ret='60e785a0-d8c8-4331-a77a-94ecd7b96a1e';buy='953ffcbe-99a2-4d14-ab1c-311bb8844042';consumed='c3206d3e-0a18-45fe-a517-a29dd8e85108';customer='750bab42-0986-40b6-b720-921127f33715';supplier='c4959ea7-cc03-4919-9484-99028f08ac3b';wh='802f4120-5ef1-4b0d-ba7a-4a952d762377';payment='17f716c0-15ad-4376-a23a-565a3c2c131a';alloc='c7ee323b-fb1c-4a34-bad9-fa072c2c3b1c';rice='b4ab0d9a-71e2-4e72-bba7-9b9322c95c82';oil='fb6e1779-25fd-4bfb-a117-ec735fd84112';bag='0735a82b-0ac8-4fd7-a05a-cab1df7960a5';box='1d15cf12-e7ec-4c18-a3d0-15262be3f5cf';bottle='541c21a0-7564-4c0e-9aa8-297bf20c2e98';line1='172212df-a529-4749-83ab-930e14218dd1';line2='a881cd18-bde8-4a9b-8101-ecd3e4395c5c';nline1='8ebb12d4-0441-4593-93c2-6bd3e04c08f5';nline2='717b240f-45f1-4dcb-b423-e692f5d15499';biz=t.BIZ
dates={sale:'2026-12-19',ret:'2026-12-18',buy:'2026-12-19',consumed:'2026-12-18'}
baseinfo={sale:('sale','S-01042','متجر الساحة',360,100),ret:('sale','S-01041','متجر النخيل',110,65),buy:('purchase','P-00322','توريدات الوادي',276,80),consumed:('purchase','P-00321','توريدات الشمال',310,0)}
menus={rice:'أرز بسمتي',oil:'زيت زيتون'};unitNames={bag:'كيس',box:'كرتونة',bottle:'عبوة'};conv={bag:1,box:12,bottle:1}
def contract(flags):
 replacement={};reverse={};reason={};paid_override={}
 def items(ident):
  if ident in reverse:return replacement[reverse[ident]]['items']
  k,*_=baseinfo[ident];
  if ident==ret:return [dict(product_id=rice,unit_id=bag,qty=11,price=10,discount=0)]
  if ident==consumed:return [dict(product_id=rice,unit_id=box,qty=2,price=155,discount=0)]
  return [dict(product_id=rice,unit_id=box,qty=2,price=120 if k=='sale' else 96,discount=0 if k=='sale' else 6),dict(product_id=oil,unit_id=bottle,qty=3,price=40 if k=='sale' else 30,discount=0)]
 def meta(ident):
  base=reverse.get(ident,ident);k,no,*_=baseinfo[base];new=ident in reverse;ss=replacement.get(base,{}).get('id')
  return dict(id=ident,business_id=biz,doc_no=no+('~1' if ss and not new else ''),document_date=dates[base],status='posted',currency_code='ILS',supersedes=base if new else None,superseded_by=ss if not new else None,edit_revision=1 if new else 0)
 def invoice(ident):
  m=meta(ident);base=reverse.get(ident,ident);k,_,party,total,paid=baseinfo[base];new=ident in reverse;parts=items(ident);it=[]
  for j,part in enumerate(parts):it.append(dict(line_id=(nline1,nline2)[j] if new else (line1,line2)[j],name=menus[part['product_id']],unit=unitNames[part['unit_id']],qty=part['qty'],price=part['price'],discount=part['discount'],total=part['qty']*part['price']-part['discount']))
  if new:total=sum(x['total'] for x in it);paid=min(total,paid)
  if ident in paid_override:paid=paid_override[ident]
  result=dict(kind=k,id=ident,doc_no=m['doc_no'],date=m['document_date'],party=party,party_id=customer if k=='sale' else supplier,total=total,outstanding=total-paid-(12 if flags.get('supplier_credit') and ident==buy else 0),items=it)
  if k=='sale':result['paid']=paid
  else:result['supplier_invoice_no']='SUP-216'
  return result
 def hook(r,k,d,u,perms,sent,tstate):
  q=parse_qs(u.query);reply=[]
  if k=='sync_pull':
   assert d['p_business']==biz
   x=t.old.pull('ar',perms);x.update(products=[dict(id=i,name=name,business_id=biz,reorder_level_base=0,is_active=True,allow_fractional=False) for i,name in menus.items()],warehouses=[dict(id=wh,name='المستودع الرئيسي',business_id=biz,is_active=True,is_default=True)],product_units=[dict(id=i,product_id=oil if i==bottle else rice,business_id=biz,unit_name=name,conversion_to_base=conv[i],level_no=2 if i==box else 1,is_active=True,is_base=i!=box) for i,name in unitNames.items()],stock=[],product_barcodes=[],product_categories=[],parties=[dict(id=customer,business_id=biz,name='متجر الساحة',party_type='customer'),dict(id=supplier,business_id=biz,name='توريدات الوادي',party_type='supplier')]);reply=x
  elif k=='list_documents' and d.get('p_limit')==500:
   assert d['p_business']==biz and d['p_kind'] in ('sale','purchase');reply=[{key:value for key,value in invoice(ident).items() if key in ('id','doc_no','date','party','total','outstanding')} for ident,info in baseinfo.items() if info[0]==d['p_kind'] and d['p_from']<=dates[ident]<=d['p_to']]
  elif k in ('purchase_invoices','sales_invoices'):
   assert q['business_id']==['eq.'+biz],q;rows=([buy,consumed] if k=='purchase_invoices' else [sale,ret]);rows += [i for i in reverse if reverse[i] in rows]
   if 'doc_no' in q:reply=[meta(i) for i in rows if 'eq.'+meta(i)['doc_no']==q['doc_no'][0] and meta(i)['superseded_by'] is None]
   elif q.get('id',[''])[0].startswith('in.('):reply=[meta(i) for i in rows if i in q['id'][0][4:-1].split(',')]
   else:reply=[meta(i) for i in rows if 'eq.'+i==q.get('id',[''])[0]]
  elif k=='get_invoice':
   assert d['p_business']==biz and d['p_kind']==baseinfo[reverse.get(d['p_id'],d['p_id'])][0];reply=invoice(d['p_id'])
  elif k=='get_invoice_for_edit':
   assert 'documents.edit' in perms and d['p_business']==biz;identity=d['p_id'];x=invoice(identity);m=meta(identity)
   reply=dict(id=identity,doc_no=x['doc_no'],date=x['date'],party_id=x['party_id'],warehouse_id=wh,edit_revision=m['edit_revision'],superseded_by=m['superseded_by'],total=x['total'],has_returns=identity==ret,consumed=identity==consumed,items=items(identity),invoice_no=x.get('supplier_invoice_no'))
  elif k in ('sales_invoice_items','purchase_invoice_items'):
   col='sales_invoice_id' if k.startswith('sales') else 'purchase_invoice_id';identity=q[col][0][3:];assert q['business_id']==['eq.'+biz]
   reply=[dict(id=info['line_id'],business_id=biz,product_id=x['product_id'],product_unit_id=x['unit_id'],line_no=j+1,quantity_base=x['qty']*conv[x['unit_id']],conversion_to_base=conv[x['unit_id']],**{col:identity}) for j,(info,x) in enumerate(zip(invoice(identity)['items'],items(identity)))]
  elif k=='landed_cost_allocations':
   assert 'reports.view_cost' in perms and q['business_id']==['eq.'+biz] and q['limit']==['1'] and line1 in q['purchase_invoice_item_id'][0]
   reply=[dict(id=alloc,business_id=biz,purchase_invoice_item_id=line1)] if flags.get('landed') else []
  elif k=='payment_allocations':
   col='sales_invoice_id' if 'sales_invoice_id' in q else 'purchase_invoice_id';identity=q[col][0][3:];assert q['business_id']==['eq.'+biz];x=invoice(identity);paid=x['total']-x['outstanding']-(12 if flags.get('supplier_credit') and identity==buy else 0)
   if flags.get('basis_lost'):r.fulfill(status=503,json={'message':'fixture allocations unavailable'});return True
   reply=[] if not paid else [dict(id=alloc,business_id=biz,allocated_amount=paid,payment_id=payment,payments=dict(id=payment,business_id=biz,status='posted'),**{col:identity})]
  elif k=='list_invoice_revisions':
   assert d['p_business']==biz and 'reports.view_cost' in perms
   for old,doc in replacement.items():
    a,b=invoice(old),invoice(doc['id']);
    if b['doc_no']!=d['p_doc_no']:continue
    def snap(i):return dict(id=i,business_id=biz,items=[dict(product_id=x['product_id'],product_unit_id=x['unit_id'],quantity=x['qty'],unit_sale_price=x['price'],unit_purchase_price=x['price']) for x in items(i)])
    reply.append(dict(revision_no=1,edited_at='2026-12-19T12:20:00Z',reason=reason[old],old_total=a['total'],new_total=b['total'],old=snap(old),new=snap(doc['id']),original_invoice_id=old,replacement_invoice_id=doc['id']))
  elif k=='sync_apply':
   assert flags.get('allow_write') and d['p_business']==biz,'Only a mock submission is allowed on a marked fixture'
   for op in d['p_ops']:
    assert op['type'] in ('sale_edit','purchase_edit'),op;sent.append(op);data=op['payload'];old=data['invoice'];doc=data['doc'];assert doc['base_revision']==0 and not (set(doc) & {'notes','supplier_id','customer_id','payments'}) and doc['warehouse_id']==wh and data['reason'];
    if flags.get('queue'):reply.append(dict(op_id=op['op_id'],status='retry'));continue
    replacement[old]=doc;reverse[doc['id']]=old;reason[old]=data['reason'];x=invoice(doc['id']);reply.append(dict(op_id=op['op_id'],status='processed',result=dict(id=doc['id'],doc_no=x['doc_no'],total=x['total'],replaced=old,revision=1,payments=[dict(payment_id=payment,moved=x['total']-x['outstanding'])])))
  else:return False
  r.fulfill(json=reply);return True
 return hook,replacement,paid_override
if __name__=='__main__':
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
   for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1263,'light')]:
    flags={'allow_write':True};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=844 if width<900 else 909,hook=hook);p.set_default_timeout(6500)
    def route(path):p.evaluate('x=>{location.hash=x;window.scrollTo(0,0);}',path)
    def grab(name,modal=False):
     p.evaluate('document.fonts.ready');p.evaluate('window.scrollTo(0,0)');assert p.evaluate('document.documentElement.scrollWidth <= visualViewport.width+1');p.screenshot(path=out/f'app-{name}-{width}-{theme}.png',animations='disabled',full_page=not modal and width<=500)
    page=p.locator('.mk-invoice-correction');results=page.locator('.mp-find-results');content=page.locator('.mp-correction-content')
    route('#/invoices/sale?from=2026-12-01&to=2026-12-19');expect(results).to_contain_text('S-01042');grab('find-sale');search=page.get_by_role('searchbox');search.fill('غير موجودة');expect(results).to_contain_text('ما في مطابقة');search.fill('متجر الساحة');expect(results.get_by_role('link')).to_have_count(1);search.fill('');page.get_by_role('button',name='الفترة',exact=True).click();sheet=page.get_by_role('dialog',name='الفترة');expect(sheet).to_be_visible();grab('range',True);sheet.get_by_role('button',name='إلغاء').click();
    page.get_by_role('link',name='الشراء',exact=True).click();expect(results).to_contain_text('P-00322');grab('find-buy');
    if width==390:
     search=page.get_by_role('searchbox');search.fill('P-00322');page.get_by_role('button',name='المزيد').click();page.get_by_role('button',name='عرض القائمة بالإنجليزية').click();expect(page).to_have_attribute('dir','ltr');expect(search).to_have_value('P-00322');expect(results).to_contain_text('P-00322');search.fill('');search.blur();grab('find-buy-en');
     page.get_by_role('link',name='Sales',exact=True).click();expect(results).to_contain_text('S-01042');grab('find-sale-en');search.fill('no-fixture-match');expect(results).to_contain_text('No matches in the loaded results.');search.blur();grab('no-match-en');search.fill('');search.blur();page.get_by_role('button',name='Date range',exact=True).click();sheet=page.get_by_role('dialog',name='Date range');expect(sheet.get_by_label('Payment state')).to_be_visible();grab('range-en',True);sheet.get_by_role('button',name='Cancel').click();
     page.get_by_role('button',name='More').click();page.get_by_role('button',name='Show menu in Arabic').click();expect(page).to_have_attribute('dir','rtl');page.get_by_role('link',name='الشراء',exact=True).click();expect(results).to_contain_text('P-00322');assert not ops
    results.get_by_role('link',name='توريدات الوادي',exact=False).click();expect(content).to_contain_text('SUP-216');
    route('#/invoices/current/sale/'+sale);expect(content).to_contain_text('360.00 ILS');expect(content).to_contain_text('260.00 ILS');grab('current');
    route('#/invoices/edit/purchase/'+consumed);expect(page.get_by_role('heading',name='لا يمكن تعديل فاتورة الشراء')).to_be_visible();grab('blocked-buy');
    route('#/invoices/edit/sale/'+ret);expect(page.get_by_role('heading',name='التعديل متوقف بسبب مرتجع')).to_be_visible();grab('blocked-return');
    route('#/invoices/edit/purchase/'+buy);expect(content).to_contain_text('196.00 ILS');content.locator('#mp-edit-0-qty').fill('3');content.locator('#mp-edit-0-price').fill('98');content.locator('#mp-edit-why').fill('تصحيح كمية وسعر توريد الأرز');expect(content).to_contain_text('378.00 ILS');grab('edit-buy');page.get_by_role('button',name='مراجعة التعديل').click();expect(page.get_by_role('dialog',name='راجع التعديل قبل التسجيل')).to_contain_text('378.00 ILS');grab('edit-buy-confirm',True);page.get_by_role('dialog').get_by_role('button',name='إلغاء').click();
    route('#/invoices/edit/sale/'+sale);leave=page.get_by_role('dialog',name='في تغييرات ما انحفظت');expect(leave).to_be_visible();leave.get_by_role('button',name='كمّل التعديل').click();expect(content.locator('#mp-edit-0-qty')).to_have_value('3');route('#/invoices/edit/sale/'+sale);leave.get_by_role('button',name='اطلع بدون حفظ').click();
    expect(content).to_contain_text('260.00 ILS');content.locator('#mp-edit-0-unit').select_option(bag);content.locator('#mp-edit-0-qty').fill('30');content.locator('#mp-edit-0-price').fill('10.50');content.locator('#mp-edit-why').fill('تصحيح الوحدة والكمية والسعر بحسب طلب البيع');expect(content).to_contain_text('435.00 ILS');expect(content).to_contain_text('335.00 ILS');expect(content).to_contain_text('-6');grab('edit-sale');route('#/invoices/sale');expect(leave).to_be_visible();grab('unsaved',True);leave.get_by_role('button',name='كمّل التعديل').click();expect(content.locator('#mp-edit-0-qty')).to_have_value('30');page.get_by_role('button',name='مراجعة التعديل').click();confirm=page.get_by_role('dialog',name='راجع التعديل قبل التسجيل');expect(confirm).to_contain_text('435.00 ILS');grab('edit-sale-confirm',True);assert not ops
    confirm.get_by_role('button',name='اعتماد التعديل').click();expect(page.get_by_role('heading',name='تم تأكيد التعديل')).to_be_visible();expect(content).to_contain_text('435.00 ILS');expect(content).to_contain_text('335.00 ILS');assert len(ops)==1 and ops[0]['payload']['doc']['items'][0]['qty']==30;grab('effect');new=changed[sale]['id'];
    content.get_by_role('link',name='عرض سجل التعديلات').click();expect(content).to_contain_text('تصحيح الوحدة');expect(content).to_contain_text('10.50 ILS');grab('trail');
    route('#/invoices/edit/sale/'+sale);expect(page.get_by_role('heading',name='هذه ليست النسخة الحالية')).to_be_visible();expect(content.get_by_role('link',name='افتح النسخة الحالية')).to_have_attribute('href',f'#/invoices/current/sale/{new}?back=%23%2Finvoices%2Fsale');grab('blocked-stale');assert not err,err;c.close()
   for theme in ('light','dark'):
    flags={};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,inventory=True,height=844,hook=hook);p.evaluate('x=>location.hash=x','#/invoices/edit/purchase/'+buy);expect(p.get_by_role('heading',name='التعديل غير متاح')).to_be_visible();assert not [x for x in calls if x[0]=='get_invoice_for_edit'] and not ops and not err;p.screenshot(path=out/f'app-blocked-permission-390-{theme}.png',animations='disabled',full_page=True);c.close()
   flags={'allow_write':True,'queue':True};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,390,'light',role='manager',inventory=True,supplier_pay=True,accounts=True,height=844,hook=hook);p.set_default_timeout(6500)
   p.evaluate('x=>location.hash=x','#/invoices/edit/sale/'+sale);page=p.locator('.mk-invoice-correction');expect(page.locator('#mp-edit-0-qty')).to_be_visible();page.locator('#mp-edit-0-qty').fill('3');page.locator('#mp-edit-why').fill('تصحيح الكمية');page.get_by_role('button',name='مراجعة التعديل').click();override[sale]=120;page.get_by_role('button',name='اعتماد التعديل').click();expect(page).to_contain_text('تغيّرت بعد فتح المعاينة');assert not ops
   page.get_by_role('button',name='أعد التحقق').click();expect(page.locator('#mp-edit-0-qty')).to_be_visible();page.locator('#mp-edit-0-qty').fill('3');page.locator('#mp-edit-why').fill('تصحيح الكمية');page.get_by_role('button',name='مراجعة التعديل').click();page.get_by_role('button',name='اعتماد التعديل').click();expect(page.get_by_role('heading',name='التعديل لسه مش مؤكّد')).to_be_visible();expect(page.get_by_role('heading',name='تم تأكيد التعديل')).to_have_count(0);assert len(set(x['op_id'] for x in ops))==1 and not changed and not err;c.close()
   flags={'landed':True};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,390,'light',role='manager',inventory=True,supplier_pay=True,accounts=True,height=844,hook=hook);p.evaluate('x=>location.hash=x','#/invoices/edit/purchase/'+buy);expect(p.get_by_role('heading',name='التعديل يحتاج مراجعة')).to_be_visible();assert not ops and not err;c.close()
   for theme in ('light','dark'):
    for entry in ('detail','classic'):
     flags={'landed':entry=='detail','supplier_credit':entry=='classic'};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=844,hook=hook);p.set_default_timeout(6500)
     if entry=='detail':
      p.evaluate('id=>location.hash="#/purchases/detail/"+id',buy);p.get_by_role('button',name='إجراءات',exact=True).click();p.get_by_role('button',name='تعديل مع سبب',exact=True).click()
     else:
      p.evaluate('location.hash="#/invoices/classic/purchase"');p.locator(f'[data-open="{buy}"]').click();p.locator('#inv-edit').click()
     expect(p.get_by_role('heading',name='التعديل يحتاج مراجعة')).to_be_visible();assert f'#/invoices/edit/purchase/{buy}' in p.url;expect(p.locator('#edit-notes,#edit-save')).to_have_count(0)
     if entry=='detail':p.screenshot(path=out/f'guarded-detail-origin-{theme}.png',animations='disabled')
     p.locator('.mk-invoice-correction-page .mp-sp-back').click();expect(p.locator('#invoice')).to_contain_text('SUP-216');assert not ops and not err,(ops,err);c.close()
    flags={'allow_write':True};hook,changed,override=contract(flags);c,p,calls,err,ops,known,state=t.setup(b,origin,390,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=844,hook=hook)
    p.evaluate('id=>location.hash="#/purchases/detail/"+id',buy);p.get_by_role('button',name='إجراءات',exact=True).click();p.get_by_role('button',name='تعديل مع سبب',exact=True).click();page=p.locator('.mk-invoice-correction-page')
    expect(page.locator('#mp-edit-0-qty')).to_be_visible();expect(page.locator('#edit-notes')).to_have_count(0);page.locator('#mp-edit-0-qty').fill('3');page.locator('#mp-edit-0-price').fill('98');page.locator('#mp-edit-why').fill('تصحيح كمية فاتورة تجريبية');page.get_by_role('button',name='مراجعة التعديل').click();dialog=page.get_by_role('dialog',name='راجع التعديل قبل التسجيل');expect(dialog).to_contain_text('378.00 ILS');p.screenshot(path=out/f'guarded-eligible-purchase-{theme}.png',animations='disabled');dialog.get_by_role('button',name='اعتماد التعديل').click();expect(page.get_by_role('heading',name='تم تأكيد التعديل')).to_be_visible();assert len(ops)==1 and ops[0]['type']=='purchase_edit' and ops[0]['payload']['invoice']==buy and 'notes' not in ops[0]['payload']['doc'] and not err,(ops,err);c.close()
   ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Invoice-Edit-Apple-preview.html'
   for theme in ('light','dark'):
    for view in ('find-sale','find-buy','current','edit-sale','edit-buy','effect','trail','blocked-buy','blocked-return','blocked-stale','blocked-permission'):
     ref.goto(file.as_uri()+f'?view={view}&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-{view}-{theme}.png',animations='disabled',full_page=True)
     if view=='find-sale':ref.locator('[data-sheet="range"]').first.evaluate('el=>el.click()');ref.screenshot(path=out/f'board-range-{theme}.png',animations='disabled')
     if view in ('edit-sale','edit-buy'):ref.locator('#review-edit').evaluate('el=>el.click()');ref.screenshot(path=out/f'board-{view}-confirm-{theme}.png',animations='disabled')
   print('Invoice finder and correction flow passed using loopback only.')
 finally:server.shutdown()
