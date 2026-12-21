import {h} from './util.js';
import {iconEl as icon} from './icons.js';
import {classicChoicePicker} from './mikyal-classic-dated-paper.js';
import {currentLanguage} from './mikyal-more.js';
import {mikyalMark,pilotMore,pilotNav} from './mikyal-pilot-ui.js';

const frameField=(title,input,glyph)=>h('div',{class:'mcf-field'},h('label',{for:input.id},title),h('div',{},input,glyph?icon(glyph):null));
export function finderAction(label,{id,glyph,click,href,open,dataset,kind}={}){
  return h(href?'a':'button',{href,id,type:href?null:'button',class:'mcf-action'+(kind?' '+kind:''),onclick:click,dataset:open?{open}:dataset},glyph?icon(glyph):null,label);
}
export function classicFinderPaper({ctx,business,copy,applyTheme,kind,allowed,onKind,search,scan,from,to,paymentState,onPaymentState,modern,sum,list}){
  const {node:N,text:T,attr:A,bind,mount}=copy;
  const more=pilotMore(currentLanguage(),ctx,{onLanguage:(_lang,sheet)=>sheet.close()});
  const nav=pilotNav('sales',currentLanguage(),e=>more.openMore(e.currentTarget));
  const theme=A(finderAction('',{kind:'mcf-icon',click:()=>{applyTheme();paintTheme();}}),'aria-label','تبديل الوضع الداكن','Toggle dark mode');
  function paintTheme(){theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}
  const brand=h('header',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark','aria-hidden':'true'},mikyalMark()),h('div',{},h('strong',{},N('مكيال','Mikyal')),business.name?h('small',{},h('bdi',{dir:'auto'},business.name)):null)),theme);
  const names={sale:['فواتير البيع','Sales invoices'],purchase:['فواتير الشراء','Purchase invoices']};
  const types=A(h('div',{class:'mcf-types',role:'group'}),'aria-label','نوع الفاتورة','Invoice type');
  function syncTypes(){for(const button of types.children){const type=button.dataset.tab;button.hidden=!allowed(type);button.setAttribute('aria-pressed',type===kind()?'true':'false');}}
  for(const [type,labels] of Object.entries(names).filter(([type])=>allowed(type)))types.append(finderAction(N(...labels),{dataset:{tab:type},click:()=>{if(type===kind()||!allowed(type))return;const reading=onKind(type);syncTypes();return reading;}}));
  const searchGroup=h('div',{class:'mcf-search'},frameField(N('بحث','Search'),search,'search'),scan);
  const {field:status,sheet}=classicChoicePicker({copy,base:'fnd-status',triggerId:'fnd-status',labelText:['الحالة','Payment state'],title:['اختَر حالة الدفع','Choose a payment state'],
    choices:[['all','كل الحالات','All payment states','layers'],['open','عليها متبقي','Balance remaining','wallet'],['partial','دفع جزئي','Partly unpaid','chart-bar'],['debt','آجلة (بلا دفع)','Full amount unpaid','receipt'],['paid','مدفوعة بالكامل','Paid in full','check']],
    selected:paymentState,onPick:onPaymentState,attrName:'data-status-choice',fieldClass:'mcf-status'});
  const filters=h('div',{class:'mcf-filters'},frameField(N('من','From'),from),frameField(N('إلى','To'),to),status);
  const main=h('div',{class:'mp-body mcf-main'},h('div',{class:'mcf-heading'},h('div',{},h('p',{},N('الفواتير','Invoices')),h('h1',{},N('كاشف الفواتير','Classic invoice finder')),h('p',{},N('ابحث برقم الفاتورة أو الباركود أو اسم الطرف.','Search by invoice number, barcode, customer or supplier.'))),modern),types,h('section',{class:'mcf-query'},searchGroup,filters),sum,list);
  const root=h('div',{class:'mk-purchase mk-classic-finder'},brand,main,h('div',{class:'mp-dock'},nav),more,sheet);root.refreshFinderTypes=syncTypes;
  bind(()=>{paintTheme();syncTypes();nav.refreshLabels(currentLanguage());nav.dir=T('rtl','ltr');});mount(root);return root;
}
export function classicFinderTotals({T,count,total,remaining}){
  return h('dl',{class:'mcf-metrics'},[[T('عدد الفواتير','Matching invoices'),count,'receipt'],[T('الإجمالي','Total'),total,'wallet'],[T('المتبقي','Balance remaining'),remaining,'chart-bar']].map(([label,value,mark])=>h('div',{},h('dt',{},h('span',{class:'mcf-mark','aria-hidden':'true'},icon(mark)),label),h('dd',{},h('bdi',{dir:'ltr'},value)))));
}
export function classicFinderRows({rows,T,money,state,labels,open}){
  if(!rows.length)return finderNotice(T('لا توجد فواتير مطابقة','No matching invoices.'),'empty');
  const cols=[T('التاريخ','Date'),T('الطرف','Customer or supplier'),T('الإجمالي','Total'),T('المتبقي','Balance remaining'),T('الحالة','Payment state')];
  return h('section',{class:'mcf-results'},h('h2',{id:'mcf-result-title'},T('الفواتير المطابقة','Matching invoices')),h('div',{class:'mcf-table'},h('table',{role:'table','aria-labelledby':'mcf-result-title'},
    h('thead',{role:'rowgroup'},h('tr',{role:'row'},[T('الرقم','Invoice no.'),...cols,T('فتح الفاتورة','Open invoice')].map(label=>h('th',{scope:'col',role:'columnheader'},label)))),
    h('tbody',{role:'rowgroup'},rows.map(r=>{
      const [ar,en,tone]=labels[state(r)],values=[h('bdi',{dir:'ltr'},r.date),h('bdi',{dir:'auto'},r.party||T('نقدي','Cash')),h('bdi',{dir:'ltr',class:'mcf-amount'},money(r.total)),h('bdi',{dir:'ltr',class:'mcf-amount'},money(r.outstanding)),h('span',{class:'mcf-badge','data-quiet-status':tone==='ok',dataset:{tone}},T(ar,en))];
      return h('tr',{role:'row'},h('th',{scope:'row',role:'rowheader'},h('span',{class:'mcf-number'},h('span',{class:'mcf-mark','aria-hidden':'true'},icon('receipt')),h('bdi',{dir:'ltr'},r.doc_no))),values.map((value,i)=>h('td',{role:'cell'},h('span',{class:'mcf-cell-label','aria-hidden':'true'},cols[i]),value)),h('td',{role:'cell',class:'mcf-open-cell'},finderAction(T('فتح','Open'),{click:()=>open(r),kind:'mcf-outline',open:r.id})));})))));
}
export function finderNotice(msg,phase,detail){
  return h('p',{class:'mcf-notice',role:phase==='denied'?'alert':'status',dataset:{phase}},h('span',{class:'mcf-mark','aria-hidden':'true'},icon(phase==='offline'?'triangle-alert':['denied','error'].includes(phase)?'circle-x':'info')),h('span',{},msg,detail));
}
