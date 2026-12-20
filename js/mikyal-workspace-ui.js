import { h } from './util.js';
import { iconEl as icon } from './icons.js';

// Shared, derived views for workflows not present in the accepted Apple design books.
export const workspaceHeading=(area,title,copy,glyph)=>h('header',{class:'mk-work-heading'},h('div',{},h('span',{class:'mk-work-kicker'},area),h('h1',{},title),h('p',{},copy)),h('span',{class:'mk-work-symbol','aria-hidden':'true'},icon(glyph)));
export const sectionHead=(title,copy,glyph)=>h('header',{class:'mk-work-section-head'},h('span',{class:'mk-work-symbol','aria-hidden':'true'},icon(glyph)),h('div',{},h('h2',{},title),copy?h('p',{},copy):null));
export const metricRows=(rows,unavailable='غير متاح')=>h('dl',{class:'mk-work-metrics'},rows.map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{},value==null?unavailable:String(value))))));
export const checkNotice=(id,text)=>h('p',{class:'mk-work-notice',id},icon('circle-check'),h('span',{},text));

export const workspace=(area,title,copy,glyph,...content)=>h('div',{class:'mk-workspace mk-ops-workspace'},workspaceHeading(area,title,copy,glyph),...content);
export const workPanel=(title,copy,glyph,...content)=>h('section',{class:'mk-work-panel mk-ops-panel'},sectionHead(title,copy,glyph),...content);
export const controls=(...children)=>h('div',{class:'mk-work-fields'},...children);
export const workActions=(...children)=>h('div',{class:'mk-work-actions mk-ops-actions'},...children);
export function workSheet(title,copy,glyph,body,actions,{locale}={}){
  const english=locale==='en';
  const close=h('button',{type:'button',class:'btn sec mk-ops-sheet-close','aria-label':english?'Close':'إغلاق',onclick:()=>sheet.close()},icon('x'));
  const heading=sectionHead(title,copy,glyph);heading.querySelector('h2').id='mk-ops-sheet-title';
  const sheet=h('dialog',{class:'mk-workspace mk-ops-sheet',dir:english?'ltr':'rtl',lang:locale,'aria-labelledby':'mk-ops-sheet-title'},heading,close,body,actions);
  sheet.addEventListener('close',()=>sheet.remove(),{once:true});document.body.append(sheet);sheet.showModal();return sheet;
}
export function workConfirm(title,copy,notice,okLabel,glyph='triangle-alert',{locale}={}){
  return new Promise(resolve=>{
    const safe=h('button',{type:'button',class:'btn sec',onclick:()=>sheet.close()},locale==='en'?'Cancel':'إلغاء');
    const ok=h('button',{type:'button',class:'btn',id:'confirm-yes',onclick:()=>sheet.close('yes')},okLabel);
    const sheet=workSheet(title,copy,glyph,notice,workActions(ok,safe),{locale});
    sheet.addEventListener('close',()=>resolve(sheet.returnValue==='yes'),{once:true});safe.focus();
  });
}
export const warning=(text)=>h('p',{class:'mk-ops-warning'},icon('triangle-alert'),h('span',{},text));

let catalogSheetId=0;
export function catalogSheet(title,context,content,primary,{editor=false,kind='details',onClose,closeText='إغلاق'}={}){
  const id=editor?'mk-catalog-editor-title':'mk-catalog-sheet-title-'+(++catalogSheetId);
  const close=h('button',{type:'button',class:'btn sec mk-catalog-close',onclick:()=>sheet.close()},closeText);
  const head=h('header',{class:'mk-catalog-editor-head'},h('div',{},h('h2',{id},title),context?h('p',{},context):null),close);
  const sheet=h('dialog',{class:'mk-workspace mk-catalog-native'+(editor?' mk-catalog-editor':''),dir:'rtl','aria-labelledby':id,dataset:{catalogKind:kind}},head,content,primary?h('footer',{class:'mk-catalog-editor-foot'},primary):null);
  sheet.addEventListener('close',()=>{sheet.remove();onClose?.(sheet.returnValue);},{once:true});
  document.body.append(sheet);sheet.showModal();return sheet;
}
