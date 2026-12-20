"""Shared export stationery, responsive modal, exact verified balances and fallback, synthetic only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import csv,functools,importlib.util,struct,sys,threading,xml.etree.ElementTree as ET,zipfile
file=Path(__file__);sp=importlib.util.spec_from_file_location('p',file.with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(sp);sp.loader.exec_module(t)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=file.resolve().parents[1]));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);NS={'s':'http://www.w3.org/2000/svg'}

def report_rows(n):return [{'party_id':f'750bab42-0986-40b6-b720-{i+1:012x}','name':('عميل النموذج' if i%2==0 else 'مورد النموذج')+f' {i+1:03d}','type':'customer' if i%2==0 else 'supplier','balance':1180 if i%2==0 else -450.25} for i in range(n)]

def save(p,button,target):
 with p.expect_download(timeout=18000) as event:button.click()
 event.value.save_as(target);return target.read_bytes()

try:
 with sync_playwright() as w:
  browser=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);
  for width,lang,theme,tag,count in [(390,'ar','dark','balances',2),(320,'ar','light','empty-balances',0),(1280,'en','light','many-balances',130)]:
   def hook(r,k,d,u,perms,sent,tstate):
    if k=='get_store_settings':
     assert d=={'p_business':t.BIZ};r.fulfill(json=dict(business_id='other-business' if count==0 else t.BIZ,store_name='متجر النموذج · بيانات تجريبية',phone='059 000 0000',address='شارع السوق، بجانب المخزن',stamp_text='Hidden stamp'));return True
    if k=='report_debts':assert d=={'p_business':t.BIZ} and 'reports.view' in perms;r.fulfill(json=report_rows(count));return True
    return False
   c,p,requests,errors,ops,*_=t.setup(browser,origin,width,theme,accounts=True,supplier_pay=True,height=850,hook=hook);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("l=>{localStorage.setItem('mikyal.home.language',l);location.hash='#/reports/balances'}",lang);p.set_default_timeout(9000)
   hub=p.locator('.mk-report-balances');expect(hub.locator('#report-export')).to_be_enabled();hub.locator('#report-export').click();preview=p.locator('.mrb-export-preview');menu=p.locator('#report-export-menu');expect(preview.locator('canvas').first).to_be_visible();assert preview.locator('canvas').count()==1 if count<130 else preview.locator('canvas').count()>1
   expect(preview.locator('#report-export-options')).to_be_visible();expect(menu).to_be_hidden();assert preview.locator('.mp-report-preview-summary').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==2
   if count==2:expect(preview.locator('.mp-report-preview-summary')).to_contain_text('1,180 ILS');expect(preview.locator('.mp-report-preview-summary')).to_contain_text('450.25 ILS')
   p.evaluate('document.fonts.ready');p.screenshot(path=out/f'{tag}-preview.png',animations='disabled');preview.locator('#report-export-options').click();expect(menu).to_be_visible();expect(menu.locator('.mrb-export-options>button')).to_have_count(7);assert menu.evaluate('el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<12');p.screenshot(path=out/f'{tag}-menu.png',animations='disabled')
   pdf=save(p,menu.locator('#report-pdf'),out/f'{tag}.pdf');assert pdf.startswith(b'%PDF-')
   svg=save(p,menu.locator('#report-download-svg'),out/f'{tag}.svg');xml=ET.fromstring(svg);text=' '.join(v.text or '' for v in xml.findall('.//s:text',NS));assert xml.find('.//s:pattern',NS) is not None and not xml.findall('.//s:image',NS);assert 'Hidden stamp' not in text
   if count:assert all(x in text for x in ('متجر النموذج','059 000 0000','شارع السوق','1,180','-450.25'))
   else:assert 'ساحة الاختبار' in text and '059' not in text and 'ما في أرصدة غير صفرية' in text
   if count==130:assert all(f'{i+1:03d}' in text for i in range(130))
   if count==2:
    png=save(p,menu.locator('#report-download-png'),out/f'{tag}.png');assert png.startswith(b'\x89PNG\r\n\x1a\n') and min(struct.unpack('>II',png[16:24]))>400
    save(p,menu.locator('#report-csv'),out/f'{tag}.csv');rows=list(csv.reader((out/f'{tag}.csv').open(encoding='utf-8-sig')));assert rows[-2:]==[['عميل النموذج 001','عملاء','1180'],['مورد النموذج 002','موردون','-450.25']],rows
    save(p,menu.locator('#report-xlsx'),out/f'{tag}.xlsx');work=zipfile.ZipFile(out/f'{tag}.xlsx').read('xl/worksheets/sheet1.xml').decode();assert '<v>-450.25</v>' in work and '<v>1180</v>' in work
    p.evaluate('window.print=()=>{window.printed=true}');menu.locator('#report-print').click();assert p.evaluate('window.printed');p.emulate_media(media='print');assert p.locator('.mp-report-print canvas').evaluate('e=>getComputedStyle(e).visibility')=='visible';printed=p.pdf(path=out/f'{tag}-print.pdf',prefer_css_page_size=True,print_background=True);assert b'/Subtype /Image' in printed and len(printed)>50000;p.evaluate("window.dispatchEvent(new Event('afterprint'))");p.emulate_media(media='screen');preview.locator('#report-export-options').click();menu.locator('#report-share').click();share=p.locator('.mp-report-share');expect(share).to_be_visible();p.evaluate("Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false})");share.locator('#report-share-pdf').click();expect(share.get_by_role('status')).to_contain_text('المشاركة المباشرة غير متاحة');share.locator('#report-share-save').click();share.get_by_role('button',name='إلغاء').click()
   else:p.keyboard.press('Escape')
   preview.get_by_role('button',name='إغلاق' if lang=='ar' else 'Close').click();expect(preview).to_have_count(0);expect(menu).to_have_count(0);assert not errors and not ops,(errors,ops);c.close()
  browser.close()
 print('Shared balances export: settled and empty, signed numeric rows, scoped issuer/fallback, 130-row pagination, vector SVG, actual PNG/PDF/Print/CSV/XLSX, responsive lower sheet, no writes.')
finally:srv.shutdown()
