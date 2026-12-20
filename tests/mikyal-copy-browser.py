"""Mock API, fixture signatures and browser print only. No store, real customer or actual recipient."""
import importlib.util,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
appspec=importlib.util.spec_from_file_location('pilot',Path(__file__).with_name('mikyal-pilot-browser.py'));app=importlib.util.module_from_spec(appspec);appspec.loader.exec_module(app)
SYNTHETIC_SIGNATURE='''<svg xmlns="http://www.w3.org/2000/svg" width="280" height="92" viewBox="0 0 280 92"><rect x="1" y="1" width="278" height="90" rx="10" fill="#f1f3f2" stroke="#5c7169" stroke-dasharray="5 4"/><path d="M28 56 Q53 34 70 50 T104 45 Q125 26 117 49 T154 47 Q173 39 184 44 T244 31 M38 64 L242 64" fill="none" stroke="#124136" stroke-width="4" stroke-linecap="round"/><text x="140" y="81" font-family="Arial" font-weight="bold" font-size="11" fill="#243530" text-anchor="middle">SAMPLE SIGNATURE / NOT REAL</text></svg>'''

def load(p,origin):
    p.goto(f'{origin}/index.html#/sales/detail/{app.UUID}');expect(p.get_by_role('heading',name='تفاصيل فاتورة بيع')).to_be_visible()

def open_copy(p):
    p.get_by_role('button',name='إجراءات',exact=True).click();p.get_by_role('button',name='نسخة الفاتورة',exact=True).click();d=p.locator('#invoice-doc');expect(d).to_be_visible();expect(p.locator('#inv-pdf')).to_be_enabled(timeout=12000);return d

def mock_share(p):
    p.evaluate('''()=>{window.shared=[];Object.defineProperty(navigator,'canShare',{configurable:true,value:x=>Boolean(x.files[0])});Object.defineProperty(navigator,'share',{configurable:true,value:async x=>shared.push(x.files.map(y=>[y.name,y.type,y.size]))});}''')

