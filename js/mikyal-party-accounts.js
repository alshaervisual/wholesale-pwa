import {h,norm} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';

export const accountsPath = supplier => '#/reports/accounts'+(supplier?'/suppliers':'');
export const validPartyAccountId = value => typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const types=['customer','supplier','both'];
const numeric = value => (typeof value==='number'||typeof value==='string'&&/^-?\d+(?:\.\d+)?$/.test(value))&&Number.isFinite(Number(value));
export const balanceDirection = number => number>0?'مدين لنا':number<0?'دائن علينا':'رصيده صفر';
export function verifiedPartyAccounts(rows){
  if(!Array.isArray(rows))throw Error('ACCOUNTS_READ_INVALID');
  const ids=new Set();
  return rows.map(row=>{
    if(!row||!validPartyAccountId(row.party_id)||ids.has(row.party_id)||typeof row.name!=='string'||!row.name.trim()||!types.includes(row.type)||!numeric(row.balance)||Math.abs(Number(row.balance))<=0.000001)throw Error('ACCOUNTS_READ_INVALID');
    ids.add(row.party_id);return {...row,balance:Number(row.balance)};
  }).sort((a,b)=>Math.abs(b.balance)-Math.abs(a.balance));
}
export function accountMatches(data,{supplier=false,query='',direction='all'}={}){
  const term=norm(query);
  return data.filter(r=>(r.type==='both'||r.type===(supplier?'supplier':'customer'))&&(!term||norm(r.name).includes(term))&&(direction==='all'||(direction==='receivable'?r.balance>0:direction==='payable'&&r.balance<0)));
}
const button=(label,fn,glyph,attrs={})=>h('button',{class:'mp-outline',type:'button',onclick:fn,...attrs},glyph?icon(glyph):null,label);
const format=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
export function mountPartyAccounts({ctx,biz,company,supplier,active,read,applyTheme}){
  const lifecycle=new AbortController(),signal=lifecycle.signal;
  let rows=[],kind='loading',direction='all',req;
  const current=()=>active()&&!signal.aborted;
  const more=pilotMore('ar',ctx),nav=pilotNav('more','ar',()=>more.showModal());nav.querySelector('button').setAttribute('aria-current','page');
  const theme=button('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},null,{class:'mp-theme','aria-label':'تبديل الوضع الداكن'});theme.append(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const mode=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},'مكيال'),h('small',{},company.name))),theme);
  const search=h('input',{id:'mp-accounts-query',type:'search',autocomplete:'off',placeholder:'اسم الجهة',oninput:draw});
  const summary=h('p',{class:'mp-register-range',role:'status'});
  const list=h('div',{class:'mp-archive-list mp-accounts-rows',id:'mp-accounts-rows'});
  const filters=h('dialog',{class:'mp-picker-sheet mp-register-period mp-account-filter','aria-labelledby':'mp-account-filter-title',dir:'rtl'});
  const select=h('select',{id:'mp-account-direction'},[['all','أرصدة غير صفرية'],['receivable','مدين لنا'],['payable','دائن علينا']].map(([v,t])=>h('option',{value:v},t)));
  const filter=button('',()=>{select.value=direction;filters.showModal();},'funnel',{class:'mp-theme','aria-label':'تصفية الحسابات','aria-haspopup':'dialog'});
  filters.append(h('header',{},h('h2',{id:'mp-account-filter-title'},'تصفية الحسابات'),button('إغلاق',()=>filters.close())),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();direction=select.value;filters.close();draw();}},h('label',{},'حالة الرصيد',select),h('button',{class:'btn mp-primary',type:'submit'},'تطبيق'),h('p',{class:'muted'},'نظهر الأرصدة غير الصفرية اللي قدرنا نتحقق منها.')));
  const tab=(key,label)=>h('a',{href:accountsPath(key),'aria-current':key===supplier?'page':null},label);
  const shell=h('div',{class:'mk-purchase mk-party-accounts',dir:'rtl'},mode,h('div',{class:'mp-body'},h('header',{class:'mp-head'},h('h1',{},'حسابات إلنا وعلينا'),h('p',{class:'muted'},'الرصيد الكلي غير باقي الفواتير اللي لسه ما اندفعت بالكامل.')),h('nav',{class:'mp-tabs mp-account-tabs','aria-label':'الحسابات'},tab(false,'العملاء'),tab(true,'الموردون')),h('section',{},h('div',{class:'mp-register-search'},h('label',{for:search.id},supplier?'بحث في الموردين':'بحث في العملاء',h('span',{class:'mp-register-searchfield'},icon('search'),search)),filter),summary,list),h('p',{class:'mp-info'},icon('info'),'اللي بيشتري منا وبيبيع لنا ممكن يظهر بالقائمتين. رصيده بينحسب مرة واحدة.')),h('div',{class:'mp-dock'},nav),more,filters);
  function stateMessage(text,retry=false){list.replaceChildren(h('div',{class:'mp-register-blank'},h('p',{},text),retry?button('أعد التحميل',load):null));}
  function draw(){
    list.setAttribute('aria-busy',String(kind==='loading'));
    summary.textContent=kind==='ready'?(direction==='all'?'حسابات فيها مبلغ إلنا أو علينا':direction==='receivable'?'حسابات فيها مبلغ إلنا':'حسابات فيها مبلغ علينا'):'';
    if(kind==='loading'){stateMessage('جارٍ تحميل أرصدة الحسابات…');return;}
    if(kind==='offline'||kind==='error'){stateMessage(kind==='offline'?'الأرصدة المؤكدة تحتاج إنترنت.':'ما قدرنا نتحقق من أرصدة الحسابات.',true);return;}
    const found=accountMatches(rows,{supplier,query:search.value,direction});
    if(!found.length){stateMessage(search.value.trim()||direction!=='all'?'ما في حسابات مطابقة ضمن الأرصدة المعروضة.':'ما في أرصدة غير صفرية بهالقائمة حسب التقرير.');return;}
    const money=n=>h('bdi',{dir:'ltr'},format.format(Math.abs(n)),' ',h('small',{class:'mp-currency'},company.currency));
    list.replaceChildren(...found.map(row=>h('a',{href:'#/reports/statement/'+encodeURIComponent(row.party_id)+(supplier?'/suppliers':''),class:'mp-archive-row mp-account-row',dataset:{partyId:row.party_id}},h('span',{class:'mp-bill-mark'},icon('users')),h('span',{class:'mp-bill-who'},h('strong',{},row.name),h('small',{},'الرصيد الكلي')),h('span',{class:'mp-archive-amount'},h('strong',{},money(row.balance)),h('small',{class:'mp-bill-state mp-direction'},icon('info'),balanceDirection(row.balance))))));
  }
  async function load(){
    req?.abort();const request=new AbortController();req=request;rows=[];
    if(!current())return;
    if(!navigator.onLine){kind='offline';draw();return;}
    kind='loading';draw();
    try{const response=await read('report_debts',{p_business:biz},{signal:AbortSignal.any([signal,request.signal,AbortSignal.timeout(12000)])});if(!current()||request.signal.aborted)return;rows=verifiedPartyAccounts(response);kind='ready';draw();}
    catch{if(current()&&!request.signal.aborted){kind=navigator.onLine?'error':'offline';draw();}}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  shell.accountDirectory={dispose(){lifecycle.abort();req?.abort();if(more.open)more.close();if(filters.open)filters.close();}};
  load();return shell;
}
