import { h } from './util.js';
import { iconEl as icon } from './icons.js';
import {currentLanguage,sectionEntries,sharedMore} from './mikyal-more.js';
import {state} from './sync.js';
// Exactly the approved stacked-layer geometry, including its layer order.
export function mikyalMark(){const mark=icon('layers');mark.setAttribute('data-brand-mark','');return mark;}
export const isEn=()=>currentLanguage()==='en';
export const salesRoute=(target='list')=>target==='new'?'#/sales':'#/sales/'+target;
export function pilotNav(current,language,openMore){
 const cashier=state.pullAccess?.permissions.includes('cashier.workspace')===true;
 const rows=[['home','الرئيسية','Home','home','#/dashboard'],['sales','الفواتير','Invoices','receipt',salesRoute()],cashier?['pricing','الأدوات','Tools','chart-bar','#/pricing']:['inventory','المخزون','Inventory','package','#/inventory']];
 const more=h('button',{type:'button','aria-haspopup':'dialog',onclick:openMore},icon('ellipsis'),h('span'));
 const anchors=rows.map(([key,ar,en,glyph,href])=>h('a',{href,'aria-current':current===key?'page':null},icon(glyph),h('span')));
 const nav=h('nav',{class:'mk-pill-nav mk-mobile-dock'},anchors,more);
 nav.refreshLabels=(lang)=>{const en=lang==='en';nav.lang=lang;nav.dir=en?'ltr':'rtl';nav.setAttribute('aria-label',en?'Main navigation':'التنقل الرئيسي');anchors.forEach((a,i)=>{a.lastElementChild.textContent=rows[i][en?2:1];});more.lastElementChild.textContent=en?'More':'المزيد';};
 nav.refreshLabels(currentLanguage());return nav;
}
export function pilotMore(language,ctx,options={}){
 return sharedMore({initialLanguage:currentLanguage(),items:()=>sectionEntries(ctx.perms),canChangeLanguage:options.canChangeLanguage,onLanguage:(lang,sheet)=>{
    sheet.parentElement?.querySelector('.mk-pill-nav')?.refreshLabels?.(lang);options.onLanguage?.(lang,sheet);
  }});
}
