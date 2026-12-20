"""Synthetic signature, mocked RPCs and real PWA pixels. No live upload or store data."""
from pathlib import Path
import base64,importlib.util,io,sys
from PIL import Image,ImageDraw,ImageFont
from playwright.sync_api import sync_playwright,expect
spec=importlib.util.spec_from_file_location('copy_harness',Path(__file__).with_name('mikyal-copy-browser.py'));copy=importlib.util.module_from_spec(spec);spec.loader.exec_module(copy);app=copy.app

def sample():
    i=Image.new('RGBA',(440,130),'#eef4f0');d=ImageDraw.Draw(i)
    d.rounded_rectangle((1,1,438,128),radius=11,outline='#7a9287',width=3)
    d.line([(27,71),(69,56),(105,67),(147,42),(161,65),(201,54),(243,60),(292,37),(327,55),(400,33)],fill='#0c4b3e',width=6,joint='curve')
    d.line([(32,85),(403,85)],fill='#0c4b3e',width=3)
    d.text((220,106),'EXAMPLE ONLY / NOT A REAL SIGNATURE',fill='#14332b',anchor='mm',font=ImageFont.load_default(size=16))
    b=io.BytesIO();i.save(b,format='PNG');return b.getvalue()

def suite(browser,origin,out,settings_only=False):
    payload=sample();raster=base64.b64encode(payload).decode()
    c,p,calls,sent,saved,failures,state=app.setup(browser,origin);state['signature_settings']=True
    p.goto(origin+'/index.html#/settings');s=p.locator('#mk-signature-card');expect(s).to_be_visible();expect(s.locator('#mk-signature-state')).to_contain_text('ما في توقيع');s.screenshot(path=out/'settings-unsigned.png')
    p.locator('#mk-signature-input').set_input_files({'name':'synthetic-signature.png','mimeType':'image/png','buffer':payload});expect(p.locator('#mk-signature-preview')).to_be_visible();expect(p.locator('#mk-signature-save')).to_be_enabled();s.screenshot(path=out/'settings-preview.png')
    p.locator('#mk-signature-save').click();expect(s.locator('#mk-signature-state')).to_contain_text('التوقيع مفعّل');expect(s.get_by_role('status')).to_contain_text('حفظنا التوقيع');s.screenshot(path=out/'settings-enabled.png');assert state['signature_writes'][0]['image']==raster
    p.locator('#mk-signature-disable').click();expect(p.locator('#confirm-yes')).to_be_visible();p.screenshot(path=out/'settings-disable-confirm.png');p.locator('#confirm-yes').click();expect(s.get_by_role('status')).to_contain_text('أوقفنا التوقيع');assert state['signature_writes'][1]['image'] is None
    if settings_only:
        assert not sent and not failures;c.close();print("Signature settings passed: image validation, fixture save, fixture disable and exact uploaded bytes.");return
    # A previously posted sale still returns its own pinned PNG after disable.
    state['signature_response']={'state':'signed','mime':'image/png','base64':raster};copy.load(p,origin);dialog=copy.open_copy(p)
    expect(dialog.locator('.mk-copy-signature img')).to_be_visible();expect(dialog.locator('.mk-copy-stamp')).to_have_count(0)
    expect(dialog.locator('.mk-copy-signature img')).to_have_attribute('src',__import__('re').compile('^blob:'));p.screenshot(path=out/'sale-signed-mobile.png')
    with p.expect_download() as grab:p.locator('#inv-pdf').click()
    grab.value.save_as(out/'sale-signed-a4.pdf')
    p.locator('#inv-thermal').click();expect(p.locator('#inv-pdf')).to_be_enabled()
    with p.expect_download() as grab:p.locator('#inv-pdf').click()
    grab.value.save_as(out/'sale-signed-thermal.pdf');p.keyboard.press('Escape')
    state['signature_response']={'state':'signed','mime':'image/png','base64':'AAAA'};p.get_by_role('button',name='نسخة الفاتورة',exact=True).click();expect(p.locator('.mk-reg-list [role=status]')).to_contain_text('نتحقق من توقيع الفاتورة');expect(p.locator('#invoice-doc')).to_have_count(0);assert not sent and not failures;c.close()
    for role in ['cashier','manager']:
        c,p,calls,sent,saved,failures,state=app.setup(browser,origin);state['role']=role;state['signature_response']={'state':'signed','mime':'image/png','base64':raster};copy.load(p,origin)
        if role=='cashier':expect(copy.open_copy(p).locator('.mk-copy-signature img')).to_be_visible()
        else:
            p.get_by_role('button',name='نسخة الفاتورة',exact=True).click();expect(p.locator('.mk-reg-list [role=status]')).to_contain_text('للمالك والكاشير');expect(p.locator('#invoice-doc')).to_have_count(0)
        assert not sent and not failures;c.close()
    print('Signature settings and stored PNG sale-copy workflow passed in loopback Chromium, including corrupt image and role denial.')

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True);srv,origin=app.server(app.ROOT)
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);suite(b,origin,out,settings_only="--settings-only" in sys.argv[2:]);b.close()
    finally:srv.shutdown()
