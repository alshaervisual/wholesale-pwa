"""Approved purchase-detail actions and truthful revision marks, loopback synthetic only."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
P='953ffcbe-99a2-4d14-ab1c-311bb8844042';Q='c3206d3e-0a18-45fe-a517-a29dd8e85108'
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
    for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1440,'dark')]:
      c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,register=True,supplier_pay=True);p.set_viewport_size({'width':width,'height':844});p.evaluate('document.fonts.ready');label=f'{width}-{theme}';
      p.get_by_role('button',name='عرض/طباعة P-00322',exact=False).click();detail=p.locator('#invoice');expect(detail).to_contain_text('SUP-216');expect(detail).to_contain_text('196.00 ILS');expect(detail).to_contain_text('276.00 ILS');expect(detail).to_contain_text('186.00 ILS');expect(detail).not_to_contain_text('المدفوع:');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'app-detail-top-{label}.png',animations='disabled');
      p.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');p.screenshot(path=out/f'app-detail-bottom-{label}.png',animations='disabled');
      action=detail.get_by_role('button',name='إجراءات',exact=True);action.click();sheet=p.get_by_role('dialog',name='إجراءات الفاتورة');expect(sheet.get_by_role('button',name='تعديل مع سبب')).to_be_visible();p.screenshot(path=out/f'app-detail-actions-{label}.png',animations='disabled');
      sheet.get_by_role('button',name='المرتجع',exact=True).click();expect(sheet.locator('.ret-qty')).to_have_count(2);expect(sheet.locator('.ret-qty').first).to_have_attribute('max','2');
      sheet.get_by_role('button',name='دفعة لهذه الفاتورة فقط').click();expect(sheet.locator('#inv-pay-amount')).to_have_value('196');
      state['revision_error']=True;sheet.get_by_role('button',name='تاريخ النسخ').click();expect(sheet).to_contain_text('ما قدرنا نتحقق من تاريخ النسخ');state['revision_error']=False;sheet.get_by_role('button',name='تاريخ النسخ').click();expect(sheet).to_contain_text('ما في تعديلات محفوظة');
      sheet.get_by_role('button',name='معاينة الطباعة').click();printview=p.locator('#invoice-doc');expect(printview).to_be_visible();expect(printview.locator('#inv-thermal')).to_be_visible();expect(printview.locator('#inv-pdf')).to_be_visible();expect(printview.locator('#inv-xlsx')).to_be_visible();expect(printview.locator('#inv-wa')).to_be_visible();printview.get_by_role('button',name='إغلاق',exact=True).click();
      action.click();sheet.get_by_role('button',name='تعديل مع سبب').click();edit=p.locator('#edit-invoice');expect(edit.locator('#edit-reason')).to_be_visible();expect(edit).to_contain_text('فاتورة P-00322');edit.get_by_role('button',name='إلغاء').click();
      expect(p.get_by_role('heading',name='سجل المشتريات')).to_be_visible();state['detail_currency']='EUR';p.get_by_role('button',name='عرض/طباعة P-00322',exact=False).click();expect(detail).to_contain_text('276.00 EUR');p.go_back();expect(p.locator('.mp-archive-row')).to_have_count(2);state['detail_status']='draft';p.get_by_role('button',name='عرض/طباعة P-00322',exact=False).click();expect(p.get_by_role('alert')).to_contain_text('ما قدرنا نتحقق من تفاصيل الفاتورة');expect(detail).to_have_count(0);state['detail_status']='posted';state['detail_currency']='ILS';p.get_by_role('button',name='أعد التحميل').click();expect(detail).to_contain_text('276.00 ILS');
      expect(p.locator('#toasts .toast')).to_have_count(0,timeout=6000);state['mark_revisions']=True;p.get_by_role('link',name='رجوع',exact=False).click();expect(p.locator('.mp-archive-row')).to_have_count(2);old=p.locator(f'[data-purchase-id="{Q}"]');expect(old).to_contain_text('P-00322~1');expect(old.locator('.mp-old-badge')).to_have_text('نسخة قديمة');expect(p.locator(f'[data-purchase-id="{P}"] .mp-old-badge')).to_have_count(0);p.evaluate('window.scrollTo(0,0)');p.screenshot(path=out/f'app-register-marked-{label}.png',animations='disabled');
      old.click();expect(detail.locator('#inv-old-note')).to_be_visible();expect(detail.get_by_role('link',name='تسجيل دفعة')).to_have_count(0);action.click();expect(sheet.get_by_role('button',name='تعديل مع سبب')).to_have_count(0);sheet.get_by_role('button',name='إغلاق').click();
      state['meta_error']=True;p.get_by_role('link',name='رجوع',exact=False).click();expect(p.locator('.mp-revision-unknown')).to_have_count(2);expect(p.get_by_role('button',name='أعد التحقق')).to_be_visible();state['meta_error']=False;p.get_by_role('button',name='أعد التحقق').click();expect(old.locator('.mp-old-badge')).to_have_text('نسخة قديمة');assert not ops and not err,(ops,err);c.close()
    if root.exists():
      ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce');file=root/'Mikyal-Phase4-Apple-preview.html'
      for theme in ('light','dark'):
        ref.goto(file.as_uri()+f'?view=purchases-detail&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-detail-top-{theme}.png',animations='disabled');ref.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');ref.screenshot(path=out/f'board-detail-bottom-{theme}.png',animations='disabled');ref.get_by_role('button',name='إجراءات',exact=True).click();ref.screenshot(path=out/f'board-detail-actions-{theme}.png',animations='disabled');
        ref.goto(file.as_uri()+f'?view=purchases-list&mode={theme}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-register-{theme}.png',animations='disabled');
    print('Purchase detail and marked register passed: mobile and desktop, both themes, verified historical currency/posted status, scoped actions/legacy exports, history states, linked revision only, retry and restore, zero writes.')
finally:server.shutdown()
