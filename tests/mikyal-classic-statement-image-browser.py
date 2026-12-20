"""Classic Account statement: real PNG/SVG downloads using synthetic local readings only."""
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlsplit
import functools, importlib.util, struct, sys, threading, xml.etree.ElementTree as ET, zipfile

file=Path(__file__)
s=importlib.util.spec_from_file_location('purchase',file.with_name('mikyal-purchase-browser.py'));t=importlib.util.module_from_spec(s);s.loader.exec_module(t)
root=file.resolve().parents[1];server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(t.old.Handler,directory=root));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
A='c4959ea7-cc03-4919-9484-99028f08ac3b';B='750bab42-0986-40b6-b720-921127f33715';NS={'s':'http://www.w3.org/2000/svg'}

def get_file(p,button,tag,ext):
 with p.expect_download(timeout=15000) as event:button.click()
 d=event.value;assert d.suggested_filename.endswith('.'+ext) and '2026-12-01-2026-12-19' in d.suggested_filename
 local=out/f'mikyal-export-{tag}.{ext}';d.save_as(local);return local

def verify_png(path):
 raw=path.read_bytes();assert raw.startswith(b'\x89PNG\r\n\x1a\n');w,h=struct.unpack('>II',raw[16:24]);assert 800<w<=4096 and 420<h<=4096 and len(raw)>20000,(w,h,len(raw))

def verify_svg(path,text):
 raw=path.read_text();xml=ET.fromstring(raw);contents=[x.text or '' for x in xml.findall('.//s:text',NS)]
 assert all(any(v in row for row in contents) for v in text),(text,contents)
 assert xml.findall('.//s:path',NS) and not xml.findall('.//s:image',NS) and not xml.findall('.//s:script',NS) and not xml.findall('.//s:foreignObject',NS)
 assert not any('href' in k or k.startswith('on') for el in xml.iter() for k in el.attrib)
 assert xml.find('.//s:pattern',NS) is not None and any(el.get('fill')=='url(#mse-pattern)' for el in xml.findall('./s:rect',NS))
 assert 'data:font/woff2;base64,' in raw and 'SIL OPEN FONT LICENSE' in raw
 return xml

def synthetic(r,k,d,u,perms,s,tstate):
 if k=='my_businesses':
  r.fulfill(json=[dict(id=t.BIZ,name='ساحة الاختبار · بيانات تجريبية',currency='ILS')]);return True
 if k=='get_store_settings':
  assert d=={'p_business':t.BIZ};r.fulfill(json=dict(business_id=t.BIZ,store_name='متجر النموذج · بيانات تجريبية',phone='059 000 0000',address='شارع السوق، بجانب المخزن',stamp_text='لا يظهر الختم'));return True
 return False

def open_export(p,pid=B,kind='customers'):
 p.evaluate('v=>location.hash=v',f'#/reports/statement-classic/{pid}/{kind}/2026-12-01/2026-12-19');return p.locator('.mk-statement-paper')

