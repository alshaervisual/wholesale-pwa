import {filterAction,filterDefault,reportFilters} from './mikyal-report-filters.js';
import {purchaseRangeLabel} from './mikyal-purchase-register.js';
import {h,fmt} from './util.js';
import {iconEl as icon} from './icons.js';
import {currentLanguage} from './mikyal-more.js';
import {mikyalMark,pilotNav,pilotMore} from './mikyal-pilot-ui.js';

const kindInfo={
  stock:{title:['قيمة المخزون','Inventory value'],description:['لقطة حالية لكميات الأصناف وقيمتها ومتوسط تكلفتها.','Current stock quantities, values and average costs by product.']},
  item:{title:['حركة صنف','Product movements'],description:['الرصيد الافتتاحي وحركات الصنف خلال الفترة المحددة.','Opening quantity and movements for one product in the selected period.']},
  unavailable:{title:['التقارير القديمة','Classic reports'],description:['اختَر تقريراً من التقارير المتاحة لصلاحيتك.','Choose from the reports available with your access.']},
  compare:{title:['مقارنة فترتين','Compare two periods'],description:['نتائج الفترتين لكل بند. الفرق هو قيمة الفترة الأولى ناقص الثانية.','Results for each line item. Difference is the first period minus the second.']},
  debts:{title:['الديون','Account balances'],description:['أرصدة الأطراف الحالية. الرصيد الموجب إلنا، والسالب علينا.','Current account balances. Positive means owed to us; negative means we owe it.']},
  integrity:{title:['فحص السلامة','Ledger checks'],description:['فحص ميزان المراجعة والمخزون في الدفتر وحركاته والدفعات السالبة.','Checks the trial balance, ledger inventory, stock movements, and negative batches.']},
  people:{title:['العمال والملاك','Employees and owners'],description:['المستحق للعمال الآن، وحركة الأجور وإيداعات الملاك وسحوباتهم خلال الفترة.','Current employee amounts owed, and wages, owner contributions and withdrawals in the selected period.']},
  statement:{title:['كشف الحساب','Account statement'],description:['تابع الأرصدة والحركات المُرحّلة للطرف خلال الفترة.','View balances and posted transactions for one account and date range.']},
  cash:{title:['حركة الصناديق','Cash account activity'],description:['رصيد كل صندوق في بداية الفترة ونهايتها، والمبالغ الداخلة والخارجة.','Opening and closing balances, money in and money out by cash account for the selected period.']},
  expenses:{title:['المصاريف','Expenses'],description:['المصاريف حسب التصنيف في الفترة المحددة، وما يُضاف منها إلى تكلفة المخزون.','Expenses by category for the selected period, including categories added to stock cost.']},
  summary:{title:['الملخص وصافي الربح','Summary and net profit'],description:['نتائج الفترة المحددة، مع الأرصدة الحالية وقيمة المخزون.','Results for the selected period, with current balances and inventory value.']},
  profit:{title:['ربح الأصناف','Product profit'],description:['المبيعات والتكلفة والربح والهامش لكل صنف في الفترة المحددة.','Sales, cost, profit and margin by product for the selected period.']},
  counts:{title:['الجرد والتالف','Stock counts and damage'],description:['الجرد المسجّل وأحداث التالف في الفترة المحددة.','Posted stock counts and damage events in the selected period.']}};
