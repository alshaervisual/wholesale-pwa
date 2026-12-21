import {currentLanguage,mkText} from './mikyal-more.js';
import {h,norm, loadingSkeleton } from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {validPartyAccountId, verifiedPartyAccounts} from './mikyal-report-validation.js';
export {validPartyAccountId, verifiedPartyAccounts};

export const accountsPath = supplier => '#/reports/accounts'+(supplier?'/suppliers':'');
export const balanceDirection = (number,lang='ar') => number>0?mkText('مدين لنا','Owes us',lang):number<0?mkText('دائن علينا','We owe',lang):mkText('رصيده صفر','Zero balance',lang);
export function accountMatches(data,{supplier=false,query='',direction='all'}={}){
  const term=norm(query);
  return data.filter(r=>(r.type==='both'||r.type===(supplier?'supplier':'customer'))&&(!term||norm(r.name).includes(term))&&(direction==='all'||(direction==='receivable'?r.balance>0:direction==='payable'&&r.balance<0)));
}
const button=(label,fn,glyph,attrs={})=>h('button',{class:'mp-outline',type:'button',onclick:fn,...attrs},glyph?icon(glyph):null,label);
const format=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
export function mountPartyAccounts({ctx,biz,company,supplier,active,read,applyTheme}){
  const lifecycle=new AbortController(),signal=lifecycle.signal;
  let rows=[],kind='loading',direction='all',req;
  let lang=currentLanguage();const T=(ar,en)=>mkText(ar,en,lang), labels=[];
  const copy=(ar,en)=>{const node=document.createTextNode(T(ar,en));labels.push(()=>{node.data=T(ar,en);});return node;};
  const attr=(node,key,ar,en)=>{const apply=()=>node.setAttribute(key,T(ar,en));labels.push(apply);apply();return node;};
  const current=()=>active()&&!signal.aborted;
  const more=pilotMore('ar',ctx,{onLanguage(next,sheet){lang=next;sheet.close();paint();}}),nav=pilotNav('more','ar',e=>more.openMore(e.currentTarget));nav.querySelector('button').setAttribute('aria-current','page');
  const theme=attr(button('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},null,{class:'mp-theme'}),'aria-label','تبديل الوضع الداكن','Switch theme');theme.append(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const mode=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},copy("مكيال","Mikyal")),h('small',{},company.name))),theme);
  const search=attr(h('input',{id:'mp-accounts-query',type:'search',autocomplete:'off',oninput:draw}),'placeholder','اسم الجهة','Name');
  const summary=h('p',{class:'mp-register-range',role:'status'});
  const list=h('div',{class:'mp-archive-list mp-accounts-rows',id:'mp-accounts-rows'});
  const filters=h('dialog',{class:'mp-picker-sheet mp-register-period mp-account-filter','aria-labelledby':'mp-account-filter-title',dir:'rtl'});
  const select=h('select',{id:'mp-account-direction'},[['all','أرصدة غير صفرية','Nonzero balances'],['receivable','مدين لنا','Owes us'],['payable','دائن علينا','We owe']].map(([v,ar,en])=>h('option',{value:v},copy(ar,en))));
  const filter=attr(button('',()=>{select.value=direction;filters.showModal();},'funnel',{class:'mp-theme','aria-haspopup':'dialog'}),'aria-label','تصفية الحسابات','Filter accounts');
  filters.append(h('header',{},h('h2',{id:'mp-account-filter-title'},copy("تصفية الحسابات","Filter accounts")),button(copy("إغلاق","Close"),()=>filters.close())),h('form',{class:'mp-period-fields',onsubmit:e=>{e.preventDefault();direction=select.value;filters.close();draw();}},h('label',{},copy("حالة الرصيد","Balance direction"),select),h('button',{class:'btn mp-primary',type:'submit'},copy("تطبيق","Apply")),h('p',{class:'muted'},copy("نظهر الأرصدة غير الصفرية اللي قدرنا نتحقق منها.","Only verified nonzero balances are shown."))));
  const tab=(key,label)=>h('a',{href:accountsPath(key),'aria-current':key===supplier?'page':null},label);
  const shell=h('div',{class:'mk-purchase mk-party-accounts',dir:'rtl'},mode,h('div',{class:'mp-body'},h('header',{class:'mp-head'},h('h1',{},copy("حسابات إلنا وعلينا","Customer and supplier balances")),h('p',{class:'muted'},copy("الرصيد الكلي غير باقي الفواتير اللي لسه ما اندفعت بالكامل.","An account balance is not the same as its unpaid invoice balances."))),attr(h('nav',{class:'mp-tabs mp-account-tabs'},tab(false,copy('العملاء','Customers')),tab(true,copy('الموردون','Suppliers'))),'aria-label','الحسابات','Accounts'),h('section',{},h('div',{class:'mp-register-search'},h('label',{for:search.id},supplier?copy('بحث في الموردين','Search suppliers'):copy('بحث في العملاء','Search customers'),h('span',{class:'mp-register-searchfield'},icon('search'),search)),filter),summary,list),h('p',{class:'mp-info'},icon('info'),copy("اللي بيشتري منا وبيبيع لنا ممكن يظهر بالقائمتين. رصيده بينحسب مرة واحدة.","A contact that buys from you and sells to you can appear in both lists. Its balance is counted once."))),h('div',{class:'mp-dock'},nav),more,filters);
  function stateMessage(text,retry=false){list.replaceChildren(h('div',{class:'mp-register-blank'},h('p',{},text),retry?button(T("أعد التحميل","Try again"),load):null));}
  function draw(){
    list.setAttribute('aria-busy',String(kind==='loading'));
    summary.textContent=kind==='ready'?(direction==='all'?T("حسابات فيها مبلغ إلنا أو علينا","Accounts that owe us or that we owe"):direction==='receivable'?T("حسابات فيها مبلغ إلنا","Accounts that owe us"):T("حسابات فيها مبلغ علينا","Accounts we owe")):'';
    if(kind==='loading'){list.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T("جارٍ تحميل أرصدة الحسابات…","Loading account balances\u2026")),loadingSkeleton('list'));return;}
    if(kind==='offline'||kind==='error'){stateMessage(kind==='offline'?T("الأرصدة المؤكدة تحتاج إنترنت.","Connect to the internet to verify balances."):T("ما قدرنا نتحقق من أرصدة الحسابات.","Could not verify account balances."),true);return;}
    const found=accountMatches(rows,{supplier,query:search.value,direction});
    if(!found.length){stateMessage(search.value.trim()||direction!=='all'?T("ما في حسابات مطابقة ضمن الأرصدة المعروضة.","No matching accounts in these results."):T("ما في أرصدة غير صفرية بهالقائمة حسب التقرير.","The report found no nonzero balances for this list."));return;}
    const money=n=>h('bdi',{dir:'ltr'},format.format(Math.abs(n)),' ',h('small',{class:'mp-currency'},company.currency));
    list.replaceChildren(...found.map(row=>h('a',{href:'#/reports/statement/'+encodeURIComponent(row.party_id)+(supplier?'/suppliers':''),class:'mp-archive-row mp-account-row',dataset:{partyId:row.party_id}},h('span',{class:'mp-bill-mark'},icon('users')),h('span',{class:'mp-bill-who'},h('strong',{},row.name),h('small',{},T("الرصيد الكلي","Account balance"))),h('span',{class:'mp-archive-amount'},h('strong',{},money(row.balance)),h('small',{class:'mp-bill-state mp-direction'},icon('info'),balanceDirection(row.balance,lang))))));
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
  function paint(){shell.lang=lang;shell.dir=filters.dir=lang==='en'?'ltr':'rtl';theme.dir=shell.dir;labels.forEach(fn=>fn());draw();}
  paint();load();return shell;
}