try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for width,lang,theme in [(390,'ar','dark'),(1280,'en','light'),(320,'ar','light')]:
   c,p,calls,err,sent,_,state=t.setup(b,origin,width,theme,accounts=True,supplier_pay=True,height=900,hook=synthetic);p.set_default_timeout(7000)
   expect(p.locator('#mk-launch')).to_be_hidden();state['statement_custom_memo']=True;p.evaluate("l=>localStorage.setItem('mikyal.home.language',l)",lang);r=open_export(p);tag=f'{lang}-{theme}-{width}'
   png=r.locator('#exp-png');svg=r.locator('#exp-svg');expect(png).to_be_enabled();expect(svg).to_be_enabled();expect(r).to_contain_text('1,180');expect(r).to_contain_text('ملاحظة يدوية MIX-08')
   p.evaluate('document.fonts.ready');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.screenshot(path=out/f'ui-{tag}.png',animations='disabled')
   detail=r.locator('#statement-export-menu');trigger=r.locator('#statement-export-trigger');expect(png).to_be_hidden();expect(trigger).to_have_text('Export statement' if lang=='en' else 'تصدير الكشف');expect(trigger).to_be_enabled()
   positions=lambda: p.evaluate("""()=>{const q=s=>document.querySelector(s).getBoundingClientRect();return {report:q('#report-out').top, height:document.documentElement.scrollHeight,run:q('#run-report').width,exp:q('#statement-export-trigger').width}}""")
   before_open=positions();assert abs(before_open['run']-before_open['exp'])<1
   assert r.evaluate("""async el=>{const {hasIcon}=await import('/js/icons.js');const drawn=[...el.querySelectorAll('.rdp-action svg,.rdp-field svg,.rdp-mark svg,#rdp-filter-period svg')];return drawn.length>=13&&drawn.every(i=>hasIcon(i.dataset.icon)&&i.getAttribute('viewBox')==='0 0 24 24'&&i.querySelector('path'));}""")
   assert detail.locator('.mse-export-options button svg').evaluate_all("icons=>icons.map(i=>i.dataset.icon)")==['layout-grid','list','file-text','printer','download','download','share-2']
   trigger.focus();trigger.press('Enter');expect(detail).to_be_visible();expect(detail.locator('.mse-export-options button')).to_have_count(7);expect(png).to_be_visible();expect(r.locator('#statement-export-close')).to_be_focused();expect(trigger).to_have_attribute('aria-expanded','true');png.focus();png.press('Escape');expect(trigger).to_be_focused();expect(png).to_be_hidden();trigger.click();expect(detail).to_be_visible();assert before_open==positions();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert detail.evaluate('el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<20');detail.screenshot(path=out/f'export-menu-{tag}.png',animations='disabled');p.screenshot(path=out/f'ui-menu-{tag}.png',animations='disabled');p.mouse.click(20,20);expect(detail).to_be_hidden();trigger.click()
   before=len([1 for k,_ in calls if k=='report_party_statement']);pdf=r.locator('#exp-print');expect(pdf).to_be_enabled()
   verify_png(get_file(p,png,tag,'png'));file_svg=get_file(p,svg,tag,'svg');verify_svg(file_svg,['متجر النموذج · بيانات تجريبية','Issued by:' if lang=='en' else 'صادر عن:','متجر الساحة','2026-12-01','2026-12-19','920 ILS','1,180 ILS','360','100','S-01042','MIX-08','059 000 0000','شارع السوق، بجانب المخزن'])
   expect(r.locator('.mse-art-status')).to_contain_text('SVG');p.screenshot(path=out/f'downloaded-{tag}.png',animations='disabled');assert len([1 for k,_ in calls if k=='report_party_statement'])==before
   tab=b.new_page(viewport={'width':1000,'height':780});observed=[];tab.on('request',lambda req:observed.append(req.url));tab.goto(file_svg.resolve().as_uri());tab.evaluate('document.fonts.ready');assert all(urlsplit(x).scheme in ('file','data') for x in observed);assert tab.locator('svg').evaluate('el=>el.getBBox().height')>440;tab.locator('svg').screenshot(path=out/f'vector-render-{tag}.png');tab.close()
   if width==390:
    p.evaluate('''()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false})}''');r.locator('#exp-share').click();share=r.locator('.mse-share-sheet');expect(share).to_be_visible();expect(share.get_by_role('status')).to_contain_text('المشاركة المباشرة مش متاحة');p.screenshot(path=out/f'share-fallback-{tag}.png',animations='disabled');shared=get_file(p,share.locator('#statement-share-save'),tag,'pdf');assert shared.read_bytes().startswith(b'%PDF-');share.locator('#statement-share-close').click();expect(share).to_be_hidden();trigger.click()
    p.evaluate('''()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:args=>args.files.length===1&&args.files[0].type==='application/pdf'});Object.defineProperty(navigator,'share',{configurable:true,value:async args=>{window.shareProof={name:args.files[0].name,type:args.files[0].type,active:navigator.userActivation.isActive};}})}''');r.locator('#exp-share').click();expect(share.locator('#statement-share-native')).to_be_visible();p.screenshot(path=out/f'share-native-{tag}.png',animations='disabled');share.locator('#statement-share-native').click();expect(share).to_be_hidden();proof=p.evaluate('window.shareProof');assert proof['type']=='application/pdf' and proof['name'].endswith('.pdf') and proof['active'];trigger.click()
    direct=get_file(p,r.locator('#exp-pdf-download'),'direct-'+tag,'pdf');assert direct.read_bytes().startswith(b'%PDF-') and not p.evaluate('window.printed||false')
    workbook=get_file(p,r.locator('#exp-xlsx'),tag,'xlsx');sheet=zipfile.ZipFile(workbook).read('xl/worksheets/sheet1.xml').decode();assert all(v in sheet for v in ('<oddFooter>&amp;C','059 000 0000','شارع السوق، بجانب المخزن','<v>1180</v>'))
    p.evaluate('window.print=()=>{window.printed=true}');r.locator('#exp-print').click();assert p.evaluate('window.printed');p.emulate_media(media='print');paper=p.locator('#mk-ledger-print');expect(paper.locator('.mse-issuer')).to_contain_text('متجر النموذج · بيانات تجريبية');p.pdf(path=out/'native-single-ar.pdf',format='A4',prefer_css_page_size=True,print_background=True,tagged=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))");p.emulate_media(media='screen');trigger.click()
    p.evaluate('''()=>{const orig=window.fetch;window.fetch=(input,opts)=>String(input).includes('OFL-Inter.txt')?new Promise(resolve=>{window.releaseFont=()=>orig(input,opts).then(resolve,()=>resolve(new Response('',{status:503})));}):orig(input,opts);}''')
    stale=[];p.on('download',lambda d:stale.append(d.suggested_filename));svg.click();p.wait_for_function('!!window.releaseFont');expect(svg).to_be_disabled();r.locator('#statement-export-close').click()
    r.locator('#rdp-filter-period').click();r.locator('[aria-labelledby="filter-mode-label"] [data-date-choice="day"]').click();r.locator('#filter-from').fill('2026-12-01');r.locator('#report-filter-apply').click();p.evaluate('window.releaseFont()');expect(svg).to_be_disabled();expect(png).to_be_disabled();expect(r.locator('.mse-art-status')).to_be_hidden();p.wait_for_timeout(550);assert not stale
   else:
    c.set_offline(True);expect(svg).to_be_disabled();expect(png).to_be_disabled()
   assert not err and not sent,(err,sent);c.close()
  def multi(r,k,d,u,perms,s,tstate):
   if k=='get_store_settings':
    assert d=={'p_business':t.BIZ};r.fulfill(json=dict(business_id=t.BIZ,store_name='متجر الاختبار متعدد الصفحات',phone='059 000 0000',address='شارع السوق، بجانب المخزن',stamp_text='لا يظهر الختم'));return True
   if k!='report_party_statement':return False
   assert 'reports.view' in perms and d['p_party']==A and d['p_business']==t.BIZ
   rows=[dict(date='2026-12-19',memo=('ملاحظة A & B <دفتر> '+str(i)+' ')+('نصف سطر بانكسار عند الحاجة ' if i%2 else ''),debit=0,credit=1,balance=-860-i-1) for i in range(130)]
   r.fulfill(json=dict(party_id=A,opening_balance=-860,closing_balance=-990,rows=rows,note='أرقام تجريبية'));return True
  c,p,calls,err,sent,_,_=t.setup(b,origin,390,'light',accounts=True,supplier_pay=True,hook=multi,height=900);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("localStorage.setItem('mikyal.home.language','en')");r=open_export(p,A,'suppliers');expect(r.locator('#exp-png')).to_be_enabled();r.locator('#statement-export-trigger').click();r.locator('#exp-png').click();expect(r.locator('.mse-art-status')).to_contain_text('too long for one PNG');expect(r.locator('#exp-print')).to_be_enabled();v=get_file(p,r.locator('#exp-svg'),'long-en','svg');xml=verify_svg(v,['-860 ILS','-990 ILS','A & B <دفتر> 129','-990','Issued by:','متجر الاختبار متعدد الصفحات','059 000 0000','شارع السوق، بجانب المخزن']);assert int(xml.get('height'))>4096 and len(xml.findall('.//s:text',NS))>=650
  p.evaluate('window.print=()=>{window.printed=true}');r.locator('#exp-print').click();assert p.evaluate('window.printed');p.emulate_media(media='print');paper=p.locator('#mk-ledger-print');expect(paper.locator('.mse-issuer')).to_contain_text('متجر الاختبار متعدد الصفحات');expect(paper.locator('.mse-mark svg')).to_be_visible();expect(paper).not_to_contain_text('لا يظهر الختم');p.pdf(path=out/'native-multipage-en.pdf',format='A4',prefer_css_page_size=True,print_background=True,tagged=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))");p.emulate_media(media='screen');r.locator('#statement-export-trigger').click()
  r.locator('#exp-share').click();share=r.locator('.mse-share-sheet');expect(share.locator('#statement-share-save')).to_be_visible();get_file(p,share.locator('#statement-share-save'),'shared-multipage-en','pdf');assert not err and not sent,(err,sent);c.close()
  def wrong_issuer(r,k,d,u,perms,s,tstate):
   if k=='get_store_settings':
    assert d=={'p_business':t.BIZ};r.fulfill(json=dict(business_id='different-business',store_name='Wrong issuer',phone='999999',address='Wrong address'));return True
   return False
  c,p,calls,err,sent,_,_=t.setup(b,origin,390,'light',accounts=True,supplier_pay=True,hook=wrong_issuer,height=900);expect(p.locator('#mk-launch')).to_be_hidden();p.evaluate("localStorage.setItem('mikyal.home.language','en')");r=open_export(p);r.locator('#statement-export-trigger').click();v=get_file(p,r.locator('#exp-svg'),'registry-fallback-en','svg');verify_svg(v,['Issued by:','ساحة الاختبار']);assert not any(x in v.read_text() for x in ('Wrong issuer','999999','Wrong address','Phone:','Address:')) and not err and not sent;c.close();b.close()
 print('Classic PNG/SVG, Print and Share: scoped issuer, mismatch fallback, 320/390/1280, two share branches, stale/offline, 130-row SVG and PNG capacity guard, no writes.')
finally:server.shutdown()
