"""Fixture-only official Classic routes and outputs; no sharing or data changes outside the browser stub."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import parse_qs
import functools, importlib.util, sys, threading
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('purchase',Path(__file__).with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(spec);spec.loader.exec_module(t)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=str(t.old.ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
B=t.BIZ; sale='11111111-0000-4000-8000-000000000011'; purchase='11111111-0000-4000-8000-000000000012';day='2026-12-18'

def run(b,theme,lang,width):
    T=lambda ar,en:en if lang=='en' else ar
    rows={kind:dict(kind=kind,id=id,doc_no=no,date=day,party=party,party_id=key,total=total,outstanding=total,subtotal=total,discount=0,items=[dict(name='أرز Royal',unit='كيس',qty=1,price=total,total=total,discount=0,cost='PRIVATE-COST')],notes='ملاحظة المتجر')
        for kind,id,no,party,key,total in [('sale',sale,'S-811','متجر الساحة','customer',66),('purchase',purchase,'P-822','توريدات الوادي','supplier',40)]}
    def hook(r,k,d,u,perms,sent,tstate):
        if k=='sync_pull':
            reply=t.old.pull('ar',perms);r.fulfill(json=reply);return True
        if k=='list_documents':
            row=rows[d['p_kind']];assert d['p_business']==B
            r.fulfill(json=[row] if d['p_from']<=day<=d['p_to'] else []);return True
        if k=='get_invoice':
            row=rows[d['p_kind']];assert d['p_id']==row['id'] and d['p_business']==B
            r.fulfill(json=row);return True
        if k=='list_invoice_revisions':
            assert d['p_business']==B;r.fulfill(json=[]);return True
        if k in ['sales_invoices','purchase_invoices']:
            q=parse_qs(u.query);row=rows['sale' if k=='sales_invoices' else 'purchase']
            assert q['business_id']==['eq.'+B] and q['id'] in (['eq.'+row['id']],['in.('+row['id']+')']),q
            r.fulfill(json=[dict(id=row['id'],business_id=B,doc_no=row['doc_no'],status='posted',currency_code='ILS',superseded_by=None)]);return True
        if k=='get_store_settings':
            assert d=={'p_business':B},d
            r.fulfill(json=dict(store_name='ساحة Test',phone='+1 202 555 0110',address='عنوان المحل',stamp_text='ختم خاص',invoice_footer='',currency_symbol='ILS',thermal_default=False));return True
        return False
    async_fixture = """()=>{ window.classic={shares:[],clipboard:[],links:[]}; Object.defineProperty(navigator,'share',{configurable:true,value:async p=>window.classic.shares.push([p.title,p.text||'',...(p.files||[]).map(f=>[f.name,f.type,f.size])])}); Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true}); Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async p=>window.classic.clipboard.push(p)}}); window.open=(url)=>{window.classic.links.push(url)}; window.print=()=>{window.classic.printed=true}; }"""
    c,p,calls,errors,ops,*_=t.setup(b,origin,width,mode=theme,role='buyer',height=950,extra_perms=['sales.create'],hook=hook);p.set_default_timeout(7000)
    p.wait_for_function("async()=>!!(await import('/js/sync.js')).state.pullAccess");expect(p.locator('#mk-launch')).to_be_hidden()
    p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);p.evaluate(async_fixture)
    def download(doc,k,name):
        with p.expect_download() as d:doc.locator('#inv-'+k).click()
        dst=out/(name+'.'+k);d.value.save_as(dst);return dst
    for kind,row in rows.items():
        p.evaluate("k=>location.hash='#/invoices/classic/'+k",kind);p.locator('[data-open="'+row['id']+'"]').click();inv=p.locator('#invoice');expect(inv).to_be_visible()
        expect(inv.locator('#inv-edit,#inv-pay-save')).to_have_count(0)
        op=inv.get_by_role('button',name=T('طباعة / مشاركة / تصدير','Print / share / export'),exact=True);op.click()
        dialog=p.get_by_role('dialog',name=T('طباعة / مشاركة / تصدير','Print / share / export'),exact=True);expect(dialog).to_be_visible()
        doc=dialog.locator('#invoice-doc');paper=doc.locator('#inv-paper');expect(paper).to_have_attribute('dir',T('rtl','ltr'))
        exp=T('فاتورة مبيعات' if kind=='sale' else 'فاتورة مشتريات','Sales invoice' if kind=='sale' else 'Purchase invoice');expect(paper.locator('.inv-kind')).to_have_text(exp)
        expect(paper.get_by_role('img',name=T('ختم المحل: ','Store stamp: ')+'ساحة Test, ختم خاص, '+row['date'])).to_be_visible()
        assert paper.locator('.inv-stamp canvas').evaluate('''c=>{const g=c.getContext('2d');const count=(x,y,n,h)=>g.getImageData(x,y,n,h).data.filter((v,i)=>i%4===3&&v>64).length;return count(90,40,180,103)>70&&count(90,153,180,47)>100&&count(92,211,176,43)>100&&count(125,267,110,51)===0}''')
        expected_currency='ILS';expect(paper).to_contain_text(row['party']);expect(paper).to_contain_text('أرز Royal');expect(paper).to_contain_text('ملاحظة المتجر');expect(paper).to_contain_text(expected_currency);expect(paper).not_to_contain_text('PRIVATE-COST')
        expect(doc.get_by_role('textbox',name=T('جوال للإرسال (واتساب / SMS)','Mobile number (WhatsApp / SMS)'))).to_be_visible()
        expect(doc.get_by_role('img',name=T('باركود الفاتورة ','Invoice barcode ')+row['doc_no'])).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'); name=f'{kind}-{lang}-{theme}'
        p.evaluate('document.fonts.ready');doc.locator('#inv-print').scroll_into_view_if_needed();p.screenshot(path=out/f'a4-{name}.png',animations='disabled')
        p.evaluate("()=>{window.drawn=[];const f=CanvasRenderingContext2D.prototype.fillText;if(!f.instrumented){const g=function(...v){window.drawn.push(String(v[0]));return f.apply(this,v)};g.instrumented=true;CanvasRenderingContext2D.prototype.fillText=g;}}")
        a4=download(doc,'pdf','doc-a4-'+name);assert b'/MediaBox [0 0 595.28 841.89]' in a4.read_bytes()
        expect(doc.get_by_role('checkbox',name=T('ورق حراري 80مم','80 mm thermal paper'))).to_be_visible();doc.locator('#inv-thermal').check();expect(doc.locator('#inv-paper.thermal')).to_be_visible()
        paper.locator('.inv-stamp').scroll_into_view_if_needed();p.screenshot(path=out/f'thermal-{name}.png',animations='disabled')
        pdf=download(doc,'pdf','doc-thermal-'+name);png=download(doc,'png','doc-thermal-'+name);raw=png.read_bytes();assert int.from_bytes(raw[16:20],'big')==604 and int.from_bytes(raw[20:24],'big')>700;assert b'/MediaBox [0 0 226.77 ' in pdf.read_bytes()
        painted=p.evaluate('window.drawn'); assert any('\u2066+1 202 555 0110\u2069' in x for x in painted) and any('\u2066'+row['date']+'\u2069' in x for x in painted) and exp in painted and T('المتبقي','Balance remaining') in painted and 'أرز Royal' in painted and any('ملاحظة المتجر' in x for x in painted) and not any('PRIVATE-COST' in x for x in painted),painted
        txt=download(doc,'txt','doc-'+name).read_text();csv=download(doc,'csv','doc-'+name).read_text(encoding='utf-8-sig');xlsx=download(doc,'xlsx','doc-'+name)
        from zipfile import ZipFile
        with ZipFile(xlsx) as z:
            book=z.read('xl/workbook.xml').decode();sheet=z.read('xl/worksheets/sheet1.xml').decode()
        for output in (txt,csv,sheet):assert exp in output and 'أرز Royal' in output and 'PRIVATE-COST' not in output and str(row['total']) in output,output
        assert T('فاتورة','Invoice') in book and T('الكمية','Quantity') in csv and T('المتبقي','Balance remaining') in txt
        doc.locator('#inv-print').click();assert p.evaluate('window.classic.printed');doc.locator('#inv-copy').click();p.wait_for_function('window.classic.clipboard.length>0');assert p.evaluate('window.classic.clipboard.at(-1)')==txt
        doc.locator('#inv-share').click();p.wait_for_function("!!window.classic.shares.find(s=>s[2]?.[1]==='application/pdf'&&s[0].includes('"+row['doc_no']+"'))");doc.locator('#inv-share-img').click();p.wait_for_function("!!window.classic.shares.find(s=>s[2]?.[1]==='image/png'&&s[0].includes('"+row['doc_no']+"'))")
        doc.locator('#inv-phone').fill('+1 202 555 0100');doc.locator('#inv-wa').click();from urllib.parse import urlsplit,parse_qs
        link=urlsplit(p.evaluate('window.classic.links.at(-1)'));assert link.netloc=='wa.me' and link.path=='/12025550100' and parse_qs(link.query)['text']==[txt]
        doc.get_by_role('button',name=T('إغلاق','Close'),exact=True).click();expect(doc).to_be_hidden();inv.get_by_role('button',name=T('إغلاق','Close'),exact=True).click();expect(p.locator('#toasts .toast')).to_have_count(0,timeout=5000)
    # Simulate losing the owning view while settings are in flight; no invoice modal may open late.
    assert p.evaluate("""async row=>{const m=await import('/js/invoicedoc.js');let active=true;const promise=m.showInvoiceDoc(row,'sale',{isCurrent:()=>active});active=false;return await promise===null&&!document.querySelector('#invoice-doc');}""",rows['sale'])
    assert not ops and not errors and not any(k in ('save_store_settings','sync_apply') for k,_ in calls),(ops,errors,calls)
    c.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme in (sys.argv[2:3] or ['light','dark']):
            for lang in (sys.argv[3:4] or ['ar','en']):run(b,theme,lang,320 if (theme,lang)==('light','en') else 390)
        b.close()
finally:server.shutdown()
print('Classic invoice controls, preview and PDF/PNG/XLSX/CSV/text localized; synthetic share and print, no financial or settings writes.')
