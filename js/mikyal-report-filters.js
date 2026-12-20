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
export function reportFilters({title='تصفية وفرز',get,onApply,defaults,dimensions=()=>[],dated=true,extraDate=false}){
  const form=h('form',{class:'mp-period-fields'});
  const sheet=h('dialog',{class:'mp-picker-sheet mp-report-filter-sheet',dir:'rtl','aria-labelledby':'mp-report-filter-title'},
    h('header',{},h('h2',{id:'mp-report-filter-title'},title),filterAction('إلغاء',()=>sheet.close(),null,'x')),form);
  function open(){
    const current=get(),boxes=new Map(),note=h('p',{class:'mp-register-error',role:'alert'}),fields=[];
    const renderDates=(fromKey,toKey,label,allowSingle)=>{
      const from=h('input',{id:'filter-'+fromKey,type:'date',value:current[fromKey],required:true}),to=h('input',{id:'filter-'+toKey,type:'date',value:current[toKey],required:true});
      const toWrap=field(to.id,'إلى',to),fromWrap=field(from.id,'من',from);
      const mode=h('select',{id:'filter-mode'},opts([['range','فترة'],['day','يوم محدد']],current[fromKey]===current[toKey]?'day':'range'));
      const update=()=>{toWrap.hidden=allowSingle&&mode.value==='day';to.required=!toWrap.hidden;fromWrap.firstChild.textContent=toWrap.hidden?'التاريخ':'من';};
      mode.addEventListener('change',update);update();
      boxes.set(fromKey,()=>from.value);boxes.set(toKey,()=>toWrap.hidden?from.value:to.value);
      return h('div',{class:'mp-report-date-group'},extraDate?h('strong',{},label):null,allowSingle?field(mode.id,'طريقة اختيار التاريخ',mode):null,h('div',{class:'mp-profile-period-pair'},fromWrap,toWrap));
    };
    if(dated)fields.push(renderDates('from','to','الفترة الأولى',!extraDate));if(extraDate)fields.push(renderDates('f2','t2','الفترة الثانية',false));
    for(const [key,label,values] of dimensions()){
      const id='filter-'+key,select=h('select',{id},opts(values,current[key]));fields.push(field(id,label,select));boxes.set(key,()=>select.value);
    }
    const clear=filterAction('إعادة الضبط',()=>{onApply(defaults());sheet.close();},'report-filter-reset','refresh-cw');
    form.replaceChildren(...fields,note,h('div',{class:'mp-report-export-actions'},h('button',{type:'submit',class:'btn mp-primary',id:'report-filter-apply'},'تطبيق'),clear));
    form.onsubmit=e=>{
      e.preventDefault();const next={...current,...Object.fromEntries([...boxes].map(([k,read])=>[k,read()]))};
      if(dated&&!statementRange(next.from,next.to)||extraDate&&!statementRange(next.f2,next.t2)){note.textContent='اختَر تاريخ بداية قبل أو نفس تاريخ النهاية.';return;}
      onApply(next);sheet.close();
    };
    if(!sheet.open)sheet.showModal();
  }
  return {sheet,open};
}