const action=(text,{tone='quiet',glyph,id,onclick}={})=>h('button',{type:'button',class:'rdp-action '+tone,id,onclick},glyph?icon(glyph):null,text);
// One themed chooser for Classic navigation and filters, with native dialog focus and dismissal.
export function classicChoicePicker({copy,base,triggerId,labelText,title,choices,selected,onPick,attrName,current='true',fallback=labelText,fieldClass=''}){
  const {node:N,attr}=copy;
  const label=h('span',{class:'rdp-choice-label',id:base+'-label'},N(...labelText));
  const value=h('span',{id:base+'-value'});
  const close=attr(action(null,{tone:'outline',glyph:'x',onclick:()=>sheet.close()}),'aria-label','إغلاق','Close');close.autofocus=true;
  const options=h('div',{class:'mk-dock-menu-links rdp-report-choices'});
  const sheet=h('dialog',{id:base+'-picker',class:'mk-dock-menu rdp-report-picker noprint','aria-labelledby':base+'-picker-title'},
    h('header',{class:'mk-dock-menu-head'},h('h2',{id:base+'-picker-title'},N(...title)),close),options);
  const trigger=h('button',{id:triggerId,class:'rdp-report-trigger',type:'button','aria-labelledby':label.id+' '+value.id,'aria-haspopup':'dialog','aria-controls':sheet.id,'aria-expanded':'false',onclick:()=>{
    if(sheet.open)return;sheet.showModal();trigger.setAttribute('aria-expanded','true');sheet.scrollTop=0;close.focus({preventScroll:true});
  }},value,icon('chevron-down'));
  const render=()=>{
    const key=selected(),choice=choices.find(([id])=>id===key);
    value.replaceChildren(N(...(choice?choice.slice(1,3):fallback)));
    options.replaceChildren(...choices.map(([id,ar,en,glyph])=>h('button',{type:'button',[attrName]:id,'aria-current':id===key?current:null,onclick:()=>{
      sheet.close();if(id!==key){onPick(id);if(selected()!==key)render();}
    }},icon(glyph),h('span',{},N(ar,en)),id===key?icon('check'):null)));
  };
  sheet.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');if(trigger.isConnected)trigger.focus({preventScroll:true});});
  sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();});
  render();return {field:h('div',{class:('rdp-field rdp-report-field '+fieldClass).trim()},label,trigger),sheet};
}
// Use the existing field value and its change handlers; the OS select is never opened or exposed.
function classicEntityPicker({N,bind,input,kind}){
  const base=input.id,product=kind==='product';
  const label=h('span',{id:base+'-label'},product?N('الصنف','Product'):N('الطرف','Account'));
  const value=h('bdi',{id:base+'-value',dir:'auto'});
  const fallback=()=>product?(currentLanguage()==='en'?'Choose a product':'اختَر الصنف'):(currentLanguage()==='en'?'Choose account':'اختَر الطرف');
  const refresh=()=>{value.textContent=input.value?input.selectedOptions[0]?.textContent||fallback():fallback();};
  const close=action(null,{tone:'outline',glyph:'x',onclick:()=>sheet.close()});close.autofocus=true;
  const search=h('input',{id:base+'-query',type:'search',autocomplete:'off',dir:'auto'});
  const options=h('div',{class:'mk-dock-menu-links rdp-report-choices rdp-entity-options'});
  const heading=h('h2',{id:base+'-title'},product?N('اختَر الصنف','Choose a product'):N('اختَر الطرف','Choose account'));
  const sheet=h('dialog',{id:base+'-sheet',class:'mk-dock-menu rdp-report-picker rdp-entity-picker noprint','aria-labelledby':heading.id},
    h('header',{class:'mk-dock-menu-head'},heading,close),h('div',{class:'rdp-entity-search'},h('label',{for:search.id},product?N('ابحث باسم الصنف','Search products by name'):N('ابحث باسم الطرف','Search accounts by name')),search),options);
  const currentText=(ar,en)=>currentLanguage()==='en'?en:ar;
  const match=s=>s.trim().toLocaleLowerCase();
  const draw=()=>{
    const needle=match(search.value),items=[...input.options].filter(x=>!x.disabled&&(!needle||x.value&&match(x.textContent).includes(needle)));
    options.replaceChildren(...(items.length?items.map(option=>h('button',{type:'button','data-entity-choice':option.value,'aria-pressed':String(option.value===input.value),
      onclick:()=>{const changed=input.value!==option.value;input.value=option.value;refresh();sheet.close();if(changed)input.dispatchEvent(new Event('change',{bubbles:true}));}},icon(product?'package':'users'),h('bdi',{dir:'auto'},option.value?option.textContent:fallback()),option.value===input.value?icon('check'):null)):
      [datedNotice(currentText('ما في نتائج.','No results.'),'empty')]));
  };
  const trigger=h('button',{id:base+'-open',class:'rdp-report-trigger',type:'button','aria-labelledby':label.id+' '+value.id,'aria-haspopup':'dialog','aria-controls':sheet.id,'aria-expanded':'false',onclick:()=>{
    if(sheet.open)return;search.value='';draw();sheet.showModal();trigger.setAttribute('aria-expanded','true');sheet.scrollTop=0;close.focus({preventScroll:true});
  }},value,icon('chevron-down'));
  sheet.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');if(trigger.isConnected)trigger.focus({preventScroll:true});});
  sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();});
  close.setAttribute('aria-label',currentText('إغلاق','Close'));search.addEventListener('input',draw);input.addEventListener('change',refresh);input.addEventListener('selectionlabel',refresh);input.hidden=true;
  bind(()=>{refresh();close.setAttribute('aria-label',currentText('إغلاق','Close'));if(sheet.open)draw();});
  return h('div',{class:'rdp-picker'},h('div',{class:'rdp-field rdp-report-field'},label,trigger),input,sheet);
}
export function datedNotice(text,phase){return h('p',{class:'rdp-notice',dataset:{phase},role:['failed','denied'].includes(phase)?'alert':'status'},icon(phase==='offline'?'triangle-alert':['failed','denied'].includes(phase)?'circle-x':'info'),h('span',{},text));}
export function classicReportExportMenu({N,exportRows,print}){
  const caption=()=>N('تصدير التقرير','Export report');
  const closeMenu=()=>{if(sheet.open)sheet.close();};
  const close=action(null,{tone:'outline',glyph:'x',id:'classic-report-export-close',onclick:closeMenu});
  close.append(h('span',{class:'classic-export-visually-hidden'},N('إغلاق','Close')));close.autofocus=true;
  const makeChoice=(text,id,glyph,fn)=>action(text,{id,glyph,tone:'outline',onclick:()=>{closeMenu();fn();}});
  const choices=[
    makeChoice('Excel','exp-xlsx','layout-grid',()=>exportRows('xlsx')),
    makeChoice('CSV','exp-csv','list',()=>exportRows('csv')),
    makeChoice(N('طباعة / حفظ PDF','Print / Save PDF'),'exp-pdf','printer',print)];
  const sheet=h('dialog',{id:'classic-report-export-menu','aria-labelledby':'classic-report-export-title',class:'mk-dock-menu mse-export-menu classic-export-menu noprint'},
    h('header',{class:'mk-dock-menu-head'},h('h2',{id:'classic-report-export-title'},caption()),close),h('div',{class:'mk-dock-menu-links mse-export-options classic-export-choices'},choices));
  const trigger=action(caption(),{tone:'outline',glyph:'download',id:'classic-report-export-trigger',onclick:()=>{if(sheet.open)return;sheet.showModal();trigger.setAttribute('aria-expanded','true');close.focus({preventScroll:true});}});
  trigger.setAttribute('aria-controls',sheet.id);trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');
  sheet.addEventListener('close',()=>{if(sheet.open)return;trigger.setAttribute('aria-expanded','false');if(trigger.isConnected&&!trigger.disabled)trigger.focus({preventScroll:true});});
  sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeMenu();});
  return {trigger,sheet};
}
const reportActions=({N,run,menu})=>h('div',{class:'rdp-toolbar classic-export-actions'},
  action(N('عرض','Show report'),{tone:'primary',glyph:'chart-bar',id:'run-report',onclick:run}),menu.trigger,menu.sheet);
