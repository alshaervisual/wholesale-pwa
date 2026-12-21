import {h, loadingSkeleton, WIREFRAME_DELAY} from './util.js';
const launch = () => document.getElementById('mk-launch');
const routeStatus = () => document.getElementById('mk-route-status');
const app = () => document.getElementById('app');
// Keep focus out of a workspace already mounted behind the active launch intro.
if(app()&&!launch()?.hidden)app().inert=true;
const words = {
  ar: { start: 'جارٍ التحميل…', slow: 'لسّه بنجهّز مساحة العمل…', dashboard: 'جارٍ فتح الرئيسية…', register: 'جارٍ فتح الفواتير…', sales: 'جارٍ تحميل فاتورة البيع…', purchases: 'جارٍ فتح المشتريات…', items: 'جارٍ فتح الأصناف…', inventory: 'جارٍ فتح المخزون…', reports: 'جارٍ فتح التقارير…', finance: 'جارٍ فتح الحسابات…', invoices: 'جارٍ فتح كاشف الفواتير…', sync: 'جارٍ فتح السجل…', settings: 'جارٍ فتح الإعدادات…' },
  en: { start: 'Loading…', slow: 'Still getting your workspace ready…', dashboard: 'Opening Home…', register: 'Opening invoices…', sales: 'Loading new sale…', purchases: 'Opening purchases…', items: 'Opening products…', inventory: 'Opening inventory…', reports: 'Opening reports…', finance: 'Opening accounts…', invoices: 'Opening invoice search…', sync: 'Opening activity…', settings: 'Opening settings…' }
};
function locale(){try{return localStorage.getItem('mikyal.home.language')==='en'?'en':'ar';}catch{return 'ar';}}
function word(key){const t=words[locale()];return t[key]||t.start;}
let slowTimer,routeDelay,routePreview,heldContent,heldWasInert,finishRequested=false;
export function beginLaunch(){
  const node=launch();if(!node||node.hidden)return;
  clearTimeout(slowTimer);
  slowTimer=setTimeout(()=>{if(!node.hidden&&!node.hasAttribute('data-startup-error'))node.querySelector('.mk-launch-status').textContent=word('slow');},3500);
}
export function finishLaunch(){
  const node=launch();if(!node||node.hidden)return;
  if(finishRequested)return;finishRequested=true;
  void Promise.resolve(window.mikyalIntroReady).then(()=>{
    node.hidden=true;node.removeAttribute('aria-busy');if(app())app().inert=false;clearTimeout(slowTimer);
  });
}
function releaseRouteFrame(){
  routePreview?.remove();routePreview=null;
  if(heldContent)heldContent.inert=heldWasInert;heldContent=null;
}
export function beginRouteLoading(name,kind='list'){
  const node=routeStatus();if(!node)return;
  const lang=locale();node.lang=lang;node.dir=lang==='en'?'ltr':'rtl';
  releaseRouteFrame();
  const host=app();heldContent=['.ms-shell','.mk-reg-main','.mp-body','.mk-content','#main'].map(selector=>host?.querySelector(selector)).find(Boolean);
  if(heldContent){heldWasInert=heldContent.inert;heldContent.inert=true;}
  routePreview=h('div',{class:'mk-route-placeholder','aria-hidden':'true',dir:node.dir},loadingSkeleton(kind));
  document.body.append(routePreview);
  clearTimeout(routeDelay);delete node.dataset.shown;node.hidden=false;
  routeDelay=setTimeout(()=>{if(!node.hidden)node.dataset.shown='';},WIREFRAME_DELAY);
  node.querySelector('span:last-child').textContent=word(name);
  app()?.setAttribute('aria-busy','true');
}
export function finishRouteLoading(){
  clearTimeout(routeDelay);releaseRouteFrame();
  const node=routeStatus();if(node){node.hidden=true;delete node.dataset.shown;node.querySelector('span:last-child').textContent='';}
  app()?.removeAttribute('aria-busy');
}
