import { h } from './util.js';
import { iconEl as icon } from './icons.js';
import { counts, state } from './sync.js';
import { getSession } from './api.js';

const LANGUAGE_KEY = 'mikyal.home.language';
let memoryLanguage='ar';
export function currentLanguage(){try{return localStorage.getItem(LANGUAGE_KEY)==='en'?'en':memoryLanguage;}catch{return memoryLanguage;}}
export function useLanguage(lang){memoryLanguage=lang;try{localStorage.setItem(LANGUAGE_KEY,lang);}catch{} window.dispatchEvent(new CustomEvent('mikyal:language',{detail:lang}));}
export const mkText=(ar,en,lang=currentLanguage())=>lang==='en'?en:ar;
const routes={
 sales:['المبيعات','Sales','shopping-cart'], purchases:['المشتريات','Purchases','arrow-down-left'], items:['الأصناف والجهات','Products and contacts','package'],
 pricing:['الحاسبة وكاشف الأسعار','Calculator and price checker','chart-bar'],
 finance:['المال والحسابات','Money and accounts','wallet'], reports:['التقارير','Reports','chart-bar'], invoices:['كاشف كل الفواتير','Invoice finder','search'],
 sync:['سجل هذا الجهاز','Device activity','refresh-cw'], settings:['الإعدادات','Settings','settings'], 'reports/accounts':['حسابات إلنا وعلينا','Customer and supplier balances','users'],
};
export function moreEntry(path,ar=null,en=null,glyph=null){const defaults=routes[path]||[];return {path,ar:ar??defaults[0],en:en??defaults[1],glyph:glyph??defaults[2]};}
export function sectionEntries(perms=[]){
  const has=p=>perms.includes(p);
  if(has('cashier.workspace'))return [moreEntry('sales'),moreEntry('invoices'),moreEntry('pricing'),moreEntry('sync'),moreEntry('settings')];
  return [moreEntry('invoices'),moreEntry('sync'),
    ...(has('sales.create')?[moreEntry('sales')]:[]),...(has('purchases.create')?[moreEntry('purchases')]:[]),moreEntry('items'),moreEntry('pricing'),
    ...(has('reports.view')||has('reports.view_cost')||has('finance.manage')?[moreEntry('reports')]:[]),
    ...(has('reports.view')?[moreEntry('reports/accounts')]:[]),...(has('finance.manage')?[moreEntry('finance')]:[]),moreEntry('settings')];
}
export function sharedMore({items=()=>[],canChangeLanguage,onLanguage,footer,onOpen,initialLanguage=currentLanguage(),title='sections'}={}){
  let lang=initialLanguage, opening=0, invoker=null, badge=null;
  const text=(ar,en)=>mkText(ar,en,lang);
  const heading=h('h2',{class:'mk-more-title'});
  const links=h('div',{class:'mk-dock-menu-links mk-more-grid'});
  const close=h('button',{type:'button',class:'mk-entry-theme mk-more-close',onclick:()=>sheet.close()},icon('x'));
  const language=h('button',{type:'button',class:'mk-more-language',onclick:()=>{
    const next=lang==='en'?'ar':'en';
    if(canChangeLanguage?.(next)===false)return;
    useLanguage(next);lang=next;onLanguage?.(next,sheet);
    if(sheet.isConnected){paint();if(sheet.open)language.focus({preventScroll:true});}
  }});
  const sheet=h('dialog',{class:'mk-dock-menu mk-shared-more'},h('div',{class:'mk-dock-menu-head'},heading,h('div',{class:'mk-more-header-controls'},language,close)),links,footer);
  const updateBadge=async()=>{
    const token=++opening;const spot=badge;
    if(!sheet.isConnected){window.removeEventListener('syncstate',updateBadge);return;}
    if(!spot||!sheet.open)return;
    const scope=()=>[state.business,state.device,getSession()?.user?.id].join('|');const original=scope();
    if(!state.business||!state.device||!getSession()?.user?.id)return;
    try{
      const q=await counts();
      if(token!==opening||!sheet.open||!sheet.isConnected||scope()!==original||spot!==badge)return;
      const pending=q.pending+q.sending,failed=q.failed;
      const badgeText=(n,kind,label)=>n>0?h('span',{class:'mk-more-badge '+kind,title:label,'aria-label':label},icon(kind==='failed'?'triangle-alert':'clock'),new Intl.NumberFormat(lang).format(n)):null;
      spot.replaceChildren(...[
        badgeText(failed,'failed',text(`${failed} تحتاج مراجعة`,`${failed} need review`)),
        badgeText(pending,'pending',text(`${pending} بانتظار المزامنة`,`${pending} waiting to sync`))
      ].filter(Boolean));
    }catch { /* No indicator when local counts cannot be verified. */ }
  };
  function paint(){
    sheet.lang=lang;sheet.dir=lang==='en'?'ltr':'rtl';heading.textContent=title==='more'?text('المزيد','More'):text('أقسام مكيال','Mikyal sections');sheet.setAttribute('aria-label',heading.textContent);
    close.setAttribute('aria-label',text('إغلاق','Close'));
    language.lang=lang==='en'?'ar':'en';language.textContent=text('English','العربية');language.setAttribute('aria-label',text('عرض القائمة بالإنجليزية','Show menu in Arabic'));
    const focusPath=links.contains(document.activeElement)?document.activeElement?.dataset?.nav:null;
    const path=location.hash.slice(2).split('?')[0];badge=null;
    links.replaceChildren(...items().map(({path:to,glyph,ar,en})=>{
      const status=to==='sync'?h('span',{class:'mk-more-counts'}):null;if(status)badge=status;
      return h('a',{href:'#/'+to,dataset:{nav:to},'aria-current':path===to?'page':null},icon(glyph),h('span',{class:'mk-more-link-label'},text(ar,en)),status);
    }));
    if(focusPath)([...links.children].find(a=>a.dataset.nav===focusPath)||close).focus({preventScroll:true});
    if(sheet.open)void updateBadge();
  }
  const reconcile=()=>{if(!sheet.open)return;lang=currentLanguage();paint();};
  sheet.openMore=(trigger)=>{if(sheet.open)return;invoker=trigger||document.activeElement;lang=currentLanguage();paint();sheet.showModal();paint();onOpen?.();window.addEventListener('syncstate',updateBadge);};
  sheet.refreshMore=paint;
  sheet.addEventListener('close',()=>{opening++;window.removeEventListener('syncstate',updateBadge);if(invoker?.isConnected)invoker.focus({preventScroll:true});invoker=null;});
  sheet.addEventListener('click',e=>{
    if(e.target.closest('.mk-more-grid a[href]'))sheet.close();
    if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();}
  });
  const openWatch=new MutationObserver(()=>{
    if(sheet.open){lang=currentLanguage();paint();window.addEventListener('syncstate',updateBadge);}
    else window.removeEventListener('syncstate',updateBadge);
  });openWatch.observe(sheet,{attributes:true,attributeFilter:['open']});
  sheet.addEventListener('mikyal:locale-refresh',reconcile);
  paint();return sheet;
}
