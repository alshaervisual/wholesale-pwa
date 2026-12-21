import {h,fmt} from './util.js';
import {mikyalMark} from './mikyal-pilot-ui.js';

export const statementIdentity=T=>({brand:T('مكيال','Mikyal'),description:T('لإدارة الفواتير والمخزون والحسابات','Manage invoices, inventory and accounts'),issuedBy:T('صادر عن:','Issued by:')});

// Brand layers woven into an offset lattice. Solid pale inks keep the pattern predictable in print.
export const statementPattern={width:150,height:130,strokes:[
  ['#edf4ef',1.15,'M37.5 13 63 27 37.5 41 12 27Z M12 33l25.5 14L63 33 M12 39l25.5 14L63 39 M112.5 78 138 92l-25.5 14L87 92Z M87 98l25.5 14L138 98 M87 104l25.5 14L138 104'],
  ['#f2f6f3',.9,'M112.5 18 128 27l-15.5 9L97 27Z M37.5 83 53 92l-15.5 9L22 92Z M75 53l9 5-9 5-9-5Z M0 118l9 5-9 5-9-5Z M150 118l9 5-9 5-9-5Z']
]};
const svgEl=(tag,attrs)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
function patternLayer(){
  const pat=svgEl('pattern',{id:'mse-print-weave',width:statementPattern.width,height:statementPattern.height,patternUnits:'userSpaceOnUse',patternTransform:'scale(.8)'});
  for(const [stroke,width,d] of statementPattern.strokes)pat.append(svgEl('path',{d,fill:'none',stroke,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round'}));
  const defs=svgEl('defs',{});defs.append(pat);const layer=svgEl('svg',{class:'mse-print-weave','aria-hidden':'true',focusable:'false'});layer.append(defs,svgEl('rect',{width:'100%',height:'100%',fill:'url(#mse-print-weave)'}));return layer;
}
export const issuerDetails=(issuer,T)=>[[T('هاتف:','Phone:'),issuer.phone,'ltr'],[T('العنوان:','Address:'),issuer.address,'auto']].filter(([,value])=>value);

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
    h('div',{class:'mse-issuer'},h('span',{},issuedBy),h('strong',{},native(issuer.name)),issuerDetails(issuer,T).map(([label,value,dir])=>h('div',{class:'mse-issuer-detail'},label,' ',h('bdi',{dir},value)))));
  const summary=h('section',{class:'mse-summary','aria-labelledby':'mse-title'},h('h1',{id:'mse-title'},T('كشف الحساب','Account statement')),
    h('dl',{class:'mse-meta'},key(T('الطرف','Account'),native(account)),key(T('الفترة','Period'),h('span',{class:'mse-period'},fixed(range.from),h('span',{},T('إلى','to')),fixed(range.to))),key(T('العملة','Currency'),fixed(company.currency))),
    h('dl',{class:'mse-balances'},key(T('الرصيد الافتتاحي','Opening balance'),cash(opening)),key(T('الرصيد الختامي','Closing balance'),cash(closing))));
  const lines=h('section',{class:'mse-transactions','aria-labelledby':'mse-ledger-title'},h('h2',{id:'mse-ledger-title'},T('حركات الحساب','Account transactions')),ledger);
  const footer=note?h('footer',{class:'mse-footer'},h('p',{dir:'auto'},note)):null;
  return h('article',{id:'mk-ledger-print',class:'mk-statement-export',lang,dir:lang==='en'?'ltr':'rtl'},
    patternLayer(),h('table',{class:'mse-page',role:'presentation'},h('thead',{},h('tr',{},h('td',{},mast))),h('tbody',{},h('tr',{},h('td',{},summary,lines,footer)))));
}
