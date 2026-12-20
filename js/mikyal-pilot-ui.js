import { h } from './util.js';
import { iconEl as icon } from './icons.js';
// Exactly the approved stacked-layer geometry, including its layer order.
export function mikyalMark(){return icon('layers');}
export const isEn=()=>{try{return localStorage.getItem('mikyal.home.language')==='en'}catch{return false}};
export const salesRoute=(target='list')=>target==='new'?'#/sales':'#/sales/'+target;
export function pilotNav(current,language,openMore){const en=language==='en';return h('nav',{class:'mk-pill-nav mk-mobile-dock','aria-label':en?'Main navigation':'التنقل الرئيسي'},
 h('a',{href:'#/dashboard','aria-current':current==='home'?'page':null},icon('home'),en?'Home':'الرئيسية'),
 h('a',{href:salesRoute(),'aria-current':current==='sales'?'page':null},icon('receipt'),en?'Invoices':'الفواتير'),
 h('a',{href:'#/inventory','aria-current':current==='inventory'?'page':null},icon('package'),en?'Inventory':'المخزون'),
 h('button',{type:'button','aria-haspopup':'dialog',onclick:openMore},icon('ellipsis'),en?'More':'المزيد'));}
export function pilotMore(language,ctx){const en=language==='en';const list=[['invoices',en?'Full invoice finder':'كاشف كل الفواتير'],['sync',en?'Sync status':'سجل هذا الجهاز'],['items',en?'Products & contacts':'الأصناف والجهات'],...(ctx.perms?.some(p=>p==='reports.view'||p==='reports.view_cost'||p==='finance.manage')?[['reports',en?'Reports':'التقارير']]:[]),...(ctx.perms?.includes('reports.view')?[['reports/accounts',en?'Party balances':'حسابات إلنا وعلينا']]:[]),...(ctx.perms?.includes('finance.manage')?[['finance',en?'Accounts':'الحسابات']]:[]),['settings',en?'Settings':'الإعدادات']];
 const dialog=h('dialog',{class:'mk-register-dialog','aria-label':en?'More sections':'أقسام مكيال'},h('div',{class:'mk-register-dialog-head'},h('h2',{},en?'More sections':'أقسام مكيال'),h('button',{class:'mk-reg-secondary',type:'button',onclick:()=>dialog.close()},en?'Close':'إغلاق')),h('div',{class:'mk-register-section-links'},list.map(([path,label])=>h('a',{href:'#/'+path},label))));return dialog;}
