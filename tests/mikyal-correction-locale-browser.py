"""Both languages for the audited correction workflow, on mock records only."""
from pathlib import Path
import importlib.util,sys
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('correction_fixtures',Path(__file__).with_name('mikyal-correction-browser.py'));m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)

def run(b,lang,theme):
    T=lambda ar,en:en if lang=='en' else ar
    flags={'allow_write':True};hook,changed,override=m.contract(flags)
    c,p,calls,err,ops,*_=m.t.setup(b,m.origin,390,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=942,hook=hook);p.set_default_timeout(6500)
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang)
    page=p.locator('.mk-invoice-correction-page');content=page.locator('.mp-correction-content');review=page.locator('dialog[aria-labelledby="mp-edit-confirm-title"]');leave=page.locator('dialog[aria-labelledby="mp-edit-leave-title"]')
    def route(view,key,kind='sale'):
        p.evaluate('h=>{location.hash=h;window.scrollTo(0,0);}',f'#/invoices/{view}/{kind}/{key}');expect(page).to_have_attribute('dir',T('rtl','ltr'))
    def heading(ar,en):expect(page.get_by_role('heading',name=T(ar,en),exact=True)).to_be_visible()
    def shot(key,modal=False):
        p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=visualViewport.width+1')
        p.screenshot(path=out/f'correction-{key}-{lang}-{theme}.png',animations='disabled',full_page=not modal)
    def review_now():
        page.get_by_role('button',name=T('مراجعة التعديل','Review edit'),exact=True).click();expect(review).to_be_visible();expect(review).to_have_attribute('dir',T('rtl','ltr'))
    def fill(count='3',reason='تصحيح كمية · fixture'):
        content.locator('#mp-edit-0-qty').fill(count);content.locator('#mp-edit-why').fill(reason)
    def confirm():review.get_by_role('button',name=T('اعتماد التعديل','Confirm edit'),exact=True).click()
    route('current',m.sale);expect(content).to_contain_text('360.00 ILS');expect(content).to_contain_text('260.00 ILS');shot('current')
    route('edit',m.consumed,'purchase');heading('لا يمكن تعديل فاتورة الشراء','This purchase invoice cannot be edited');shot('blocked-stock');assert not ops
    route('edit',m.ret);heading('التعديل متوقف بسبب مرتجع','A return blocks this edit');shot('blocked-return');assert not ops
    p.evaluate('location.hash="#/invoices/classic/purchase"');p.locator(f'[data-open="{m.buy}"]').click();inv=p.locator('#invoice');expect(inv).to_be_visible();inv.get_by_role('button',name=T('تعديل الفاتورة','Edit invoice'),exact=True).click()
    heading('تعديل فاتورة شراء','Edit purchase invoice');fill();expect(content).to_contain_text('372.00 ILS');shot('edit-purchase');review_now();expect(review).to_contain_text('372.00 ILS');shot('review-purchase',True);review.get_by_role('button',name=T('إلغاء','Cancel'),exact=True).click();expect(review).to_be_hidden();assert not ops
    if theme=='light':
        page.get_by_role('button',name=T('المزيد','More'),exact=True).click();page.get_by_role('button',name=T('عرض القائمة بالإنجليزية','Show menu in Arabic'),exact=True).click();expect(leave).to_be_visible();expect(leave).to_contain_text(T('تغيير اللغة هون','Changing the language'));shot('switch-with-draft',True)
        leave.get_by_role('button',name=T('كمّل التعديل','Keep editing'),exact=True).click();expect(content.locator('#mp-edit-0-qty')).to_have_value('3');expect(content.locator('#mp-edit-why')).to_have_value('تصحيح كمية · fixture');assert not ops
    p.evaluate('h=>location.hash=h',f'#/invoices/edit/sale/{m.sale}');expect(leave).to_be_visible();leave.get_by_role('button',name=T('اطلع بدون حفظ','Leave without saving'),exact=True).click();heading('تعديل فاتورة بيع','Edit sales invoice')
    fill();expect(content).to_contain_text('480.00 ILS');shot('edit-sale');review_now();expect(review).to_contain_text('480.00 ILS');expect(review).to_contain_text('تصحيح كمية · fixture');shot('review-sale',True);assert not ops
    override[m.sale]=120;confirm();heading('التعديل غير متاح','Editing is unavailable');expect(content).to_contain_text(T('تغيّرت بعد فتح المعاينة','changed after you opened the review'));shot('blocked-changed');assert not ops
    override.pop(m.sale);page.get_by_role('button',name=T('أعد التحقق','Check again'),exact=True).click();fill();review_now();assert not ops;confirm();heading('تم تأكيد التعديل','Edit confirmed');expect(content).to_contain_text('480.00 ILS');expect(content).to_contain_text('380.00 ILS');assert len(ops)==1 and ops[0]['payload']['invoice']==m.sale and ops[0]['payload']['doc']['items'][0]['qty']==3
    shot('confirmed');content.get_by_role('link',name=T('عرض سجل التعديلات','View revision history'),exact=True).click();expect(content).to_contain_text('تصحيح كمية · fixture');expect(content).to_contain_text('480.00 ILS');shot('history')
    route('edit',m.sale);heading('هذه ليست النسخة الحالية','This is not the current version');expect(content.get_by_role('link',name=T('افتح النسخة الحالية','Open current version'),exact=True)).to_be_visible();shot('blocked-old');assert len(ops)==1 and not err
    if theme=='light':
        page.get_by_role('button',name=T('المزيد','More'),exact=True).click();page.get_by_role('button',name=T('عرض القائمة بالإنجليزية','Show menu in Arabic'),exact=True).click();expect(page).to_have_attribute('dir',T('ltr','rtl'));expect(page.get_by_role('heading',name=T('This is not the current version','هذه ليست النسخة الحالية'),exact=True)).to_be_visible();assert len(ops)==1
    c.close()
    flags={'allow_write':True,'queue':True};hook,changed,override=m.contract(flags);c,p,calls,err,ops,*_=m.t.setup(b,m.origin,390,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=942,hook=hook)
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);page=p.locator('.mk-invoice-correction-page');content=page.locator('.mp-correction-content');review=page.locator('dialog[aria-labelledby="mp-edit-confirm-title"]');route('edit',m.sale);fill();review_now();confirm();heading('التعديل لسه مش مؤكّد','Edit not yet confirmed');expect(content.get_by_role('link',name=T('افتح سجل المزامنة','Open Sync log'))).to_be_visible();shot('queued');assert len({x['op_id'] for x in ops})==1 and not changed and not err;c.close()
    hook,_,_=m.contract({});c,p,calls,err,ops,*_=m.t.setup(b,m.origin,390,theme,inventory=True,height=942,hook=hook)
    expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);page=p.locator('.mk-invoice-correction-page');content=page.locator('.mp-correction-content');route('edit',m.buy,'purchase');heading('التعديل غير متاح','Editing is unavailable');shot('denied');assert not any(k=='get_invoice_for_edit' for k,_ in calls) and not ops and not err;c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for lang in (sys.argv[2:3] or ['ar','en']):
            for theme in (sys.argv[3:4] or ['light','dark']):run(b,lang,theme)
        b.close()
finally:m.server.shutdown()
print('Invoice correction AR/EN: same verified totals and payload, draft preserved on cancel, review, permission/stale/changed protections, queued and confirmed separated.')