export function classicSnapshotActions({N,run,menu,out}){
  return h('div',{class:'rdp-content'},h('div',{class:'rdp-config noprint'},reportActions({N,run,menu})),out);
}
export function classicIntegrityResult({ok,T}){
  return h('div',{class:'rdp-integrity-result',id:'integrity-result',dataset:{status:ok?'ok':'warn'}},
    h('span',{class:'rdp-mark','aria-hidden':'true'},icon(ok?'circle-check':'triangle-alert')),
    h('div',{},h('h2',{},ok?T('الفحص سليم','Check passed'):T('الفحص كشف خللاً','A check failed')),
      h('p',{},ok?T('ميزان المراجعة متوازن، والمخزون في الدفتر يطابق الحركات ضمن حدود الفحص، وما في دفعات سالبة.','No differences beyond the check limits. The ledger and inventory movements agree, and no batch is negative.'):T('راجع قيم الفحص أدناه.','Review the values below.'))));
}
export function datedPeriodControls({N,bind,from,to,secondFrom,secondTo,quickDates,onPeriodChange,autoRunShortcut=false,run}){
  const comparable=!!(secondFrom&&secondTo);
  const selected=h('bdi',{class:'rdp-period-value',id:'rdp-period-value'}),selectedSecond=comparable?h('bdi',{class:'rdp-period-value',id:'rdp-period-second-value'}):null;
  const refresh=()=>{const label=(a,b)=>purchaseRangeLabel(a,b,currentLanguage());selected.textContent=label(from.value,to.value);if(selectedSecond)selectedSecond.textContent=label(secondFrom.value||from.value,secondTo.value||to.value);};
  const get=()=>({from:from.value,to:to.value,...(comparable&&{f2:secondFrom.value,t2:secondTo.value})});
  const copy=(ar,en)=>currentLanguage()==='en'?en:ar;
  const filter=reportFilters({title:()=>comparable?copy('فترتا المقارنة','Comparison periods'):copy('الفترة','Date range'),locale:currentLanguage,
    get,defaults:()=>({...filterDefault(),...(comparable&&{f2:'',t2:''})}),quickDates,extraDate:comparable,optionalSecond:comparable,inAppChoices:true,
    onApply:(next,choice)=>{const old=get(),changed=Object.keys(old).some(key=>old[key]!==next[key]);from.value=next.from;to.value=next.to;if(comparable){secondFrom.value=next.f2;secondTo.value=next.t2;}refresh();if(autoRunShortcut&&choice?.shortcut)return run();if(changed)return onPeriodChange();}});
  const filterButton=filterAction(comparable?N('تحديد الفترتين','Set comparison periods'):N('تحديد الفترة','Set date range'),filter.open,'rdp-filter-period','funnel');
  const controls=h('div',{class:'rdp-period-block'+(comparable?' rdp-comparison-periods':'')},
    comparable?h('div',{},h('span',{},N('الفترة الأولى','First period')),selected,h('span',{},N('الفترة الثانية','Second period')),selectedSecond):h('div',{},h('span',{},N('الفترة','Date range')),selected),filterButton);
  from.type=to.type='hidden';if(comparable)secondFrom.type=secondTo.type='hidden';refresh();bind(refresh);
  return [from,to,secondFrom,secondTo,controls,filter.sheet];
}
export function datedActions({N,bind,from,to,secondFrom,secondTo,quickDates,onPeriodChange,autoRunShortcut=false,run,menu,out,product}){
  const dateControls=datedPeriodControls({N,bind,from,to,secondFrom,secondTo,quickDates,onPeriodChange,autoRunShortcut,run});
  return h('div',{class:'rdp-content'},h('div',{class:'rdp-config noprint'},product?classicEntityPicker({N,bind,input:product,kind:'product'}):null,dateControls,reportActions({N,run,menu})),out);
}
export function classicStatementControls({N,bind,party,from,to,quickDates,reset,run,exportTrigger,out}){
  const dates=datedPeriodControls({N,bind,from,to,quickDates,onPeriodChange:reset});
  return [h('div',{class:'rdp-config noprint'},classicEntityPicker({N,bind,input:party,kind:'account'}),dates,
    h('div',{class:'rdp-toolbar mse-actions'},run,exportTrigger)),out];
}
export {action as datedPaperAction};
export function datedLineDetails({base,parts,unitCost,T}){
  const format=n=>h('bdi',{dir:'ltr'},fmt(n,6));
  return h('div',{class:'rdp-line-details'},
    h('span',{class:'rdp-base-unit'},T('وحدة الأساس','Base unit'),base?[': ',h('bdi',{dir:'auto'},base)]:null),
    unitCost!==null?h('span',{class:'rdp-unit-price'},T('متوسط تكلفة وحدة الأساس وقت العملية','Posted average cost per base unit'),': ',unitCost>0&&unitCost<0.000001?h('bdi',{dir:'ltr'},'<0.000001'):format(unitCost)):null,
    parts?.length&&parts.every(p=>p.name)?h('span',{class:'rdp-entered-units'},T('العدّ المسجّل','Recorded count'),': ',parts.map((p,i)=>[i?' · ':null,h('span',{class:'rdp-part-quantity'},format(p.qty),' ',h('bdi',{dir:'auto'},p.name))])):null);
}
export function datedFinanceResults({label,metrics,table}){
  return h('div',{class:'rdp-results rdp-finance-results'},
    h('dl',{class:'rdp-finance-metrics','aria-label':label},metrics.map(([title,value,,glyph])=>
      h('div',{class:'rdp-finance-metric'},h('dt',{},h('span',{class:'rdp-mark','aria-hidden':'true'},icon(glyph)),title),h('dd',{},h('bdi',{dir:'ltr'},value))))),
    table);
}
export function datedPerformanceMetrics({heading,metrics,theme}){
  return h('section',{class:'rdp-performance-section',dataset:{tone:theme}},heading?h('h2',{},heading):null,
    h('dl',{class:'rdp-performance-values'},metrics.map(([title,value,glyph])=>
      h('div',{},h('dt',{},h('span',{class:'rdp-mark','aria-hidden':'true'},icon(glyph)),title),h('dd',{},h('bdi',{dir:'ltr'},value))))));
}
export function datedRecordTable({labels,rows,empty,title,titleId,primary,kind='package',wide=[],badges=[],nowrap=[],details=null,precision=3}){
  const format=(value,i)=>typeof value==='number'?h('bdi',{dir:'ltr'},fmt(value,precision)):value==null||value===''?'':h('bdi',{dir:i===primary?'auto':null},String(value));
  const line=(cols,rowIndex)=>h('tr',{role:'row'},cols.map((value,i)=>i===primary?h('th',{role:'rowheader',scope:'row',class:'rdp-name'},h('div',{},kind?h('span',{class:'rdp-mark','aria-hidden':'true'},icon(kind)):null,h('div',{class:'rdp-name-copy'},format(value,i),details?.[rowIndex]||null))):h('td',{role:'cell',class:[wide.includes(i)?'rdp-wide':'',badges.includes(i)&&value===''?'rdp-empty-badge':'',nowrap.includes(i)||typeof value==='number'?'rdp-nowrap':''].filter(Boolean).join(' ')},h('span',{class:'rdp-field-name','aria-hidden':'true'},labels[i]),badges.includes(i)&&value!==''?h('span',{class:'rdp-detail-badge'},format(value,i)):format(value,i))));
  const table=h('div',{class:'rdp-table-shell'},h('table',{role:'table','aria-labelledby':titleId},h('thead',{role:'rowgroup'},h('tr',{role:'row'},labels.map(label=>h('th',{scope:'col',role:'columnheader'},label)))),h('tbody',{role:'rowgroup'},rows.map(line))));
  return h('section',{class:'rdp-table-part'},h('h2',{id:titleId},title),rows.length?table:datedNotice(empty,'empty'));
}
export function datedClassicShell({key,ctx,company,copy,list,report,applyTheme,reference=null,title=null,extraClass=''}){
  const {node:N,attr,bind,mount}=copy,info=kindInfo[key];
  const element=h('div',{class:['mk-purchase','mk-classic-dated-paper',extraClass].filter(Boolean).join(' '),dataset:{reportKey:key}});
  const more=pilotMore(currentLanguage(),ctx),nav=pilotNav('more',currentLanguage(),e=>more.openMore(e.currentTarget));
  nav.querySelector('button').setAttribute('aria-current','page');
  const theme=attr(action(null,{tone:'outline',glyph:'moon',onclick:()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(next);try{localStorage.setItem('theme',next);}catch{}paintTheme();}}),'aria-label','تبديل الوضع الداكن','Toggle dark mode');
  function paintTheme(){theme.replaceChildren(icon(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}
  const brand=h('header',{class:'mp-brandbar'},h('div',{class:'mp-brand'},h('span',{class:'mp-brand-mark','aria-hidden':'true'},mikyalMark()),h('div',{},h('strong',{},N('مكيال','Mikyal')),company?.name?h('small',{},h('bdi',{},company.name)):null)),theme);
  const glyphs={summary:'chart-bar',compare:'chart-bar',profit:'chart-bar',stock:'layers',debts:'users',statement:'clipboard-list',cash:'wallet',expenses:'receipt',counts:'clipboard-list',people:'users',item:'package',integrity:'shield-check'};
  const {field:chooser,sheet}=classicChoicePicker({copy,base:'rdp-report',triggerId:'rdp-report-select',labelText:['التقرير','Report'],title:['اختَر التقرير','Choose a report'],
    choices:list.map(([id,ar,en])=>[id,ar,en,glyphs[id]]),selected:()=>key,onPick:id=>{location.hash='#/reports/classic/'+id;},attrName:'data-report-choice',current:'page',fallback:info.title});
  const back=h('a',{href:'#/reports',class:'rdp-action '+(key==='statement'?'outline':'quiet')+' rdp-back noprint'},icon('left'),N('كل التقارير','All reports'));
  const main=h('main',{class:'mp-body rdp-body'},reference?h('div',{class:'rdp-route-links noprint'},back,reference):back,h('header',{class:'rdp-title'},h('p',{},N('تقارير مكيال','Mikyal reports')),h('h1',{},title||N(...info.title)),h('p',{},N(...info.description))),list.length?h('div',{class:'rdp-picker noprint'},chooser):null,report);
  element.append(brand,main,h('div',{class:'mp-dock'},nav),more,sheet);bind(()=>{paintTheme();nav.refreshLabels(currentLanguage());});mount(element);return element;
}
