import {formAction} from './mikyal-action-feedback.js';
import {h,monthStart,today} from './util.js';
import {iconEl as icon} from './icons.js';
import {statementRange} from './mikyal-product-range.js';

export const filterAction=(label,fn,id,glyph='funnel')=>h('button',{class:'mp-outline',type:'button',id,onclick:fn},icon(glyph),label);
// On-page report actions are not an export or filter sheet footer.
export function reportToolbar(scope,...buttons){
  const actions=buttons.filter(Boolean);
  return h('div',{class:'mp-report-toolbar'+(scope?' has-scope':'')},scope,
    h('div',{class:'mp-report-toolbar-actions'+(actions.length===1?' is-single':''),role:'group','aria-label':'إجراءات التقرير'},...actions));
}
export const filterDefault=()=>({from:monthStart(),to:today()});
export const filterDateLabel=({from,to})=>from===to?from:`${from} إلى ${to}`;
export const filterChip=(label,value)=>h('span',{class:'mp-report-chip'},label?label+' · ':null,h('bdi',{},value));
const field=(id,label,input)=>h('label',{for:id},label,input);
const opts=(choices,current)=>choices.map(([key,text])=>h('option',{value:key,selected:key===current},text));
// Classic uses the app's themed buttons for short, finite choices. The modern filter keeps its existing controls.
function classicChoices(id,label,choices,value){
  const control=h('input',{id,type:'hidden',value}),title=h('span',{id:id+'-label'},label);
  const buttons=choices.map(([key,name])=>h('button',{type:'button',class:'mp-outline','data-date-choice':key,onclick:()=>{
    if(control.value===key)return;control.value=key;control.dispatchEvent(new Event('change'));
  }},name));
  const refresh=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(control.value===choices[i][0])));
  refresh();
  return {control,refresh,element:h('div',{class:'mp-classic-period-choice',role:'group','aria-labelledby':title.id},title,control,h('div',{},buttons))};
}
export function reportFilters({title,get,onApply,defaults,dimensions=()=>[],quickDates=null,dated=true,extraDate=false,optionalSecond=false,inAppChoices=false,locale=()=>'ar'}){
  const T=(ar,en)=>locale()==='en'?en:ar;
  const form=h('form',{class:'mp-period-fields'});
  const sheet=h('dialog',{class:'mp-picker-sheet mp-report-filter-sheet'+(inAppChoices?' mp-classic-period-sheet':''),dir:'rtl','aria-labelledby':'mp-report-filter-title'},
    h('header',{},h('h2',{id:'mp-report-filter-title'}),filterAction('',()=>sheet.close(),null,'x')),form);
  function open(){
    sheet.lang=locale();sheet.dir=sheet.lang==='en'?'ltr':'rtl';sheet.querySelector('h2').textContent=typeof title==='function'?title():title||T('تصفية وفرز','Filter and sort');sheet.querySelector('header button').lastChild.textContent=T('إلغاء','Cancel');
    const current=get(),boxes=new Map(),note=h('p',{class:'mp-register-error',role:'alert'}),fields=[];
    const renderDates=(fromKey,toKey,label,allowSingle,optional=false)=>{
      const from=h('input',{id:'filter-'+fromKey,type:'date',value:current[fromKey],required:!optional}),to=h('input',{id:'filter-'+toKey,type:'date',value:current[toKey],required:!optional});
      const toWrap=field(to.id,T('إلى','To'),to),fromWrap=field(from.id,T('من','From'),from);
      const modeOptions=[['range',T('فترة','Date range')],['day',T('يوم محدد','Single day')]],modeValue=current[fromKey]===current[toKey]?'day':'range';
      const modePicker=inAppChoices&&classicChoices('filter-mode',T('طريقة اختيار التاريخ','Date selection'),modeOptions,modeValue);
      const mode=modePicker?modePicker.control:h('select',{id:'filter-mode'},opts(modeOptions,modeValue));
      const update=()=>{toWrap.hidden=allowSingle&&mode.value==='day';to.required=!optional&&!toWrap.hidden;fromWrap.firstChild.textContent=toWrap.hidden?T('التاريخ','Date'):T('من','From');modePicker?.refresh?.();};
      mode.addEventListener('change',update);update();
      boxes.set(fromKey,()=>from.value);boxes.set(toKey,()=>toWrap.hidden?from.value:to.value);
      const quickOptions=allowSingle&&quickDates?quickDates().map(([key,label])=>[key,label]):null;
      const quickPicker=inAppChoices&&quickOptions&&classicChoices('filter-quick-dates',T('اختصارات الفترة','Quick dates'),quickOptions,'');
      const quick=quickPicker?quickPicker.control:quickOptions&&h('select',{id:'filter-quick-dates'},opts([['',T('اختَر اختصاراً','Choose a shortcut')],...quickOptions],''));
      if(quick)quick.addEventListener('change',()=>{const preset=quickDates().find(([key])=>key===quick.value);if(!preset)return;[from.value,to.value]=preset[2]();mode.value=from.value===to.value?'day':'range';update();quickPicker?.refresh?.();});
      if(quick)for(const control of [mode,from,to])control.addEventListener('change',()=>{quick.value='';quickPicker?.refresh?.();});
      return h('div',{class:'mp-report-date-group'},extraDate?h('strong',{},label):null,optional?h('p',{class:'mp-compare-fallback'},T('أي تاريخ تتركه فارغاً يأخذ التاريخ المقابل من الفترة الأولى.','Leave either date blank to use its matching date from the first period.')):null,quick?(quickPicker?quickPicker.element:field(quick.id,T('اختصارات الفترة','Quick dates'),quick)):null,allowSingle?(modePicker?modePicker.element:field(mode.id,T('طريقة اختيار التاريخ','Date selection'),mode)):null,h('div',{class:'mp-profile-period-pair'},fromWrap,toWrap));
    };
    if(dated)fields.push(renderDates('from','to',T('الفترة الأولى','First period'),!extraDate||optionalSecond));if(extraDate)fields.push(renderDates('f2','t2',T('الفترة الثانية','Second period'),false,optionalSecond));
    for(const [key,label,values] of dimensions()){
      const id='filter-'+key,select=h('select',{id},opts(values,current[key]));fields.push(field(id,label,select));boxes.set(key,()=>select.value);
    }
    const finish=reading=>reading&&typeof reading.then==='function'?reading.then(()=>sheet.close()):sheet.close();
    const clear=filterAction(T('إعادة الضبط','Reset'),()=>finish(onApply(defaults())),'report-filter-reset','refresh-cw');
    form.replaceChildren(...fields,note,h('div',{class:'mp-report-export-actions'},h('button',{type:'submit',class:'btn mp-primary',id:'report-filter-apply'},T('تطبيق','Apply')),clear));
    form.onsubmit=formAction(e=>{
      e.preventDefault();const next={...current,...Object.fromEntries([...boxes].map(([k,read])=>[k,read()]))};
      if(dated&&!statementRange(next.from,next.to)||extraDate&&!statementRange(next.f2||(optionalSecond?next.from:''),next.t2||(optionalSecond?next.to:''))){note.textContent=T('اختَر تاريخ بداية قبل أو نفس تاريخ النهاية.','The start date must be on or before the end date.');return;}
      return finish(onApply(next,{shortcut:!!form.querySelector('#filter-quick-dates')?.value}));
    });
    if(!sheet.open)sheet.showModal();
    if(inAppChoices){sheet.scrollTop=0;sheet.querySelector('header button').focus({preventScroll:true});}
  }
  return {sheet,open};
}
