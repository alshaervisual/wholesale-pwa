const launch = () => document.getElementById('mk-launch');
const routeStatus = () => document.getElementById('mk-route-status');
const root = document.documentElement;
const app = () => document.getElementById('app');
// Keep focus out of a workspace already mounted behind the active launch intro.
if(app()&&!launch()?.hidden)app().inert=true;
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
let playerPromise, animation, version = 0;
const words = {
  ar: { start: 'جارٍ التحميل…', slow: 'لسّه بنجهّز مساحة العمل…', dashboard: 'جارٍ فتح الرئيسية…', register: 'جارٍ فتح الفواتير…', sales: 'جارٍ تحميل فاتورة البيع…', purchases: 'جارٍ فتح المشتريات…', items: 'جارٍ فتح الأصناف…', inventory: 'جارٍ فتح المخزون…', reports: 'جارٍ فتح التقارير…', finance: 'جارٍ فتح الحسابات…', invoices: 'جارٍ فتح كاشف الفواتير…', sync: 'جارٍ فتح السجل…', settings: 'جارٍ فتح الإعدادات…' },
  en: { start: 'Loading…', slow: 'Still getting your workspace ready…', dashboard: 'Opening Home…', register: 'Opening invoices…', sales: 'Loading new sale…', purchases: 'Opening purchases…', items: 'Opening products…', inventory: 'Opening inventory…', reports: 'Opening reports…', finance: 'Opening accounts…', invoices: 'Opening invoice search…', sync: 'Opening activity…', settings: 'Opening settings…' }
};
function locale(){try{return localStorage.getItem('mikyal.home.language')==='en'?'en':'ar';}catch{return 'ar';}}
function word(key){const t=words[locale()];return t[key]||t.start;}
function player(){
  if(globalThis.lottie)return Promise.resolve(globalThis.lottie);
  return playerPromise ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('./vendor/lottie-light-5.13.0.min.js',import.meta.url).href;script.async=true;
    script.onload=()=>globalThis.lottie?resolve(globalThis.lottie):reject(Error('LOTTIE_PLAYER_UNAVAILABLE'));
    script.onerror=()=>{script.remove();reject(Error('LOTTIE_PLAYER_UNAVAILABLE'));};document.head.append(script);
  }).catch(error=>{playerPromise=undefined;throw error;});
}
function staticMark(){
  version++; animation?.destroy(); animation=null;
  const node=launch();if(node)delete node.dataset.animated;
}
function animate(){
  const node=launch();if(!node||node.hidden||lessMotion.matches||!navigator.onLine||animation)return;
  const started=++version;
  const theme=root.dataset.theme==='dark'?'dark':'light';
  void Promise.all([player(),fetch(new URL(`../icons/motion/mikyal-loading-${theme}.json`,import.meta.url)).then(r=>{
    if(!r.ok)throw Error('LOTTIE_ASSET_UNAVAILABLE');return r.json();
  })]).then(([lottie,animationData])=>{
    if(started!==version||node.hidden||lessMotion.matches||!navigator.onLine)return;
    const mark=node.querySelector('.mk-launch-lottie');
    animation=lottie.loadAnimation({container:mark,renderer:'svg',animationData,autoplay:false,loop:false,rendererSettings:{progressiveLoad:false}});
    const shown=()=>{if(started===version&&!node.hidden){node.dataset.animated='true';animation?.play();}};
    animation.addEventListener('DOMLoaded',shown);animation.addEventListener('data_failed',staticMark);
    animation.addEventListener('complete',()=>{if(started===version)queueMicrotask(()=>{if(started===version)staticMark();});});
  }).catch(()=>{});
}
let animateTimer, slowTimer, finishRequested=false;
export function beginLaunch(){
  const node=launch();if(!node||node.hidden)return;
  clearTimeout(animateTimer);clearTimeout(slowTimer);
  // Never delay the app or request the optional player for an ordinary quick start.
  animateTimer=setTimeout(animate,180);
  slowTimer=setTimeout(()=>{if(!node.hidden)node.querySelector('.mk-launch-status').textContent=word('slow');},3500);
}
export function finishLaunch(){
  const node=launch();if(!node||node.hidden)return;
  if(finishRequested)return;finishRequested=true;
  void Promise.resolve(window.mikyalIntroReady).then(()=>{
    node.hidden=true;node.removeAttribute('aria-busy');if(app())app().inert=false;clearTimeout(animateTimer);clearTimeout(slowTimer);staticMark();
  });
}
export function beginRouteLoading(name){
  const node=routeStatus();if(!node)return;
  const lang=locale();node.lang=lang;node.dir=lang==='en'?'ltr':'rtl';
  node.hidden=false;node.querySelector('span:last-child').textContent=word(name);
  app()?.setAttribute('aria-busy','true');
}
export function finishRouteLoading(){
  const node=routeStatus();if(node){node.hidden=true;node.querySelector('span:last-child').textContent='';}
  app()?.removeAttribute('aria-busy');
}
lessMotion.addEventListener('change',()=>{if(lessMotion.matches)staticMark();else animate();});
addEventListener('offline',staticMark);addEventListener('online',animate);
