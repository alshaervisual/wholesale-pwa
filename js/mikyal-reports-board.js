import {h,today,monthStart} from './util.js';
import {iconEl as icon} from './icons.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';
import {postedPurchaseTotal} from './mikyal-report-sources.js';
import {verifiedStockCatalog} from './mikyal-stock.js';
import {verifiedPartyAccounts,validPartyAccountId as idOk} from './mikyal-party-accounts.js';
import {statementRange,validProductRangeLabel} from './mikyal-product-range.js';
import {filterAction,filterChip,filterDefault,filterDateLabel,reportFilters,reportToolbar} from './mikyal-report-filters.js';
import {amt,bdi,action,note,inset,val,link,numValid,stringOk,findPath} from './mikyal-invoice-finder.js';
export const reportPages={
 pnl:['الأرباح والخسائر','صافي المبيعات والربح والمصروفات','receipt','reports.view_cost','summary'],
 comparison:['مقارنة فترتين','اختيار مستقل لكل فترة','calendar','reports.view_cost','compare'],
 'product-profit':['ربح الأصناف','ربح البيع بعد تكلفة البضاعة وتعديلاتها، من دون مصاريف المحل.','package','reports.view_cost','profit'],
 'document-report':['المبيعات والمشتريات','إجماليات الفترة من مصدرها، ومراجع الفواتير في سجلاتها.','receipt','reports.view_cost','summary'],
 'stock-report':['قيمة المخزون','لقطة حالية حسب المستودع','package','reports.view_cost','stock'],
 'product-moves':['حركة الصنف','تقرير حركة بمحدد صنف وفترة','package','reports.view_cost','item'],
 counts:['الجرد والتالف','قائمتان منفصلتان','package','reports.view_cost','counts'],
 balances:['أرصدة العملاء والموردين','الرصيد اليوم، مش بس اللي باقي على الفواتير.','users','reports.view','debts'],
 cash:['حركة الصناديق','رصيد أول وآخر الفترة، والفلوس الداخلة والخارجة','wallet','reports.view','cash'],
 expenses:['المصروفات','حسب التصنيف · تكاليف التوريد مش بند تشغيل تلقائياً.','receipt','reports.view','expenses'],
 workers:['العمال والمالك','تقرير مقيّد بالصلاحية المالية.','users','finance.manage','people'],
 integrity:['سلامة الدفاتر','نتيجة فحص حالي للدفتر والمخزون، مش مراجعة محاسبية شاملة.','check','reports.view_cost','integrity'],
};
const amountFields=['net_sales','cogs','gross_profit','operating_expenses','damage_and_count_loss','salaries','transfer_fees','supplier_discounts','supplier_return_difference','net_profit','unitemized_pending_amount','unitemized_cost_from_count','unitemized_estimated_profit'];
const cashKeys=['opening','closing','in','out'],expenseKeys=['total'],peopleKeys=['due_to_employee','period_accrued','period_paid'],ownerKeys=['contributions','withdrawals'],checkKeys=['trial_balance_diff','inventory_diff','negative_batches'];
const previousMonth=()=>{const d=new Date(monthStart()+'T12:00:00');d.setDate(0);const cap=d.getDate();d.setDate(Math.min(cap,Number(today().slice(8))));const local=x=>new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,10);const to=local(d);d.setDate(1);return {from:local(d),to};};
const allNumbers=(row,keys)=>row&&keys.every(key=>numValid(row[key]));
const need=(test,reason)=>{if(!test)throw Error(reason||'REPORT_SOURCE_UNAVAILABLE');};
const list=(rows,check)=>{need(Array.isArray(rows)&&rows.every(x=>x&&check(x)));return rows;};
const exactRange=(r,range,keys)=>{need(allNumbers(r,keys)&&r.from===range.from&&r.to===range.to,'REPORT_RANGE_MISMATCH');return r;};
const snapshotViews=new Set(['balances','integrity']);
const links=(...rows)=>h('div',{class:'mp-archive-list'},rows);
const metrics=(...rows)=>h('dl',{class:'mp-metrics'},rows);
const ledger=(...rows)=>h('dl',{class:'mp-detail-rows'},rows);
const empty=(text,act)=>h('div',{class:'mp-register-blank',role:'status'},h('p',{},text),act);
const row=(heading,desc,glyph,actionTo,value=null,tag='')=>h(actionTo?'a':'div',{href:actionTo,class:'mp-archive-row mp-inv-report-row mp-report-row'},h('span',{class:'mp-bill-mark'},icon(glyph)),h('span',{class:'mp-bill-who'},h('strong',{},heading),desc?h('small',{},desc):null),tag||value?h('span',{class:'mp-archive-amount'},value?h('strong',{},value):null,tag?h('small',{class:'mp-bill-state warn'},icon('triangle-alert'),tag):null):actionTo?icon('chevron-left'):null);
const round=n=>Math.round(n*1e6)/1e6;
const localeNum=n=>new Intl.NumberFormat('en',{maximumFractionDigits:6}).format(Number(n));
const url=(id,range=null)=>'#/reports'+(id?'/'+id:'')+(range?'?from='+range.from+'&to='+range.to:'');
const classic=(report,range)=>'#/reports/classic/'+report+(range?'?from='+range.from+'&to='+range.to:'');
export function reportFrame({ctx,business,applyTheme,modifier='',language='ar',onLanguage}){
  const more=pilotMore(language,ctx,{onLanguage}),nav=pilotNav('more','ar',e=>more.openMore(e.currentTarget));nav.querySelector('button').setAttribute('aria-current','page');
  const theme=action('',()=>{applyTheme();theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));},document.documentElement.dataset.theme==='dark'?'sun':'moon',{class:'mp-theme','aria-label':language==='en'?'Switch theme':'تبديل الوضع الداكن'});
  const brand=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark'},mikyalMark()),h('div',{},h('strong',{},language==='en'?'Mikyal':'مكيال'),h('small',{},business.name))),theme);
  const header=h('header',{class:'mp-head'}),body=h('div',{class:'mp-body'},header),frame=h('div',{class:'mk-purchase mk-reports-board '+modifier,lang:language,dir:language==='en'?'ltr':'rtl'},brand,body,h('div',{class:'mp-dock'},nav),more);
  const setLanguage=lang=>{const en=lang==='en';frame.lang=lang;frame.dir=en?'ltr':'rtl';brand.querySelector('strong').textContent=en?'Mikyal':'مكيال';theme.setAttribute('aria-label',en?'Switch theme':'تبديل الوضع الداكن');nav.refreshLabels(lang);};
  return {frame,body,header,more,setLanguage};
}
export function mountReportsBoard({ctx,business,active,permitted,read,select,applyTheme,view,params}){
  const {frame,header,body,more}=reportFrame({ctx,business,applyTheme,modifier:'mk-report-'+(view||'hub')});
  const life=new AbortController(),signal=life.signal;const alive=r=>active()&&!signal.aborted&&(!r||!r.signal.aborted&&r===request);let request;
  const box=h('div',{class:'mp-report-content'}),money=n=>amt(business.currency,n),cfg=reportPages[view];
  const current=()=>!cfg||permitted(cfg[3]);
  const back=target=>h('a',{href:target,class:'mp-text-btn mp-sp-back mp-correction-link'},icon('left'),'رجوع ',h('span',{},' · '+(view?'التقارير':'الرئيسية')));
  const base={p_business:business.id};let a=statementRange(params.get('from'),params.get('to'))||{from:monthStart(),to:today()},b=statementRange(params.get('f2'),params.get('t2'))||previousMonth(),cashChoice='';
  const isTwo=view==='comparison', dated=!snapshotViews.has(view),filtered=!!cfg&&view!=='integrity';
  const periodLabel=h('span',{class:'muted'}),chips=h('div',{class:'mp-report-chips'}),field=(title,el)=>h('label',{for:el.id},title,el);
  let snapshot=null,checkedAt=0,exporting=false,accountsOptions=[],dimension='',sort='source';
  const typeLabels={'':'كل الحركات',customer:'عملاء',supplier:'موردون',both:'جهات بالصفتين',landed:'مرتبطة بالمخزون',operating:'تشغيلية'};
  const fresh=()=>snapshot&&alive()&&current()&&frame.isConnected&&navigator.onLine&&Date.now()-checkedAt<120000;
  const exportBtn=filterAction('معاينة وتصدير',async()=>{if(!fresh()||exporting)return;const doc=snapshot;exporting=true;
    try{const {showReportExport}=await import('./mikyal-report-export.js');if(fresh()&&doc===snapshot)await showReportExport(doc,{fresh:()=>fresh()&&doc===snapshot,signal});}finally{exporting=false;}
  },'report-export','download');exportBtn.disabled=true;
  const reportLegacy=cfg?h('a',{class:'mp-outline',href:classic(cfg[4],dated?a:null)},'التقرير القديم والتصدير'):null;
  const drawScope=()=>{periodLabel.textContent=dated?(isTwo?validProductRangeLabel(a)+' / '+validProductRangeLabel(b):validProductRangeLabel(a)):'لقطة حالية';
    if(reportLegacy)reportLegacy.href=classic(cfg[4],dated?a:null)+(isTwo?'&f2='+b.from+'&t2='+b.to:'');
    chips.replaceChildren(...[dimension&&typeLabels[dimension]?filterChip('التصفية',typeLabels[dimension]):null,sort==='name'?filterChip(null,'الترتيب بالاسم'):null,...(view==='cash'&&cashChoice?[filterChip('الصندوق',cashChoice==='all'?'بعملة المنشأة':accountsOptions.find(([id])=>id===cashChoice)?.[1]||'غير متاح')]:[])].filter(Boolean));
  };
  const book=(columns,rows,extras=[],totals=[])=>{
    snapshot={title,business:business.name,name:'report-'+view+(dated?'-'+a.from+'-'+a.to:''),scope:[periodLabel.textContent,...extras],totals,columns,rows};checkedAt=Date.now();exportBtn.disabled=false;
  };
  const picker=reportFilters({dated,extraDate:isTwo,get:()=>({...a,f2:b.from,t2:b.to,cash:cashChoice,type:dimension,sort}),defaults:()=>({...filterDefault(),f2:previousMonth().from,t2:previousMonth().to,cash:'all',type:'',sort:'source'}),
    dimensions:()=>[...(view==='cash'&&accountsOptions.length?[['cash','الصندوق',[['all','كل الصناديق بعملة المنشأة'],...accountsOptions]]]:[]),
      ...(view==='balances'?[['type','نوع الجهة',[['','كل الجهات'],['customer','عملاء'],['supplier','موردون'],['both','جهات بالصفتين']]]]:view==='expenses'?[['type','نوع المصروف',[['','كل المصروفات'],['landed','مرتبطة بالمخزون'],['operating','تشغيلية']]]]:[]),
      ...(['balances','expenses','product-profit'].includes(view)?[['sort','الترتيب',[['source','ترتيب التقرير'],['name','حسب الاسم']]]]:[])],
    onApply:next=>{a={from:next.from,to:next.to};b={from:next.f2,to:next.t2};cashChoice=next.cash;dimension=next.type;sort=next.sort;drawScope();
      if(dated){const p=new URLSearchParams({from:a.from,to:a.to,...(isTwo?{f2:b.from,t2:b.to}:{})});history.replaceState(history.state,'',url(view)+'?'+p);}load();}});
  const sheet=picker.sheet;
  const title=!view?'التقارير':view==='report-unavailable'?'حالات التقارير':view==='balances'?'حسابات إلنا وعلينا':cfg?.[0]||'التقارير';
  const lead=!view?'اختَر التقرير بحسب المصدر والفترة والصلاحية.':view==='report-unavailable'?'أربع حالات منفصلة، والأرقام بتظهر بعد اكتمال قراءة التقرير.':view==='pnl'?'أرقام الفترة اللي اخترتها.':view==='comparison'?'إجماليات لكل نطاق، وليست سلسلة يومية.':cfg?.[1];
  header.append(back(view?'#/reports':'#/dashboard'),h('h1',{},title),h('p',{class:'muted'},lead));
  if(current()&&cfg){drawScope();body.append(reportToolbar(periodLabel,filtered?filterAction('تصفية وفرز',picker.open,'report-filters'):null,view!=='product-moves'?exportBtn:null),chips);}
  body.append(box);if(current()&&reportLegacy)body.append(reportLegacy);if(filtered)frame.append(sheet);
  function hub(){
    const groups=[['الأداء','pnl','comparison','product-profit','document-report'],['المخزون والحسابات','stock-report','product-moves','counts','balances'],['المال والرقابة','cash','expenses','workers','integrity']];
    box.replaceChildren(...groups.flatMap(([g,...keys])=>{const rows=keys.filter(x=>permitted(reportPages[x][3])).map(id=>row(reportPages[id][0],reportPages[id][1],reportPages[id][2],url(id)));return rows.length?[inset(g,links(rows))]:[];}),permitted('reports.view')?inset('الموردون',links(row('مشتريات الموردين','صفّ حسب المورد أو المستودع والتاريخ','receipt',url('supplier-purchases')),row('دفعات الموردين','صفّ حسب المورد أو الصندوق والتاريخ','wallet',url('supplier-payments')))):null,note('بتظهر لكل شخص التقارير المسموحة له. اللي ما إلك صلاحية عليه ما بنعرضه كصفر.'),link('حالات التقارير',url('report-unavailable')));
  }
  function explain(){box.replaceChildren(inset('جاري التحميل',links(row('جارٍ جلب التقرير','ما في أرقام مؤقتة قبل اكتمال القراءة.','calendar'))),inset('لا نتائج للفترة',links(row('لا حركات في الفترة','المصدر جاوب بقائمة فارغة.','receipt'))),inset('الصلاحية غير متاحة',note('حسابك لا يملك صلاحية لهذا التقرير.','warn')),inset('لا اتصال أو تعذرت القراءة',note('النتيجة الحالية غير متاحة. الأرقام القديمة ما تنعرض كأنها مؤكدة.')));}
  const emptyPeriod=()=>empty('ما في نتائج مؤكدة بهالفترة.');
  async function load(){
    if(!alive())return;snapshot=null;exportBtn.disabled=true;if(!view){hub();return;}if(view==='report-unavailable'){explain();return;}
    if(!current()){box.replaceChildren(note('حسابك ما معه صلاحية لهالتقرير.','warn'));return;}
    request?.abort();const r=new AbortController();request=r;
    const error=msg=>box.replaceChildren(empty(msg,action('أعد التحميل',load)));
    if(!navigator.onLine){error('التقرير المؤكد يحتاج إنترنت.');return;}
    box.replaceChildren(empty('جارٍ جلب التقرير…'));box.setAttribute('aria-busy','true');const opt={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(16000)])};
    const range={...a},second={...b},q={...base,p_from:range.from,p_to:range.to};let out=[],pendingBook=null;
    try{
      if(view==='pnl'){
        const v=exactRange(await read('report_summary',q,opt),range,amountFields);
        const fields=[['صافي المبيعات','net_sales'],['تكلفة البضاعة المباعة','cogs'],['مجمل الربح','gross_profit'],['مصاريف الشغل','operating_expenses'],['التالف وفاقد الجرد','damage_and_count_loss'],['الرواتب','salaries'],['رسوم التحويل','transfer_fees'],['خصومات الموردين','supplier_discounts'],['فرق مرتجعات الموردين','supplier_return_difference']];
        pendingBook=[['البند','القيمة'],[...fields.map(([label,key])=>[label,Number(v[key])]),['صافي الربح',Number(v.net_profit)],['مبيعات غير مفصلة معلّقة (خارج صافي الربح)',Number(v.unitemized_pending_amount)]],['العملة: '+business.currency]];
        out=[h('div',{class:'mp-report-hero'},h('p',{},'صافي الربح'),h('strong',{},money(v.net_profit)),h('small',{},'بعد بنود الربح والخسارة')),inset('من المبيعات إلى صافي الربح',ledger(fields.map(([label,key])=>val(label,money(v[key]))))),note('الأرصدة الحالية وقيمة المخزون مش جزء من أرباح الفترة.'),Number(v.unitemized_pending_amount)!==0?note(['مبيعات غير مفصلة لسه معلّقة: ',money(v.unitemized_pending_amount),'، مش داخلة بصافي الربح.']):null];
      }else if(view==='comparison'){
        const raw=read('report_period_comparison',{...base,p_f1:range.from,p_t1:range.to,p_f2:second.from,p_t2:second.to},opt),ca=postedPurchaseTotal(select,business,range,opt).catch(()=>null),cb=postedPurchaseTotal(select,business,second,opt).catch(()=>null);
        const [r0,firstBuy,secondBuy]=await Promise.all([raw,ca,cb]);const first=exactRange(r0?.period1,range,['net_sales','net_profit']),last=exactRange(r0?.period2,second,['net_sales','net_profit']);
        const available=n=>n===null?'غير متاح':money(n);const a1=validProductRangeLabel(range),b1=validProductRangeLabel(second);
        if(firstBuy!==null&&secondBuy!==null)pendingBook=[['البند',a1,b1],[['صافي المبيعات',Number(first.net_sales),Number(last.net_sales)],['صافي الربح',Number(first.net_profit),Number(last.net_profit)],['المشتريات المسجّلة الحالية',firstBuy,secondBuy]],['العملة: '+business.currency]];
        out=[inset('مقارنة نتائج الفترتين',...['صافي المبيعات','صافي الربح','المشتريات المسجّلة الحالية'].map((text,i)=>{const [aa,bb]=[[first.net_sales,last.net_sales],[first.net_profit,last.net_profit],[firstBuy,secondBuy]][i];return h('article',{class:'mp-correction-part'},h('h3',{},text),metrics(val(a1,available(aa)),val(b1,available(bb))));})),note('تغيير طول إحدى الفترتين ما بيخلي النتائج قابلة للمقارنة يومياً تلقائياً.')];
      }else if(view==='document-report'){
        const p=postedPurchaseTotal(select,business,range,opt).catch(()=>null),v=exactRange(await read('report_summary',q,opt),range,['net_sales']),purchases=await p;
        if(purchases!==null)pendingBook=[['البند','القيمة'],[['صافي المبيعات',Number(v.net_sales)],['المشتريات المسجّلة الحالية',purchases]],['العملة: '+business.currency]];
        out=[metrics(val('صافي المبيعات',money(v.net_sales)),val('المشتريات المسجّلة الحالية',purchases===null?'غير متاح':money(purchases))),links(row('مراجع فواتير البيع','افتح كاشف الفواتير ضمن الفترة','receipt',findPath('sale',range)),row('مراجع فواتير الشراء','افتح كاشف الفواتير ضمن الفترة','receipt',findPath('purchase',range))),note('صافي البيع من دفتر الحسابات. المشتريات هنا إجمالي فواتير الشراء الحالية المنشورة قبل أي خصم أو مرتجع مستقل؛ النسخ المستبدلة مش محسوبة مرتين.')];
      }else if(view==='product-profit'){
        const rows=list(await read('report_profit_by_product',q,opt),x=>idOk(x.product_id)&&stringOk(x.name)&&allNumbers(x,['qty_base','sales','cogs','profit']));
        if(sort==='name')rows.sort((x,y)=>x.name.localeCompare(y.name,'ar')||x.product_id.localeCompare(y.product_id));
        pendingBook=[['الصنف','وحدة أساس','صافي المبيعات','التكلفة','الربح'],rows.map(x=>[x.name,Number(x.qty_base),Number(x.sales),Number(x.cogs),Number(x.profit)]),['العملة: '+business.currency,sort==='name'?'الترتيب: حسب الاسم':'الترتيب: ترتيب التقرير']];
        out=[rows.length?links(rows.map(x=>row(x.name,['صافي المبيعات ',money(x.sales),' · ',bdi(localeNum(x.qty_base)),' وحدة أساس'],'package','#/items/file/'+x.product_id+'/overview?from='+range.from+'&to='+range.to,money(x.profit),Number(x.profit)<0?'خسارة':''))):emptyPeriod()];
      }else if(view==='product-moves'){
        const c=verifiedStockCatalog(await read('sync_pull',base,opt),business.id);
        const choice=h('select',{id:'mp-reports-product'},h('option',{value:''},'اختَر صنف'),c.products.map(x=>h('option',{value:x.id},x.name)));const warning=h('p',{class:'mp-register-error',role:'alert'});
        out=[c.products.length?h('div',{class:'mp-edit-line'},field('الصنف',choice),warning,action('اعرض حركة الصنف',()=>{if(!c.products.some(x=>x.id===choice.value)){warning.textContent='اختَر صنف أولاً.';return;}location.hash='#/items/file/'+choice.value+'/moves?from='+range.from+'&to='+range.to;},'package')):empty('ما في أصناف فعّالة مؤكدة.')];
      }else if(view==='balances'){
        const data=verifiedPartyAccounts(await read('report_debts',base,opt)).filter(r=>!dimension||r.type===dimension);if(sort==='name')data.sort((x,y)=>x.name.localeCompare(y.name,'ar')||x.party_id.localeCompare(y.party_id));const owing=data.reduce((n,r)=>n+Math.max(0,r.balance),0),owe=data.reduce((n,r)=>n+Math.max(0,-r.balance),0);
        pendingBook=[['الجهة','النوع','الرصيد'],data.map(x=>[x.name,typeLabels[x.type],Number(x.balance)]),['العملة: '+business.currency,'نوع الجهة: '+(dimension?typeLabels[dimension]:'كل الجهات'),'الموجب إلنا، والسالب علينا'],[['إلنا',round(owing)],['علينا',round(owe)]]];
        out=[data.length?metrics(val('إلنا',money(round(owing))),val('علينا',money(round(owe)))):empty('ما في أرصدة غير صفرية حسب التقرير.'),data.length?links(data.map(x=>row(x.name,({supplier:'مورد',customer:'عميل',both:'عميل ومورد'})[x.type],'users','#/reports/statement/'+x.party_id+(x.type==='supplier'?'/suppliers':'/customers'),money(Math.abs(x.balance)),x.balance>0?'مدين لنا':'دائن علينا'))):null,note('يعرض التقرير الرصيد غير الصفري. الطرف ذو الصفتين بينحسب مرة واحدة.')];
      }else if(view==='cash'){
        const [report,raw]=await Promise.all([read('report_cash_movement',q,opt),select('cash_accounts',new URLSearchParams({select:'id,business_id,name,currency_code,is_active',business_id:'eq.'+business.id,order:'name.asc',limit:'1000'}).toString(),opt)]);
        const rows=list(report,x=>idOk(x.cash_account_id)&&stringOk(x.name)&&allNumbers(x,cashKeys)&&Math.abs(Number(x.opening)+Number(x.in)-Number(x.out)-Number(x.closing))<.00001);
        const accounts=list(raw,x=>x.business_id===business.id&&idOk(x.id)&&stringOk(x.name)&&/^[A-Z]{3}$/.test(x.currency_code||''));need(accounts.length<1000&&new Set(accounts.map(x=>x.id)).size===accounts.length&&rows.length===accounts.length&&new Set(rows.map(x=>x.cash_account_id)).size===rows.length);
        const found=new Map(accounts.map(x=>[x.id,x]));need(rows.every(x=>found.get(x.cash_account_id)?.name===x.name));
        accountsOptions=rows.map(x=>[x.cash_account_id,x.name+' · '+found.get(x.cash_account_id).currency_code]);
        if(!rows.length){out=[empty('ما في صناديق مسجّلة.')];pendingBook=[['الصندوق','افتتاحي','داخل','خارج','ختامي'],[],['العملة: '+business.currency]];}else{
          const chosen=cashChoice==='all'||rows.some(x=>x.cash_account_id===cashChoice)?cashChoice:rows.length===1?rows[0].cash_account_id:'all';cashChoice=chosen;
          const chooser=h('select',{id:'mp-report-cash'},h('option',{value:'all',selected:chosen==='all'},'كل الصناديق بنفس العملة'),rows.map(x=>h('option',{value:x.cash_account_id,selected:x.cash_account_id===chosen},x.name+' · '+found.get(x.cash_account_id).currency_code)));
          const place=h('div',{class:'mp-correction-part'});const draw=()=>{snapshot=null;exportBtn.disabled=true;drawScope();const all=cashChoice==='all',s=rows.filter(x=>all?found.get(x.cash_account_id).currency_code===business.currency:x.cash_account_id===cashChoice);if(!s.length||s.some(x=>found.get(x.cash_account_id).currency_code!==business.currency)){place.replaceChildren(note('عملة الصندوق مختلفة عن عملة التقرير؛ ما بنخلط العملات أو نقدّم تحويل غير موثّق.','warn'));return;}const sum=key=>round(s.reduce((acc,x)=>acc+Number(x[key]),0));if(alive(r)&&current())book(['الصندوق','افتتاحي','داخل','خارج','ختامي'],s.map(x=>[x.name,...cashKeys.map(k=>Number(x[k]))]).map(([name,opening,closing,inflow,outflow])=>[name,opening,inflow,outflow,closing]),['العملة: '+business.currency,'الصندوق: '+(all?'كل الصناديق بعملة المنشأة':s[0].name)],[['الرصيد أول الفترة',sum('opening')],['الرصيد آخر الفترة',sum('closing')]]);place.replaceChildren(...[metrics(val('الرصيد أول الفترة',money(sum('opening'))),val('الرصيد آخر الفترة',money(sum('closing'))),val('فلوس داخلة',money(sum('in'))),val('فلوس خارجة',money(sum('out')))),all&&s.length!==rows.length?note('المجموع يشمل صناديق عملة المنشأة فقط.'):null].filter(Boolean));};
          chooser.addEventListener('change',()=>{cashChoice=chooser.value;draw();});draw();
          out=[field('الصندوق',chooser),place,inset('السجلات حسب المصدر',links(row('سجلات العمليات','من هذا الجهاز، أو اللي وصل لمكيال، أو سجل التعديلات','file-text','#/sync'))),note('الفلوس الداخلة والخارجة ممكن تشمل نقل بين صندوقين، وهي مش صافي الربح أو مجموع المصاريف.')];
        }
      }else if(view==='expenses'){
        const rows=list(await read('report_expenses',q,opt),x=>stringOk(x.category)&&typeof x.landed==='boolean'&&allNumbers(x,expenseKeys)).filter(x=>!dimension||(dimension==='landed')===x.landed);if(sort==='name')rows.sort((x,y)=>x.category.localeCompare(y.category,'ar'));pendingBook=[['التصنيف','النوع','المبلغ'],rows.map(x=>[x.category,x.landed?'تكلفة مرتبطة بالمخزون':'مصروف شغل',Number(x.total)]),['العملة: '+business.currency,'النوع: '+(dimension?typeLabels[dimension]:'كل المصروفات')]];out=[rows.length?links(rows.map(x=>row(x.category,x.landed?'تكلفة مرتبطة بالمخزون':'مصروف شغل',x.landed?'package':'receipt',null,money(x.total)))):emptyPeriod()];
      }else if(view==='workers'){
        const report=await read('report_workers_owners',q,opt);const er=list(report?.employees,x=>idOk(x.employee_id)&&stringOk(x.name)&&allNumbers(x,peopleKeys)),ow=list(report?.owners,x=>idOk(x.owner_id)&&stringOk(x.name)&&allNumbers(x,ownerKeys));
        pendingBook=[['الجهة','النوع','رصيد مستحق حالي','داخل الفترة','خارج الفترة'],[...er.map(x=>[x.name,'عامل',Number(x.due_to_employee),Number(x.period_accrued),Number(x.period_paid)]),...ow.map(x=>[x.name,'مالك','غير منطبق',Number(x.contributions),Number(x.withdrawals)])],['العملة: '+business.currency,'العامل: استحقاق ومدفوع. المالك: مساهمة وسحب.']];
        out=[inset('العمال',er.length?er.map(x=>h('article',{class:'mp-correction-part'},links(row(x.name,'الرصيد المستحق الآن · مش نتيجة للفترة','users',null,money(x.due_to_employee))),ledger(val('أجر مستحق خلال الفترة',money(x.period_accrued)),val('مدفوع وسلف خلال الفترة',money(x.period_paid))))):empty('ما في عمال مسجّلين.')),inset('المالك · خلال الفترة',ow.length?ow.map(x=>h('article',{class:'mp-correction-part'},h('h3',{},x.name),ledger(val('مساهمات رأس المال',money(x.contributions)),val('سحوبات شخصية',money(x.withdrawals))))):empty('ما في ملاك مسجّلين.'))];
      }else if(view==='integrity'){
        const v=await read('report_integrity_check',base,opt);need(allNumbers(v,checkKeys)&&typeof v.ok==='boolean'&&Number.isInteger(Number(v.negative_batches))&&Number(v.negative_batches)>=0&&v.ok===(Math.abs(Number(v.trial_balance_diff))<.01&&Math.abs(Number(v.inventory_diff))<.01&&Number(v.negative_batches)===0));
        pendingBook=[['الفحص','النتيجة'],[['الحالة',v.ok?'لم تظهر فروق تتجاوز الحد':'ظهر فرق أو رصيد سالب'],['فرق ميزان القيود',Number(v.trial_balance_diff)],['فرق دفتر المخزون عن الحركات',Number(v.inventory_diff)],['الدفعات ذات الرصيد السالب',Number(v.negative_batches)]],['العملة عند انطباقها: '+business.currency]];
        out=[h('p',{class:'mp-report-verdict '+(v.ok?'ok':'warn')},icon(v.ok?'check':'triangle-alert'),v.ok?'ما ظهرت فروق تتجاوز حد الفحص.':'الفحص كشف فرق أو دفعات سالبة.'),ledger(val('فرق ميزان القيود',money(v.trial_balance_diff)),val('فرق دفتر المخزون عن الحركات',money(v.inventory_diff)),val('الدفعات ذات الرصيد السالب',bdi(localeNum(v.negative_batches)))),note('هذا فحص محدد، مش شهادة محاسبية. لو تعذّرت القراءة ما بنعرض نتيجة ناجحة.')];
      }
      if(alive(r)&&current()){box.replaceChildren(...out.filter(Boolean));if(pendingBook)book(...pendingBook);}
    }catch(e){if(alive(r)){if(!current()||e?.status===403)box.replaceChildren(note('حسابك ما معه صلاحية لهالتقرير.','warn'));else error('ما قدرنا نتحقق من التقرير.');}}
    finally{if(alive(r))box.setAttribute('aria-busy','false');}
  }
  window.addEventListener('online',load,{signal});window.addEventListener('offline',load,{signal});
  frame.reportsBoard={dispose(){life.abort();request?.abort();for(const x of [sheet,more])if(x.open)x.close();}};load();return frame;
}
