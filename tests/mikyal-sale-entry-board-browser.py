from pathlib import Path
from http.server import ThreadingHTTPServer
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'))
t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'

def hook(r,k,d,u,perms,sent,tstate):
    if k=='sync_apply':raise AssertionError('The review and picker must not send an invoice')
    return False

def capture(p,name,theme,clip=None):
    p.evaluate('document.fonts.ready');p.mouse.move(2,2)
    p.screenshot(path=out/f'app-{name}-{theme}.png',clip=clip,animations='disabled')

try:
 with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for width,height,theme in ((390,840,'light'),(390,840,'dark'),(320,668,'light'),(320,668,'dark'),(1348,920,'light')):
     c,p,calls,errors,ops,*_=t.setup(browser,origin,width,theme,role='manager',inventory=True,supplier_pay=True,accounts=True,height=height,hook=hook)
     p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess")
     p.evaluate("location.hash='#/sales';window.scrollTo(0,0)");sale=p.locator('.mk-sale-board');p.set_default_timeout(5000)
     expect(sale.get_by_role('heading',name='فاتورة بيع جديدة')).to_be_visible()
     expect(sale.get_by_role('link',name='الفواتير المسجّلة')).to_have_attribute('href','#/sales/list')
     sale.locator('.ms-detail-fields select').first.select_option('750bab42-0986-40b6-b720-921127f33715')
     add=sale.get_by_role('button',name='إضافة صنف');add.click();picker=sale.get_by_role('dialog',name='إضافة صنف')
     expect(picker).to_be_visible();q=picker.locator('#ms-search');expect(q).to_be_focused()
     expect(picker.get_by_role('button',name='مسح باركود بالكاميرا')).to_be_visible()
     expect(picker.get_by_role('button',name='أرز بسمتي',exact=False)).to_be_visible()
     if width==320:
        p.evaluate('window.scrollTo(0,181)');capture(p,'sales-new-sheet',theme,{'x':0,'y':100,'width':width,'height':568})
     q.fill('FOREIGN');expect(picker.locator('.ms-no-matches')).to_be_visible()
     q.fill('RCE-001');q.press('Enter');expect(picker).to_have_count(0);expect(add).to_be_focused()
     add.click();q=picker.locator('#ms-search');q.fill('OIL-004');q.press('ArrowDown');p.keyboard.press('Enter');expect(picker).to_have_count(0)
     add.click();p.keyboard.press('Escape');expect(picker).to_have_count(0);expect(add).to_be_focused()
     lines=sale.locator('.ms-line');expect(lines).to_have_count(2);lines.first.locator('select').select_option('rice-case')
     for i,qty,price in ((0,'2','120'),(1,'3','40')):
        line=lines.nth(i);line.locator('.ms-line-fields input').nth(0).fill(qty);line.locator('.ms-line-fields input').nth(1).fill(price)
     opts=sale.locator('.ms-pay-options summary');opts.click();sale.locator('[data-mode="partial"]').click();sale.locator('#ms-account-0').select_option('cash');sale.locator('.ms-pay-row input').first.fill('100');opts.click()
     expect(sale.locator('.ms-totals dd').first).to_have_text('360.00 ILS');expect(sale.locator('.ms-totals dd').last).to_have_text('260.00 ILS')
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     # Force a real label wrap without changing the app's approved wording.
     stress=sale.locator('.ms-detail-fields').evaluate("""grid=>{
       const [a,b]=grid.querySelectorAll(':scope > label'); const label=a.querySelector('span'),old=label.textContent;
       label.textContent='اسم الجهة المستخدمة لهذه الفاتورة ولهذه العملية وذلك لمراجعة عملية الشراء والحساب المسجل والمعلومات المتفق عليها والواردة في دفتر المعاملات';
       const r={height:label.getBoundingClientRect().height,line:parseFloat(getComputedStyle(label).lineHeight),dx:Math.abs(a.querySelector('select').getBoundingClientRect().top-b.querySelector('select').getBoundingClientRect().top)};
       label.textContent=old;return r;
     }""")
     assert stress['height']>stress['line'] and stress['dx']<=1,(width,theme,stress)
     assert sale.locator('.ms-detail-fields select').first.evaluate("e=>getComputedStyle(e).appearance==='none'&&decodeURIComponent(getComputedStyle(e).backgroundImage).includes('M6 9L12 15L18 9')")

     if width==390:
        p.evaluate('document.activeElement.blur();window.scrollTo(0,0)');capture(p,'sales-new-top',theme)
        y=sale.locator('#ms-payment').evaluate('el=>el.getBoundingClientRect().top+scrollY');p.evaluate('y=>window.scrollTo(0,y)',y-14)
        p.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
        y=round(sale.locator('#ms-payment').evaluate('el=>el.getBoundingClientRect().top'))-9
        bottom=round(sale.locator('.ms-board-info').evaluate('el=>el.getBoundingClientRect().bottom'))+9
        dock=round(sale.locator('.ms-commit').evaluate('el=>el.getBoundingClientRect().top'))
        assert 0<=y<bottom<=dock,(y,bottom,dock)
        capture(p,'sales-new-payment',theme)
        (out/f'app-sales-new-payment-{theme}.crop').write_text(f'{y} {bottom}')
     sale.locator('#ms-save').click();review=sale.get_by_role('dialog',name='راجع الفاتورة قبل الحفظ');expect(review.locator('.ms-review-balance')).to_contain_text('100.00 ILS');expect(review.locator('.ms-review-balance')).to_contain_text('260.00 ILS');expect(review.locator('.ms-review-item')).to_have_count(2)
     review.get_by_role('button',name='إلغاء').click();sale.get_by_role('link',name='الفواتير المسجّلة').click();expect(sale.get_by_role('dialog',name='في تغييرات ما انحفظت')).to_be_visible();p.get_by_role('button',name='كمّل التعديل').click();expect(lines).to_have_count(2)
     assert not errors and not ops,(errors,ops);c.close()
 print('Apple Sales entry passed, including picker, keyboard, compact partial payment, cancel/leave, both themes and 320/390/1348. No sends.')
finally:server.shutdown()
