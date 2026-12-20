"""Approved party statement boards, exact permissions and movement source, loopback only."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from mikyal_report_toolbar_check import toolbar
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
A='c4959ea7-cc03-4919-9484-99028f08ac3b';B='750bab42-0986-40b6-b720-921127f33715'
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
    for width,theme in [(320,'light'),(390,'light'),(390,'dark'),(1440,'dark')]:
      c,p,calls,err,ops,known,state=t.setup(b,origin,width,theme,accounts=True,supplier_pay=True,register=True);p.set_viewport_size({'width':width,'height':844});p.evaluate('document.fonts.ready');label=f'{width}-{theme}';
      for who,pid,tab,name,ending,opening,sign,doc in [('supplier',A,'suppliers','توريدات الوادي','1,056.00','860.00','دائن','P-00322'),('customer',B,'customers','متجر الساحة','1,180.00','920.00','مدين','S-01042')]:
        p.evaluate("path=>location.hash=path",f'#/reports/statement/{pid}/{tab}');rootview=p.locator('.mk-party-statement');expect(rootview.get_by_role('heading',name=name,exact=True)).to_be_visible();expect(rootview.locator('.mp-metrics')).to_contain_text(ending+' ILS');expect(rootview.locator('.mp-metrics')).to_contain_text(opening+' ILS');expect(rootview.locator('.mp-statement-rows').get_by_role('link')).to_contain_text(doc);expect(rootview.locator('.mp-statement-row').first.locator('.mp-direction')).to_have_text(sign);expect(rootview.locator('.mp-statement-row').last).to_contain_text('الصندوق الرئيسي');expect(rootview.locator('.mp-report-toolbar')).to_contain_text('من 1 إلى 19 ديسمبر 2026');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');toolbar(p);expect(p.locator('#mk-launch')).to_be_hidden();p.screenshot(path=out/f'app-{who}-{label}.png',animations='disabled');
        if who=='supplier':
          rootview.locator('#report-filters').click();p.locator('#filter-source').select_option('supplierPayments');p.locator('#report-filter-apply').click();expect(rootview.locator('.mp-statement-row')).to_have_count(1);expect(rootview.locator('.mp-statement-row')).to_contain_text('الصندوق الرئيسي');expect(rootview.locator('.mp-metrics')).to_contain_text(ending+' ILS');expect(rootview.locator('.mp-info').first).to_contain_text('مجموع الحركات المفلترة');p.screenshot(path=out/f'filtered-statement-{label}.png',animations='disabled')
          rootview.locator('#report-export').click();preview=p.get_by_role('dialog',name='معاينة التقرير');expect(preview.locator('canvas')).to_be_visible()
          preview.locator('#report-export-options').click()
          with p.expect_download() as d:p.locator('#report-export-menu #report-csv').click()
          p.keyboard.press('Escape')
          data=Path(d.value.path()).read_text(encoding='utf-8-sig');assert 'PAY-0105' in data and 'P-00322' not in data and '-1056.00' in data,data
          p.keyboard.press('Escape');rootview.locator('#report-filters').click();p.locator('#filter-source').select_option('all');p.locator('#report-filter-apply').click();expect(rootview.locator('.mp-statement-row')).to_have_count(2)
        rootview.get_by_role('button',name='تصفية وفرز',exact=True).click();sheet=p.get_by_role('dialog',name='تصفية وفرز');expect(sheet).to_be_visible();p.screenshot(path=out/f'app-period-{who}-{label}.png',animations='disabled');sheet.locator('#filter-from').fill('2026-12-20');sheet.get_by_role('button',name='تطبيق').click();expect(sheet.get_by_role('alert')).to_contain_text('تاريخ بداية');sheet.locator('#filter-from').fill('2026-12-18');sheet.locator('#filter-to').fill('2026-12-18');sheet.get_by_role('button',name='تطبيق').click();expect(rootview.locator('.mp-statement-rows')).to_contain_text('ما في حركات مسجّلة');expect(rootview.locator('.mp-metrics dt').last).to_have_text('الرصيد الختامي');
        p.get_by_text('تفاصيل القيود والتصدير',exact=True).click();p.get_by_role('link',name='كشف الحساب التفصيلي والطباعة والتصدير').click();expect(p.locator('#r-party')).to_have_value(pid);expect(p.locator('#r-from')).to_have_value('2026-12-18');expect(p.locator('#r-to')).to_have_value('2026-12-18');p.locator('#statement-export-trigger').click();menu=p.locator('#statement-export-menu');expect(menu.locator('#exp-xlsx')).to_be_visible();expect(menu.locator('#exp-csv')).to_be_visible();expect(menu.locator('#exp-pdf-download')).to_be_visible();p.keyboard.press('Escape');p.get_by_role('link',name='رجوع لكشف الحساب').click();expect(rootview.locator('.mp-statement-rows')).to_contain_text('ما في حركات مسجّلة');
        selector='دفعة لمورد' if who=='supplier' else 'قبض من عميل';p.get_by_role('link',name=selector,exact=True).click();expect(p.get_by_role('heading',name=selector,exact=True)).to_be_visible();expect(p.locator('#mp-sp-party')).to_have_value(pid);expect(p.locator('#mp-sp-amount')).to_have_value('');p.get_by_role('link',name='كشف الحساب',exact=False).first.click();expect(rootview.locator('.mp-report-toolbar')).to_contain_text('18 ديسمبر 2026');
      state['statement_metadata_error']=True;p.evaluate("path=>location.hash=path",f'#/reports/statement/{A}/suppliers');rootview=p.locator('.mk-party-statement');expect(rootview.locator('.mp-statement-row')).to_have_count(2);expect(rootview.locator('.mp-statement-meta')).to_contain_text('ما قدرنا نتحقق');expect(rootview.locator('.mp-statement-rows a')).to_have_count(0);expect(rootview.locator('.mp-statement-rows')).to_contain_text('فاتورة شراء P-00322');state['statement_metadata_error']=False;rootview.get_by_role('button',name='أعد التحقق').click();expect(rootview.locator('.mp-statement-rows a')).to_have_count(1);
      if width==390 and theme=='light':
        rootview.locator('.mp-statement-rows a').click();expect(p.locator('#invoice')).to_contain_text('P-00322');p.go_back();expect(rootview.locator('.mp-statement-rows a')).to_have_count(1);
      state['statement_error']=True;c.set_offline(True);expect(rootview.locator('.mp-detail-status')).to_contain_text('يحتاج إنترنت');c.set_offline(False);expect(rootview.locator('.mp-detail-status')).to_contain_text('ما قدرنا نتحقق');state['statement_error']=False;rootview.get_by_role('button',name='أعد التحميل').click();expect(rootview.locator('.mp-statement-rows a')).to_have_count(1);assert not ops and not err,(ops,err);c.close()
    c,p,calls,err,ops,known,state=t.setup(b,origin,accounts=True,role='denied');p.evaluate("path=>location.hash=path",f'#/reports/statement/{A}/suppliers');expect(p.get_by_role('alert')).to_contain_text('صلاحية التقارير');assert not [args for k,args in calls if k=='report_party_statement'];c.close()
    if root.exists():
      file=root/'Mikyal-Phase4-Apple-preview.html'
      if file.is_file():
       ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce')
       for theme in ('light','dark'):
         for who in ('supplier','customer'):
           ref.goto(file.as_uri()+f'?view={who}-statement&mode={theme}');ref.evaluate('document.fonts.ready');ref.screenshot(path=out/f'board-{who}-{theme}.png',animations='disabled');
           if who=='supplier':ref.get_by_role('button',name='الفترة',exact=True).click();ref.screenshot(path=out/f'board-period-{who}-{theme}.png',animations='disabled')
    print('Statement fixtures passed: both sides, signed opening/closing, invoice and cashbox source, no invented metadata, range validation, scoped exports/pay links, errors/offline/permissions, zero writes.')
finally:server.shutdown()
