import {h,fmt} from './util.js';
import {mikyalMark} from './mikyal-pilot-ui.js';

export const statementIdentity=T=>({brand:T('مكيال','Mikyal'),description:T('لإدارة الفواتير والمخزون والحسابات','Manage invoices, inventory and accounts'),issuedBy:T('صادر عن:','Issued by:')});

const fixed=(value)=>h('bdi',{dir:'ltr'},value);
const native=(value)=>h('bdi',{dir:'auto'},value);
export function classicStatementExportPaper({lang,T,company,issuer,account,range,opening,closing,note,columns,rows}){
  const {brand,description,issuedBy}=statementIdentity(T);
  const key=(label,value)=>h('div',{},h('dt',{},label),h('dd',{},value));
  const cash=(value)=>fixed(fmt(value,6)+' '+company.currency);
  const ledger=h('table',{class:'mse-ledger','aria-labelledby':'mse-ledger-title'},h('colgroup',{},[18,43,12,12,15].map(width=>h('col',{style:`width:${width}%`}))),
    h('thead',{},h('tr',{},columns.map(key=>h('th',{scope:'col'},key)))),
    h('tbody',{},rows.length?rows.map(row=>h('tr',{},row.map((item,i)=>h('td',{},i===1?native(item):fixed(i===0?item:fmt(item,6)))))):
      h('tr',{},h('td',{colspan:columns.length},T('ما في حركات مسجّلة لهالفترة.','No movements were posted for this period.')))));
  const mast=h('header',{class:'mse-header'},h('div',{class:'mse-brand'},h('span',{class:'mse-mark','aria-hidden':'true'},mikyalMark()),h('div',{},h('strong',{},brand),h('span',{},description))),
    h('div',{class:'mse-issuer'},h('span',{},issuedBy),h('strong',{},native(issuer))));
  const summary=h('section',{class:'mse-summary','aria-labelledby':'mse-title'},h('h1',{id:'mse-title'},T('كشف الحساب','Account statement')),
    h('dl',{class:'mse-meta'},key(T('الطرف','Account'),native(account)),key(T('الفترة','Period'),h('span',{class:'mse-period'},fixed(range.from),h('span',{},T('إلى','to')),fixed(range.to))),key(T('العملة','Currency'),fixed(company.currency))),
    h('dl',{class:'mse-balances'},key(T('الرصيد الافتتاحي','Opening balance'),cash(opening)),key(T('الرصيد الختامي','Closing balance'),cash(closing))));
  const lines=h('section',{class:'mse-transactions','aria-labelledby':'mse-ledger-title'},h('h2',{id:'mse-ledger-title'},T('حركات الحساب','Account transactions')),ledger);
  const footer=note?h('footer',{class:'mse-footer'},h('p',{dir:'auto'},note)):null;
  return h('article',{id:'mk-ledger-print',class:'mk-statement-export',lang,dir:lang==='en'?'ltr':'rtl'},
    h('table',{class:'mse-page',role:'presentation'},h('thead',{},h('tr',{},h('td',{},mast))),h('tbody',{},h('tr',{},h('td',{},summary,lines,footer)))));
}
