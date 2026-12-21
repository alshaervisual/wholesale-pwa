import functools,importlib.util,sys,threading,json
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1];sp=importlib.util.spec_from_file_location('purchase',root/'tests/mikyal-purchase-browser.py');m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(m.old.Handler,directory=str(root)));threading.Thread(target=srv.serve_forever,daemon=True).start();out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
paths=['dashboard','sales','sales/list','purchases','purchases/list','invoices/sale','invoices/classic/sale','invoices/purchase','invoices/classic/purchase','items','pricing','inventory','inventory/classic','inventory/count','inventory/damage','finance','finance/pay','finance/supplier-pay','finance/customer-receipt','sync','sync/local','sync/classic','settings','reports','reports/accounts','reports/accounts/suppliers','reports/pnl','reports/stock-report','reports/counts','reports/supplier-purchases','reports/supplier-payments']+['reports/classic/'+r for r in ('summary','compare','stock','profit','debts','statement','cash','expenses','counts','people','item','integrity')]
def hook(r,k,d,u,perms,ops,tstate):
 from urllib.parse import parse_qs
 if k=='sync_apply':raise AssertionError('A routing test should never write')
 if k in ('my_businesses','sync_pull','report_debts','report_counts_damage','report_stock','report_item_movement','product_supplier_summary','report_cash_movement'):return False
 if k=='get_store_settings':payload=dict(business_id=m.BIZ,store_name='Mikyal fixture')
 else:payload=[]
 r.fulfill(json=payload);return True

trace='''target=>new Promise(resolve=>{const app=document.querySelector('#app'),start=performance.now();const signature=()=>{const main=app.querySelector('#main');return [app.firstElementChild?.className||'legacy',document.documentElement.clientWidth,Math.round(scrollY),!!app.firstElementChild,!!main&&!main.firstElementChild]};const before=signature();location.hash='#/'+target;const frames=[];let busy=false,settled=0;function f(){const state=app.getAttribute('aria-busy')==='true';busy ||= state;frames.push({state,pixels:signature()});settled=state?0:settled+1;if(settled>=7&&(busy||performance.now()-start>180)||performance.now()-start>2400)resolve({before,frames,path:location.hash,heading:app.querySelector('h1,h2')?.textContent});else requestAnimationFrame(f);}requestAnimationFrame(f);})'''
try:
 with sync_playwright() as w:
  b=w.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);ledger=[]
  for width,routes in [(390,paths),(1280,paths[:7]+paths[11:15]+paths[22:29])]:
   c,p,calls,errors,writes,*_=m.setup(b,f'http://127.0.0.1:{srv.server_port}',width=width,role='manager',height=844,supplier_pay=True,accounts=True,inventory=True,hook=hook,extra_perms=['finance.manage','reports.view_cost','sales.create','users.manage','documents.reverse']);expect(p.locator('#mk-launch')).to_be_hidden()
   for route in routes:
    result=p.evaluate(trace,route);bad=[k for k in result['frames'] if not k['pixels'][3] or k['pixels'][4] or k['pixels'][1]!=result['before'][1]]
    assert not bad,(width,route,result)
    assert result['path']=='#/'+route,(width,route,result['path']);assert result.get('heading'),(width,route)
    ledger.append((width,route,result['heading'],len(result['frames'])))
   assert not writes and not errors,(writes,errors);c.close()
  b.close();(out/'route-matrix.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2));print('Stable app-wide transition samples:',len(ledger),'across',len(paths),'distinct targets at 390 px, with 1280 px cross-checks.')
finally:srv.shutdown()
