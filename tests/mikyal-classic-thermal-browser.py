"""Fixture-only Classic thermal print and download. No printer or external recipient is used."""
from pathlib import Path
import importlib.util,re,sys
from playwright.sync_api import sync_playwright,expect

sp=importlib.util.spec_from_file_location('pilot',Path(__file__).with_name('mikyal-pilot-browser.py'));app=importlib.util.module_from_spec(sp);sp.loader.exec_module(app)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)

def run(b,origin,theme,lang,w):
    c,p,calls,sent,saved,failures,state=app.setup(b,origin,w,880,theme)
    p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang)
    p.goto(origin+'/index.html#/sales/detail/'+app.UUID);expect(p.locator('#mk-launch')).to_be_hidden()
    tag=f'{lang}-{theme}';d=dict(app.DETAIL,doc_no='S-01042',notes='استلام من المحل',discount=10,total=350,outstanding=250)
    await_code="""async(invoice)=>{ const m=await import('/js/invoicedoc.js');await m.showInvoiceDoc(invoice,'sale'); }"""
    p.evaluate(await_code,d);doc=p.locator('#invoice-doc');expect(doc).to_be_visible();p.locator('#inv-thermal').check()
    expect(doc.locator('#inv-paper.thermal .inv-stamp')).to_be_visible();doc.locator('.inv-stamp').scroll_into_view_if_needed();p.evaluate('document.fonts.ready');p.screenshot(path=out/f'thermal-preview-{tag}.png',animations='disabled')
    for fmt in ('png','pdf'):
        with p.expect_download() as dl:doc.locator('#inv-'+fmt).click()
        dest=out/f'thermal-sale-{tag}.{fmt}';dl.value.save_as(dest)
        if fmt=='png':
            raw=dest.read_bytes();assert raw.startswith(b'\x89PNG');width=int.from_bytes(raw[16:20],'big');height=int.from_bytes(raw[20:24],'big');assert width==604 and height>800,(width,height)
        else:
            box=re.search(rb'/MediaBox \[0 0 (\d+\.\d+) (\d+\.\d+)\]',dest.read_bytes());assert box;assert float(box[1])==226.77 and abs(float(box[2])-226.77*height/604)<0.02,box.groups()
    result=p.evaluate('''async d=>{const m=await import('/js/invoicedoc.js'); const s={store_name:'اختبار مطبعة مكيال',phone:'050 000 0000',address:'عنوان تجريبي',stamp_text:'معتمد',currency_symbol:'ILS',invoice_footer:'آخر سطر في النسخة التجريبية'};
      const variants=[['sale',{}],['sale',{notes:'',paid:null,discount:0}],['purchase',{notes:'ملاحظة تجربة',paid:120,discount:4,items:Array.from({length:22},(_,i)=>({...d.items[i%d.items.length]}))}]];
      const rows=[];for(const [kind,patch] of variants){const cv=await m.toCanvas(m.normInv({...d,...patch},kind,s),true),x=cv.getContext('2d');
       const H=cv.height,colors=(x0,y0,w,h,p)=>{const a=x.getImageData(x0,y0,w,h).data;let k=0;for(let j=0;j<a.length;j+=4) if(p(a[j],a[j+1],a[j+2],a[j+3]))k++;return k;};
       const teal=(r,g,b,a)=>a===255&&g>55&&g<165&&r<70&&b>35&&g>r+25; const black=(r,g,b,a)=>a===255&&r<120&&g<120&&b<120;
       // These bands are an independent contract: the lower stamp arc, barcode caption, and clean feed margin.
       rows.push([cv.width,H,colors(436,H-46,96,19,teal),colors(26,H-137,94,28,black),colors(0,H-20,cv.width,20,(r,g,b,a)=>a!==255||r<254||g<254||b<254)]);
      }return rows;}''',d)
    assert len(result)==3 and all(W==604 and arc>15 and caption>70 and margin==0 for W,H,arc,caption,margin in result),result
    assert result[1][1]<result[0][1]<result[2][1],result
    p.evaluate('window.print=()=>{window.classicPrintRequested=true;}');doc.locator('#inv-print').click();assert p.evaluate('window.classicPrintRequested')
    if tag=='ar-light':p.pdf(path=out/'native-browser-paper-ar-light.pdf',print_background=True)
    assert not sent and not failures,(sent,failures);c.close()

srv,origin=app.server(app.ROOT)
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme,lang,w in [('light','ar',390),('dark','ar',390),('light','en',390),('dark','en',1400)]:run(b,origin,theme,lang,w)
        b.close()
finally:srv.shutdown()
print('Classic thermal: PNG and 80 mm PDF retain the barcode caption, full stamp and clear feed margin; short, optional and many-line sale/purchase fixtures; browser print action remains reachable.')