def main(browser,origin,out):
    for width,height,mode in [(320,680,'light'),(390,920,'light'),(390,920,'dark'),(1400,1000,'dark')]:
        c,p,calls,sent,saved,failures,state=app.setup(browser,origin,width,height,mode)
        load(p,origin);assert all(n not in ('get_sale_copy_signature_v1','get_store_settings') for n,_ in calls)
        d=open_copy(p);expect(d.locator('.mk-copy-fingerprint')).to_have_text('مكيال');expect(d.locator('.mk-copy-stamp')).to_have_accessible_name('ختم المحل: متجر الساحة التجريبي، معتمد، 19/12/2026');expect(d.get_by_role('img',name='رمز QR للفاتورة')).to_be_visible();expect(d.locator('.mk-copy-amounts')).to_contain_text('260.00 ILS');expect(d.locator('.mk-copy-signature')).to_have_count(0)
        assert d.evaluate('el=>el.scrollWidth<=el.clientWidth') and d.get_attribute('dir')=='rtl'
        tag=f'{width}-{mode}';p.screenshot(path=out/f'stamp-{tag}.png',animations='disabled');d.locator('.mk-copy-paper').screenshot(path=out/f'paper-{tag}.png',animations='disabled')
        if width==390 and mode=='light':
            mock_share(p);d.locator('#inv-share').click();share=p.get_by_role('dialog',name='مشاركة الفاتورة');expect(share).to_be_visible();p.screenshot(path=out/'share.png',animations='disabled')
            p.locator('#mk-share-pdf').click();expect(share).to_be_hidden();assert p.evaluate('shared[0][0][1]')=='application/pdf'
            d.locator('#inv-share').click();p.locator('#mk-share-png').click();expect(share).to_be_hidden();assert p.evaluate('shared[1][0][1]')=='image/png'
            with p.expect_download() as grab:p.locator('#inv-pdf').click()
            grab.value.save_as(out/'stamp-a4.pdf');assert (out/'stamp-a4.pdf').read_bytes().startswith(b'%PDF-1.4')
            p.evaluate('window.print=()=>window.printCalled=true');p.locator('#inv-print').click();assert p.evaluate('window.printCalled');expect(p.locator('#mk-copy-print canvas')).to_have_count(1)
            p.pdf(path=out/'stamp-browser-print.pdf',prefer_css_page_size=True,print_background=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))");expect(p.locator('#mk-copy-print')).to_have_count(0)
            p.locator('#inv-thermal').click();expect(p.locator('#inv-thermal')).to_have_attribute('aria-pressed','true');expect(p.locator('#inv-pdf')).to_be_enabled(timeout=12000)
            with p.expect_download() as grab:p.locator('#inv-pdf').click()
            grab.value.save_as(out/'stamp-thermal.pdf');d.locator('.mk-copy-paper').screenshot(path=out/'paper-thermal-390.png',animations='disabled')
        p.keyboard.press('Escape');expect(d).to_be_hidden();assert not sent and not failures,(tag,failures);c.close()
    for state_change in ({'replaced':app.UUID2},{'sale_status':'draft'},{'sale_status':'reversed'},{'deny_metadata':True}):
        c,p,calls,sent,saved,failures,state=app.setup(browser,origin)
        load(p,origin);p.get_by_role('button',name='إجراءات',exact=True).click();state.update(state_change);p.get_by_role('button',name='نسخة الفاتورة',exact=True).click();expect(p.locator('.mk-reg-list > .mk-reg-note[role=status]')).to_contain_text('ما قدرنا نثبت');expect(p.locator('#invoice-doc')).to_have_count(0);assert not sent and not failures;c.close()
    c,p,calls,sent,saved,failures,state=app.setup(browser,origin,mode='dark');state['with_many_items']=True;load(p,origin);d=open_copy(p);assert int(d.get_attribute('data-pages'))>=2
    p.locator('#inv-share').click();expect(p.locator('#mk-share-png')).to_be_disabled();expect(p.get_by_text('الفاتورة أكثر من صفحة.',exact=False)).to_be_visible();p.keyboard.press('Escape');
    with p.expect_download() as grab:p.locator('#inv-pdf').click()
    grab.value.save_as(out/'multi-a4.pdf');p.keyboard.press('Escape');assert not sent and not failures;c.close()
    c,p,calls,sent,saved,failures,state=app.setup(browser,origin,mode='light');load(p,origin)
    store={'store_name':'متجر الساحة التجريبي','phone':'05X XXX XXXX','address':'الشارع التجاري · بيانات تجريبية','invoice_footer':'شكراً لتعاملكم معنا','thermal_default':False,'stamp_text':'معتمد'}
    p.evaluate('''async ([invoice,business,store,sample])=>{const {makeSaleCopy}=await import('/js/mikyal-copy-data.js');const {openCopyDialog}=await import('/js/mikyal-copy.js');const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(sample);await image.decode();const d=makeSaleCopy({business,id:invoice.id,invoice,rows:[{id:invoice.id,status:'posted',business_id:business,superseded_by:null,currency_code:'ILS'}],store});await openCopyDialog(document.querySelector('.mk-register'),d,'ar',{fresh:()=>true,testLabel:true,testImage:image});}''',[app.DETAIL,app.BIZ,store,SYNTHETIC_SIGNATURE]);
    expect(p.locator('.mk-copy-signature img')).to_be_visible();expect(p.locator('.mk-copy-stamp')).to_have_count(0);expect(p.locator('.mk-copy-fingerprint')).to_have_text('مكيال');expect(p.locator('#inv-pdf')).to_be_enabled();p.screenshot(path=out/'signature-mobile-sample.png',animations='disabled');
    with p.expect_download() as grab:p.locator('#inv-pdf').click()
    grab.value.save_as(out/'signature-a4-sample.pdf');assert not sent and not failures;c.close()
    print('Copy QA passed: live-shaped RTL fixtures, A4/80 mm download, print isolation, mock Web Share, held-ineligible copies, multipage and synthetic signature.')
if __name__=='__main__':
 out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
 srv,origin=app.server(app.ROOT)
 try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);main(b,origin,out);b.close()
 finally:srv.shutdown()
