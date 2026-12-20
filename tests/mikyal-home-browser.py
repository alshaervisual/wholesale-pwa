"""Loopback-only Chromium QA. No production configuration, credentials or network requests."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import threading
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
PERMS = ['reports.view', 'reports.view_cost', 'sales.create', 'purchases.create', 'finance.manage', 'inventory.view']
PLACEHOLDER = '<!doctype html><meta charset="utf-8"><title>Fixture bootstrap</title>'

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass
    def do_GET(self):
        if urlparse(self.path).path == '/fixture-boot':
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(PLACEHOLDER.encode())
        else:
            super().do_GET()


def percentile(values, p):
    return round(sorted(values)[math.ceil(len(values)*p)-1], 2)


def suite(browser, origin, output):
    errors = []
    def context(**kwargs):
        ctx = browser.new_context(timezone_id='Asia/Hebron', **kwargs)
        ctx.on('page', lambda page: page.on('pageerror', lambda error: (errors.append(str(error)), print('PAGE ERROR:', error, flush=True))))
        return ctx

    def fixture(story='normal', width=390, height=900, mode='light', lang='ar', motion='no-preference'):
        ctx = context(viewport={'width': width, 'height': height}, device_scale_factor=1,
                      is_mobile=width < 500, has_touch=width < 500, reduced_motion=motion, service_workers='block')
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
        ctx.add_init_script(f'''if (location.protocol === "http:") localStorage.setItem('theme', {json.dumps(mode)}); if (location.protocol === "http:") localStorage.setItem('mikyal.home.language', {json.dumps(lang)});''')
        page = ctx.new_page()
        page.goto(origin + '/tests/mikyal-home-fixture.html?story=' + story)
        return ctx, page

    states = {'normal': 'ok', 'restricted': 'restricted', 'unknown': 'unknown', 'empty': 'ok', 'negative': 'ok', 'denied': 'restricted', 'missing': 'error'}
    for story, state in states.items():
        ctx, page = fixture(story)
        expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', state)
        expect(page.locator('.mk-queue-body')).to_have_attribute('data-state', 'ok')
        if story == 'normal':
            expect(page.locator('.mk-metric dd')).to_have_text(['128,460.50 ILS','24,980.25 ILS'])
            expect(page.locator('.mk-queue-row dd')).to_have_text(['2','1'])
            assert page.evaluate('fixture.readCalls.length') == 1
            assert page.evaluate('fixture.readCalls[0].params.p_business') == 'synthetic-a'
            assert '999999' not in page.locator('.mk-home').inner_text()
            page.locator('[data-refresh-summary]').click()
            expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'ok')
            assert page.evaluate('fixture.readCalls.length') == 2
            page.evaluate('fixture.state.pullAccess = {business:"synthetic-a",permissions:[]}; fixture.animate()')
            expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'restricted')
            assert page.locator('.mk-metric dd').count() == 0
        if story in ('restricted', 'unknown'):
            assert page.evaluate('fixture.readCalls.length') == 0
            assert not page.locator('.mk-primary[href="#/sales"]').count()
        if story == 'empty':
            expect(page.locator('.mk-metric dd')).to_have_text(['0.00 ILS'] * 2)
            expect(page.locator('.mk-queue-row dd')).to_have_text(['0','0'])
        if story == 'negative':
            expect(page.locator('.mk-loss').first).to_contain_text('0.000001')
        if story == 'denied':
            page.evaluate('fixture.animate(); fixture.animate()')
            expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'restricted')
            assert page.evaluate('fixture.readCalls.length') == 1
        ctx.close()

    ctx, page = fixture('error', motion='reduce')
    expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'error')
    page.get_by_role('button', name='إعادة المحاولة').click()
    expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'ok')
    page.evaluate('fixture.animate()')
    expect(page.locator('.mk-queue-row dd')).to_have_text(['2','1'])
    page.get_by_role('button', name='المزيد').click()
    expect(page.get_by_role('dialog')).to_be_visible()
    assert page.locator('.mk-dialog[open]').evaluate('e => getComputedStyle(e).animationName') == 'none'
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).not_to_be_visible()
    expect(page.get_by_role('button', name='المزيد')).to_be_focused()
    page.get_by_role('button', name='المزيد').click()
    page.get_by_role('dialog').get_by_role('button',name='English').click()
    expect(page.locator('.mk-home')).to_have_attribute('dir', 'ltr')
    expect(page.get_by_role('heading', name='Overview')).to_be_visible()
    page.get_by_role('button', name='Dark mode').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    ctx.set_offline(True)
    expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'offline')
    assert not page.locator('.mk-metric dd').count()
    expect(page.locator('.mk-queue-row dd')).to_have_text(['2','1'])
    ctx.set_offline(False)
    expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'ok')
    ctx.close()

    ctx, page = fixture('queue-error')
    expect(page.locator('.mk-queue-body')).to_have_attribute('data-state', 'error')
    assert not page.locator('.mk-queue-row dd').count()
    expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'ok')
    ctx.close()

    screenshots = [(390, 920, 'light', 'ar', 'mobile-light'), (390, 920, 'dark', 'ar', 'mobile-dark'),
                   (1440, 1040, 'light', 'ar', 'desktop-light'), (1440, 1040, 'dark', 'en', 'desktop-dark-en')]
    for w, ht, theme, lang, name in screenshots + [(320, 760, 'light', 'ar', None), (360, 760, 'dark', 'en', None), (768, 960, 'light', 'ar', None), (960, 960, 'dark', 'en', None)]:
        ctx, page = fixture(width=w, height=ht, mode=theme, lang=lang)
        expect(page.locator('.mk-summary-body')).to_have_attribute('data-state', 'ok')
        expect(page.locator('.mk-queue-body')).to_have_attribute('data-state', 'ok')
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), (w, lang, theme)
        assert page.locator('.mk-board-dock-actions .mk-primary').evaluate('e => e.getBoundingClientRect().height >= 48')
        assert page.locator('.mk-board-dock-actions .mk-primary').evaluate('e => e.getBoundingClientRect().top < window.innerHeight')
        page.evaluate('document.fonts.ready')
        if axe := os.environ.get("MIKYAL_AXE_JS"):
            page.add_script_tag(path=axe)
            findings = page.evaluate("async () => (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>({id:v.id, targets:v.nodes.map(n=>n.target)}))")
            assert not findings, (name, w, theme, lang, findings)
        if name:
            page.screenshot(path=output / f'mikyal-home-{name}.png', full_page=False, animations='disabled')
        if name == 'mobile-light':
            page.locator('.mk-board-readmark').scroll_into_view_if_needed()
            page.screenshot(path=output / 'mikyal-home-mobile-scroll.png', animations='disabled')
        ctx.close()

    # Actual index -> app router -> new Home; fixture returns the existing RPC shape.
    # The fixture raises on any unexpected network operation; it never contacts the configured app.
    ctx = context(viewport={'width': 1100, 'height': 800}, service_workers='allow')
    rpc_requests, unexpected = [], []
    def handle(route):
        url = urlparse(route.request.url)
        if not route.request.url.startswith(origin + '/'):
            unexpected.append('external:' + url.netloc); route.abort(); return
        if url.path == '/config.json':
            route.fulfill(json={'supabaseUrl': origin + '/mock-stage', 'supabaseAnonKey': 'synthetic-test-key'}); return
        if url.path.startswith('/mock-stage/'):
            name = url.path.rsplit('/', 1)[-1]; rpc_requests.append(name)
            if name == 'my_businesses':
                route.fulfill(json=[{'id':'b', 'name':'Synthetic full boot', 'currency':'ILS'}]); return
            if name == 'sync_pull':
                route.fulfill(json={'stock':[], 'permissions':PERMS, 'server_time':'2026-12-19T10:00:00Z'}); return
            if name == 'report_summary':
                p = route.request.post_data_json
                assert p['p_business'] == 'b'
                route.fulfill(json={'from':p['p_from'], 'to':p['p_to'], 'net_sales':1234.5, 'gross_profit':220, 'net_profit':215}); return
            if name in ('purchase_invoices','sales_invoices','report_debts'):
                route.fulfill(json=[]); return
            if name=='report_counts_damage':
                route.fulfill(json={'counts':[],'damage':[]}); return
            unexpected.append(name); route.abort(); return
        route.continue_()
    ctx.route('**/*', handle)
    p = ctx.new_page()
    p.goto(origin + '/fixture-boot')
    p.evaluate('''async () => {const d=await import('/js/idb.js'); await d.kvSet('session',{access_token:'fixture',expires_at:Date.now()+3600000,user:{id:'fixture-home'}}); await d.kvSet('device_b:fixture-home','fixture-device');}''')
    p.goto(origin + '/index.html')
    expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','ok')
    assert rpc_requests.count('report_summary') == 1
    expect(p.locator('.mk-metric dd').first).to_have_text('1,234.50 ILS')
    loaded_styles = lambda: p.locator('link[data-route-style]').evaluate_all('links => links.map(link => [link.hasAttribute("href"), !!link.sheet])')
    assert loaded_styles() == [[False, False]] * 3
    # Navigate to an existing section and use browser Back; no dashboard element survives route exit.
    p.locator('.mk-rail-nav button').click(); p.locator('dialog a[href="#/items"]').click()
    expect(p.locator('#main')).to_be_visible()
    expect(p.locator('.mk-home')).to_have_count(0)
    assert loaded_styles() == [[True, True]] * 3
    p.go_back()
    expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','ok')
    assert rpc_requests.count('report_summary') == 2
    p.evaluate('navigator.serviceWorker.ready')
    p.wait_for_function('navigator.serviceWorker.controller !== null')
    ctx.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','offline')
    expect(p.locator('.mk-queue-body')).to_have_attribute('data-state','ok')
    assert loaded_styles() == [[False, False]] * 3
    # A reload clears the page's loaded styles. Navigation must recover them from the service-worker cache.
    p.evaluate("location.hash='#/items'")
    expect(p.locator('#main')).to_be_visible()
    assert loaded_styles() == [[True, True]] * 3
    p.go_back()
    expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','offline')
    assert rpc_requests.count('report_summary') == 2 and not unexpected, (rpc_requests, unexpected)
    ctx.close()
    assert not errors, errors
    print('Browser QA passed: four target images; 320/360/768/960 checks; zero/missing/denied/retry/reconnect/outbox/error/reduced motion; actual route and offline app-shell reload.')


def baseline(browser, origin, out, runs):
    stats = {'test': 'isolated warm home renders; loopback, mocked 20ms server response; no live reads',
             'outbox_records': 2105, 'active_records': 104, 'runs_per_viewport': runs, 'viewports': {}}
    for w, h, key in [(390, 920, 'mobile'), (1440, 1040, 'desktop')]:
        ctx = browser.new_context(viewport={'width':w,'height':h}, has_touch=key=='mobile',is_mobile=key=='mobile',service_workers='block',timezone_id='Asia/Hebron')
        ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
        p = ctx.new_page()
        p.goto(origin + '/tests/mikyal-home-fixture.html?story=bench')
        expect(p.locator('.mk-summary-body')).to_have_attribute('data-state','ok')
        p.evaluate('document.fonts.ready')
        data = p.evaluate('''async runs => { const rows=[]; for (let i=0;i<runs;i++) {
          const before=fixture.readCalls.length; const mark=performance.now(); fixture.remount();
          const mounted=performance.now()-mark;
          const values = await new Promise(resolve=>{let report, queue;const watch = new MutationObserver(read);function read(){
            if(report===undefined && document.querySelector('.mk-summary-body')?.dataset.state==='ok') report=performance.now()-mark;
            if(queue===undefined && document.querySelector('.mk-queue-body')?.dataset.state==='ok') queue=performance.now()-mark;
            if(report!==undefined && queue!==undefined){watch.disconnect();resolve({report, queue});}
          } watch.observe(document.querySelector('#app'),{subtree:true,attributes:true,childList:true});read();});
          rows.push({mounted, ...values, readCalls:fixture.readCalls.length-before});
        } return rows; }''', runs)
        assert all(row['readCalls'] == 1 for row in data)
        stats['viewports'][key] = {k+'_ms':{f'p{q}':percentile([r[k] for r in data], q/100) for q in [50,95,99]} for k in ['mounted','queue','report']}
        ctx.close()
    sizes = ['js/mikyal-home.js','js/mikyal-home-data.js','css/mikyal-home.css','css/mikyal-motion.css','fonts/mikyal/inter-latin.woff2','fonts/mikyal/noto-sans-arabic.woff2']
    import gzip
    stats['asset_bytes'] = {p:{'raw':(ROOT/p).stat().st_size,'gzip_or_woff2':(ROOT/p).stat().st_size if p.endswith('woff2') else len(gzip.compress((ROOT/p).read_bytes()))} for p in sizes}
    out.write_text(json.dumps(stats, ensure_ascii=False, indent=2) + '\n')
    print(out.read_text())

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--output', type=Path, default=Path(os.environ.get('MIKYAL_QA', '/tmp/mikyal-home-qa')))
    ap.add_argument('--runs', type=int, default=50)
    args = ap.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=ROOT)) as http:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        origin = 'http://127.0.0.1:' + str(http.server_port)
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
            suite(browser, origin, args.output)
            baseline(browser, origin, args.output / 'mikyal-home-baseline.json', args.runs)
        http.shutdown()
