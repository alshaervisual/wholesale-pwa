"""The same stamp layout is used by the modern on-screen copy and all paper outputs."""
from pathlib import Path
import base64,importlib.util,sys
from playwright.sync_api import sync_playwright,expect
sp=importlib.util.spec_from_file_location('copy',Path(__file__).with_name('mikyal-copy-browser.py'));mod=importlib.util.module_from_spec(sp);sp.loader.exec_module(mod)
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
srv,origin=mod.app.server(mod.app.ROOT)
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for lang in ('ar','en'):
   for theme in ('light','dark'):
    c,p,calls,sent,saved,errs,state=mod.app.setup(b,origin,390,920,theme);mod.load(p,origin)
    store=dict(store_name='متجر الساحة Market' if lang=='ar' else 'Market of the Square',phone='',address='',invoice_footer='',thermal_default=False,stamp_text='معتمد')
    p.evaluate('''async ([inv,biz,store,lang])=>{const {makeSaleCopy}=await import('/js/mikyal-copy-data.js');const {openCopyDialog}=await import('/js/mikyal-copy.js');const d=makeSaleCopy({business:biz,id:inv.id,invoice:inv,rows:[{id:inv.id,status:'posted',business_id:biz,superseded_by:null,currency_code:'ILS'}],store});await openCopyDialog(document.querySelector('.mk-register'),d,lang,{fresh:()=>true});}''',[mod.app.DETAIL,mod.app.BIZ,store,lang]);dialog=p.locator('#invoice-doc');expect(dialog).to_be_visible();expect(dialog).to_have_attribute('dir','rtl' if lang=='ar' else 'ltr')
    for mode in ('a4','thermal'):
     if mode=='thermal':dialog.locator('#inv-thermal').click()
     expect(dialog.locator('#inv-pdf')).to_be_enabled(timeout=12000);pic=dialog.locator('.mk-copy-stamp canvas');expect(pic).to_be_visible();assert pic.evaluate('''c=>{const g=c.getContext('2d');const count=(x,y,n,h)=>g.getImageData(x,y,n,h).data.filter((v,i)=>i%4===3&&v>64).length;return count(90,40,180,103)>70&&count(90,153,180,47)>100&&count(92,211,176,43)>100&&count(125,267,110,51)===0}''')
     (out/f'modern-stamp-{mode}-{lang}-{theme}.png').write_bytes(base64.b64decode(pic.evaluate('c=>c.toDataURL().split(",")[1]')))
     with p.expect_download() as grab:dialog.locator('#inv-pdf').click()
     dest=out/f'modern-{mode}-{lang}-{theme}.pdf';grab.value.save_as(dest);assert dest.read_bytes().startswith(b'%PDF-1.4')
    assert not sent and not errs,(sent,errs);c.close()
  b.close()
finally:srv.shutdown()
print('Modern A4 and 80 mm shared stamp rendering: curved shop name, straight approval and date, both languages and both themes.')
