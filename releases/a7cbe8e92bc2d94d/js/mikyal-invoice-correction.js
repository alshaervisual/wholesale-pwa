import {marginReviewControls,needsMarginReview} from './mikyal-margin-review.js';
import {actionBusy,actionIssue,clearActionIssue} from './mikyal-action-feedback.js';
import {h,uuid,loadingSkeleton} from './util.js';
import {currentLanguage,mkText,useLanguage} from './mikyal-more.js';
import {iconEl as icon} from './icons.js';
import {verifiedStockCatalog} from './mikyal-stock.js';
import {kinds,amt,bdi,note,action,inset,val,link,findPath,invoicePath,correctionsShell,stringOk} from './mikyal-invoice-finder.js';
import {goodId,amountOk,verifiedRange,readCorrectionInvoice,editSource,restriction,summarizeEdit,allocationRows,confirmedRevision} from './mikyal-correction-data.js';
const why=T=>({
 consumed:[T('لا يمكن تعديل فاتورة الشراء',"This purchase invoice cannot be edited"),T('جزء من بضاعة الفاتورة انباع أو طلع من المخزون، فما في تعديل مباشر، حتى للسعر.',"Some items from this invoice have already been sold or moved out of stock. Even the price cannot be edited directly."),T('اعرض تفاصيل الفاتورة وراجع الحركة المرتبطة دون تغيير السجل.',"Open the invoice details to review the stock movement without changing the record.")],
 return:[T('التعديل متوقف بسبب مرتجع',"A return blocks this edit"),T('في مرتجع مسجّل على الفاتورة. طلب التعديل ما بيلغي المرتجع.',"A return is already recorded on this invoice. Editing the invoice does not undo that return."),T('راجع المرتجع قبل ما تكمل.',"Review the return before continuing.")],
 stale:[T('هذه ليست النسخة الحالية',"This is not the current version"),T('الفاتورة تغيّرت. افتح آخر نسخة عشان ما تعدّل النسخة القديمة.',"The invoice changed. Open the latest version so you do not edit an older one."),T('النسخة الأصلية محفوظة للقراءة.',"The original version remains available to read.")],
 tender:[T('صندوق الدفعة يحتاج مراجعة المالك','The cash account needs owner review'),T('التعديل ما بغيّر صندوق الدفعة. إذا في أكثر من صندوق أو الصندوق توقف، راجع صاحب المحل.','This edit keeps the original cash account. Ask the owner if several accounts were used or the account is disabled.'),T('النسخة الحالية ما تغيّرت.','The current invoice has not changed.')],
 otherPayment:[T('الدفعة تحتاج مراجعة المالك','The previous payment needs owner review'),T('هالتعديل بغيّر مبلغ دفعة سجّلها شخص ثاني. ما تغيّرت الفاتورة.','This would change a payment recorded by someone else. The invoice has not changed.'),T('راجع صاحب المحل قبل تعديل المبلغ.','Ask the shop owner before changing the amount.')],
 permission:[T('التعديل غير متاح',"Editing is unavailable"),T('عشان تفتح آخر نسخة وتعدّلها، بدك إنترنت وصلاحية التعديل والتسجيل.',"To open and edit the current version, you need an internet connection and permission to edit and post invoices."),T('غياب الاتصال أو الصلاحية لا يغيّر الفاتورة ولن يظهر كنجاح.',"Without the connection or permission, the invoice is not changed or marked as edited.")],
 inactive:[T('التعديل غير متاح',"Editing is unavailable"),T('هاي الفاتورة مش منشورة بنسخة حالية.',"This invoice is not a current posted version."),T('افتح الفاتورة الحالية أو راجع السجل.',"Open the current invoice or review its history.")],
 adjustment:[T('التعديل يحتاج مراجعة',"Review required before editing"),T('على فاتورة الشراء خصم مورد مستقل أو مصاريف توريد موزّعة.',"This purchase invoice has a separate supplier credit or allocated landed costs."),T('التعديل ما بنقل هالقيود تلقائياً. راجعها قبل ما تغيّر الفاتورة.',"Editing does not carry those entries over automatically. Review them before changing the invoice.")],
 changed:[T('التعديل غير متاح',"Editing is unavailable"),T('الفاتورة أو الدفعات أو بيانات الأصناف تغيّرت بعد فتح المعاينة.',"The invoice, payments, or product data changed after you opened the review."),T('افتح التعديل من جديد وراجع الأرقام قبل التسجيل.',"Reopen the editor and review the figures before posting.")],
 source:[T('التعديل غير متاح',"Editing is unavailable"),T('ما قدرنا نتحقق من الفاتورة والأرقام اللازمة للتصحيح.',"Could not verify the invoice and the figures needed to correct it."),T('جرّب مرة ثانية أو راجع تفاصيل الفاتورة قبل التعديل.',"Try again or review the invoice details before editing.")],
});
const numberFormat=new Intl.NumberFormat('en',{maximumFractionDigits:6});
const qty=n=>bdi(numberFormat.format(Number(n)));
const empty=text=>h('p',{class:'mp-register-blank',role:'status'},text);
const totals=(...items)=>h('dl',{class:'mp-metrics'},items);
const ledger=(...items)=>h('dl',{class:'mp-detail-rows'},items);
const tiles=(...items)=>h('div',{class:'mp-archive-list'},items);
const billRow=(title,label,total,glyph='package')=>h('div',{class:'mp-archive-row mp-inv-report-row'},h('span',{class:'mp-bill-mark'},icon(glyph)),h('span',{class:'mp-bill-who'},h('strong',{},title),h('small',{},label)),h('span',{class:'mp-archive-amount'},h('strong',{},total)));
const backSafe=(path,kind)=>typeof path==='string'&&new RegExp('^#/invoices/'+kind+'(?:\\?[^#]{0,420})?$').test(path)?path:findPath(kind);
const changeError=code=>({HAS_RETURNS:'return',PURCHASE_CONSUMED:'consumed',ALREADY_EDITED:'stale',EDIT_CONFLICT:'changed',EDIT_TENDER_REVIEW_REQUIRED:'tender',EDIT_OTHER_PAYMENT:'otherPayment',INVALID_INVOICE:'changed',FORBIDDEN:'permission',BACKDATE_PERMISSION_REQUIRED:'permission'})[code];
const listSelect=(tbl,filters,select,opts)=>select(tbl,new URLSearchParams(filters).toString(),opts);
export function mountInvoiceCorrection({ctx,business,kind,id,mode,params,active,isCashier=()=>false,ownSalesActions=()=>false,openOwnActions,retry,discard,device=()=>null,mayEdit,canFinance,canCost,canAllocation,applyTheme,read,select,submit,existing,onLanguage}){
  const language=currentLanguage(),T=(ar,en)=>mkText(ar,en,language),words=why(T),en=language==='en',dir=en?'ltr':'rtl';
  const displayDate=x=>new Intl.DateTimeFormat(en?'en-GB':'ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC',numberingSystem:'latn'}).format(new Date(x+'T12:00:00Z'));
  const {frame,header,body,dock,more}=correctionsShell({ctx,business,applyTheme,modifier:'mk-invoice-correction-page',currentKind:kind,language,
    canChangeLanguage:next=>{
      if(!dirty&&!sending)return true;
      more.close();ask(()=>{useLanguage(next);onLanguage?.();},{languageSwitch:true});return false;
    },onLanguage:(_next,sheet)=>{sheet.close();onLanguage?.();}});
  const life=new AbortController(),signal=life.signal,back=backSafe(params.get('back'),kind),content=h('div',{class:'mp-correction-content'}),sticky=h('div',{class:'mp-dock-action'});
  const leave=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period mp-edit-leave',dir,lang:language,'aria-labelledby':'mp-edit-leave-title'});
  const dirtyNote=h('p',{class:'muted mp-edit-dirty',role:'status',hidden:true},T('في تغييرات ما انحفظت · على هذا الجهاز فقط',"Unsaved changes · on this device only"));
  const review=h('dialog',{class:'mp-picker-sheet mp-register-period mp-inv-report-sheet mp-profile-period',dir,lang:language,'aria-labelledby':'mp-edit-confirm-title'});
  let inv=null,verified=null,done=false,dirty=false,sending=false,awaiting=false,tracked='',serviceRefresh=null,check;
  const here=()=>!signal.aborted&&active(kind);
  const opts=()=>({signal:AbortSignal.any([signal,AbortSignal.timeout(12500)])});
  const invoiceLink=(view,key=id)=>invoicePath(view,kind,key,back);
  const classic=key=>'#/'+kinds[kind].legacy+'/detail/'+encodeURIComponent(key);
  const go=(title,target,glyph)=>link(title,target,glyph);
  const navBack=(to=origin||back,text=origin?T('تفاصيل فاتورة الشراء',"Purchase invoice details"):T('الفواتير',"Invoices"))=>h('a',{class:'mp-text-btn mp-sp-back mp-correction-link',href:to},icon('left'),T('رجوع ',"Back "),h('span',{},' · '+text));
  const origin=mode==='edit'&&kind==='purchase'&&params.get('origin')==='purchase-detail'?classic(id):'';
  const money=(value,ccy=inv?.meta.currency_code||business.currency)=>amt(ccy,value);
  const docText=()=>inv?[bdi(inv.doc_no),' · ',inv.party??T('بيع نقدي',"Cash sale")]:null;
  const title=(head,desc,backTo,backText)=>header.replaceChildren(navBack(backTo,backText),h('h1',{},head),...(desc==null?[]:[h('p',{class:'muted'},desc)]));
  const readInvoice=(key=id,limit=opts())=>readCorrectionInvoice({read,select,business:business.id,kind,id:key,opts:limit});
  const getEdit=(key=id,limit=opts())=>read('get_invoice_for_edit',{p_business:business.id,p_kind:kind,p_id:key},limit);
  const editTitle=()=>kind==='sale'?T('تعديل فاتورة بيع',"Edit sales invoice"):T('تعديل فاتورة شراء',"Edit purchase invoice");
  const mutable=()=>here()&&navigator.onLine&&mayEdit(kind);
  body.append(content);dock.prepend(sticky);frame.append(review,leave);
  const markDirty=()=>{dirty=true;dirtyNote.hidden=false;};
  const clearDirty=()=>{dirty=false;dirtyNote.hidden=true;};
  function showBlock(reason){
    if(!here())return;clearDirty();awaiting=false;sending=false;sticky.replaceChildren();if(review.open)review.close();const msg=words[reason]||words.source;title(msg[0],docText()||T('صلاحية أو اتصال',"Check your access or connection"));
    content.replaceChildren(...[note(msg[1],'warn'),h('p',{class:'muted'},msg[2]),inv?.meta?.superseded_by?go(T('افتح النسخة الحالية',"Open current version"),invoiceLink('current',inv.meta.superseded_by),'receipt'):null,inv?go(T('عرض تفاصيل الفاتورة',"View invoice details"),classic(inv.id),'file-text'):null,reason==='changed'||reason==='source'||reason==='permission'?action(T('أعد التحقق',"Check again"),load):null].filter(Boolean));
  }
  function invoiceCopy(){
    const key=inv.id;
    return action(T('نسخة الفاتورة','Invoice copy'),async ev=>{
      const button=ev.currentTarget;clearActionIssue(button);
      if(!here()||inv?.id!==key)return;
      const finish=actionBusy(button,{label:T('جارٍ تجهيز النسخة…','Preparing invoice copy…')});
      try{
        const {openVerifiedSaleCopy,copyErrorText}=await import('./mikyal-copy.js');
        try{if(here()&&inv?.id===key)await openVerifiedSaleCopy({business:business.id,id:key,host:frame,lang:language,signal,read,readRows:select});}
        catch(e){if(here()&&button.isConnected)actionIssue(button,copyErrorText(e,language),T('اتصل بالإنترنت وافتح الفاتورة من جديد.','Connect and reopen the invoice.'));}
      }catch{if(here())actionIssue(button,T('ما قدرنا نفتح نسخة الفاتورة.','Could not open the invoice copy.'));}
      finally{finish?.();}
    },'receipt',{id:'current-sale-copy'});
  }
  function renderCurrent(){
    const sale=kind==='sale',state=restriction(inv),old=state==='stale';title([sale?T('فاتورة بيع ',"Sales invoice "):T('فاتورة شراء ',"Purchase invoice "),bdi(inv.doc_no)],[inv.party??T('بيع نقدي',"Cash sale"),' · ',displayDate(inv.date),' · ',old?T('نسخة سابقة',"Previous version"):state==='inactive'?T('فاتورة غير منشورة',"Unposted invoice"):T('النسخة الحالية',"Current version")]);
    const groups=[totals(val(old?T('إجمالي النسخة المحفوظة',"Previous version total"):T('إجمالي الفاتورة',"Invoice total"),money(inv.total)),val(T('المتبقي حسب السجل',"Recorded balance"),money(inv.outstanding))),tiles(inv.items.map(r=>billRow(r.name,[qty(r.qty),' ',r.unit,T(' · سعر الوحدة '," · Unit price "),money(r.price)],money(r.total)))),inset(T('تصحيح موثّق',"Invoice correction"),state?null:h('a',{class:'btn mp-primary mp-current-primary',href:invoiceLink('edit')},icon('file-text'),T('تعديل السعر والكمية والوحدة',"Edit prices, quantities and units")),h('p',{class:'muted'},old?T('النسخة الأصلية محفوظة للقراءة فقط.',"The original version is read-only."):T('التعديل حسب الصلاحية. تبقى النسخة الأصلية محفوظة في السجل.',"Editing depends on your permissions. The original version stays in the invoice history.")),old?go(T('افتح النسخة الحالية',"Open current version"),invoiceLink('current',inv.meta.superseded_by),'receipt'):null),inset(T('سجل الفاتورة',"Invoice history"),go(T('سجل التعديلات',"Revision history"),invoiceLink('history'),'file-text'),go(T('تفاصيل الفاتورة والطباعة والعمليات',"Invoice details, print and actions"),classic(id),'receipt'))];
    if(isCashier())groups.splice(2,2,old?inset(T('النسخة الحالية','Current version'),go(T('افتح النسخة الحالية','Open current version'),invoiceLink('current',inv.meta.superseded_by),'receipt')):ownSalesActions()&&inv.meta.status==='posted'?inset(T('إجراءات الفاتورة','Invoice actions'),go(T('تعديل الفاتورة','Edit invoice'),invoiceLink('edit'),'file-text'),action(T('مرتجع أو عكس','Return or reverse'),()=>openOwnActions?.(()=>here()&&ownSalesActions(),signal,load),'undo-2'),inv.party_id?go(T('قبض من هالعميل','Record a customer receipt'),'#/finance/customer-receipt/'+encodeURIComponent(inv.party_id),'wallet'):null):null);
    if(sale&&!old&&inv.meta.status==='posted')groups.splice(2,0,inset(T('نسخة للزبون','Customer copy'),invoiceCopy(),h('p',{class:'muted'},T('نزّل PDF، اطبع، أو اختَر تطبيق المشاركة من جهازك.','Download a PDF, print, or choose a sharing app on your device.'))));
    if(kind==='purchase'&&stringOk(inv.supplier_invoice_no))groups.splice(1,0,ledger(val(T('مرجع المورد',"Supplier reference"),bdi(inv.supplier_invoice_no))));
    content.replaceChildren(...groups.filter(Boolean));
  }
  function validLog(r){return r&&Number.isInteger(r.revision_no)&&r.revision_no>0&&typeof r.edited_at==='string'&&Number.isFinite(Date.parse(r.edited_at))&&stringOk(r.reason)&&goodId(r.original_invoice_id)&&goodId(r.replacement_invoice_id)&&amountOk(r.old_total)&&amountOk(r.new_total);}
  async function renderHistory(){
    title(T('سجل التعديلات',"Revision history"),[bdi(inv.doc_no),T(' · النسخة السابقة للقراءة فقط.'," · The previous version is read-only.")],invoiceLink('current'),T('الفاتورة',"Invoice"));content.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T('جارٍ تحميل سجل التعديلات…',"Loading revision history…")),loadingSkeleton('table'));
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
    if(!rows.length){if(inv.meta.edit_revision>0||inv.meta.supersedes||inv.meta.superseded_by)throw Error('EDIT_HISTORY_MISSING');content.replaceChildren(empty(T('ما في تعديلات مسجّلة لهالفاتورة.',"No revisions are recorded for this invoice.")));return;}
    const connected=rows.some(r=>r.original_invoice_id===id||r.replacement_invoice_id===id);if(!connected)throw Error('EDIT_HISTORY_SCOPE');
    const sections=rows.toReversed().map(r=>{
      const when=new Intl.DateTimeFormat(en?'en-GB':'ar-PS',{dateStyle:'medium',timeStyle:'short',numberingSystem:'latn'}).format(new Date(r.edited_at));
      const group=inset(T('المراجعة ',"Revision ")+r.revision_no,ledger(val(T('وقت التعديل',"Edited at"),when),val(T('السبب',"Reason"),r.reason),val(T('المعدِّل',"Edited by"),T('الاسم ما بيظهر في شاشة القراءة الحالية.',"The name is not shown in this view."))));
      const changes=[];
      if(cat&&r.old?.id===r.original_invoice_id&&r.new?.id===r.replacement_invoice_id&&r.old.business_id===business.id&&r.new.business_id===business.id&&Array.isArray(r.old.items)&&Array.isArray(r.new.items)){
        const idSets=new Set([...r.old.items,...r.new.items].map(x=>x.product_id));
        const decode=x=>{const u=cat.unitsByProduct.get(x.product_id)?.find(y=>y.id===x.product_unit_id),price=x[kind==='sale'?'unit_sale_price':'unit_purchase_price'];return u&&amountOk(x.quantity)&&amountOk(price)?{unit:u.unit_name,qty:x.quantity,price}:null;};
        for(const pid of idSets){const name=cat.products.find(x=>x.id===pid)?.name,before=r.old.items.filter(x=>x.product_id===pid),after=r.new.items.filter(x=>x.product_id===pid);if(!name||before.length!==1||after.length!==1)continue;
          const l=decode(before[0]),z=decode(after[0]);if(l&&z&&(l.unit!==z.unit||Number(l.qty)!==Number(z.qty)||Number(l.price)!==Number(z.price)))changes.push(inset(T('المقارنة · ',"Comparison · ")+name,totals(val(T('قبل: الوحدة / الكمية',"Before: unit and quantity"),[qty(l.qty),' ',l.unit]),val(T('بعد: الوحدة / الكمية',"After: unit and quantity"),[qty(z.qty),' ',z.unit]),val(T('قبل: سعر ',"Before: price per ")+l.unit,money(l.price)),val(T('بعد: سعر ',"After: price per ")+z.unit,money(z.price)))));
        }
      }
      return h('section',{class:'mp-correction-part'},group,changes,ledger(val(T('الإجمالي السابق',"Previous total"),money(r.old_total)),val(T('الإجمالي الجديد',"New total"),money(r.new_total))),go(T('عرض النسخة الأصلية',"View original version"),invoiceLink('current',r.original_invoice_id),'file-text'),go(T('عرض النسخة الناتجة',"View replacement version"),invoiceLink('current',r.replacement_invoice_id),'receipt'));
    });
    content.replaceChildren(...sections,note(T('مكيال بيحفظ مين عدّل الفاتورة. الاسم ما بيظهر هون. مقارنة البنود تظهر إذا وحداتها ومراجعها ممكن تتحقق.',"Mikyal records who edited the invoice, but does not show their name here. Line comparisons appear when the units and references can be verified.")));
  }
  async function getBasis(invoice,source,limit){
    const all=await read('sync_pull',{p_business:business.id},limit),catalog=verifiedStockCatalog(all,business.id),raw=catalog.products;
    const entity=catalog.warehouses.find(x=>x.id===source.warehouse_id);if(!entity)throw Error('EDIT_WAREHOUSE');
    const walkin=kind==='sale'&&source.party_id===null,col=kind==='sale'?'sales_invoice_id':'purchase_invoice_id';
    let paid=null,previousQty=new Map(),cash=[];
    if(walkin){if(!canFinance()&&!ownSalesActions())throw Error('EDIT_CASH_PRIVILEGE');const accounts=ownSalesActions()?await read('list_cashier_receipt_cash_accounts_v1',{p_business:business.id},limit):all.cash_accounts;if(!Array.isArray(accounts))throw Error('EDIT_CASH_SOURCE');cash=accounts.filter(x=>x.business_id===business.id&&x.is_active&&goodId(x.id)&&stringOk(x.name));if(ownSalesActions()){if(!Array.isArray(source.cash_account_ids)||source.cash_account_ids.length!==1)throw Error('EDIT_TENDER_REVIEW_REQUIRED');cash=cash.filter(x=>x.id===source.cash_account_ids[0]);}if(!cash.length)throw Error(ownSalesActions()?'EDIT_TENDER_REVIEW_REQUIRED':'EDIT_CASH_SOURCE');}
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
    title(editTitle(),docText(),origin||invoiceLink('current'),T('الفاتورة',"Invoice"));
    header.append(dirtyNote);
    const d=h('input',{id:'mp-edit-date',type:'date',value:source.date,required:true});
    const reason=h('textarea',{id:'mp-edit-why',dir:'auto',rows:2,maxlength:220,placeholder:T('مثلاً: تصحيح الوحدة والكمية والسعر',"For example: correct the unit, quantity and price")});
    const cash=h('select',{id:'mp-edit-cash'},h('option',{value:''},T('اختَر الصندوق',"Select cash account")),basis.cash.map(x=>h('option',{value:x.id},x.name)));
    const rows=source.items.map((x,i)=>({product_id:x.product_id,unit_id:x.unit_id,qty:String(x.qty),price:String(x.price),discount:String(x.discount),prior:inv.items[i]}));
    const editBody=h('div',{class:'mp-edit-lines'}),summary=h('div',{class:'mp-correction-part'}),msg=h('p',{class:'mp-register-error',role:'alert'});
    const field=(label,node)=>h('label',{for:node.id},label,node);
    const choose=()=>{const summary=summarizeEdit(rows.map(x=>{
      const p=basis.raw.find(p=>p.id===x.product_id),u=basis.catalog.unitsByProduct.get(x.product_id)?.find(v=>v.id===x.unit_id);if(!p||!u)throw Error('EDIT_UNIT');return {...x,conv:u.conversion_to_base};
    }),basis.paid,basis.walkin);
      for(const [i,x] of summary.lines.entries()){const p=basis.raw.find(p=>p.id===x.vals.product_id);if(p.allow_fractional===false&&!Number.isInteger(x.base))throw Error('EDIT_FRACTION');rows[i].hint.replaceChildren(T('كمية البند بوحدة الأساس: ',"Quantity in base units: "),qty(x.base),basis.catalog.unitsByProduct.get(p.id)?.find(y=>y.is_base)?.unit_name?' '+basis.catalog.unitsByProduct.get(p.id).find(y=>y.is_base).unit_name:'');}
      return summary;
    };
    const uncertain=T('غير متاح',"Unavailable");const m=(v)=>v===null?uncertain:money(v,ccy);
    function refresh(){
      let effect;
      try{effect=choose();}catch{for(const r of rows)r.hint?.replaceChildren();summary.replaceChildren(empty(T('تحقّق من الوحدة والكمية والسعر والخصم في كل بند.',"Check the unit, quantity, price and discount on each line.")));return null;}
      const diff=effect.total-Number(inv.total),delta=[];
      if(basis.previousQty.size)for(const pid of new Set([...basis.previousQty.keys(),...effect.quantities.keys()])){
        const p=basis.raw.find(x=>x.id===pid);if(p){const x=((effect.quantities.get(pid)||0)-(basis.previousQty.get(pid)||0))*(sale?-1:1);if(Math.abs(x)>.0000005)delta.push(h('div',{},p.name+': ',bdi((x>0?'+':'')+numberFormat.format(x)),T(' وحدة أساس'," base units")));}
      }
      summary.replaceChildren(ledger(val(T('الإجمالي قبل التعديل',"Total before editing"),m(inv.total)),val(T('الإجمالي بعد التعديل',"Total after editing"),h('strong',{class:'mp-edit-proposed'},m(effect.total))),val(T('فرق الإجمالي',"Difference in total"),h('bdi',{dir:'ltr'},diff>0?'+':'',m(diff))),val(T('من الدفعة السابقة لهذه الفاتورة',"Previous payment applied to this invoice"),basis.walkin?T('تُعكس الدفعة القديمة',"Previous payment will be reversed"):m(effect.applied)),val(T('المتبقي على الفاتورة',"Balance remaining"),m(effect.due)),val(T('باقي الدفعة بلا فاتورة',"Payment left unallocated"),basis.walkin?T('تُسجّل دفعة نقدية جديدة',"New cash payment will be recorded"):m(effect.unallocated))),h('div',{class:'muted mp-edit-deltas'},basis.previousQty.size?[h('p',{},T('أثر المخزون المتوقع مقارنة بالأصل:',"Expected stock change from the original:")),...delta.length?delta:[h('p',{},T('ما في فرق في كمية الأساس.',"No change in base-unit quantities."))] ]:h('p',{},T('أثر المخزون التفصيلي غير متاح لهالصلاحية. مكيال بيتحقق قبل التسجيل.',"These permissions do not allow viewing the detailed stock impact. Mikyal checks it before posting."))));
      return effect;
    }
    function form(){
      const edits=rows.map((row,i)=>{
        const key='mp-edit-'+i,product=basis.raw.find(p=>p.id===row.product_id),units=basis.catalog.unitsByProduct.get(row.product_id)||[];
        const unit=h('select',{id:key+'-unit'},units.map(u=>h('option',{value:u.id,selected:u.id===row.unit_id},u.unit_name)));if(!units.some(x=>x.id===row.unit_id)){unit.value='';}
        const dec=(name,value)=>h('input',{id:key+'-'+name,dir:'ltr',type:'text',inputmode:'decimal',value,autocomplete:'off',maxlength:16});
        const count=dec('qty',row.qty),price=dec('price',row.price),discount=dec('discount',row.discount);row.hint=h('p',{class:'muted mp-find-caption'});
        function change(){markDirty();row.unit_id=unit.value;row.qty=count.value;row.price=price.value;row.discount=discount.value;msg.textContent='';refresh();}
        for(const n of [unit,count,price,discount])n.addEventListener('input',change);
        const before=row.prior?[T('قبل: ',"Before: "),qty(row.prior.qty),' ',row.prior.unit,' × ',m(row.prior.price)]:[T('بند جديد',"New line")];
        return inset((i===0?T('البند المعدّل · ',"Edited line · "):'')+(product?.name||row.prior?.name||T('الصنف غير متاح',"Product unavailable")),h('div',{class:'mp-edit-line'},h('p',{class:'muted'},before),h('div',{class:'mp-edit-fields'},field(T('الوحدة',"Unit"),unit),field(T('الكمية',"Quantity"),count)),field(T('سعر الوحدة المختارة',"Price for selected unit"),price),h('p',{class:'muted mp-find-caption'},T('سعر الفاتورة للبند فقط؛ ما بيغيّر سعر الصنف الافتراضي.',"This price applies to this invoice line only. It does not change the default product price.")),row.hint,h('details',{},h('summary',{},T('خصم وخيارات البند',"Line discount and options"),icon('chevron-down')),field(T('خصم البند',"Line discount"),discount),action(T('احذف البند من النسخة المقترحة',"Remove line from the proposed invoice"),()=>{markDirty();rows.splice(i,1);form();},'x'))));
      });
      editBody.replaceChildren(...edits.slice(0,1));const options=content.querySelector('.mp-edit-other');if(options)options.replaceChildren(...edits.slice(1));else editBody.rest=edits.slice(1);refresh();
    }
    function extras(){
      const product=h('select',{id:'mp-edit-add-product'},h('option',{value:''},T('اختَر الصنف',"Select a product")),basis.raw.map(x=>h('option',{value:x.id},x.name)));
      return h('details',{class:'mp-edit-extras'},h('summary',{},T('خيارات إضافية وبنود الفاتورة',"More options and invoice lines"),icon('chevron-down')),h('div',{class:'mp-edit-other'},editBody.rest||[]),field(T('تاريخ الفاتورة',"Invoice date"),d),field(T('الصنف',"Product"),product),action(T('إضافة بند',"Add line"),()=>{const p=basis.raw.find(x=>x.id===product.value),u=basis.catalog.unitsByProduct.get(p?.id)?.find(x=>x.is_base);if(!p||!u){msg.textContent=T('اختَر صنفاً له وحدة أساس.',"Select a product with a base unit.");return;}markDirty();rows.push({product_id:p.id,unit_id:u.id,qty:'1',price:'',discount:'0'});form();},'plus'));
    }
    for(const el of [d,reason,cash])el.addEventListener('input',()=>{markDirty();msg.textContent='';});
    function preview(){
      if(!mutable()){showBlock('permission');return;}const est=refresh(),rs=reason.value.trim();
      if(!est||!verifiedRange(d.value)||rs.length<3||rs.length>220||basis.walkin&&!basis.cash.some(x=>x.id===cash.value)||basis.walkin&&est.total<=0){msg.textContent=T('تحقّق من البنود والتاريخ، واكتب سبب التعديل. اختر الصندوق إذا كانت الفاتورة نقدية.',"Check the lines and date, and enter a reason. For a cash invoice, select a cash account.");return;}
      if(d.value===source.date&&JSON.stringify(est.items)===JSON.stringify(source.items.map(x=>({product_id:x.product_id,unit_id:x.unit_id,qty:Number(x.qty),price:Number(x.price),discount:Number(x.discount)})))){msg.textContent=T('ما في تغيير بالبنود أو بتاريخ الفاتورة.',"No changes to the invoice lines or date.");return;}
      const warn=h('p',{role:'alert',class:'mp-register-error'}),button=h('button',{class:'btn mp-primary',type:'button',onclick:()=>commit(button,warn,est,rs,d.value,cash.value)},icon('check'),T('اعتماد التعديل',"Confirm edit"));
      review.replaceChildren(h('header',{},h('h2',{id:'mp-edit-confirm-title'},T('راجع التعديل قبل التسجيل',"Review edit before posting")),action(T('إلغاء',"Cancel"),()=>review.close())),h('div',{class:'mp-period-fields'},h('p',{},T('مكيال بيحفظ النسخة القديمة وبيسجّل النسخة المعدّلة بنفس الرقم.',"Mikyal keeps the previous version and posts the edited version under the same invoice number.")),ledger(val(T('رقم الفاتورة',"Invoice number"),bdi(inv.doc_no)),val(T('الإجمالي المقترح',"Proposed total"),m(est.total)),val(T('باقي الفاتورة المتوقع',"Expected remaining balance"),m(est.due)),val(T('السبب',"Reason"),rs),basis.walkin?val(T('صندوق الدفعة الجديدة',"Cash account for the new payment"),basis.cash.find(x=>x.id===cash.value)?.name):null),warn,button));review.showModal();
    }
    async function commit(button,warn,est,rs,date,cashId){
      if(sending||done||awaiting||!mutable())return;button.disabled=true;sending=true;warn.textContent=T('جارٍ إعادة التحقق من الفاتورة…',"Checking the invoice again…");let op,record;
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
      }catch(e){if(here()){if(e?.message==='EDIT_PURCHASE_ADJUSTMENT'){showBlock('adjustment');return;}warn.textContent=op||record?T('ما قدرنا نثبت نتيجة التسجيل. راجع المزامنة قبل محاولة ثانية.',"Could not confirm the posting result. Check Sync before trying again."):T('ما قدرنا نتحقق من آخر البيانات؛ ما أرسلنا التعديل.',"Could not verify the latest data. The edit was not submitted.");if(record){clearDirty();button.disabled=true;review.close();waitState(T('النتيجة غير مؤكدة. لا ترسل نفس التعديل مرة ثانية قبل مراجعة سجل المزامنة.',"The result is unconfirmed. Do not submit the same edit again before checking Sync."));}}}
      finally{sending=false;if(!awaiting)button.disabled=false;if(!mutable()&&here()&&review.open&&!sending){warn.textContent=T('لا يوجد اتصال أو صلاحية حالياً. ما في تأكيد للتعديل.',"Connection or permission is unavailable. The edit is not confirmed.");}}
    }
    form();content.replaceChildren(editBody,inset(T('قبل الحفظ',"Before posting"),summary,note(basis.walkin?T('زبون الفاتورة بيضل نقدي. تأكّد من صندوق الدفعة الجديدة.',"This remains a cash invoice. Check the cash account for the new payment."):T('العميل أو المورد بيضل نفسه. من الدفعة السابقة بينحسب على هالفاتورة لحد مجموعها الجديد. أي زيادة بتضل بلا فاتورة.',"The customer or supplier stays the same. The previous payment applies up to the new total. Any excess stays unallocated."))),inset(T('ليش عم تعدّل؟',"Why are you editing?"),h('div',{class:'mp-edit-line'},field(T('سبب التعديل',"Reason for editing"),reason),basis.walkin?field(T('صندوق الدفعة الجديدة',"Cash account for the new payment"),cash):null,msg)),extras());sticky.replaceChildren(action(T('مراجعة التعديل',"Review edit"),preview,'check',{class:'btn mp-primary'}));
  }
  function waitState(copy){awaiting=true;sticky.replaceChildren();title(T('التعديل لسه مش مؤكّد',"Edit not yet confirmed"),docText());content.replaceChildren(note(copy,'warn'),go(T('افتح سجل المزامنة',"Open Sync log"),'#/sync','refresh-cw'));}
  async function track(op,replacement){
    if(!here())return;tracked=op?.op_id||tracked;
    if(op?.status==='pending'||op?.status==='sending'){waitState(T('طلب التعديل محفوظ بانتظار الإرسال. ما تأكّد تغيير الفاتورة.',"The edit request is saved and waiting to be sent. No invoice change is confirmed."));return;}
    if(ownSalesActions()&&needsMarginReview(op)){
      awaiting=false;sticky.replaceChildren();title(T('موافقة المالك مطلوبة','Owner approval needed'),docText());
      content.replaceChildren(inset(T('التعديل ما تسجّل','Edit not posted'),marginReviewControls({op,lang:()=>language,read,business:business.id,active:()=>here()&&ownSalesActions()&&tracked===op.op_id,retry:async old=>{
        const next=await retry?.(old);if(!next||!here()||tracked!==old.op_id)return;
        await track(next,replacement);
      }}),action(T('ابدأ تعديل جديد','Start a new edit'),async ev=>{
        const b=ev.currentTarget;if(!here()||tracked!==op.op_id||!discard)return;
        const finish=actionBusy(b);clearActionIssue(b);
        try{
          const result=await read('cancel_cashier_edit_margin_v1',{p_business:business.id,p_sale:replacement,p_device:device()},opts());
          if(result?.state!=='cancelled')throw Error('CANCELLATION_UNVERIFIED');
          if(!here())return;await discard(op);tracked='';await load();
        }catch{if(here())actionIssue(b,T('ما قدرنا نأكد إلغاء الطلب القديم.','Could not confirm that the old request was cancelled.'));}
        finally{finish?.();}
      },'plus')),go(T('رجوع للفاتورة','Back to invoice'),invoiceLink('current'),'receipt'));
      return;
    }
    if(['conflict','rejected'].includes(op?.status)){const key=changeError(op.error_code||String(op.error||'').split(':')[0]);if(key){if(key==='stale')try{inv=await readInvoice();}catch{}showBlock(key);}else{awaiting=false;sticky.replaceChildren();title(T('التعديل ما تسجّل',"Edit not posted"),docText());content.replaceChildren(note(T('مكيال رفض طلب التعديل. راجع السبب في سجل المزامنة.',"Mikyal rejected the edit request. Check the Sync log for the reason."),'warn'),go(T('افتح سجل المزامنة',"Open Sync log"),'#/sync','refresh-cw'),go(T('رجوع للفاتورة',"Back to invoice"),invoiceLink('current'),'receipt'));}return;}
    if(op?.status!=='processed'||!goodId(replacement)){waitState(T('ما قدرنا نثبت تسجيل التعديل. راجع سجل المزامنة.',"Could not verify that the edit was posted. Check the Sync log."));return;}
    try{
      const [newInvoice,oldInvoice]=await Promise.all([readInvoice(replacement),readInvoice(id)]);if(!here())return;
      if(!confirmedRevision(op.result,inv,newInvoice)||oldInvoice.meta.superseded_by!==newInvoice.id)throw Error('RESULT_UNVERIFIED');
      done=true;awaiting=false;sticky.replaceChildren();title(T('تم تأكيد التعديل',"Edit confirmed"),T('تسجّلت النسخة المعدّلة في مكيال.',"The edited version is posted in Mikyal."),invoiceLink('current',newInvoice.id),T('النسخة الحالية',"Current version"));
      const payments=Array.isArray(op.result.payments)?op.result.payments:null;
      const amountTransferred=ownSalesActions()&&amountOk(op.result.payment_applied)?Number(op.result.payment_applied):payments?.every(x=>goodId(x.payment_id)&&amountOk(x.moved))?payments.reduce((sum,x)=>sum+Number(x.moved),0):null;
      const moneyNew=n=>money(n,newInvoice.meta.currency_code);
      content.replaceChildren(h('span',{class:'mp-bill-state ok mp-edit-success'},icon('check'),T('النسخة الحالية · مراجعة ',"Current version · Revision ")+newInvoice.meta.edit_revision),totals(val(T('الإجمالي الجديد',"New total"),moneyNew(newInvoice.total)),val(T('باقي الفاتورة',"Balance remaining"),moneyNew(newInvoice.outstanding))),ledger(val(T('رقم الفاتورة',"Invoice number"),bdi(newInvoice.doc_no)),verified?.basis?.walkin?null:val(T('من الدفعة السابقة لهذه الفاتورة',"Previous payment applied to this invoice"),amountTransferred===null?T('غير مثبت في النتيجة',"Not confirmed in the result"):moneyNew(amountTransferred))),tiles(newInvoice.items.map(r=>billRow(r.name,[qty(r.qty),' ',r.unit],moneyNew(r.total)))),ownSalesActions()?go(T('افتح الفاتورة الحالية','Open current invoice'),invoiceLink('current',newInvoice.id),'receipt'):go(T('عرض سجل التعديلات',"View revision history"),invoiceLink('history',newInvoice.id),'file-text'),note(T('الفاتورة الظاهرة هون هي النسخة المسجّلة. العمليات المحلية المعلّقة ما بتظهر كتأكيد.',"This is the posted invoice version. Unsent changes are never shown here as confirmed.")));
    }catch{if(here())waitState(T('وصل رد، لكن النسخة الجديدة لسه ما أمكن التحقق منها. راجع المزامنة أو افحص الفاتورة مجدداً.',"A response arrived, but the new version could not be verified yet. Check Sync or reopen the invoice."));}
  }
  async function load(){
    if(!here())return;title(mode==='edit'?editTitle():mode==='history'?T('سجل التعديلات',"Revision history"):T('الفاتورة',"Invoice"),null);content.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T('جارٍ التحقق من الفاتورة…',"Verifying the invoice…")),loadingSkeleton(mode==='edit'?'form':mode==='history'?'table':'detail'));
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
    }catch(e){if(here()&&ticket===check)showBlock(e?.message==='EDIT_TENDER_REVIEW_REQUIRED'?'tender':e?.message==='EDIT_PURCHASE_ADJUSTMENT'?'adjustment':e?.message==='EDIT_PURCHASE_COST_SCOPE'||mode==='edit'&&!mutable()?'permission':'source');}
  }
  window.addEventListener('syncstate',()=>{if(!here()||!awaiting||!tracked||done||serviceRefresh)return;serviceRefresh=existing(id,tracked).then(op=>{if(op&&op.status!=='pending'&&op.status!=='sending')return track(op,op.payload?.doc?.id);}).catch(()=>{}).finally(()=>{serviceRefresh=null;});},{signal});
  window.addEventListener('beforeunload',e=>{if(dirty||sending){e.preventDefault();e.returnValue='';}},{signal});
  const initialHash=location.hash;
  function ask(onLeave,{languageSwitch=false}={}){
    if(leave.open)return;
    const close=()=>leave.close(),confirm=action(T('كمّل التعديل',"Keep editing"),close,null,{class:'btn mp-primary'});
    const quit=action(languageSwitch?T('غيّر اللغة بدون حفظ',"Change language without saving"):T('اطلع بدون حفظ',"Leave without saving"),()=>{if(sending)return;clearDirty();close();onLeave();});
    leave.replaceChildren(h('header',{},h('h2',{id:'mp-edit-leave-title'},sending?T('جارٍ التحقق من التسجيل',"Checking the posting result"):T('في تغييرات ما انحفظت',"Unsaved changes")),action(T('إلغاء',"Cancel"),close)),h('p',{},sending?T('استنى لحتى تظهر حالة التسجيل.',"Wait for the posting status."):languageSwitch?T('تغيير اللغة هون بيفتح التعديل من جديد. تغييراتك اللي ما انحفظت رح تروح.',"Changing the language reopens the editor. Unsaved changes will be lost."):T('إذا طلعت، التغييرات على هذا الجهاز ما بتنحفظ.',"If you leave, your changes on this device will not be saved.")),h('div',{class:'mp-edit-leave-actions'},confirm,sending?null:quit));leave.showModal();
  }
  frame.invoiceCorrection={currentHash:initialHash,changed:()=>dirty||sending,ask,dispose(){life.abort();for(const d of [review,more,leave])if(d.open)d.close();}};
  load();return frame;
}
