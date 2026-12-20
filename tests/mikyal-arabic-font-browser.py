"""Actual Chromium glyphs, mixed-script export and early launch; fixture-only requests."""
import base64
import importlib.util
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('pilot', Path(__file__).with_name('mikyal-pilot-browser.py'))
app=importlib.util.module_from_spec(spec);spec.loader.exec_module(app)
ROOT=app.ROOT
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)

def assert_fonts(p,selector,*families):
    expect(p.locator(selector)).to_be_visible()
    p.evaluate('document.fonts.ready')
    client=p.context.new_cdp_session(p)
    try:
        client.send('DOM.enable');client.send('CSS.enable')
        doc=client.send('DOM.getDocument')['root']['nodeId']
        node=client.send('DOM.querySelector',{'nodeId':doc,'selector':selector})['nodeId']
        used=client.send('CSS.getPlatformFontsForNode',{'nodeId':node})['fonts']
        for family in families:
            assert any(v['isCustomFont'] and family in v['familyName']+' '+v['postScriptName'] and v['glyphCount']>0 for v in used),(selector,family,used)
        assert not any('Tajawal' in v['familyName'] or 'Noto Sans Arabic' in v['familyName'] for v in used),used
        if 'IBM Plex Sans Arabic' in families and len(families)==1:
            assert sum(v['glyphCount'] for v in used if 'IBM Plex Sans Arabic' in v['familyName']+v['postScriptName']) >= sum(v['glyphCount'] for v in used if not v['isCustomFont'])*10,(selector,used)
    finally:client.detach()

def shot(p,name):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
    p.screenshot(path=out/f'{name}.png',animations='disabled')

def entry(b,origin,theme,lang,width):
    c=b.new_context(viewport={'width':width,'height':840},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce',service_workers='block')
    bad=[]
    def route(r):
        if not r.request.url.startswith(origin+'/'):bad.append(r.request.url);r.abort()
        elif urlsplit(r.request.url).path=='/config.json':r.abort()
        else:r.continue_()
    c.route('**/*',route);p=c.new_page();p.goto(origin+'/fixture-boot')
    p.evaluate('([t,l])=>{localStorage.setItem("theme",t);localStorage.setItem("mikyal.home.language",l)}',[theme,lang])
    # Early application CSS is held, but fonts and first paint must not wait for it.
    held=[];p.route('**/css/app.css',lambda r:held.append(r));p.goto(origin+'/index.html',wait_until='commit')
    p.wait_for_function("performance.getEntriesByName('first-contentful-paint').length===1")
    assert_fonts(p,'.mk-intro-full','IBM Plex Sans Arabic');assert held
    assert_fonts(p,'.mk-launch-word .mk-launch-'+lang,'IBM Plex Sans Arabic' if lang=='ar' else 'Inter')
    shot(p,f'launch-{lang}-{theme}-{width}');held[0].continue_();expect(p.locator('#mk-launch')).to_be_hidden()
    assert_fonts(p,'#mk-entry-title','IBM Plex Sans Arabic' if lang=='ar' else 'Inter');shot(p,f'sign-in-{lang}-{theme}-{width}')
    assert not bad,bad;c.close()

def signed(b,origin,theme,lang,width):
    c,p,calls,sent,saved,failures,state=app.setup(b,origin,width,900,theme)
    p.evaluate('l=>localStorage.setItem("mikyal.home.language",l)',lang)
    p.goto(origin+'/index.html#/dashboard');p.set_default_timeout(8000)
    assert_fonts(p,'#mk-view-title','IBM Plex Sans Arabic' if lang=='ar' else 'Inter')
    assert_fonts(p,'.mk-board-store','IBM Plex Sans Arabic');expect(p.locator('#mk-launch')).to_be_hidden();shot(p,f'home-{lang}-{theme}-{width}')
    p.evaluate("location.hash='#/sales/detail/"+app.UUID+"'");
    p.get_by_role('button',name='إجراءات' if lang=='ar' else 'Actions',exact=True).click()
    copy=p.get_by_role('button',name='نسخة الفاتورة' if lang=='ar' else 'Invoice copy',exact=True);expect(copy).to_be_visible();copy.click()
    expect(p.locator('#inv-pdf')).to_be_enabled();paper=p.locator('.mk-copy-paper')
    assert_fonts(p,'#mk-copy-title','IBM Plex Sans Arabic' if lang=='ar' else 'Inter')
    assert_fonts(p,'.mk-copy-doc-head h3','IBM Plex Sans Arabic');shot(p,f'copy-{lang}-{theme}-{width}');expect(paper).to_contain_text('متجر الساحة');expect(paper).to_contain_text('260.00 ILS')
    assert paper.evaluate('e=>e.scrollWidth <= e.clientWidth + 1')
    with p.expect_download() as dl:p.locator('#inv-pdf').click()
    dest=out/f'copy-{lang}-{theme}-{width}.pdf';dl.value.save_as(dest);assert dest.read_bytes().startswith(b'%PDF')
    p.keyboard.press('Escape')
    p.evaluate("location.hash='#/settings'");assert_fonts(p,'.mk-workspace h1','IBM Plex Sans Arabic' if lang=='ar' else 'Inter');shot(p,f'settings-{lang}-{theme}-{width}')
    if lang=='ar' and theme=='light':
        # Exercise the unchanged Classic compositor with fixture data, in both paper formats.
        rev=p.evaluate('''async invoice=>{const d=await import('/js/invoicedoc.js');const s={store_name:'متجر الساحة التجريبي',phone:'050 000 0000',address:'الشارع التجاري',stamp_text:'معتمد',currency_symbol:'ILS',invoice_footer:'شكراً لتعاملكم معنا'};
         const inv=d.normInv(invoice,'sale',s), result=[];for(const thermal of [false,true]){const cv=await d.toCanvas(inv,thermal);result.push([cv.width,cv.height,cv.toDataURL('image/png').split(',')[1]]);}return result;}''',app.DETAIL)
        assert [v[0] for v in rev]==[1588,604]
        for scale,(_,_,png) in zip(('a4','thermal'),rev):(out/f'classic-canvas-{scale}.png').write_bytes(base64.b64decode(png))
    assert not sent and not failures,(sent,failures);c.close()

srv,origin=app.server(ROOT)
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme,lang,width in [('light','ar',320),('dark','ar',390),('light','en',390),('dark','en',1400)]:
            entry(b,origin,theme,lang,width);signed(b,origin,theme,lang,width)
        b.close()
finally:srv.shutdown()
print('IBM Plex Sans Arabic renders real glyphs at first paint, with Inter paired in English. Home, settings, mixed-script copy/PDF and Classic canvas verified on fixtures, no writes.')
