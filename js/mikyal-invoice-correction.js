import {h,uuid} from './util.js';
import {iconEl as icon} from './icons.js';
import {verifiedStockCatalog} from './mikyal-stock.js';
import {kinds,amt,bdi,note,action,inset,val,link,findPath,invoicePath,correctionsShell,viewDate,stringOk} from './mikyal-invoice-finder.js';
import {goodId,amountOk,verifiedRange,readCorrectionInvoice,editSource,restriction,summarizeEdit,allocationRows,confirmedRevision} from './mikyal-correction-data.js';
const why={
 consumed:['لا يمكن تعديل فاتورة الشراء','جزء من بضاعة الفاتورة انباع أو طلع من المخزون، فما في تعديل مباشر، حتى للسعر.','اعرض تفاصيل الفاتورة وراجع الحركة المرتبطة دون تغيير السجل.'],
 return:['التعديل متوقف بسبب مرتجع','في مرتجع مسجّل على الفاتورة. طلب التعديل ما بيلغي المرتجع.','راجع المرتجع قبل ما تكمل.'],
 stale:['هذه ليست النسخة الحالية','الفاتورة تغيّرت. افتح آخر نسخة عشان ما تعدّل النسخة القديمة.','النسخة الأصلية محفوظة للقراءة.'],
 permission:['التعديل غير متاح','عشان تفتح آخر نسخة وتعدّلها، بدك إنترنت وصلاحية التعديل والتسجيل.','غياب الاتصال أو الصلاحية لا يغيّر الفاتورة ولن يظهر كنجاح.'],
 inactive:['التعديل غير متاح','هاي الفاتورة مش منشورة بنسخة حالية.','افتح الفاتورة الحالية أو راجع السجل.'],
 adjustment:['التعديل يحتاج مراجعة','على فاتورة الشراء خصم مورد مستقل أو مصاريف توريد موزّعة.','التعديل ما بنقل هالقيود تلقائياً. راجعها قبل ما تغيّر الفاتورة.'],
 changed:['التعديل غير متاح','الفاتورة أو الدفعات أو بيانات الأصناف تغيّرت بعد فتح المعاينة.','افتح التعديل من جديد وراجع الأرقام قبل التسجيل.'],
 source:['التعديل غير متاح','ما قدرنا نتحقق من الفاتورة والأرقام اللازمة للتصحيح.','جرّب مرة ثانية أو راجع تفاصيل الفاتورة قبل التعديل.'],
};
const numberFormat=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const qty=n=>bdi(numberFormat.format(Number(n)));
const empty=text=>h('p',{class:'mp-register-blank',role:'status'},text);
const totals=(...items)=>h('dl',{class:'mp-metrics'},items);
const ledger=(...items)=>h('dl',{class:'mp-detail-rows'},items);
const tiles=(...items)=>h('div',{class:'mp-archive-list'},items);
const billRow=(title,label,total,glyph='package')=>h('div',{class:'mp-archive-row mp-inv-report-row'},h('span',{class:'mp-bill-mark'},icon(glyph)),h('span',{class:'mp-bill-who'},h('strong',{},title),h('small',{},label)),h('span',{class:'mp-archive-amount'},h('strong',{},total)));
const backSafe=(path,kind)=>typeof path==='string'&&new RegExp('^#/invoices/'+kind+'(?:\\?[^#]{0,420})?$').test(path)?path:findPath(kind);
const changeError=code=>({HAS_RETURNS:'return',PURCHASE_CONSUMED:'consumed',ALREADY_EDITED:'stale',EDIT_CONFLICT:'changed',INVALID_INVOICE:'changed',FORBIDDEN:'permission',BACKDATE_PERMISSION_REQUIRED:'permission'})[code];
const listSelect=(tbl,filters,select,opts)=>select(tbl,new URLSearchParams(filters).toString(),opts);
export function mountInvoiceCorrection({ctx,business,kind,id,mode,params,active,mayEdit,canFinance,canCost,canAllocation,applyTheme,read,select,submit,existing}){
  const {frame,header,body,dock,more}=correctionsShell({ctx,business,applyTheme,modifier:'mk-invoice-correction-page',currentKind:kind});
  const life=new AbortController(),signal=life.signal,back=backSafe(params.get('back'),kind),content=h('div',{class:'mp-correction-content'}),sticky=h('div',{class:'mp-dock-action'});
  const leave=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period mp-edit-leave',dir:'rtl','aria-labelledby':'mp-edit-leave-title'});
  const dirtyNote=h('p',{class:'muted mp-edit-dirty',role:'status',hidden:true},'في تغييرات ما انحفظت · على هذا الجهاز فقط');
  const review=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period',dir:'rtl','aria-labelledby':'mp-edit-confirm-title'});
  let inv=null,verified=null,done=false,dirty=false,sending=false,awaiting=false,tracked='',serviceRefresh=null,check;
  const here=()=>!signal.aborted&&active(kind);
  const opts=()=>({signal:AbortSignal.any([signal,AbortSignal.timeout(12500)])});
  const invoiceLink=(view,key=id)=>invoicePath(view,kind,key,back);
  const classic=key=>'#/'+kinds[kind].legacy+'/detail/'+encodeURIComponent(key);
  const go=(title,target,glyph)=>link(title,target,glyph);
  const navBack=(to=origin||back,text=origin?'تفاصيل فاتورة الشراء':'الفواتير')=>h('a',{class:'mp-text-btn mp-sp-back mp-correction-link',href:to},icon('left'),'رجوع ',h('span',{},' · '+text));
  const origin=mode==='edit'&&kind==='purchase'&&params.get('origin')==='purchase-detail'?classic(id):'';
  const money=(value,ccy=inv?.meta.currency_code||business.currency)=>amt(ccy,value);
  const docText=()=>inv?[bdi(inv.doc_no),' · ',inv.party??'بيع نقدي']:null;
  const title=(head,desc,backTo,backText)=>header.replaceChildren(navBack(backTo,backText),h('h1',{},head),h('p',{class:'muted'},desc));
  const readInvoice=(key=id,limit=opts())=>readCorrectionInvoice({read,select,business:business.id,kind,id:key,opts:limit});
  const getEdit=(key=id,limit=opts())=>read('get_invoice_for_edit',{p_business:business.id,p_kind:kind,p_id:key},limit);
  const mutable=()=>here()&&navigator.onLine&&mayEdit(kind);
  body.append(content);dock.prepend(sticky);frame.append(review,leave);
  const markDirty=()=>{dirty=true;dirtyNote.hidden=false;};
  const clearDirty=()=>{dirty=false;dirtyNote.hidden=true;};
  function showBlock(reason){
    if(!here())return;clearDirty();awaiting=false;sending=false;sticky.replaceChildren();if(review.open)review.close();const msg=why[reason]||why.source;title(msg[0],docText()||'صلاحية أو اتصال');
    content.replaceChildren(...[note(msg[1],'warn'),h('p',{class:'muted'},msg[2]),inv?.meta?.superseded_by?go('افتح النسخة الحالية',invoiceLink('current',inv.meta.superseded_by),'receipt'):null,inv?go('عرض تفاصيل الفاتورة',classic(inv.id),'file-text'):null,reason==='changed'||reason==='source'||reason==='permission'?action('أعد التحقق',load):null].filter(Boolean));
  }
  function renderCurrent(){
    const sale=kind==='sale',state=restriction(inv),old=state==='stale';title([sale?'فاتورة بيع ':'فاتورة شراء ',bdi(inv.doc_no)],[inv.party??'بيع نقدي',' · ',viewDate(inv.date),' · ',old?'نسخة سابقة':state==='inactive'?'فاتورة غير منشورة':'النسخة الحالية']);
    const groups=[totals(val(old?'إجمالي النسخة المحفوظة':'إجمالي الفاتورة',money(inv.total)),val('المتبقي حسب السجل',money(inv.outstanding))),tiles(inv.items.map(r=>billRow(r.name,[qty(r.qty),' ',r.unit,' · سعر الوحدة ',money(r.price)],money(r.total)))),inset('تصحيح موثّق',state?null:h('a',{class:'btn mp-primary mp-current-primary',href:invoiceLink('edit')},icon('file-text'),'تعديل السعر والكمية والوحدة'),h('p',{class:'muted'},old?'النسخة الأصلية محفوظة للقراءة فقط.':'التعديل حسب الصلاحية. تبقى النسخة الأصلية محفوظة في السجل.'),old?go('افتح النسخة الحالية',invoiceLink('current',inv.meta.superseded_by),'receipt'):null),inset('سجل الفاتورة',go('سجل التعديلات',invoiceLink('history'),'file-text'),go('تفاصيل الفاتورة والطباعة والعمليات',classic(id),'receipt'))];
    if(kind==='purchase'&&stringOk(inv.supplier_invoice_no))groups.splice(1,0,ledger(val('مرجع المورد',bdi(inv.supplier_invoice_no))));
    content.replaceChildren(...groups);
  }
  function validLog(r){return r&&Number.isInteger(r.revision_no)&&r.revision_no>0&&typeof r.edited_at==='string'&&Number.isFinite(Date.parse(r.edited_at))&&stringOk(r.reason)&&goodId(r.original_invoice_id)&&goodId(r.replacement_invoice_id)&&amountOk(r.old_total)&&amountOk(r.new_total);}
  async function renderHistory(){
    title('سجل التعديلات',[bdi(inv.doc_no),' · النسخة السابقة للقراءة فقط.'],invoiceLink('current'),'الفاتورة');content.replaceChildren(empty('جارٍ تحميل سجل التعديلات…'));
    const old=inv.meta.superseded_by;const root=old?inv.doc_no.replace(/~[1-9][0-9]*$/,''):inv.doc_no;
    let rows,cat=null;
    if(canCost()){
      const [data,catalog]=await Promise.all([read('list_invoice_revisions',{p_business:business.id,p_kind:kind,p_doc_no:root},opts()),read('sync_pull',{p_business:business.id},opts()).catch(()=>null)]);rows=data;
      try{cat=verifiedStockCatalog(catalog,business.id);}catch{}
    }else{
      const result=await listSelect('invoice_revisions',{select:'business_id,doc_kind,doc_no,revision_no,edited_at,reason,original_invoice_id,replacement_invoice_id,old_total:diff->>old_total,new_total:diff->>new_total',business_id:'eq.'+business.id,doc_kind:'eq.'+kind,doc_no:'eq.'+root,order:'revision_no.asc',limit:'1000'},select,opts());
      if(!Array.isArray(result)||result.length>=1000||result.some(x=>x.business_id!==business.id||x.doc_kind!==kind||x.doc_no!==root))throw Error('EDIT_HISTORY_SCOPE');rows=result;
    }
    if(!here())return;if(!Array.isArray(rows)||!rows.every(validLog))throw Error('EDIT_HISTORY_UNAVAILABLE');
    if(!rows.length){if(inv.meta.edit_revision>0||inv.meta.supersedes||inv.meta.superseded_by)throw Error('EDIT_HISTORY_MISSING');content.replaceChildren(empty('ما في تعديلات مسجّلة لهالفاتورة.'));return;}
    const connected=rows.some(r=>r.original_invoice_id===id||r.replacement_invoice_id===id);if(!connected)throw Error('EDIT_HISTORY_SCOPE');
    const sections=rows.toReversed().map(r=>{
      const when=new Intl.DateTimeFormat('ar-PS',{dateStyle:'medium',timeStyle:'short',numberingSystem:'latn'}).format(new Date(r.edited_at));
      const group=inset('المراجعة '+r.revision_no,ledger(val('وقت التعديل',when),val('السبب',r.reason),val('المعدِّل','الاسم ما بيظهر في شاشة القراءة الحالية.')));
      const changes=[];
      if(cat&&r.old?.id===r.original_invoice_id&&r.new?.id===r.replacement_invoice_id&&r.old.business_id===business.id&&r.new.business_id===business.id&&Array.isArray(r.old.items)&&Array.isArray(r.new.items)){
        const idSets=new Set([...r.old.items,...r.new.items].map(x=>x.product_id));
        const decode=x=>{const u=cat.unitsByProduct.get(x.product_id)?.find(y=>y.id===x.product_unit_id),price=x[kind==='sale'?'unit_sale_price':'unit_purchase_price'];return u&&amountOk(x.quantity)&&amountOk(price)?{unit:u.unit_name,qty:x.quantity,price}:null;};
        for(const pid of idSets){const name=cat.products.find(x=>x.id===pid)?.name,before=r.old.items.filter(x=>x.product_id===pid),after=r.new.items.filter(x=>x.product_id===pid);if(!name||before.length!==1||after.length!==1)continue;
          const l=decode(before[0]),z=decode(after[0]);if(l&&z&&(l.unit!==z.unit||Number(l.qty)!==Number(z.qty)||Number(l.price)!==Number(z.price)))changes.push(inset('المقارنة · '+name,totals(val('قبل: الوحدة / الكمية',[qty(l.qty),' ',l.unit]),val('بعد: الوحدة / الكمية',[qty(z.qty),' ',z.unit]),val('قبل: سعر '+l.unit,money(l.price)),val('بعد: سعر '+z.unit,money(z.price)))));
        }
      }
      return h('section',{class:'mp-correction-part'},group,changes,ledger(val('الإجمالي السابق',money(r.old_total)),val('الإجمالي الجديد',money(r.new_total))),go('عرض النسخة الأصلية',invoiceLink('current',r.original_invoice_id),'file-text'),go('عرض النسخة الناتجة',invoiceLink('current',r.replacement_invoice_id),'receipt'));
    });
    content.replaceChildren(...sections,note('مكيال بيحفظ مين عدّل الفاتورة. الاسم ما بيظهر هون. مقارنة البنود تظهر إذا وحداتها ومراجعها ممكن تتحقق.'));
  }
  async function getBasis(invoice,source,limit){
    const all=await read('sync_pull',{p_business:business.id},limit),catalog=verifiedStockCatalog(all,business.id),raw=catalog.products;
    const entity=catalog.warehouses.find(x=>x.id===source.warehouse_id);if(!entity)throw Error('EDIT_WAREHOUSE');
    const walkin=kind==='sale'&&source.party_id===null,col=kind==='sale'?'sales_invoice_id':'purchase_invoice_id';
    let paid=null,previousQty=new Map(),cash=[];
    if(walkin){if(!canFinance())throw Error('EDIT_CASH_PRIVILEGE');if(!Array.isArray(all.cash_accounts))throw Error('EDIT_CASH_SOURCE');cash=all.cash_accounts.filter(x=>x.business_id===business.id&&x.is_active&&goodId(x.id)&&stringOk(x.name));if(!cash.length)throw Error('EDIT_CASH_SOURCE');}
    else if(canAllocation()){
      const rows=await listSelect('payment_allocations',{select:'id,business_id,allocated_amount,payment_id,'+col+',payments!payment_allocations_payment_id_business_id_fkey(id,business_id,status)',business_id:'eq.'+business.id,[col]:'eq.'+invoice.id,limit:'1000'},select,limit);paid=allocationRows(rows,invoice,business.id);
      if(kind==='sale'&&(!amountOk(invoice.paid)||Math.abs(paid-Number(invoice.paid))>.000001))throw Error('EDIT_ALLOCATIONS_CHANGED');
    }else if(kind==='sale'&&amountOk(invoice.paid))paid=Number(invoice.paid);
    if(!walkin&&paid===null)throw Error('EDIT_ALLOCATIONS_UNVERIFIED');
    if(kind==='purchase'){
      if(!canCost())throw Error('EDIT_PURCHASE_COST_SCOPE');
      if(Math.abs(Number(invoice.total)-Number(invoice.outstanding)-paid)>.000001)throw Error('EDIT_PURCHASE_ADJUSTMENT');
      const ids=invoice.items.map(x=>x.line_id);
      for(let i=0;i<ids.length;i+=35){const pack=ids.slice(i,i+35);const costs=await listSelect('landed_cost_allocations',{select:'id,business_id,purchase_invoice_item_id',business_id:'eq.'+business.id,purchase_invoice_item_id:'in.('+pack.join(',')+')',limit:'1'},select,limit);
        if(!Array.isArray(costs)||costs.length>1||costs.some(x=>x?.business_id!==business.id||!goodId(x.id)||!pack.includes(x.purchase_invoice_item_id)))throw Error('EDIT_PURCHASE_COST_UNVERIFIED');if(costs.length)throw Error('EDIT_PURCHASE_ADJUSTMENT');}
    }

    // The immutable line quantity is stored separately from today's unit conversion.
    if(kind==='purchase'||canCost()){
      const idSet=new Set(invoice.items.map(x=>x.line_id));const lines=await listSelect(kind==='sale'?'sales_invoice_items':'purchase_invoice_items',{select:'id,business_id,'+col+',product_id,product_unit_id,line_no,quantity_base,conversion_to_base',business_id:'eq.'+business.id,[col]:'eq.'+invoice.id,order:'line_no.asc',limit:'1000'},select,limit);
      if(!Array.isArray(lines)||lines.length!==invoice.items.length||lines.length>=1000)throw Error('EDIT_BASE_INCOMPLETE');
      lines.forEach((x,i)=>{const prior=source.items[i];if(x?.business_id!==business.id||x?.[col]!==invoice.id||x.id!==invoice.items[i].line_id||!idSet.delete(x.id)||x.product_id!==prior.product_id||x.product_unit_id!==prior.unit_id||!amountOk(x.quantity_base)||!amountOk(x.conversion_to_base)||Number(x.conversion_to_base)<=0)throw Error('EDIT_BASE_MISMATCH');previousQty.set(x.product_id,(previousQty.get(x.product_id)||0)+Number(x.quantity_base));});
    }
    if(!here())throw Error('EDIT_LEFT');
    return {catalog,raw,previousQty,paid,cash,walkin};
  }
  function renderEditor(){
    const {source,basis}=verified,sale=kind==='sale';const ccy=inv.meta.currency_code;
    title('تعديل فاتورة '+(kind==='sale'?'بيع':'شراء'),docText(),origin||invoiceLink('current'),'الفاتورة');
    header.append(dirtyNote);
    const d=h('input',{id:'mp-edit-date',type:'date',value:source.date,required:true});
    const reason=h('textarea',{id:'mp-edit-why',rows:2,maxlength:220,placeholder:'مثلاً: تصحيح الوحدة والكمية والسعر'});
    const cash=h('select',{id:'mp-edit-cash'},h('option',{value:''},'اختَر الصندوق'),basis.cash.map(x=>h('option',{value:x.id},x.name)));
    const rows=source.items.map((x,i)=>({product_id:x.product_id,unit_id:x.unit_id,qty:String(x.qty),price:String(x.price),discount:String(x.discount),prior:inv.items[i]}));
    const editBody=h('div',{class:'mp-edit-lines'}),summary=h('div',{class:'mp-correction-part'}),msg=h('p',{class:'mp-register-error',role:'alert'});
    const field=(label,node)=>h('label',{for:node.id},label,node);
    const choose=()=>{const summary=summarizeEdit(rows.map(x=>{
      const p=basis.raw.find(p=>p.id===x.product_id),u=basis.catalog.unitsByProduct.get(x.product_id)?.find(v=>v.id===x.unit_id);if(!p||!u)throw Error('EDIT_UNIT');return {...x,conv:u.conversion_to_base};
    }),basis.paid,basis.walkin);
      for(const [i,x] of summary.lines.entries()){const p=basis.raw.find(p=>p.id===x.vals.product_id);if(p.allow_fractional===false&&!Number.isInteger(x.base))throw Error('EDIT_FRACTION');rows[i].hint.replaceChildren('كمية البند بوحدة الأساس: ',qty(x.base),basis.catalog.unitsByProduct.get(p.id)?.find(y=>y.is_base)?.unit_name?' '+basis.catalog.unitsByProduct.get(p.id).find(y=>y.is_base).unit_name:'');}
      return summary;
    };
    const uncertain='غير متاح';const m=(v)=>v===null?uncertain:money(v,ccy);
    function refresh(){
      let effect;
      try{effect=choose();}catch{for(const r of rows)r.hint?.replaceChildren();summary.replaceChildren(empty('تحقّق من الوحدة والكمية والسعر والخصم في كل بند.'));return null;}
      const diff=effect.total-Number(inv.total),delta=[];
      if(basis.previousQty.size)for(const pid of new Set([...basis.previousQty.keys(),...effect.quantities.keys()])){
        const p=basis.raw.find(x=>x.id===pid);if(p){const x=((effect.quantities.get(pid)||0)-(basis.previousQty.get(pid)||0))*(sale?-1:1);if(Math.abs(x)>.0000005)delta.push(h('div',{},p.name+': ',bdi((x>0?'+':'')+numberFormat.format(x)),' وحدة أساس'));}
      }
      summary.replaceChildren(ledger(val('الإجمالي قبل التعديل',m(inv.total)),val('الإجمالي بعد التعديل',h('strong',{class:'mp-edit-proposed'},m(effect.total))),val('فرق الإجمالي',h('bdi',{dir:'ltr'},diff>0?'+':'',m(diff))),val('من الدفعة السابقة لهذه الفاتورة',basis.walkin?'تُعكس الدفعة القديمة':m(effect.applied)),val('المتبقي على الفاتورة',m(effect.due)),val('باقي الدفعة بلا فاتورة',basis.walkin?'تُسجّل دفعة نقدية جديدة':m(effect.unallocated))),h('div',{class:'muted mp-edit-deltas'},basis.previousQty.size?[h('p',{},'أثر المخزون المتوقع مقارنة بالأصل:'),...delta.length?delta:[h('p',{},'ما في فرق في كمية الأساس.')] ]:h('p',{},'أثر المخزون التفصيلي غير متاح لهالصلاحية. مكيال بيتحقق قبل التسجيل.')));
      return effect;
    }
    function form(){
      const edits=rows.map((row,i)=>{
        const key='mp-edit-'+i,product=basis.raw.find(p=>p.id===row.product_id),units=basis.catalog.unitsByProduct.get(row.product_id)||[];
        const unit=h('select',{id:key+'-unit'},units.map(u=>h('option',{value:u.id,selected:u.id===row.unit_id},u.unit_name)));if(!units.some(x=>x.id===row.unit_id)){unit.value='';}
        const dec=(name,value)=>h('input',{id:key+'-'+name,type:'text',inputmode:'decimal',value,autocomplete:'off',maxlength:16});
        const count=dec('qty',row.qty),price=dec('price',row.price),discount=dec('discount',row.discount);row.hint=h('p',{class:'muted mp-find-caption'});
        function change(){markDirty();row.unit_id=unit.value;row.qty=count.value;row.price=price.value;row.discount=discount.value;msg.textContent='';refresh();}
        for(const n of [unit,count,price,discount])n.addEventListener('input',change);
        const before=row.prior?['قبل: ',qty(row.prior.qty),' ',row.prior.unit,' × ',m(row.prior.price)]:['بند جديد'];
        return inset((i===0?'البند المعدّل · ':'')+(product?.name||row.prior?.name||'الصنف غير متاح'),h('div',{class:'mp-edit-line'},h('p',{class:'muted'},before),h('div',{class:'mp-edit-fields'},field('الوحدة',unit),field('الكمية',count)),field('سعر الوحدة المختارة',price),h('p',{class:'muted mp-find-caption'},'سعر الفاتورة للبند فقط؛ ما بيغيّر سعر الصنف الافتراضي.'),row.hint,h('details',{},h('summary',{},'خصم وخيارات البند',icon('chevron-down')),field('خصم البند',discount),action('احذف البند من النسخة المقترحة',()=>{markDirty();rows.splice(i,1);form();},'x'))));
      });
      editBody.replaceChildren(...edits.slice(0,1));const options=content.querySelector('.mp-edit-other');if(options)options.replaceChildren(...edits.slice(1));else editBody.rest=edits.slice(1);refresh();
    }
    function extras(){
      const product=h('select',{id:'mp-edit-add-product'},h('option',{value:''},'اختَر الصنف'),basis.raw.map(x=>h('option',{value:x.id},x.name)));
      return h('details',{class:'mp-edit-extras'},h('summary',{},'خيارات إضافية وبنود الفاتورة',icon('chevron-down')),h('div',{class:'mp-edit-other'},editBody.rest||[]),field('تاريخ الفاتورة',d),field('الصنف',product),action('إضافة بند',()=>{const p=basis.raw.find(x=>x.id===product.value),u=basis.catalog.unitsByProduct.get(p?.id)?.find(x=>x.is_base);if(!p||!u){msg.textContent='اختَر صنفاً له وحدة أساس.';return;}markDirty();rows.push({product_id:p.id,unit_id:u.id,qty:'1',price:'',discount:'0'});form();},'plus'));
    }
    for(const el of [d,reason,cash])el.addEventListener('input',()=>{markDirty();msg.textContent='';});
    function preview(){
      if(!mutable()){showBlock('permission');return;}const est=refresh(),rs=reason.value.trim();
      if(!est||!verifiedRange(d.value)||rs.length<3||rs.length>220||basis.walkin&&!basis.cash.some(x=>x.id===cash.value)||basis.walkin&&est.total<=0){msg.textContent='تحقّق من البنود والتاريخ، واكتب سبب التعديل. اختر الصندوق إذا كانت الفاتورة نقدية.';return;}
      if(d.value===source.date&&JSON.stringify(est.items)===JSON.stringify(source.items.map(x=>({product_id:x.product_id,unit_id:x.unit_id,qty:Number(x.qty),price:Number(x.price),discount:Number(x.discount)})))){msg.textContent='ما في تغيير بالبنود أو بتاريخ الفاتورة.';return;}
      const warn=h('p',{role:'alert',class:'mp-register-error'}),button=h('button',{class:'btn mp-primary',type:'button',onclick:()=>commit(button,warn,est,rs,d.value,cash.value)},icon('check'),'اعتماد التعديل');
      review.replaceChildren(h('header',{},h('h2',{id:'mp-edit-confirm-title'},'راجع التعديل قبل التسجيل'),action('إلغاء',()=>review.close())),h('div',{class:'mp-period-fields'},h('p',{},'مكيال بيحفظ النسخة القديمة وبيسجّل النسخة المعدّلة بنفس الرقم.'),ledger(val('رقم الفاتورة',bdi(inv.doc_no)),val('الإجمالي المقترح',m(est.total)),val('باقي الفاتورة المتوقع',m(est.due)),val('السبب',rs),basis.walkin?val('صندوق الدفعة الجديدة',basis.cash.find(x=>x.id===cash.value)?.name):null),warn,button));review.showModal();
    }
    async function commit(button,warn,est,rs,date,cashId){
      if(sending||done||awaiting||!mutable())return;button.disabled=true;sending=true;warn.textContent='جارٍ إعادة التحقق من الفاتورة…';let op,record;
      try{
        const [actual,ready]=await Promise.all([readInvoice(),getEdit()]);if(!mutable())return;
        if(actual.meta.superseded_by){inv=actual;showBlock('stale');return;}
        const fresh=editSource(ready,actual,business.id,kind),blocked=restriction(actual,fresh);if(blocked){inv=actual;showBlock(blocked);return;}
        const newBasis=await getBasis(actual,fresh,opts());if(!mutable())return;
        const checked=summarizeEdit(rows.map(x=>{const u=newBasis.catalog.unitsByProduct.get(x.product_id)?.find(v=>v.id===x.unit_id);return {...x,conv:u?.conversion_to_base};}),newBasis.paid,newBasis.walkin);
        if(actual.doc_no!==inv.doc_no||actual.meta.edit_revision!==inv.meta.edit_revision||Number(actual.outstanding)!==Number(inv.outstanding)||Number(actual.total)!==Number(inv.total)||basis.paid!==newBasis.paid||checked.total!==est.total||JSON.stringify(checked.items)!==JSON.stringify(est.items)||JSON.stringify([...checked.quantities])!==JSON.stringify([...est.quantities])||basis.walkin&&!newBasis.cash.some(x=>x.id===cashId)){inv=actual;showBlock('changed');return;}
        const local=await existing(inv.id);if(!mutable())return;
        if(local){clearDirty();review.close();await track(local,local.payload?.doc?.id);return;}
        record=uuid();const doc={id:record,base_revision:source.edit_revision,date,warehouse_id:source.warehouse_id,items:est.items};
        if(kind==='purchase')doc.invoice_no=source.invoice_no??null;
        if(basis.walkin)doc.payments=[{cash_account_id:cashId,amount:est.total,method:'cash'}];
        op=await submit(kind==='sale'?'sale_edit':'purchase_edit',{invoice:inv.id,reason:rs,doc},'تعديل فاتورة '+inv.doc_no);
        if(here()){clearDirty();review.close();await track(op,record);}
      }catch(e){if(here()){if(e?.message==='EDIT_PURCHASE_ADJUSTMENT'){showBlock('adjustment');return;}warn.textContent=op||record?'ما قدرنا نثبت نتيجة التسجيل. راجع المزامنة قبل محاولة ثانية.':'ما قدرنا نتحقق من آخر البيانات؛ ما أرسلنا التعديل.';if(record){clearDirty();button.disabled=true;review.close();waitState('النتيجة غير مؤكدة. لا ترسل نفس التعديل مرة ثانية قبل مراجعة سجل المزامنة.');}}}
      finally{sending=false;if(!awaiting)button.disabled=false;if(!mutable()&&here()&&review.open&&!sending){warn.textContent='لا يوجد اتصال أو صلاحية حالياً. ما في تأكيد للتعديل.';}}
    }
    form();content.replaceChildren(editBody,inset('قبل الحفظ',summary,note(basis.walkin?'زبون الفاتورة بيضل نقدي. تأكّد من صندوق الدفعة الجديدة.':'العميل أو المورد بيضل نفسه. من الدفعة السابقة بينحسب على هالفاتورة لحد مجموعها الجديد. أي زيادة بتضل بلا فاتورة.')),inset('ليش عم تعدّل؟',h('div',{class:'mp-edit-line'},field('سبب التعديل',reason),basis.walkin?field('صندوق الدفعة الجديدة',cash):null,msg)),extras());sticky.replaceChildren(action('مراجعة التعديل',preview,'check',{class:'btn mp-primary'}));
  }
  function waitState(copy){awaiting=true;sticky.replaceChildren();title('التعديل لسه مش مؤكّد',docText());content.replaceChildren(note(copy,'warn'),go('افتح سجل المزامنة','#/sync','refresh-cw'));}
  async function track(op,replacement){
    if(!here())return;tracked=op?.op_id||tracked;
    if(op?.status==='pending'||op?.status==='sending'){waitState('طلب التعديل محفوظ بانتظار الإرسال. ما تأكّد تغيير الفاتورة.');return;}
    if(['conflict','rejected'].includes(op?.status)){const key=changeError(op.error_code||String(op.error||'').split(':')[0]);if(key){if(key==='stale')try{inv=await readInvoice();}catch{}showBlock(key);}else{awaiting=false;sticky.replaceChildren();title('التعديل ما تسجّل',docText());content.replaceChildren(note('مكيال رفض طلب التعديل. راجع السبب في سجل المزامنة.','warn'),go('افتح سجل المزامنة','#/sync','refresh-cw'),go('رجوع للفاتورة',invoiceLink('current'),'receipt'));}return;}
    if(op?.status!=='processed'||!goodId(replacement)){waitState('ما قدرنا نثبت تسجيل التعديل. راجع سجل المزامنة.');return;}
    try{
      const [newInvoice,oldInvoice]=await Promise.all([readInvoice(replacement),readInvoice(id)]);if(!here())return;
      if(!confirmedRevision(op.result,inv,newInvoice)||oldInvoice.meta.superseded_by!==newInvoice.id)throw Error('RESULT_UNVERIFIED');
      done=true;awaiting=false;sticky.replaceChildren();title('تم تأكيد التعديل','تسجّلت النسخة المعدّلة في مكيال.',invoiceLink('current',newInvoice.id),'النسخة الحالية');
      const payments=Array.isArray(op.result.payments)?op.result.payments:null;
      const amountTransferred=payments?.every(x=>goodId(x.payment_id)&&amountOk(x.moved))?payments.reduce((sum,x)=>sum+Number(x.moved),0):null;
      const moneyNew=n=>money(n,newInvoice.meta.currency_code);
      content.replaceChildren(h('span',{class:'mp-bill-state ok mp-edit-success'},icon('check'),'النسخة الحالية · مراجعة '+newInvoice.meta.edit_revision),totals(val('الإجمالي الجديد',moneyNew(newInvoice.total)),val('باقي الفاتورة',moneyNew(newInvoice.outstanding))),ledger(val('رقم الفاتورة',bdi(newInvoice.doc_no)),verified?.basis?.walkin?null:val('من الدفعة السابقة لهذه الفاتورة',amountTransferred===null?'غير مثبت في النتيجة':moneyNew(amountTransferred))),tiles(newInvoice.items.map(r=>billRow(r.name,[qty(r.qty),' ',r.unit],moneyNew(r.total)))),go('عرض سجل التعديلات',invoiceLink('history',newInvoice.id),'file-text'),note('الفاتورة الظاهرة هون هي النسخة المسجّلة. العمليات المحلية المعلّقة ما بتظهر كتأكيد.'));
    }catch{if(here())waitState('وصل رد، لكن النسخة الجديدة لسه ما أمكن التحقق منها. راجع المزامنة أو افحص الفاتورة مجدداً.');}
  }
  async function load(){
    if(!here())return;title(mode==='edit'?'تعديل فاتورة '+(kind==='sale'?'بيع':'شراء'):mode==='history'?'سجل التعديلات':'الفاتورة','جارٍ التحقق من الفاتورة…');content.replaceChildren(empty('جارٍ التحميل…'));
    if(!navigator.onLine){showBlock('permission');return;}
    if(mode==='edit'&&!mayEdit(kind)){showBlock('permission');return;}
    check=(check||0)+1;const ticket=check;
    try{
      inv=await readInvoice();if(!here()||ticket!==check)return;
      if(mode==='edit'&&inv.meta.currency_code!==business.currency){showBlock('source');return;}
      if(mode==='history'){await renderHistory();return;}
      if(mode==='current'){renderCurrent();return;}
      const state=restriction(inv);if(state){showBlock(state);return;}
      const prior=await existing(inv.id);if(!here())return;if(prior){await track(prior,prior.payload?.doc?.id);return;}
      const src=editSource(await getEdit(),inv,business.id,kind),blocked=restriction(inv,src);if(!here())return;if(blocked){showBlock(blocked);return;}
      const basis=await getBasis(inv,src,opts());if(!mutable())return;verified={source:src,basis};renderEditor();
    }catch(e){if(here()&&ticket===check)showBlock(e?.message==='EDIT_PURCHASE_ADJUSTMENT'?'adjustment':e?.message==='EDIT_PURCHASE_COST_SCOPE'||mode==='edit'&&!mutable()?'permission':'source');}
  }
  window.addEventListener('syncstate',()=>{if(!here()||!awaiting||!tracked||done||serviceRefresh)return;serviceRefresh=existing(id,tracked).then(op=>{if(op&&op.status!=='pending'&&op.status!=='sending')return track(op,op.payload?.doc?.id);}).catch(()=>{}).finally(()=>{serviceRefresh=null;});},{signal});
  window.addEventListener('beforeunload',e=>{if(dirty||sending){e.preventDefault();e.returnValue='';}},{signal});
  const initialHash=location.hash;
  function ask(onLeave){
    if(leave.open)return;
    const close=()=>leave.close(),confirm=action('كمّل التعديل',close,null,{class:'btn mp-primary'});
    const quit=action('اطلع بدون حفظ',()=>{if(sending)return;clearDirty();close();onLeave();});
    leave.replaceChildren(h('header',{},h('h2',{id:'mp-edit-leave-title'},sending?'جارٍ التحقق من التسجيل':'في تغييرات ما انحفظت'),action('إلغاء',close)),h('p',{},sending?'استنى لحتى تظهر حالة التسجيل.':'إذا طلعت، التغييرات على هذا الجهاز ما بتنحفظ.'),h('div',{class:'mp-edit-leave-actions'},confirm,sending?null:quit));leave.showModal();
  }
  frame.invoiceCorrection={currentHash:initialHash,changed:()=>dirty||sending,ask,dispose(){life.abort();for(const d of [review,more,leave])if(d.open)d.close();}};
  load();return frame;
}
