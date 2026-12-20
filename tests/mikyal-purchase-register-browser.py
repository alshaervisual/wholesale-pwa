"""Local app register, existing invoice actions, offline failures, and optional approved-board proof."""
import functools,importlib.util,sys,threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);root=Path('/downloads/Mikyal-Apple-Review')
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
    for width,mode in [(320,'light'),(390,'light'),(390,'dark'),(1440,'dark')]:
      c,p,calls,errors,sent,known,state=t.setup(b,origin,width,mode,register=True);p.set_viewport_size({'width':width,'height':844});p.evaluate('document.fonts.ready');tag=f'{width}-{mode}'
      expect(p.get_by_role('heading',name='سجل المشتريات')).to_be_visible();expect(p.get_by_role('tab',name='الفواتير المسجّلة')).to_have_attribute('aria-selected','true');expect(p.locator('#save-purchase')).to_be_hidden();expect(p.locator('.mp-archive-row')).to_have_count(2);expect(p.locator('.mp-bill-state.warn')).to_contain_text('196.00');expect(p.locator('.mp-bill-state.ok')).to_have_text('لا متبقي');expect(p.locator('#purchase-register-range')).to_contain_text('من 1 إلى 19 ديسمبر 2026');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'app-list-{tag}.png',animations='disabled');
      req=lambda:[d for k,d in calls if k=='list_documents'];base_req={'p_business':t.BIZ,'p_kind':'purchase','p_from':'2026-12-01','p_to':'2026-12-19','p_limit':15};assert req()==[base_req],req()
      q=p.locator('#purchase-register-search');q.fill('الشمال');expect(p.locator('.mp-archive-row')).to_have_count(1);expect(p.locator('.mp-archive-row')).to_contain_text('P-00321');q.fill('P-00322');expect(p.locator('.mp-archive-row')).to_contain_text('توريدات الوادي');q.fill('لا يوجد');expect(p.locator('#mp-recent')).to_contain_text('ضمن الفواتير المحمّلة');q.fill('');assert req()==[base_req],req()
      p.locator('#purchase-register-filter').click();dlg=p.get_by_role('dialog',name='فترة السجل');expect(dlg).to_be_visible();expect(dlg.locator('#purchase-period-from')).to_have_value('2026-12-01');p.screenshot(path=out/f'app-filter-{tag}.png',animations='disabled');
      dlg.locator('#purchase-period-from').fill('2026-12-21');dlg.get_by_role('button',name='تطبيق').click();expect(dlg.get_by_role('status')).to_have_text('اختَر تاريخ بداية قبل أو نفس تاريخ النهاية.');assert len(req())==1
      dlg.locator('#purchase-period-from').fill('2026-12-18');dlg.locator('#purchase-period-to').fill('2026-12-18');dlg.get_by_role('button',name='تطبيق').click();expect(dlg).to_be_hidden();expect(p.locator('.mp-archive-row')).to_have_count(1);expect(p.locator('.mp-archive-row')).to_contain_text('P-00321');assert req()[-1]=={**base_req,'p_from':'2026-12-18','p_to':'2026-12-18'}
      p.locator('#purchase-register-filter').click();dlg.locator('#purchase-period-from').fill('2026-12-01');dlg.locator('#purchase-period-to').fill('2026-12-19');dlg.get_by_role('button',name='تطبيق').click();expect(p.locator('.mp-archive-row')).to_have_count(2)
      p.get_by_role('button',name='عرض/طباعة P-00322',exact=False).click();detail=p.locator('#invoice');expect(detail).to_contain_text('P-00322');detail.get_by_role('button',name='إجراءات',exact=True).click();expect(p.get_by_role('button',name='معاينة الطباعة')).to_be_visible();expect(p.get_by_role('button',name='المرتجع',exact=True)).to_be_visible();expect(detail).not_to_contain_text('المدفوع:');assert [d for k,d in calls if k=='get_invoice']==[{'p_business':t.BIZ,'p_kind':'purchase','p_id':'953ffcbe-99a2-4d14-ab1c-311bb8844042'}];p.get_by_role('button',name='إغلاق',exact=True).click();p.get_by_role('link',name='رجوع',exact=False).click();
      p.get_by_role('tab',name='فاتورة جديدة').click();expect(p.locator('#save-purchase')).to_be_visible();p.locator('#invno').fill('LOCAL-DRAFT');p.get_by_role('tab',name='الفواتير المسجّلة').click();expect(p.locator('.mp-archive-row')).to_have_count(2);p.go_back();expect(p.locator('#save-purchase')).to_be_visible();expect(p.locator('#invno')).to_have_value('LOCAL-DRAFT');p.go_forward();expect(p.locator('.mp-archive-row')).to_have_count(2)
      state['list_error']=True;p.get_by_role('tab',name='فاتورة جديدة').click();p.get_by_role('tab',name='الفواتير المسجّلة').click();expect(p.locator('#mp-recent')).to_contain_text('ما قدرنا نحمّل السجل');state['list_error']=False;p.get_by_role('button',name='أعد التحميل').click();expect(p.locator('.mp-archive-row')).to_have_count(2)
      c.set_offline(True);expect(p.locator('#mp-recent')).to_contain_text('السجل المؤكّد يحتاج إنترنت');expect(p.locator('.mp-archive-row')).to_have_count(0);c.set_offline(False);expect(p.locator('.mp-archive-row')).to_have_count(2)
      assert not sent and not errors,(sent,errors);c.close()
    for mode in ['light','dark']:
      c,p,calls,errors,sent,known,state=t.setup(b,origin,390,mode,register=True,height=844)
      capture=lambda key:p.screenshot(path=out/f'app-{key}-en-390-{mode}.png',animations='disabled')
      expect(p.locator('.mp-archive-row')).to_have_count(2);q=p.locator('#purchase-register-search');q.fill('الشمال');more=p.locator('.mp-dock .mk-pill-nav button');
      switch=lambda: (more.click(),p.locator('.mk-shared-more[open] .mk-more-language').click())
      switch();expect(p.get_by_role('heading',name='Purchase register')).to_be_visible();expect(p.locator('.mk-purchase')).to_have_attribute('dir','ltr');expect(q).to_have_value('الشمال');expect(p.locator('.mp-archive-row')).to_have_count(1);expect(p.locator('.mp-archive-row')).to_contain_text('P-00321');expect(p.locator('.mp-archive-row')).to_contain_text('الشمال');expect(p.locator('#purchase-register-range')).to_contain_text('Dec');q.fill('');expect(p.locator('.mp-archive-row')).to_have_count(2);capture('list')
      p.locator('#purchase-register-filter').click();dlg=p.get_by_role('dialog',name='Register period');expect(dlg).to_be_visible();capture('filter');
      dlg.locator('#purchase-period-from').fill('2026-12-18');dlg.locator('#purchase-period-to').fill('2026-12-18');dlg.get_by_role('button',name='Apply').click();expect(p.locator('.mp-archive-row')).to_have_count(1)
      n=len([x for x in calls if x[0]=='list_documents']);switch();expect(p.locator('.mk-purchase')).to_have_attribute('dir','rtl');expect(p.locator('.mp-archive-row')).to_have_count(1);switch();expect(p.locator('.mp-archive-row')).to_have_count(1);assert len([x for x in calls if x[0]=='list_documents'])==n
      q.fill('not-a-supplier');expect(p.locator('#mp-recent')).to_contain_text('No matches');capture('no-match');q.fill('');c.set_offline(True);expect(p.locator('#mp-recent')).to_contain_text('Connect to the internet');expect(p.locator('.mp-archive-row')).to_have_count(0);capture('offline');c.set_offline(False);expect(p.locator('.mp-archive-row')).to_have_count(1)
      p.get_by_role('tab',name='New invoice').click();p.locator('#invno').fill('TEST-LOCAL-REF');switch();expect(p.locator('#invno')).to_have_value('TEST-LOCAL-REF');assert not sent and not errors,(sent,errors);c.close()
    c,p,calls,errors,sent,known,state=t.setup(b,origin,390,'light',role='denied',register=True);expect(p.get_by_role('alert')).to_contain_text('صلاحية الشراء');assert not [x for x in calls if x[0]=='list_documents'] and not sent and not errors;c.close()
    if root.exists():
      ref=b.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1.3,reduced_motion='reduce')
      file=root/'Mikyal-Phase4-Apple-preview.html'
      for mode in ['light','dark']:
        ref.goto(file.as_uri()+f'?view=purchases-list&mode={mode}');ref.evaluate('document.fonts.ready');ref.evaluate('window.scrollTo(0,0)');ref.screenshot(path=out/f'board-list-{mode}.png',animations='disabled');ref.get_by_role('button',name='عوامل التصفية').click();ref.screenshot(path=out/f'board-filter-{mode}.png',animations='disabled');
    print('Purchase register fixture passed: posted-only query, selected period, bounded Arabic/number local search, filter validation, offline and retry, invoice actions, browser history, draft retained; no writes.')
finally:server.shutdown()
