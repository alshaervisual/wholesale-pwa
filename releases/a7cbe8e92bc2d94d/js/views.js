import {ownerMarginPanel,needsMarginReview} from './mikyal-margin-review.js';
import {actionBusy,actionIssue,clearActionIssue} from './mikyal-action-feedback.js';
import {classicStatementExportPaper,statementIdentity,issuerDetails} from './mikyal-statement-export-paper.js';
import {classicFinderPaper,classicFinderTotals,classicFinderRows,finderAction,finderNotice} from './mikyal-classic-finder-paper.js';
import {postedAverageBaseCost,readCountDamageUnits} from './mikyal-classic-count-details.js';
import {datedClassicShell,datedActions,datedNotice,datedRecordTable,datedLineDetails,datedPerformanceMetrics,datedFinanceResults,classicSnapshotActions,classicReportExportMenu,classicIntegrityResult,datedPaperAction,classicStatementControls} from './mikyal-classic-dated-paper.js';
import {currentLanguage,mkText,useLanguage} from './mikyal-more.js';
import { workspaceHeading, sectionHead, workspace, workPanel, controls, workActions, workSheet, workConfirm, warning, metricRows, catalogSheet } from './mikyal-workspace-ui.js';
import { warehouseLabel, h, num, money, fmt, today, monthStart, toast, errText, uuid, norm, loadingSkeleton} from './util.js';
import {invoiceProductBlock,invoiceProductNotice,invoiceProductStatusText} from './mikyal-product-status.js';
import { cat, baseUnit, stockOf, partyName, can, loadCatalog, genBarcode, barcodesOfUnit, matchProductScan } from './data.js';
import { top, field, sel, tabs, modal, confirmBox, productPicker, dataTable, kpi, recentIds, bumpRecent, barcodeSheet } from './ui.js';
import { lineEditor, paymentRows, afterSubmit } from './docs.js';
import { dateField, notesField, hint, toggle, smartSelect, numInput } from './fields.js';
import { iconEl } from './icons.js';
import { mountPartyStatement, statementPath, statementRange, verifiedStatement, readStatementMetadata, statementMemo, statementNote } from './mikyal-party-statement.js';
import { accountsPath, mountPartyAccounts, validPartyAccountId } from './mikyal-party-accounts.js';
import { mountInvoiceCorrection } from './mikyal-invoice-correction.js';
import { mountInvoiceFinder, kinds as correctionKinds, findPath, invoicePath } from './mikyal-invoice-finder.js';
import { mountOperationLogs, logCopy } from './mikyal-operation-logs.js';
import { mountSupplierReport } from './mikyal-report-supplier.js';
import { mountReportsBoard, reportPages } from './mikyal-reports-board.js';
import { mountInventoryReport } from './mikyal-inventory-reports.js';
import { mountProductProfile } from './mikyal-product-profile.js';
import { mountMikyalStock, verifiedStockCatalog, stockItems, verifiedStockCosts } from './mikyal-stock.js';
import {countValueLine,countValueTotals,previewNumber,sameUnits,stockoutEstimate} from './mikyal-count-value.js';
import { mountSupplierPayment } from './mikyal-supplier-payment.js';
import {saleId,saleDetail,saleMetadata,verifiedSaleReceipt,saleReceiptOpen} from './mikyal-sale-register-data.js';
import { purchaseDetailView, verifiedPurchaseDetail } from './mikyal-purchase-detail.js';
import { createPurchaseRegister } from './mikyal-purchase-register.js';
import { mikyalMark, pilotNav, pilotMore } from './mikyal-pilot-ui.js';
import { scanWithCamera, cameraSupported } from './scanner.js';
import { sheetImport } from './sheetimport.js';
import { showInvoiceDoc, loadStore, saveStore } from './invoicedoc.js';
import * as SY from './sync.js';
import * as D from './idb.js';
import { rpc, select as dbSelect, getSession } from './api.js';
import { toXlsx, toCsv, download, printPage } from './export.js';
import { importCard } from './importer.js';
import { decimal as invoiceDecimal } from './mikyal-sale-data.js';
import { purchaseTotals,purchaseIssue } from './mikyal-purchase-data.js';
import { saleSignatureCard } from './mikyal-signature-settings.js';
import { addBarcode, linkBarcodeModal, KIND_LABEL } from './barcodes.js';

const B = () => SY.state.business;
const rerender = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
// يعيد الرسم بعد المزامنة فقط إن بقي المستخدم في الشاشة نفسها (لا نمسح ما يكتبه في شاشة أخرى)
const flushThenRerender = async () => { const h0 = location.hash; await SY.flush(); if (location.hash === h0) rerender(); };
const whName=id=>warehouseLabel(cat.warehouses.find(w=>w.id===id),cat.warehouses);
const whOpts=()=>cat.warehouses.map(w=>[w.id,warehouseLabel(w,cat.warehouses)]);
const partyOpts = (types, blank) => [...(blank ? [['', blank]] : []), ...cat.parties.filter(p => types.includes(p.party_type)).map(p => [p.id, p.name])];
const defaultWh = () => (cat.warehouses.find(w => w.is_default) || cat.warehouses[0])?.id;
const dateInput = (v = today(), id = 'doc-date') => dateField(v, id);


// اختيار طرف (زبون/مورد) ببحث واقتراحات (الأحدث استعمالاً أولاً) + إضافة جديد + تعديل المختار دون مغادرة الفاتورة
const PARTY_TYPES = { customer: 'زبون', supplier: 'مورد', both: 'زبون ومورد' };
function partyField({ types, blank, id, canEdit, placeholder, onPick, localize=false }) {
  const defType = types[0];
  const items = () => { const rec = recentIds('recent:party'); return cat.parties.filter(p => types.includes(p.party_type)).map(p => ({ id: p.id, label: p.name, sub: p.phone || '', search: p.phone || '', r: rec.indexOf(p.id) })).sort((a, b) => (a.r < 0 ? 999 : a.r) - (b.r < 0 ? 999 : b.r)); };
  const edit = h('button', { type: 'button', class: 'btn sm sec', id: id + '-edit', hidden: true, onclick: () => entityForm('parties', 'تعديل جهة', PARTY_FORM(types), cat.parties.find(p => p.id === ss.value()), r => ss.set(r.id), { existing: () => cat.allParties, localize }) }, 'تعديل');
  const ss = smartSelect({ id, items, placeholder, blank, onPick: x => { edit.hidden = !x || !canEdit; onPick?.(x); } });
  const add = canEdit ? h('button', { type: 'button', class: 'btn sm sec', id: id + '-new', onclick: () => entityForm('parties', 'جهة جديدة', PARTY_FORM(types), { party_type: defType }, r => ss.set(r.id), { existing: () => cat.allParties, localize }) }, '+ جديد') : null;
  return { ...ss, el: h('div', {}, ss.el, h('div', { class: 'pf-actions' }, add, edit)), remember: () => ss.value() && bumpRecent(ss.value(), 'recent:party') };
}
let _cash=null;
async function cashBalance(id){
  const biz=B(),actor=getSession()?.user?.id;
  if(!id||!biz||!actor)return null;
  const same=()=>B()===biz&&getSession()?.user?.id===actor&&SY.state.pullAccess?.business===biz&&can(SY.state.pullAccess.permissions,'reports.view');
  if(!same())return null;
  try{
    let entry=_cash;
    if(!entry||entry.biz!==biz||entry.actor!==actor||Date.now()-entry.at>30000){
      const rows=await rpc('report_cash_movement',{p_business:biz,p_from:'2000-01-01',p_to:'2999-12-31'});
      if(!same()||!Array.isArray(rows))return null;
      entry=_cash={biz,actor,at:Date.now(),rows};
    }
    const balance=entry.rows.find(x=>x.cash_account_id===id)?.closing;
    return same()&&balance!=null&&Number.isFinite(Number(balance))?Number(balance):null;
  }catch{return null;}
}
function cashGuard(cashSel,amtInput,outflow=()=>true,{copy,additional=()=>0}={}){
  const el=hint();let bal=null,version=0;
  const T=copy?.text||((ar)=>ar);
  const upd=()=>{if(bal==null)return el.set('');const over=outflow()&&num(amtInput.value)+additional()>bal+1e-9;
    el.set(T('الرصيد المتاح: ','Available balance: ')+money(bal)+(over?T('. المبلغ أكبر من الرصيد؛ النظام ما بيسمح برصيد سالب.','. The amount exceeds the balance. Negative balances are not allowed.') : ''),over?'err':'');};
  const load=async()=>{const req=++version,id=cashSel.value;bal=null;upd();const result=await cashBalance(id);if(req===version&&id===cashSel.value){bal=result;upd();}};
  cashSel.addEventListener('change',load);amtInput.addEventListener('input',upd);void load();el.update=upd;copy?.bind(upd);return el;
}
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const PRESETS = [['اليوم', () => [today(), today()]], ['هذا الأسبوع', () => { const d = new Date(), s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return [iso(s), today()]; }], ['هذا الشهر', () => [monthStart(), today()]],
  ['الشهر الماضي', () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))]; }], ['هذه السنة', () => [today().slice(0, 4) + '-01-01', today()]]];
let _debts = null, _debtsAt = 0;
async function partyBalance(id) {   // رصيد الطرف (يحتاج اتصالاً وصلاحية reports.view؛ يُتجاهل بصمت إن تعذّر)
  if (!id) return null;
  try { if (!_debts || Date.now() - _debtsAt > 60000) { _debts = await rpc('report_debts', { p_business: B() }); _debtsAt = Date.now(); } const r = _debts.find(x => x.party_id === id); return r ? Number(r.balance) : 0; } catch { return null; }
}
function balanceText(kind, b) { if (b == null) return ''; if (Math.abs(b) < 0.005) return 'الرصيد الحالي: صفر'; const owes = kind === 'customer' ? b > 0 : b < 0; return (kind === 'customer' ? (owes ? 'عليه لنا: ' : 'له عندنا: ') : (owes ? 'علينا له: ' : 'له علينا دفعة زائدة: ')) + money(Math.abs(b)); }
function summaryEffect(kind, total, paid, hasParty) {
  const rest = Math.max(total - paid, 0); const over = paid - total;
  if (total <= 0) return 'أضف بنوداً لترى أثر العملية على المخزون والرصيد.';
  const inv = kind === 'sale' ? 'سينقص المخزون' : 'سيزيد المخزون';
  const bal = kind === 'sale' ? 'ويزيد رصيد الزبون' : 'ويزيد رصيد المورد (علينا)';
  return `${inv}. المدفوع ${money(Math.min(paid, total))} من ${money(total)}` + (rest > 0.005 ? ` — المتبقي ${money(rest)} ${hasParty ? bal : '(غير مسموح لزبون نقدي)'}.` : '.') + (over > 0.005 ? ` تنبيه: المدفوع يزيد ${money(over)} عن الإجمالي.` : '');
}
function postButtonError(button,op){
  const lang=currentLanguage(), T=(ar,en)=>mkText(ar,en,lang);
  const reasons={INSUFFICIENT_CASH:['رصيد الصندوق ما بكفّي.','The cash account balance is too low.','خفّض المبلغ أو اختَر صندوق ثاني.','Lower the amount or choose a different cash account.'],INSUFFICIENT_STOCK:['المخزون ما بكفّي.','There is not enough stock.','راجع كمية الأصناف أو اختَر مستودع ثاني.','Check item quantities or choose another warehouse.'],OVER_ALLOCATION:['التوزيع أكبر من المتبقي.','The allocation exceeds the amount due.','أعد تحميل الفواتير وعدّل التوزيع.','Reload the invoices and adjust the allocation.'],EDIT_CONFLICT:['المستند تغيّر من جهاز ثاني.','The document changed on another device.','افتح آخر نسخة وراجع الأرقام قبل ما تعيد المحاولة.','Open the current version and check the figures before trying again.']};
  const code=op?.error_code||op?.error;const detail=Object.hasOwn(reasons,code)?reasons[code]:null;
  if(detail)return actionIssue(button,T(detail[0],detail[1]),T(detail[2],detail[3]));
  if(['conflict','rejected'].includes(op?.status))return actionIssue(button,T('ما تسجّلت العملية.','The transaction was not recorded.'),T('افتح سجل المزامنة لتعرف سبب الرفض قبل ما تعيدها.','Check Device activity for the reason before trying again.'));
  actionIssue(button,T('ما قدرنا نتأكد من الحفظ.','Could not confirm the save.'),T('افحص سجل المزامنة قبل ما تعيد المحاولة.','Check Device activity before trying again.'));
}
async function submitDoc(type,payload,label,okMsg,btn,{ok}={}){
  if(btn)btn.disabled=true;
  try{
    const op=await SY.submit(type,payload,label);_cash=null;
    if(!ok||ok()){
      if(btn?.isConnected&&['conflict','rejected'].includes(op.status))postButtonError(btn,op);
      else if(!Array.isArray(okMsg)||currentLanguage()==='ar')await afterSubmit(op,Array.isArray(okMsg)?okMsg[0]:okMsg);
      else if(op.status==='processed')toast([okMsg[1],op.result?.doc_no?h('bdi',{dir:'ltr'},' '+op.result.doc_no):null],'ok','en');
      else if(['conflict','rejected'].includes(op.status))toast('Transaction not recorded. Check Device activity for the reason.','error','en');
      else toast('Saved on this device and waiting to sync.','info','en');
    }
    return op;
  }catch(error){
    if(!ok)throw error;
    if(ok())postButtonError(btn,{status:'unknown'});
    return {status:'unknown'};
  }finally{if(btn)btn.disabled=false;}
}
// باركود تلقائي لأي صنف/وحدة يُضاف لفاتورة وليس له باركود (يتطلب صلاحية إدارة الأصناف)
async function ensureBarcode(p, u) {
  if (!p || !u || cat.barcodes.some(b => b.product_unit_id === u.id)) return;
  const code = genBarcode(); const row = { id: uuid(), business_id: B(), product_id: p.id, product_unit_id: u.id, barcode: code };
  cat.barcodes.push(row);
  try { await SY.enqueue('upsert', { table: 'product_barcodes', row: { id: row.id, product_id: p.id, product_unit_id: u.id, barcode: code } }, 'باركود ' + code); await D.put('product_barcodes', row); toast('أُنشئ باركود تلقائي للصنف «' + p.name + '»: ' + code, 'info'); }
  catch { cat.barcodes.splice(cat.barcodes.indexOf(row), 1); }
}
// سعر يدوي للفاتورة كاملة (خصم للزبون/المورد): يُوزَّع كخصم على البنود عند الحفظ
function manualPrice(ed, label='سعر الفاتورة اليدوي (عند خصم للزبون)', locale=()=>'ar') {
  const hnt = hint(), T=(ar,en)=>mkText(ar,en,locale());
  const inp = numInput({ kind: 'money', value: '', attrs: { id: 'manual-total', placeholder: 'اختياري — يُستعمل بدل مجموع البنود' }, onValue: (v, i) => ed.setManual(i.value.trim() === '' ? null : v) });
  const upd = () => { const g = ed.gross(); if (inp.value.trim() === '') return hnt.set(''); if (num(inp.value) >= g) hnt.set(T('السعر اليدوي ليس أقل من مجموع البنود ('+money(g)+'): لن يُطبَّق خصم','The manual total is not below the line subtotal ('+money(g)+'). No discount will apply.'), 'warn'); else hnt.set(T('مجموع البنود '+money(g)+' — الخصم الموزَّع على البنود: '+money(ed.discountInfo()),'Line subtotal: '+money(g)+'. Discount spread across lines: '+money(ed.discountInfo()))); };
  ed.onchange(upd);
  const refreshLocale=()=>{inp.placeholder=T('اختياري — يُستعمل بدل مجموع البنود','Optional: use instead of the line subtotal');upd();};
  refreshLocale();
  return { refreshLocale, el: h('div', {}, field(label, inp), hnt), reset: () => { inp.value = ''; ed.setManual(null); upd(); } };
}
// حفظ باركود لوحدة (يُرفض إن كان لوحدة أخرى) — يعيد نص الخطأ أو null
async function persistBarcode(u, code) {
  code = String(code || '').trim(); if (!code) return null;
  const t = cat.barcodes.find(b => b.barcode === code);
  if (t && t.product_unit_id === u.id) return null;
  const r = await addBarcode(u, code, { source: 'manual' });   // التعارض يُسجَّل في «تعارض الباركودات» للمراجعة
  return r.status === 'conflict' ? `الباركود ${code} مستعمل لصنف «${r.owner}» — سُجّل للمراجعة في «الأصناف ← تعارض الباركودات»` : null;
}
// تطبيق تعديلات أسعار البيع/الباركود التي كُتبت في «تفاصيل الوحدات» داخل فاتورة الشراء
async function applyUnitEdits(edits) {
  for (const e of edits) { const u = e.unit;
    if (e.barcode) { const err = await persistBarcode(u, e.barcode); if (err) { toast(err, 'error'); return false; } }
    if (e.sale != null || e.buy != null) { const nu = { default_sale_price: e.sale != null ? e.sale : (u.default_sale_price ?? null), default_purchase_price: e.buy != null ? e.buy : (u.default_purchase_price ?? null) }; const row = { id: u.id, product_id: u.product_id, unit_name: u.unit_name, level_no: u.level_no, conversion_to_base: u.conversion_to_base, is_base: !!u.is_base, ...nu };
      await SY.enqueue('upsert', { table: 'product_units', row }, 'سعر بيع ' + u.unit_name); await D.put('product_units', { ...u, business_id: B(), ...nu }); }
  }
  return true;
}
function guardOnline(fn) { return async (...a) => { try { return await fn(...a); } catch (e) { toast(e.offline ? 'هذه الشاشة تحتاج اتصالاً بالإنترنت' : errText(e), 'error'); } }; }

const showInvoice = guardOnline(async (id, kind, onChange, scope) => {
  const actor=getSession()?.user?.id,biz=scope?.biz||B(),device=SY.state.device,originHash=location.hash;
  const same=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&(!scope||scope.active())&&location.hash===originHash;
  let inv=scope?.invoice;try{if(!inv)inv=await rpc('get_invoice',{p_business:scope?.biz||B(),p_kind:kind,p_id:id},{signal:scope?.signal});}catch(e){if(scope?.signal?.aborted||scope&&!scope.active())return;if(scope?.onError)return scope.onError(e);throw e;}
  const { ctx: appCtx } = await import('./app.js');
  if(!same()||scope?.signal?.aborted)return;
  if(!inv||inv.id!==id||inv.kind!==kind||!Array.isArray(inv.items)){if(scope?.onError)return scope.onError();throw Error('ما قدرنا نتحقق من تفاصيل الفاتورة.');}
  const permissions=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:appCtx.perms;
  const mayReturn=()=>same()&&!!device&&SY.state.device===device&&can(permissions(),kind==='sale'?'sales.create':'purchases.create')&&can(permissions(),'sync.use');
  const cashierOwnActions=()=>kind==='sale'&&can(permissions(),'cashier.sales_actions');
  const canReverse=()=>mayReturn()&&kind==='sale'&&(cashierOwnActions()||can(permissions(),'documents.reverse')); const canEditDoc=mayReturn()&&(cashierOwnActions()||can(permissions(),'documents.edit')); const isOld = scope?.present ? !!inv.superseded_by : String(inv.doc_no).includes('~'); const canPay = can(appCtx.perms, 'finance.manage') && inv.party_id && Number(inv.outstanding) > 0.005; const paidAmt = Math.max(0, Number(inv.total) - Number(inv.outstanding));
  let m;
  const returnLocale=(scope?.classicLocale||scope?.lang)==='en'?'en':'ar',R=(ar,en)=>mkText(ar,en,returnLocale);
  const legacyPayControl = canPay && !scope?.classicLocale ? (() => { const amt = numInput({ kind: 'money', value: String(Number(inv.outstanding)), attrs: { id: 'inv-pay-amount' } }); const cash = sel(cat.cash.map(c => [c.id, c.name]), '', { id: 'inv-pay-cash' }); const dt = dateField(today(),'doc-date',{todayLabel:R('اليوم','Today'),yesterdayLabel:R('أمس','Yesterday')});
      return h('details', { class: 'noprint', open: true }, h('summary', { id: 'pay-toggle' }, kind === 'sale' ? R('تسجيل دفعة من الزبون على هذه الفاتورة','Record a customer payment for this invoice') : R('تسجيل دفعة للمورد على هذه الفاتورة','Record a supplier payment for this invoice')), h('div', { class: 'row' }, field(R('المبلغ (حتى المتبقي)','Amount (up to the balance due)'), amt), field(R('الصندوق','Cash account'), cash), field(R('التاريخ','Date'), dt)),
        h('button', { class: 'btn', id: 'inv-pay-save', onclick: async ev => { const a = num(amt.value); if (!(a > 0)) return toast(R('اكتب مبلغ الدفعة','Enter the payment amount.'), 'error', returnLocale); if (a > Number(inv.outstanding) + 0.005) return toast(R('المبلغ أكبر من المتبقي (' + money(inv.outstanding) + ')','The amount exceeds the balance due (' + money(inv.outstanding) + ').'), 'error', returnLocale);
          const op = await submitDoc('payment', { date: dt.value, party_id: inv.party_id, cash_account_id: cash.value, amount: a, direction: kind === 'sale' ? 'in' : 'out', ledger: kind === 'sale' ? 'customer' : 'supplier', allocations: [{ [kind === 'sale' ? 'sales_invoice_id' : 'purchase_invoice_id']: inv.id, amount: Number(a.toFixed(6)) }] }, kind === 'sale' ? 'دفعة على فاتورة ' + inv.doc_no : 'دفعة لفاتورة ' + inv.doc_no, ['سُجّلت الدفعة','Payment recorded'], ev.target); if (op.status === 'processed') { m.close(); onChange?.(); } } }, R('حفظ الدفعة','Save payment'))); })() : null;
  const retToast=(ar,en,kind='error')=>toast(R(ar,en),kind,returnLocale);
  const guardError=()=>retToast('ما قدرنا نثبت إن هالنسخة مسجّلة وحالية. ما حفظنا العملية.','Could not verify that this is the current posted invoice. Nothing was submitted.');
  async function verifiedReturnTarget(allow){
    if(!allow()||!navigator.onLine||!m.el?.isConnected||!validPartyAccountId(inv.id))return false;
    try{
      const table=kind==='sale'?'sales_invoices':'purchase_invoices';
      const q=new URLSearchParams({select:'id,business_id,doc_no,status,superseded_by',business_id:'eq.'+biz,id:'eq.'+inv.id,limit:'2'});
      const signal=scope?.signal?AbortSignal.any([scope.signal,AbortSignal.timeout(9000)]):AbortSignal.timeout(9000);
      const rows=await dbSelect(table,q.toString(),{signal});const r=rows?.[0];
      return allow()&&navigator.onLine&&m.el?.isConnected&&Array.isArray(rows)&&rows.length===1&&r.id===inv.id&&r.business_id===biz&&r.doc_no===inv.doc_no&&r.status==='posted'&&r.superseded_by===null;
    }catch{return false;}
  }
  const mayPay=()=>same()&&!!device&&SY.state.device===device&&can(permissions(),'finance.manage')&&can(permissions(),'sync.use');
  const classicPay = scope?.classicLocale && !isOld && mayPay() && inv.party_id && Number.isFinite(Number(inv.outstanding)) && Number(inv.outstanding)>0.005;
  const payControl=classicPay?(()=>{
    const ceiling=Number(inv.outstanding),T=R;
    const amt=numInput({kind:'money',value:String(ceiling),attrs:{id:'inv-pay-amount'}}),dt=dateField(today(),'inv-pay-date',{todayLabel:T('اليوم','Today'),yesterdayLabel:T('أمس','Yesterday')});
    const cash=sel(cat.cash.map(c=>[c.id,c.name]),'',{id:'inv-pay-cash',dir:'auto'});
    const notice=h('p',{class:'u-hint',role:'status',id:'inv-pay-status'});
    const button=h('button',{class:'btn',type:'button',id:'inv-pay-save',onclick:review},T('مراجعة الدفعة','Review payment'));
    const acct=id=>cat.cash.find(c=>c.id===id&&typeof c.name==='string'&&c.name.trim());
    const fail=(ar,en)=>notice.replaceChildren(T(ar,en));
    const syncLink=()=>h('a',{href:'#/sync',onclick:()=>m.close()},T('افتح المزامنة','Open Sync'));
    let submitting=false,held=false;
    function pending(){held=true;notice.replaceChildren(T('الدفعة محفوظة على هالجهاز، ولسه ما تسجّلت. ','The payment is saved on this device but has not been recorded. '),syncLink());}
    async function review(){
      if(submitting||held)return;
      if(!mayPay())return fail('ما عدنا نقدر نتحقق من صلاحية تسجيل الدفعة.','Payment permission could not be verified.');
      const amount=num(amt.value),account=acct(cash.value),date=dt.value;
      if(!(amount>0)||!Number.isFinite(amount))return fail('اكتب مبلغ الدفعة.','Enter a payment amount greater than zero.');
      if(amount>ceiling+0.005)return fail('المبلغ أكبر من المتبقي ('+money(ceiling)+').','The amount is greater than the remaining balance ('+money(ceiling)+').');
      if(!account)return fail('اختَر صندوق من القائمة.','Choose a cash account from the list.');
      if(!date||!dt.input.checkValidity())return fail('اختَر تاريخ للدفعة.','Choose a valid payment date.');
      if(!navigator.onLine)return fail('اتّصل بالإنترنت عشان نتأكد من الفاتورة قبل الحفظ.','Connect to verify the invoice before saving the payment.');
      notice.replaceChildren();submitting=true;button.disabled=true;
      const stale=()=>fail('تغيّرت الفاتورة أو ما قدرنا نتحقق منها. ما حفظنا الدفعة.','The invoice changed or could not be verified. No payment was submitted.');
      try{
        const direction=kind==='sale'?'in':'out',ledger=kind==='sale'?'customer':'supplier';
        const key=kind==='sale'?'sales_invoice_id':'purchase_invoice_id';
        const reviewData=metricRows([[T('الفاتورة','Invoice'),inv.doc_no],[kind==='sale'?T('قبض من','Receive from'):T('دفع إلى','Pay to'),inv.party||null],[T('المبلغ','Amount'),money(amount)],[T('الصندوق','Cash account'),account.name],[T('التاريخ','Date'),date]],T('غير متاح','Unavailable'));
        if(!await workConfirm(T('مراجعة الدفعة','Review payment'),kind==='sale'?T('قبض من الزبون لهذه الفاتورة فقط','Customer receipt for this invoice only'):T('دفع للمورد لهذه الفاتورة فقط','Supplier payment for this invoice only'),reviewData,T('تأكيد الدفعة','Confirm payment'),'wallet',{locale:returnLocale}))return;
        if(!mayPay()||!m.el?.isConnected||!acct(account.id))return stale();
        const list=await SY.list();
        if(list.some(o=>o.type==='payment'&&['pending','sending'].includes(o.status)&&Array.isArray(o.payload?.allocations)&&o.payload.allocations.some(row=>row?.[key]===inv.id)))return pending();
        const signal=scope.signal?AbortSignal.any([scope.signal,AbortSignal.timeout(9000)]):AbortSignal.timeout(9000);
        const check=await Promise.allSettled([verifiedReturnTarget(mayPay),rpc('get_invoice',{p_business:biz,p_kind:kind,p_id:inv.id},{signal})]);
        const fresh=check[1].value;
        if(!mayPay()||!m.el?.isConnected||!navigator.onLine||!acct(account.id)||check[0].value!==true||!fresh||fresh.id!==inv.id||fresh.kind!==kind||fresh.doc_no!==inv.doc_no||fresh.party_id!==inv.party_id||fresh.outstanding==null||!Number.isFinite(Number(fresh.outstanding))||Number(fresh.outstanding)!==ceiling)return stale();
        const op=await SY.submit('payment',{date,party_id:inv.party_id,cash_account_id:account.id,amount,direction,ledger,allocations:[{[key]:inv.id,amount:Number(amount.toFixed(6))}]},kind==='sale'?'دفعة على فاتورة '+inv.doc_no:'دفعة لفاتورة '+inv.doc_no);
        _cash=null;
        if(!same()||!m.el?.isConnected)return;
        switch(op.status){
          case 'processed':toast([T('تم تسجيل الدفعة','Payment recorded'),op.result?.doc_no?h('bdi',{dir:'ltr'},' '+op.result.doc_no):null],'ok',returnLocale);m.close();onChange?.();break;
          case 'pending':case 'sending':pending();break;
          case 'conflict':case 'rejected':notice.replaceChildren(T('الخادم رفض الدفعة. المدخلات زي ما هي.','The server rejected the payment. Your entries were kept.'),...(op.error?[h('span',{class:'mk-log-original'},' ',T('رد الخادم: ','Server details: '),logDirection(op.error))]:[]));break;
          default:notice.replaceChildren(T('الدفعة مش مؤكّدة. راجع المزامنة قبل ما تعيدها. ','The payment is not confirmed. Check Sync before trying again. '),syncLink());
        }
      }catch{if(same())notice.replaceChildren(T('تعذّر تأكيد الدفعة. راجع المزامنة قبل ما تعيدها. ','Could not confirm the payment. Check Sync before trying again. '),syncLink());}
      finally{submitting=false;button.disabled=held;}
    }
    return h('details',{class:'noprint mk-workspace mk-return-controls mk-classic-pay',open:true},h('summary',{id:'pay-toggle'},iconEl('wallet'),kind==='sale'?T('تسجيل دفعة من الزبون','Record a customer receipt'):T('تسجيل دفعة للمورد','Record a supplier payment'),iconEl('chevron-down')),
      h('p',{class:'muted'},kind==='sale'?T('بتنقبض لهالفاتورة بس. الحدّ هو المبلغ المتبقي.','This receipt applies only to this invoice, up to the remaining balance.'):T('بتندفع لهالفاتورة بس. الحدّ هو المبلغ المتبقي.','This payment applies only to this invoice, up to the remaining balance.')),
      controls(field(T('المبلغ','Amount'),amt),field(T('الصندوق','Cash account'),cash),h('div',{},h('label',{for:'inv-pay-date'},T('التاريخ','Date')),dt)),notice,button);
  })():legacyPayControl;
  let held=false;
  async function commitReturn(ev,allow,type,body,review,label,success,status){
    const b=ev.currentTarget;if(held||!allow()||!navigator.onLine)return guardError();
    held=true;b.disabled=true;
    const pendingMessage=()=>status.replaceChildren(R('في طلب لهالفاتورة محفوظ على هالجهاز ولسه ما تسجّل. ','An operation for this invoice is saved on this device, but it has not been recorded. '),h('a',{href:'#/sync',onclick:()=>m.close()},R('راجع المزامنة قبل إعادة المحاولة.','Check Sync before trying again.')));
    try{
      const reverse=type==='reverse_sale';
      if(!await workConfirm(reverse?R('تأكيد عكس الفاتورة','Review invoice reversal'):R('مراجعة المرتجع','Review return'),kind==='sale'?R('فاتورة بيع','Sales invoice'):R('فاتورة شراء','Purchase invoice'),warning(review),reverse?R('تأكيد العكس','Confirm reversal'):R('تأكيد المرتجع','Confirm return'),'undo-2',{locale:returnLocale}))return;
      const existing=(await SY.list()).some(o=>['pending','sending'].includes(o.status)&&(['sales_return','purchase_return'].includes(o.type)&&(o.payload.sales_invoice_id===inv.id||o.payload.purchase_invoice_id===inv.id)||o.type==='reverse_sale'&&o.payload.id===inv.id));
      if(!allow()||!m.el?.isConnected)return;
      if(existing){pendingMessage();return;}
      if(!await verifiedReturnTarget(allow))return guardError();
      const op=await SY.submit(type,body,label);
      if(!same()||!m.el?.isConnected)return;
      if(returnLocale==='ar')await afterSubmit(op,success);
      else if(op.status==='processed')toast([success,op.result?.doc_no?h('bdi',{dir:'ltr'},' '+op.result.doc_no):null],'ok','en');
      if(op.status==='processed'){m.close();onChange?.();return;}
      if(['pending','sending'].includes(op.status)){
        pendingMessage();
        return;
      }
      if(['conflict','rejected'].includes(op.status)){
        status.replaceChildren(R('الخادم رفض العملية. الكمية والسبب ما تغيّروا. راجع رسالة الرفض.','The server rejected the operation. Your entries were kept.'));
        if(returnLocale==='en'&&op.error){const code=String(op.error).split(/[:\s]/)[0];const known={RETURN_EXCEEDS_SOLD:'Return quantity exceeds the remaining sold quantity.',RETURN_EXCEEDS_PURCHASED:'Return quantity exceeds the remaining purchased quantity.',ALREADY_REVERSED:'This invoice was already reversed.'};status.append(' ',Object.hasOwn(known,code)?known[code]+' ':'',h('span',{class:'mk-log-original'},'Server details: ',logDirection(op.error)));}
      }else status.replaceChildren(R('ما في تأكيد بتسجيل العملية. راجع المزامنة.','The operation is not confirmed. Check Sync before trying again.'));
    }catch(e){if(same()){if(returnLocale==='ar')toast(errText(e),'error');else toast(['Could not confirm the operation. Check Sync before trying again.',e?.message?h('bdi',{dir:'auto'},' '+e.message):null],'error','en');}}
    finally{
      const pending=!!status.querySelector('a');
      held=pending;b.disabled=pending;
      if(pending)for(const control of m.el?.querySelectorAll('#save-return,#save-reverse')||[])control.disabled=true;
    }
  }
  const status=h('p',{class:'u-hint',role:'status'});
  const returnControl=mayReturn()&&!isOld?h('details',{class:'noprint mk-workspace mk-return-controls'},h('summary',{id:'return-toggle'},iconEl('undo-2'),R('تسجيل مرتجع','Record a return'),iconEl('chevron-down')),h('p',{class:'muted'},kind==='sale'?R('يرجع الصنف لنفس الدفعات بتكلفته الأصلية. الخادم يتحقق من الكمية اللي ممكن ترجع.','Items go back to their original stock batches at their original cost. The server checks how much can be returned.'):R('يخرج المرتجع من الدفعة الأصلية فقط. الخادم يتحقق من الكمية اللي ممكن ترجع.','The return is taken from the original stock batch only. The server checks how much can be returned.')),
    dataTable([[R('الصنف','Item'),r=>logDirection(r.name)],[R('كمية الفاتورة','Invoice quantity'),r=>fmt(r.qty,3),'num'],[R('كمية المرتجع','Return quantity'),r=>h('input',{class:'ret-qty num',type:'text',inputmode:'decimal',dir:'ltr','aria-label':R('كمية مرتجع ','Return quantity for ')+r.name,dataset:{line:r.line_id}})]],inv.items),status,
    h('button',{class:'btn bad',id:'save-return',onclick:async ev=>{
      const selected=[];const seen=new Set();
      for(const i of m.el.querySelectorAll('.ret-qty')){
        if(!i.value.trim())continue;
        const qty=invoiceDecimal(i.value),id=i.dataset.line,src=inv.items.find(r=>r.line_id===id);
        if(qty===0)continue;
        if(!(qty>0)||!src||!validPartyAccountId(id)||seen.has(id)||!(qty<=Number(src.qty))){i.focus();return retToast('تأكد من كمية المرتجع. ما لازم تزيد عن كمية البند بالفاتورة.','Enter a valid return quantity, no greater than the invoice line quantity.');}
        seen.add(id);selected.push({id,qty,src});
      }
      if(!selected.length)return retToast('اكتب كمية المرتجع','Enter a return quantity.');
      const key=kind==='sale'?'sales_invoice':'purchase_invoice';
      const body={[key+'_id']:inv.id,date:today(),items:selected.map(({id,qty})=>({[key+'_item_id']:id,qty}))};
      const review=returnLocale==='ar'?'تأكيد المرتجع؟ فاتورة '+inv.doc_no+'. '+selected.map(({qty,src})=>src.name+': '+fmt(qty,6)+' '+src.unit).join('، ')+'. ما بنقدر نحذف المرتجع بعد تسجيله.':h('span',{},'Invoice ',h('bdi',{dir:'ltr'},inv.doc_no),'. ',selected.map(({qty,src},i)=>[i?', ':null,logDirection(src.name),': ',fmt(qty,6),' ',logDirection(src.unit)]),'. A posted return cannot be deleted.');
      await commitReturn(ev,mayReturn,kind==='sale'?'sales_return':'purchase_return',body,review,'مرتجع',R('تم تسجيل المرتجع','Return recorded'),status);
    }},R('اعتماد المرتجع','Review return'))):null;
  const reversalStatus=h('p',{class:'u-hint',role:'status'});
  const reverseControl=canReverse()&&!isOld?h('details',{class:'noprint mk-workspace mk-return-controls'},h('summary',{id:'reverse-toggle'},iconEl('undo-2'),R('عكس الفاتورة بالكامل','Reverse the whole invoice'),iconEl('chevron-down')),h('p',{class:'muted'},R('يُسجَّل مرتجع لكل اللي ما رجع قبل. السبب إلزامي ويُحفظ في سجل التدقيق.','This records a return for everything not already returned. A reason is required and saved in the audit log.')),
    field(R('سبب العكس','Reason for reversal'),h('input',{id:'reverse-reason',dir:'auto',placeholder:R('ثلاثة أحرف على الأقل','At least three characters')})),reversalStatus,
    h('button',{class:'btn bad',id:'save-reverse',onclick:async ev=>{
      const reason=m.el.querySelector('#reverse-reason').value.trim();if(reason.length<3)return retToast('اكتب سبب العكس','Enter a reason for the reversal.');
      await commitReturn(ev,canReverse,'reverse_sale',{id:inv.id,reason},R('عكس الفاتورة '+inv.doc_no+' بالكامل؟ بيرجع اللي ما رجع قبل. ما بنقدر نتراجع بعد التسجيل.',h('span',{},'Reverse all of invoice ',h('bdi',{dir:'ltr'},inv.doc_no),' that has not already been returned. A posted reversal cannot be undone. Reason: ',logDirection(reason))), 'عكس فاتورة '+inv.doc_no,R('تم عكس الفاتورة','Invoice reversed'),reversalStatus);
    }},R('عكس الفاتورة','Review reversal'))):null;
  const oldNote=isOld ? h('p',{class:'muted',id:'inv-old-note'},'نسخة قديمة: عُدّلت هذه الفاتورة وحلّت محلها فاتورة بنفس الرقم (انظر سجل التعديلات).') : null;
  const editControl=canEditDoc&&!isOld&&validPartyAccountId(inv.id)?h('button',{class:'btn sec',id:'inv-edit',onclick:()=>{
    if(!mayReturn()||!cashierOwnActions()&&!can(permissions(),'documents.edit'))return;
    if(cashierOwnActions()){m.close();location.hash=invoicePath('edit','sale',inv.id,findPath('sale'));return;}
    if(kind==='purchase'){
      if(!scope?.present)m.close();
      location.hash=invoicePath('edit','purchase',inv.id,findPath('purchase'))+'&origin=purchase-detail';
    }else{m.close();editLegacySaleInvoice(inv,onChange,{biz,locale:scope?.classicLocale||currentLanguage(),allowed:()=>mayReturn()&&can(permissions(),'documents.edit')});}
  }},mkText('تعديل الفاتورة','Edit invoice',scope?.classicLocale||scope?.lang||currentLanguage())):null;
  const printLang=scope?.classicLocale||scope?.lang||currentLanguage();
  const cashierSale=kind==='sale'&&permissions().includes('cashier.workspace');
  const printControl=cashierSale&&isOld?null:h('button',{class:'btn',id:'inv-open-doc',onclick:async e=>{
    if(!cashierSale)return showInvoiceDoc(inv,kind,{phone:cat.parties.find(x=>x.id===inv.party_id)?.phone||'',lang:printLang,isCurrent:same});
    if(!same()||!m?.el?.isConnected)return;
    const button=e.currentTarget;clearActionIssue(button);const finish=actionBusy(button);
    try{
      const {openVerifiedSaleCopy,copyErrorText}=await import('./mikyal-copy.js');
      try{if(same())await openVerifiedSaleCopy({business:biz,id:inv.id,host:m.el,lang:printLang,signal:scope?.signal});}
      catch(err){if(same()&&button.isConnected)actionIssue(button,copyErrorText(err,printLang));}
    }catch{if(button.isConnected)actionIssue(button,mkText('ما قدرنا نفتح نسخة الفاتورة.','Could not open the invoice copy.',printLang));}
    finally{finish?.();}
  }},mkText('طباعة / مشاركة / تصدير','Print / share / export',printLang));
  if(scope?.present){m=scope.present({payControl,returnControl,oldNote,editControl,printControl,canPay,isOld,inv,history:()=>revisionsBox(inv,kind,scope)});return;}
  const lang=scope?.classicLocale==='en'?'en':'ar',T=(ar,en)=>mkText(ar,en,lang);
  const legacy=el=>el?h('div',{lang:'ar',dir:'rtl'},el):null;
  const hasSupplierRef=kind==='purchase'&&typeof inv.supplier_invoice_no==='string'&&inv.supplier_invoice_no.trim();
  m=modal(h('div',{id:'invoice',class:'mk-workspace mk-retained-invoice',lang,dir:lang==='en'?'ltr':'rtl'},
    h('header',{class:'mk-work-section-head'},h('span',{class:'mk-work-symbol'},iconEl('receipt')),h('h3',{},kind==='sale'?T('فاتورة بيع ','Sales invoice '):T('فاتورة شراء ','Purchase invoice '),h('bdi',{dir:'ltr'},inv.doc_no))),
    h('dl',{class:'mk-retained-invoice-meta'},h('dt',{},T('التاريخ','Date')),h('dd',{},h('bdi',{dir:'ltr'},inv.date)),h('dt',{},kind==='sale'?T('الزبون','Customer'):T('المورد','Supplier')),h('dd',{},logDirection(inv.party||T('نقدي','Cash'))),hasSupplierRef?h('dt',{},T('مرجع المورد','Supplier reference')):null,hasSupplierRef?h('dd',{},logDirection(inv.supplier_invoice_no)):null),
    dataTable([[T('الصنف','Item'),r=>logDirection(r.name)],[T('الوحدة','Unit'),r=>logDirection(r.unit)],[T('الكمية','Quantity'),r=>fmt(r.qty,3),'num'],[T('السعر','Price'),r=>money(r.price),'num'],[T('خصم','Discount'),r=>money(r.discount),'num'],[T('الإجمالي','Total'),r=>money(r.total),'num']],inv.items,{stack:true}),
    metricRows([[T('الإجمالي','Total'),money(inv.total)],[T('المدفوع','Paid'),money(paidAmt)],[T('المتبقي','Balance remaining'),money(inv.outstanding)]]),
    canPay&&!isOld&&kind==='purchase'&&can(appCtx.perms,'purchases.create')?h('a',{class:'btn noprint',href:'#/finance/supplier-pay/'+encodeURIComponent(inv.party_id)+'/'+encodeURIComponent(inv.id),onclick:()=>m.close()},iconEl('wallet'),T('دفعة بتوزيع يدوي','Open manual payment allocation')):null,
    scope?.classicLocale?payControl:legacy(payControl),returnControl,reverseControl,isOld?h('p',{class:'muted',id:'inv-old-note'},T('نسخة قديمة: عُدّلت هذه الفاتورة وحلّت محلها فاتورة بنفس الرقم (انظر سجل التعديلات).','Older version: this invoice was replaced by another with the same number. See revision history.')):null,editControl?h('div',{class:'row noprint'},editControl):null,
    h('div',{id:'rev-slot'}),h('div',{class:'row noprint'},printControl,h('button',{type:'button',class:'btn sec',onclick:()=>m.close()},T('إغلاق','Close')))),{className:'mk-retained-invoice-backdrop'});
  const revScope=scope?.classicLocale?{biz,signal:scope.signal,lang,classic:true}:null;
  if(cashierSale)return;
  revisionsBox(inv,kind,revScope).then(b=>{if(b&&m.el.isConnected&&same())m.el.querySelector('#rev-slot')?.replaceChildren(b);}).catch(()=>{
    if(m.el.isConnected&&same()&&!scope?.signal?.aborted)m.el.querySelector('#rev-slot')?.replaceChildren(h('p',{role:'status',class:'muted'},T('ما قدرنا نقرأ سجل التعديلات.','Could not read revision history.')));
  });
});

// ---------------- تعديل فاتورة (عكس + إعادة إصدار بنفس الرقم) ----------------
async function editLegacySaleInvoice(inv,onDone,{biz,locale='ar',allowed}){
  if(inv?.kind!=='sale'||!allowed())return;
  const T=(ar,en)=>mkText(ar,en,locale), tell=(ar,en,kind='error')=>toast(T(ar,en),kind,locale);
  const reload=()=>tell('ما قدرنا نتحقق من هالفاتورة. افتحها من جديد.','Could not verify this invoice. Open it again.');
  const lose=()=>tell('تغيّر الحساب أو صلاحية التعديل. ما حفظنا التعديل.','The account or edit access changed. Nothing was submitted.');
  if(!navigator.onLine)return tell('فتح التعديل يحتاج اتصالاً بالإنترنت','Connect to the internet to open the editor.');
  let src;
  try{src=await rpc('get_invoice_for_edit',{p_business:biz,p_kind:'sale',p_id:inv.id});}
  catch(e){if(!allowed())return lose();if(e?.code==='42501'||/Permission denied/i.test(e?.message||''))return tell('ليست لديك صلاحية لتعديل هالفاتورة.','You do not have permission to edit this invoice.');return reload();}
  if(!allowed())return lose();
  if(!src||src.id!==inv.id||src.doc_no!==inv.doc_no||!Array.isArray(src.items)||!src.items.length||!src.warehouse_id||!src.date)return reload();
  if(src.superseded_by)return tell('هذه نسخة قديمة عُدّلت؛ افتح الفاتورة الحالية بنفس الرقم','This version was replaced. Open the current invoice with the same number.');
  if(src.has_returns)return tell('على الفاتورة مرتجع؛ اعكس المرتجع قبل التعديل','This invoice has a return. Reverse the return before editing.');
  if(src.consumed)return tell('استُهلك جزء من بضاعة هذه الفاتورة؛ لا يمكن تعديلها','Some stock from this invoice was already used. It cannot be edited.');
  const date=dateField(src.date,'doc-date',{todayLabel:T('اليوم','Today'),yesterdayLabel:T('أمس','Yesterday')});
  const ed=lineEditor({kind:'sale',whGetter:()=>src.warehouse_id,dateGetter:()=>date.value,partyGetter:()=>src.party_id||'',onEditProduct:null,locale:()=>locale});
  // Never silently drop a line if its original product or unit cannot be loaded.
  if(src.items.some(it=>!cat.byId[it.product_id]||cat.unitById[it.unit_id]?.product_id!==it.product_id))return reload();
  for(const it of src.items)ed.lines.push({product_id:it.product_id,unit_id:it.unit_id,qty:it.qty,price:it.price,discount:it.discount||0});
  ed.redraw();
  const reason=h('input',{id:'edit-reason',placeholder:T('سبب التعديل (إلزامي، ثلاثة أحرف على الأقل)','Reason for editing (at least three characters)')});
  const notes=h('input',{id:'edit-notes',dir:'auto',value:src.notes||''});
  const cashSel=sel(cat.cash.map(c=>[c.id,c.name]),'',{id:'edit-cash'}),walkin=!src.party_id;
  const number=(n)=>h('bdi',{dir:'ltr'},money(n));
  const no=()=>h('bdi',{dir:'ltr'},src.doc_no);
  const diffBox=h('div',{class:'card',id:'edit-diff'}), status=h('p',{id:'edit-status',class:'u-hint',role:'status'});
  const drawDiff=()=>{const nt=ed.total(),d=nt-Number(src.total);diffBox.replaceChildren(h('b',{},T('المقارنة','Compare totals')),
    h('div',{},T('الإجمالي القديم: ','Previous total: '),number(src.total),T('، الجديد: ','. New total: '),number(nt),' (',h('bdi',{dir:'ltr'},(d>=0?'+':'')+money(d)),')'),
    h('div',{class:'u-hint'},T('عدد البنود: ','Line count: '),src.items.length,T(' قبل، ',' before, '),ed.payload().length,T(' بعد',' after')),
    h('div',{class:'u-hint'},walkin?T('فاتورة نقدية: تُعكس الدفعة القديمة وتُسجَّل دفعة جديدة بقيمة الإجمالي الجديد.','For a cash invoice, the old payment is reversed and a new payment is recorded for the new total.'):T('الدفعات المسجَّلة على الفاتورة تُنقل تلقائياً للجديدة (حتى حدّ إجماليها).','Existing payments carry over to the new version up to its total.')));};
  ed.onchange(drawDiff);drawDiff();
  const syncLink=()=>h('a',{href:'#/sync',onclick:()=>m.close()},T('افتح سجل المزامنة','Open Sync'));
  const pending=()=>status.replaceChildren(T('التعديل محفوظ عالجهاز ولسّه ما تسجّل بالخادم. ','The edit is saved on this device and has not posted yet. '),syncLink());
  let held=false;
  const commit=h('button',{type:'button',class:'btn',id:'edit-save',onclick:async()=>{
    if(held||!allowed())return lose();const rs=reason.value.trim(),items=ed.payload(),total=ed.total();
    if(rs.length<3)return tell('اكتب سبب التعديل','Enter a reason for editing.');
    if(!items.length)return tell('أضف صنفاً واحداً على الأقل','Add at least one item.');
    if(walkin&&!cat.cash.some(c=>c.id===cashSel.value))return tell('اختَر صندوق الدفعة النقدية.','Select a cash account for the new payment.');
    held=true;commit.disabled=true;status.replaceChildren();let queued=false;
    try{
      const review=h('p',{},T('الإجمالي القديم: ','Previous total: '),number(src.total),T('، الجديد: ','. New total: '),number(total));
      if(!await workConfirm(T('راجع تعديل الفاتورة','Review invoice edit'),no(),review,T('اعتماد التعديل','Confirm edit'),'receipt',{locale}))return;
      if(!m.el.isConnected||!allowed())return lose();
      const existing=(await SY.list()).some(o=>['pending','sending'].includes(o.status)&&o.type==='sale_edit'&&o.payload?.invoice===inv.id);
      if(!m.el.isConnected||!allowed())return lose();
      if(existing){queued=true;pending();return;}
      const doc={id:uuid(),base_revision:src.edit_revision,date:date.value,warehouse_id:src.warehouse_id,notes:notes.value.trim()||null,items};
      if(walkin)doc.payments=[{cash_account_id:cashSel.value,amount:total,method:'cash'}];
      const op=await SY.submit('sale_edit',{invoice:inv.id,reason:rs,doc},T('تعديل فاتورة ','Edit invoice ')+src.doc_no);_cash=null;
      if(!m.el.isConnected||!allowed())return;
      if(op.status==='processed'){tell('تم تعديل الفاتورة','Invoice edited','ok');m.close();onDone?.();return;}
      if(['pending','sending'].includes(op.status)){queued=true;pending();return;}
      if(['conflict','rejected'].includes(op.status)){status.textContent=T('الخادم رفض التعديل. المدخلات زي ما هي. افحص المزامنة.','The server rejected the edit. Your entries were kept. Check Sync.');return;}
      status.replaceChildren(T('ما في تأكيد للتعديل. افحص المزامنة قبل المحاولة مرة ثانية. ','The edit is not confirmed. Check Sync before retrying. '),syncLink());
    }catch{if(m.el.isConnected&&allowed())status.replaceChildren(T('ما قدرنا نأكد التعديل. افحص المزامنة قبل ما تعيد المحاولة. ','Could not confirm the edit. Check Sync before trying again. '),syncLink());}
    finally{held=queued;commit.disabled=queued;}
  }},T('مراجعة التعديل','Review edit'));
  const m=modal(h('div',{id:'edit-invoice',lang:locale,dir:locale==='en'?'ltr':'rtl'},
    h('h3',{id:'edit-invoice-title'},T('تعديل فاتورة ','Edit invoice '),no()),h('p',{class:'muted'},T('بتنعكس الفاتورة الأصلية وبتتسجّل نسخة جديدة بنفس الرقم. النسختان والسبب بيضلوا في سجل التعديلات.','The original invoice is reversed and a new version uses the same number. Both versions and the reason are kept in revision history.')),
    h('div',{},h('label',{for:'doc-date'},T('التاريخ','Date')),date),ed.el,field(T('ملاحظات','Notes'),notes),walkin?field(T('صندوق الدفعة النقدية','Cash account for the new payment'),cashSel):null,diffBox,field(T('سبب التعديل','Reason for editing'),reason),status,
    h('div',{class:'row'},commit,h('button',{type:'button',class:'btn sec',onclick:()=>m.close()},T('إلغاء','Cancel')))),{className:'mk-retained-sale-edit',labelledBy:'edit-invoice-title'});
}
async function revisionsBox(inv, kind, scope) {
  const en=scope?.lang==='en',T=(ar,eng)=>en?eng:ar;
  const base = String(inv.doc_no).split('~')[0]; let rows = [];
  try { rows = await rpc('list_invoice_revisions', { p_business: scope?.biz||B(), p_kind: kind, p_doc_no: base },{signal:scope?.signal}); if(!Array.isArray(rows))throw Error('REVISION_READ_INVALID'); } catch (e) { if(scope)throw e;return null; }
  if (!rows.length) return null;
  return h('details', { class: 'noprint', id: 'revisions' }, h('summary', {}, T(`سجل التعديلات (${rows.length})`,`Revision history (${rows.length})`)),
    dataTable([['#', r => String(r.revision_no), 'num'], [T("التاريخ","Date"), r => {const v=String(r.edited_at).slice(0,16).replace('T',' ');return scope?.classic?h('bdi',{dir:'ltr'},v):v;}], [T("السبب","Reason"), r => scope?.classic?logDirection(r.reason):r.reason], [T("القديم","Previous total"), r => money(r.old_total), 'num'], [T("الجديد","New total"), r => money(r.new_total), 'num']], rows, scope?.classic?{stack:true}:undefined));
}

// ---------------- المشتريات ----------------
async function purchases(ctx) {
  const biz=B(),actor=getSession()?.user?.id,stored=await D.kvGet('mikyal_sale_access');
  const perms=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:(stored?.business===biz&&stored?.user===actor?stored.permissions:[]);
  const active=()=>B()===biz&&getSession()?.user?.id===actor&&!!actor;
  const mayBuy=()=>active()&&can(perms(),'purchases.create');
  const currencyValue=ctx.businesses?.find(b=>b.id===biz)?.currency;
  const currency=/^[A-Z]{3}$/.test(currencyValue||'')?currencyValue:'';
  const mf=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:6});
  const shown=(n,includeCurrency=true)=>h('bdi',{dir:'ltr'},mf.format(n),currency&&includeCurrency?[' ',h('small',{class:'mp-currency'},currency)]:null);
  let language=currentLanguage();const T=(ar,en)=>mkText(ar,en,language);
  const draftLabels=[];const copy=(ar,en)=>{const n=document.createTextNode(T(ar,en));draftLabels.push(()=>{n.data=T(ar,en);});return n;};
  const attr=(el,k,ar,en)=>{const paint=()=>el.setAttribute(k,T(ar,en));draftLabels.push(paint);paint();return el;};
  const title=h('h1',{},T("فاتورة شراء جديدة","New purchase invoice")),lead=h('p',{class:'muted'},T("أضف الأصناف وراجع المدفوع والمتبقي قبل الحفظ.","Add products, then review the payment and balance before saving."));
  const mast=h('header',{class:'mp-head'},title,lead);
  const mark=h('span',{class:'mp-brand-mark','aria-hidden':'true'},mikyalMark());
  const firm=ctx.businesses?.find(b=>b.id===biz)?.name;
  const modeBtn=h('button',{class:'mp-theme',type:'button','aria-label':'تبديل الوضع الداكن',onclick:()=>{document.getElementById('themebtn')?.click();modeBtn.replaceChildren(iconEl(document.documentElement.dataset.theme==='dark'?'sun':'moon'));}},iconEl(document.documentElement.dataset.theme==='dark'?'sun':'moon'));
  const brandName=h('strong',{},'مكيال');
  const topbar=h('div',{class:'mp-brandbar'},h('div',{class:'mp-brand'},mark,h('div',{},brandName,firm?h('small',{},firm):null)),modeBtn);
  if(!mayBuy())return h('div',{class:'mk-purchase',lang:language,dir:language==='en'?'ltr':'rtl'},topbar,h('div',{class:'mp-body'},mast,h('p',{role:'alert'},T("ما قدرنا نثبت صلاحية الشراء لهالحساب. اتصل وحدّث الصفحة أو راجع صاحب المحل.","Could not verify purchase access. Connect and reload, or check with the owner.")),h('a',{href:'#/dashboard'},T("ارجع للرئيسية","Back to Home"))));
  const wh=h('select',{id:'wh'},whOpts().map(([v,t])=>h('option',{value:v},t)));wh.value=defaultWh();
  const date=dateInput(),canCat=can(perms(),'catalog.manage'),supHint=h('p',{id:'purchase-party-balance',class:'mp-assist',role:'status'});
  const invno=attr(h('input',{id:'invno',dir:'ltr',autocomplete:'off'}),'placeholder','اختياري','Optional');
  let supplierBalancePaint=()=>{};
  function balanceHint(ar,en,amount){supplierBalancePaint=()=>supHint.replaceChildren(T(ar,en),...(amount===undefined?[]:[shown(amount)]));supplierBalancePaint();}
  let partyRequest=0,partyAbort;
  const sup=partyField({types:['supplier','both'],id:'supplier',canEdit:canCat,localize:true,placeholder:'اكتب اسم المورّد أو رقمه',onPick:async()=>{
    const ticket=++partyRequest,party=sup.value();partyAbort?.abort(); if(!party){balanceHint('','');return;}
    if(!can(perms(),'reports.view')){balanceHint('عرض رصيد المورّد يتطلب صلاحية التقارير.','Report access is required to view the supplier balance.');return;}
    if(!navigator.onLine){balanceHint('اتصل بالإنترنت حتى تتحقق من رصيد المورّد.','Connect to the internet to verify the supplier balance.');return;}
    balanceHint('جارٍ التحقق من صافي رصيد المورّد…','Verifying the supplier balance…');partyAbort=new AbortController();
    try{
      const rows=await rpc('report_debts',{p_business:biz},{signal:AbortSignal.any([partyAbort.signal,AbortSignal.timeout(8000)])});
      if(ticket!==partyRequest||party!==sup.value()||!active())return;
      if(!Array.isArray(rows))throw Error();const found=rows.find(r=>r.party_id===party),raw=found?.balance;
      if(found&&!(typeof raw==='number'||typeof raw==='string'&&raw.trim()))throw Error();const balance=found?Number(raw):0;if(!Number.isFinite(balance))throw Error();
      if(balance===0)balanceHint('صافي رصيد الجهة: صفر حسب التقرير.','The report shows a zero net balance.');else if(balance<0)balanceHint('صافي رصيد الجهة، علينا: ','Net supplier balance, we owe: ',Math.abs(balance));else balanceHint('صافي رصيد الجهة، إلنا: ','Net supplier balance, they owe us: ',Math.abs(balance));
    }catch{if(ticket===partyRequest&&party===sup.value()&&active())balanceHint('ما قدرنا نتحقق من الرصيد. فيك تكمل المسودة.','Could not verify the balance. You can continue the draft.');}
  }});
  const partyActions=sup.el.querySelector('.pf-actions');
  const partyMore=h('details',{class:'mp-extra-options'},h('summary',{},copy("خيارات المورّد والتاريخ","Supplier and date options")),partyActions,supHint,date.querySelector('.chips'));
  attr(sup.input,'placeholder','اختر المورّد','Choose a supplier');
  for(const [button,ar,en] of [[sup.el.querySelector('#supplier-new'),'+ جديد','Add supplier'],[sup.el.querySelector('#supplier-edit'),'تعديل','Edit supplier'],...[...date.querySelectorAll('.chip')].map((el,i)=>[el,i?'أمس':'اليوم',i?'Yesterday':'Today'])]){if(button)button.replaceChildren(copy(ar,en));}
  const phoneHint=sup.input.parentElement.lastElementChild;partyMore.append(phoneHint);
  const canWrite=()=>mayBuy()&&can(perms(),'catalog.manage');
  const productOpts=()=>({inPurchase:true,canWrite,supplierId:sup.value()});
  function newPurchaseProduct(query,add){
    if(!canWrite())return toast(T("إضافة صنف بتحتاج صلاحية إدارة الأصناف.","Adding a product requires catalog management access."),'error');
    const q=String(query||'').trim(),code=/^[0-9]{5,}$/.test(q)?q:'';
    if(picker.open)picker.close();
    productForm(null,(np,extra)=>{if(!np||!active())return;const input=document.getElementById('prodsearch');if(input)input.value='';const ln=add(np);if(ln&&extra){if(extra.price>0)ln.price=String(extra.price);if(extra.qty>0)ln.qty=extra.qty;ed.redraw();}},code?'':q,{...productOpts(),purchase:true,presetBarcode:code});
  }
  const ed=lineEditor({kind:'purchase',locale:()=>language,restyled:true,board:true,formatLine:n=>shown(n).textContent,whGetter:()=>wh.value,dateGetter:()=>date.value,partyGetter:()=>sup.value(),onEditProduct:canCat?p=>{if(canWrite())productForm(p,()=>ed.redraw(),'',productOpts());}:null,onLink:canCat?(q,cb)=>{if(picker.open)picker.close();linkBarcodeModal(q,cb);}:null,onNewProduct:canCat?newPurchaseProduct:null,onAdded:(p,u)=>{if(picker.open)picker.close();if(canCat)ensureBarcode(p,u);},unitDetails:canCat});
  const more=pilotMore('ar',ctx,{onLanguage:(next,sheet)=>{language=next;register.setLocale(next);sheet.close();paintRegisterLanguage();supplierBalancePaint();if(lastResult)renderResult(...lastResult);if(currentIssue)note.textContent=issueText(currentIssue);ed.refreshLocale?.();pay.refreshLocale?.();manual.refreshLocale?.();pickerField.refreshLocale?.();if(purchaseTab==='detail'&&detailId)loadDetail(detailId);}});
  const nav=pilotNav('sales','ar',e=>more.openMore(e.currentTarget));
  const invoiceNav=nav.querySelector('[aria-current]');invoiceNav.href='#/purchases/list';invoiceNav.addEventListener('click',e=>{e.preventDefault();toggleTab('list');});
  const pickerField=ed.picker();
  pickerField.querySelector('.picker-row > .rel')?.prepend(h('label',{for:'prodsearch',class:'mp-pick-label'},copy("بحث","Search")));
  const picker=h('dialog',{class:'mp-picker-sheet mp-purchase-picker',dir:language==='en'?'ltr':'rtl','aria-labelledby':'mp-pick-title'},h('header',{},h('h2',{id:'mp-pick-title'},copy("إضافة صنف","Add product")),h('button',{type:'button',class:'mp-outline',onclick:()=>picker.close()},copy("إلغاء","Cancel"))),h('div',{class:'mp-picker'},pickerField),h('div',{class:'mp-picker-footer'},ed.addMore));
  ed.addMore.addEventListener('click',()=>picker.close());
  const openPick=h('button',{type:'button',id:'mp-open-pick',class:'mp-text-btn',onclick:()=>{picker.showModal();picker.querySelector('#prodsearch')?.focus({preventScroll:true});}},iconEl('plus'),copy("إضافة صنف","Add product"));
  picker.addEventListener('close',()=>{if(openPick.isConnected&&!document.querySelector('dialog[open]'))openPick.focus({preventScroll:true});});
  const totals=()=>purchaseTotals(ed.payload(),[]).total;
  const pay=paymentRows(totals,{board:true,locale:()=>language}),manual=manualPrice(ed,copy('إجمالي يدوي بعد خصم المورّد (اختياري)','Manual total after supplier discount (optional)'),()=>language);
  const values=[h('dd',{id:'mp-total'}),h('dd',{id:'mp-paid'}),h('dd',{id:'mp-due'})];
  const dockNum=h('bdi',{class:'mp-dock-total',dir:'ltr'}),discountSum=h('bdi',{dir:'ltr'});
  const discountOptions=h('details',{class:'mp-extra-options'},h('summary',{},copy("تعديل إجمالي الخصم","Adjust total discount")),manual.el);
  const summary=()=>{pay.sync();const items=ed.payload(),a=purchaseTotals(items,pay.payload());[a.total,a.requested,a.remaining].forEach((n,i)=>values[i].replaceChildren(shown(n)));dockNum.replaceChildren(shown(a.total));discountSum.replaceChildren(shown(ed.lines.reduce((a,i)=>a+(i.product_id?num(i.discount):0),0)));return a;};
  const result=h('div',{id:'mp-result',class:'mp-status',role:'status',hidden:true});
  const note=h('p',{id:'mp-validation',class:'mp-validation',role:'status'});
  const issueText=code=>({supplier:T("اختر مورّداً قبل الحفظ.","Choose a supplier before saving."),warehouse:T("اختر مستودعاً من القائمة.","Choose a warehouse."),date:T("اختَر تاريخ الفاتورة من الحقل.","Choose an invoice date."),items:T("أضف صنفاً واحداً على الأقل.","Add at least one product."),line:T("تحقق من الكمية والسعر والخصم لكل بند.","Check the quantity, price and discount for each item."),payment:T("اختَر صندوقاً أو بنكاً لكل دفعة وأدخل مبلغاً موجباً.","Choose a cash or bank account and enter a positive amount for each payment."),over:T("الدفعات أكبر من إجمالي الفاتورة. عدّل المبالغ قبل الحفظ.","Payments are above the invoice total. Adjust the amounts before saving.")})[code];
  let currentIssue=null,lastResult=null;
  function showIssue(code){currentIssue=code;note.textContent=code?issueText(code):'';}
  let saving=false;
  const save=h('button',{class:'btn mp-primary',id:'save-purchase',type:'button',onclick:review},iconEl('check'),copy("مراجعة الفاتورة","Review invoice"));
  const syncLink=()=>h('a',{href:'#/sync'},T("افتح سجل المزامنة","Open Device Activity"));
  const leave=new AbortController();let watched=null;
  const register=createPurchaseRegister({biz,active:mayBuy,read:rpc,readRevision:(ids,signal)=>dbSelect('purchase_invoices',new URLSearchParams({select:'id,business_id,doc_no,status,superseded_by',id:'in.('+ids.join(',')+')',business_id:'eq.'+biz,limit:String(ids.length)}).toString(),{signal}),showMoney:shown,openInvoice:id=>{location.hash='#/purchases/detail/'+encodeURIComponent(id);},signal:leave.signal});
  function dispose(){if(picker.open)picker.close();if(more.open)more.close();document.querySelector('.mp-product-backdrop[open]')?.close();closeDetail();leave.abort();partyAbort?.abort();}
  const initialDate=date.value,initialWh=wh.value;let committedSupplier='',committedDate='',committedWh='';
  const changed=()=>!!(saving||ed.lines.length||invno.value.trim()||pay.mode()!=='debt'||date.value!==(committedDate||initialDate)||wh.value!==(committedWh||initialWh)||sup.input.value.trim()!==committedSupplier||manual.el.querySelector('input').value.trim());
  window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}},{signal:leave.signal});
  function renderResult(op,id){
    lastResult=[op,id];
    const rejected=['conflict','rejected'].includes(op.status),confirmed=op.status==='processed'&&op.result?.id===id&&typeof op.result?.doc_no==='string'&&!!op.result.doc_no.trim();
    const uncertain=op.status==='processed'&&!confirmed;
    result.dataset.state=rejected?'rejected':confirmed?'posted':uncertain?'unknown':'queued';result.hidden=false;
    result.replaceChildren(...[h('strong',{},rejected?T("الخادم ما سجّل الفاتورة","The server did not post this invoice"):confirmed?T("تسجّلت فاتورة الشراء","Purchase invoice posted"):uncertain?T("الخادم ردّ بدون رقم مؤكد. راجع سجل المزامنة قبل إعادة الحفظ.","The server did not return a verified number. Check Device Activity before saving again."):T("انحفظت عالجهاز، بانتظار المزامنة","Saved on this device, waiting to sync")),confirmed?h('p',{},T("رقم النظام: ","Mikyal number: "),h('bdi',{dir:'ltr'},op.result.doc_no)):null,!confirmed?h('p',{},syncLink()):null].filter(Boolean));
    return {rejected,confirmed};
  }
  async function checkWatched(){const job=watched;if(!job||!active()||!result.isConnected)return;const next=await D.get('outbox',job.opId);if(job!==watched||!next||!active()||!result.isConnected)return;
    if(['processed','conflict','rejected'].includes(next.status)){watched=null;const {confirmed}=renderResult(next,job.id);if(confirmed)register.refresh();}
  }
  window.addEventListener('syncstate',checkWatched,{signal:leave.signal});
  const purchaseLineStop=items=>items.map(i=>({product:cat.byId?.[i.product_id],reason:invoiceProductBlock(cat.byId?.[i.product_id],'purchase')})).find(x=>x.reason);
  function showPurchaseStop(stop){note.textContent=(stop.product?.name?stop.product.name+': ':'')+invoiceProductStatusText(stop.reason,language)+T('؛ ما حفظنا الفاتورة.','. The invoice was not saved.');}
  async function review(){
    if(saving||!mayBuy())return;
    const statusStop=purchaseLineStop(ed.lines.filter(l=>l.product_id));if(statusStop){showPurchaseStop(statusStop);return;}

    const items=ed.payload(),payments=pay.payload(),supplierId=sup.value(),warehouseId=wh.value;
    const hasBadQty=ed.lines.some(l=>l.product_id&&(!(num(l.qty)>0)||!cat.byId[l.product_id]?.name||!cat.unitById[l.unit_id]?.unit_name));
    const error=!cat.parties.some(p=>p.id===supplierId&&p.name===sup.input.value.trim()&&['supplier','both'].includes(p.party_type))?'supplier':hasBadQty?'line':purchaseIssue({items,payments,supplierId,warehouseId,date:date.value,cashIds:new Set(cat.cash.map(c=>c.id)),mode:pay.mode()});
    if(error){showIssue(error);return;}
    if(pay.hasIncomplete()){showIssue('payment');return;}
    showIssue(null);const readyData={id:uuid(),date:date.value,warehouse_id:warehouseId,supplier_id:supplierId,invoice_no:invno.value.trim()||null,items,payments};
    const check=purchaseTotals(items,payments);
    const dataList=(title,value)=>h('div',{},h('dt',{},title),h('dd',{},value));
    const itemList=items.map(i=>h('li',{},h('strong',{},cat.byId[i.product_id].name),h('p',{},`${fmt(i.qty,3)} ${cat.unitById[i.unit_id].unit_name} × `,shown(i.price),' = ',shown(i.qty*i.price-i.discount)),i.discount?h('p',{},T("خصم البند: ","Line discount: "),shown(i.discount)):null));
    const plannedPay=payments.map(p=>dataList(cat.cash.find(c=>c.id===p.cash_account_id)?.name,h('span',{},shown(p.amount),p.method?h('small',{class:'mp-reviewed-method'},T("طريقة الدفع: ","Payment method: ")+p.method):null)));
    const heading='mp-review-title',sheet=h('dialog',{class:'mp-review',dir:language==='en'?'ltr':'rtl','aria-labelledby':heading});
    const back=h('button',{class:'btn sec',type:'button',autofocus:true,onclick:()=>sheet.close()},T("ارجع للتعديل","Back to editing"));
    const commit=h('button',{id:'mp-confirm',class:'btn mp-primary',type:'button','data-action-progress':T('جارٍ حفظ الفاتورة…','Saving invoice…'),onclick:async()=>{
      if(saving)return;
      if(!mayBuy())return actionIssue(commit,T('صلاحية الشراء تغيّرت.','Purchase access changed.'),T('ما حفظنا الفاتورة. تأكد من صلاحيتك وأعد فتحها.','The invoice was not saved. Check your access and reopen it.'));
      saving=true;watched=null;save.disabled=true;commit.disabled=true;back.disabled=true;result.hidden=true;lastResult=null;
      try{
        await loadCatalog();
        if(leave.signal.aborted)return;
        if(!mayBuy())return actionIssue(commit,T('صلاحية الشراء تغيّرت.','Purchase access changed.'),T('ما حفظنا الفاتورة. تأكد من صلاحيتك وأعد فتحها.','The invoice was not saved. Check your access and reopen it.'));
        const statusStop=purchaseLineStop(readyData.items);if(statusStop){showPurchaseStop(statusStop);return actionIssue(commit,note.textContent,T('ارجع وعدّل الصنف قبل الحفظ.','Go back and update the affected item before saving.'));}
        const unitChanges=ed.unitEdits();if(unitChanges.length&&!can(perms(),'catalog.manage'))return actionIssue(commit,T('صلاحية تعديل الأصناف تغيّرت.','Catalog access changed.'),T('ما حفظنا الفاتورة. ارجع وأزل تعديلات الأسعار أو راجع صلاحيتك.','The invoice was not saved. Go back and remove the price edits, or check your access.'));
        if(!(await applyUnitEdits(unitChanges))||leave.signal.aborted){if(!leave.signal.aborted)actionIssue(commit,note.textContent||T('تعذّر حفظ تعديلات الأصناف.','Catalog changes could not be saved.'),T('ارجع وراجع الأصناف قبل متابعة الحفظ.','Go back and check the items before continuing.'));return;}
        if(!mayBuy())throw Error(T("تغيّر الحساب أو صلاحية الشراء. ما حفظنا الفاتورة.","The account or purchase permission changed. The invoice was not saved."));
        const latest=purchaseLineStop(readyData.items);if(latest){showPurchaseStop(latest);return actionIssue(commit,note.textContent,T('ارجع وعدّل الصنف قبل الحفظ.','Go back and update the affected item before saving.'));}
        const op=await SY.submit('purchase',readyData,'شراء '+money(check.total));_cash=null;
        if(!active())return;
        if(!['rejected','conflict'].includes(op.status))sheet.close();
        const {rejected,confirmed}=renderResult(op,readyData.id);if(rejected)postButtonError(commit,op);
        if(!rejected&&!confirmed&&op.status!=='processed'){watched={opId:op.op_id,id:readyData.id};await checkWatched();}
        if(!rejected){committedSupplier=sup.input.value.trim();committedDate=date.value;committedWh=wh.value;ed.remember();sup.remember();ed.lines.length=0;ed.redraw();manual.reset();pay.reset();invno.value='';_debts=null;summary();if(confirmed)register.refresh();}
      }catch(e){if(!leave.signal.aborted)postButtonError(commit,{status:'unknown'});}
      finally{saving=false;save.disabled=false;commit.disabled=false;back.disabled=false;}
    }},T("تأكيد الحفظ","Confirm save"));
    sheet.append(...[h('h2',{id:heading},T("راجع فاتورة الشراء","Review purchase invoice")),h('p',{class:'muted'},T("هاي مسودة لحد ما الخادم يسجّل الفاتورة.","This is a draft until the server posts the invoice.")),h('dl',{},dataList(T("المورّد","Supplier"),cat.parties.find(x=>x.id===supplierId)?.name),dataList(T("المستودع","Warehouse"),whName(warehouseId)),dataList(T("التاريخ","Date"),h('bdi',{dir:'ltr'},date.value)),readyData.invoice_no?dataList(T("رقم فاتورة المورّد","Supplier invoice number"),h('bdi',{},readyData.invoice_no)):null),h('ul',{class:'mp-review-lines'},itemList),ed.unitEdits().length?h('p',{class:'muted'},T("تعديلات أسعار الوحدات أو الباركود بتنحفظ بالأصناف قبل الفاتورة.","Unit price or barcode edits are saved in the catalog before the invoice.")):null,h('dl',{},dataList(T("الإجمالي","Total"),shown(check.total)),dataList(T("الدفعات عند التسجيل","Payments at posting"),shown(check.requested)),plannedPay,dataList(T("المتبقي علينا","Balance we owe"),shown(check.remaining))),h('div',{class:'mp-review-actions'},back,commit)].filter(Boolean));
    sheet.addEventListener('cancel',ev=>{if(saving)ev.preventDefault();});
    const closeOnLeave=()=>{if(sheet.open)sheet.close();else sheet.remove();};
    leave.signal.addEventListener('abort',closeOnLeave,{once:true});
    sheet.addEventListener('close',()=>{leave.signal.removeEventListener('abort',closeOnLeave);sheet.remove();if(save.isConnected)save.focus();},{once:true});document.body.append(sheet);sheet.showModal();
  }
  ed.onchange(summary);pay.el.addEventListener('input',summary);pay.el.addEventListener('click',()=>setTimeout(summary,0));summary();
  const controls=(title,action)=>h('div',{class:'mp-section-name'},h('h2',{},title),action);
  const metrics=h('dl',{class:'mp-metrics'},h('div',{},h('dt',{},copy("المجموع","Total")),values[0]),h('div',{},h('dt',{},copy("المتبقي","Balance due")),values[2]));
  values[1].className='mp-sr';
  const draft=h('div',{class:'mp-draft'},
    h('section',{class:'mp-details'},controls(copy("بيانات الفاتورة","Invoice details")),h('div',{class:'mp-fields'},h('div',{class:'mp-supplier'},h('label',{for:'supplier-q'},copy("المورد","Supplier")),h('div',{class:'mp-party-input'},sup.el,iconEl('chevron-down'))),field(copy("المستودع","Warehouse"),wh),h('div',{},h('label',{for:date.input.id},copy("تاريخ الفاتورة","Invoice date")),date),field(copy("مرجع فاتورة المورد","Supplier invoice reference"),invno))),
    h('section',{},controls(copy("بنود الفاتورة","Invoice items"),openPick),ed.el,h('p',{class:'mp-line-summary'},copy("إجمالي خصومات البنود: ","Total line discounts: "),discountSum)),
    h('section',{},controls(copy("الدفعة الآن","Payment now")),pay.el,h('p',{class:'mp-sr'},copy("المدفوع الآن: ","Paid now: "),values[1]),metrics),
    h('p',{class:'mp-info'},iconEl('info'),copy("رقم فاتورة المورد اختياري، وهو غير رقم الشراء في مكيال.","The supplier invoice reference is optional. It is separate from the Mikyal purchase number.")),
    h('div',{class:'mp-footer-tools'},partyMore,pay.optionsEl,discountOptions),
    h('p',{class:'mp-offline'},iconEl('file-text'),copy("بدون إنترنت: بتنحفظ الفاتورة عالجهاز وبتنتظر تأكيد الخادم.","Offline: the invoice is saved on this device while it waits for server confirmation.")),result);
  const archive=register.el,detail=h('div',{class:'mp-detail-frame',hidden:true});
  const backDetail=h('a',{class:'mp-text-btn mp-sp-back',href:'#/purchases/list'},iconEl('left'),h('span',{class:'mp-detail-back-label'}),h('span',{class:'mp-detail-back-context'}));
  const detailHead=h('header',{class:'mp-head'},backDetail,h('h1',{tabindex:'-1'}),h('p',{class:'muted'}));
  let detailRequest, actionModal, detailId='';
  function closeDetail(){detailRequest?.abort();detailRequest=null;actionModal?.close();actionModal=null;detailId='';}
  async function loadDetail(id){
    closeDetail();detailId=id;detail.replaceChildren(detailHead,h('p',{class:'mk-wireframe-status',role:'status'},T("جارٍ التحقق من الفاتورة…","Verifying the invoice\u2026")),loadingSkeleton('detail'));
    const ctrl=new AbortController();detailRequest=ctrl;
    const current=()=>mayBuy()&&!leave.signal.aborted&&!ctrl.signal.aborted&&detailId===id;
    const fail=()=>{if(current())detail.replaceChildren(detailHead,h('p',{class:'mp-detail-status',role:'alert'},navigator.onLine?T("ما قدرنا نتحقق من تفاصيل الفاتورة المسجّلة.","Could not verify this posted invoice."):T("تفاصيل الفاتورة المسجّلة تحتاج إنترنت.","Connect to the internet to read this posted invoice.")),h('button',{class:'mp-outline',type:'button',onclick:()=>loadDetail(id)},T("أعد التحميل","Try again")));};
    if(!/^[A-Za-z0-9-]{1,64}$/.test(id)||!navigator.onLine){fail();return;}
    const signal=AbortSignal.any([ctrl.signal,leave.signal,AbortSignal.timeout(12000)]);
    try{
      const q=new URLSearchParams({select:'id,business_id,doc_no,status,currency_code,superseded_by',id:'eq.'+id,business_id:'eq.'+biz,limit:'2'});
      const [rpcInvoice,rows]=await Promise.all([rpc('get_invoice',{p_business:biz,p_kind:'purchase',p_id:id},{signal}),dbSelect('purchase_invoices',q.toString(),{signal})]);
      const invoice=verifiedPurchaseDetail(id,biz,rpcInvoice,rows);
      if(!current())return;
      await showInvoice(id,'purchase',()=>register.refresh(),{biz,invoice,lang:language,signal:ctrl.signal,active:current,present:({inv,payControl,returnControl,oldNote,editControl,printControl,canPay,isOld,history})=>{
        function leaveToRegister(){closeDetail();location.hash='#/purchases/list';}
        const pay=canPay&&!isOld?h('a',{class:'btn mp-primary',href:'#/finance/supplier-pay/'+encodeURIComponent(inv.party_id)+'/'+encodeURIComponent(inv.id)},iconEl('wallet'),T("تسجيل دفعة","Record payment")):null;
        const control=h('button',{class:'mp-outline',type:'button','aria-haspopup':'dialog'},iconEl('chevron-down'),T("إجراءات","Actions"));
        const action=(label,glyph,run)=>h('button',{class:'mp-outline',type:'button',onclick:run},iconEl(glyph),label);
        let panel;
        control.addEventListener('click',()=>{
          if(!current()||actionModal)return;
          const way=h('div',{class:'mp-detail-action-list'}),expanded=h('div',{class:'mp-detail-action-work'});
          function closeMenu(){actionModal?.close();}
          function showPart(part){part.lang=language;part.dir=language==='en'?'ltr':'rtl';expanded.replaceChildren(part);part.open=true;part.querySelector('summary')?.focus();}
          const historyBtn=action(T("تاريخ النسخ","Revision history"),'clipboard-list',async()=>{
            const wait=h('p',{role:'status',class:'mk-wireframe-status'},T("جارٍ تحميل تاريخ النسخ…","Loading revision history\u2026"));const pendingSkeleton=loadingSkeleton('table');expanded.replaceChildren(wait,pendingSkeleton);
            try{const item=await history();if(!current()||!wait.isConnected)return;if(item)showPart(item);else wait.textContent=T("ما في تعديلات محفوظة لهالفاتورة.","No saved revisions for this invoice.");}
            catch{if(wait.isConnected)wait.textContent=T("ما قدرنا نتحقق من تاريخ النسخ. جرّب مرة ثانية.","Could not verify revision history. Try again.");}finally{pendingSkeleton.remove();wait.classList.remove('mk-wireframe-status');}
          });
          way.append(action(T("معاينة الطباعة","Print preview"),'file-text',()=>{closeMenu();printControl.click();}),...(returnControl?[action(T("المرتجع","Return"),'undo-2',()=>showPart(returnControl))]:[]),historyBtn);
          if(editControl)way.append(action(T("تعديل مع سبب","Edit with a reason"),'pencil',()=>editControl.click()));
          if(payControl)way.append(action(T("دفعة لهذه الفاتورة فقط","Payment for this invoice only"),'wallet',()=>showPart(payControl)));
          panel=modal(h('div',{class:'mp-detail-action-content',dir:language==='en'?'ltr':'rtl',lang:language},h('header',{},h('h2',{id:'mp-detail-action-title'},T("إجراءات الفاتورة","Invoice actions")),action(T("إغلاق","Close"),'x',closeMenu)),way,expanded,h('p',{class:'muted'},T("تظهر الإجراءات بحسب الصلاحية وحالة النسخة.","Available actions depend on your permissions and the invoice version."))),{className:'mp-detail-backdrop',labelledBy:'mp-detail-action-title',onClose:()=>{if(actionModal===panel)actionModal=null;if(control.isConnected)control.focus({preventScroll:true});}});
          actionModal=panel;panel.el.querySelector('button')?.focus({preventScroll:true});
        });
        detail.replaceChildren(detailHead,purchaseDetailView(inv,{pay,actions:control,oldNote:language==='en'&&oldNote?h('p',{class:'muted',id:'inv-old-note'},'Older version: a newer revision replaced this invoice. See Revision history.'):oldNote,lang:language}));
        detailHead.querySelector('h1')?.focus({preventScroll:true});
        return {get el(){return panel?.el;},close:leaveToRegister};
      }});
      if(current()&&!detail.querySelector('#invoice'))fail();
    }catch{fail();}
  }
  const dock=h('div',{class:'mp-dock'},h('div',{class:'mp-dock-action'},save,dockNum,note),nav);
  let purchaseTab='new';
  const pageHash=t=>t==='detail'?'#/purchases/detail/'+encodeURIComponent(detailId):t==='list'?'#/purchases/list':'#/purchases';
  const toggleTab=(t,changeURL=true)=>{
    const newer=t==='new',listing=t==='list';if(t!=='detail')closeDetail();purchaseTab=t;draft.hidden=!newer;register.setVisible(listing);detail.hidden=t!=='detail';mast.hidden=t==='detail';tabsBar.hidden=t==='detail';dock.querySelector('.mp-dock-action').hidden=!newer;
    paintRegisterLanguage();
    for(const [button,on] of [[btNew,newer],[btList,!newer]]){button.setAttribute('aria-selected',String(on));button.tabIndex=on?0:-1;}
    if(changeURL&&location.hash!==pageHash(t))history.pushState(history.state,'',pageHash(t));
  };
  const btNew=h('button',{type:'button',role:'tab','aria-selected':'true',id:'mp-tab-new',onclick:()=>toggleTab('new')},'فاتورة جديدة');
  const btList=h('button',{type:'button',role:'tab','aria-selected':'false',id:'mp-tab-list',onclick:()=>toggleTab('list')},'الفواتير المسجّلة');
  for(const [panel,tab,id] of [[draft,btNew,'mp-panel-new'],[archive,btList,'mp-panel-list']]){panel.id=id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);tab.setAttribute('aria-controls',id);}
  const tabsBar=h('div',{class:'mp-tabs',role:'tablist','aria-label':'المشتريات'},btNew,btList);
  tabsBar.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const target=e.key==='Home'?btNew:e.key==='End'?btList:e.target===btNew?btList:btNew;target.focus();target.click();});
  const purchasePage=h('div',{class:'mk-purchase mk-purchase-workspace',dir:'rtl'},topbar,h('div',{class:'mp-body'},mast,tabsBar,draft,archive,detail),dock,picker,more);
  function paintRegisterLanguage(){
    const listing=purchaseTab==='list',english=language==='en';
    draftLabels.forEach(fn=>fn());picker.dir=english?'ltr':'rtl';
    purchasePage.lang=english?'en':'ar';purchasePage.dir=english?'ltr':'rtl';brandName.textContent=english?'Mikyal':'مكيال';modeBtn.setAttribute('aria-label',english?'Switch theme':'تبديل الوضع الداكن');
    btNew.textContent=english?'New invoice':'فاتورة جديدة';btList.textContent=english?'Posted invoices':'الفواتير المسجّلة';tabsBar.setAttribute('aria-label',english?'Purchases':'المشتريات');
    title.textContent=listing?T('سجل المشتريات','Purchase register'):T("فاتورة شراء جديدة","New purchase invoice");
    backDetail.querySelector('.mp-detail-back-label').textContent=T('رجوع ','Back ');backDetail.querySelector('.mp-detail-back-context').textContent=T(' · سجل المشتريات',' · Purchase register');detailHead.querySelector('h1').textContent=T('تفاصيل فاتورة شراء','Purchase invoice details');detailHead.querySelector('p').textContent=T('فاتورة مسجّلة في مكيال','Invoice posted in Mikyal');
    lead.replaceChildren(...(listing?[T('الفواتير المسجّلة فقط. اللي لسه ما انرسل بتلاقيه في ','Posted invoices only. Find unsent work in '),h('a',{href:'#/sync'},T('سجل هذا الجهاز','Device Activity')),'.']:[T("أضف الأصناف وراجع المدفوع والمتبقي قبل الحفظ.","Add products, then review the payment and balance before saving.")]));
  }
  const online=()=>{purchasePage.dataset.online=navigator.onLine?'yes':'no';};['online','offline','syncstate'].forEach(ev=>window.addEventListener(ev,online,{signal:leave.signal}));online();
  function showPurchase(sub,id){if(sub==='detail'){if(purchaseTab==='detail'&&detailId===id)return;toggleTab('detail',false);window.scrollTo(0,0);loadDetail(id||'');}else toggleTab(sub==='list'?'list':'new',false);}
  const [,,initialPage,initialId]=location.hash.split('/');showPurchase(initialPage,initialId);
  purchasePage.purchaseDraft={changed,dispose,show:showPurchase,currentHash:()=>pageHash(purchaseTab),ask:done=>{const d=h('dialog',{class:'mp-picker-sheet','aria-label':T("التغييرات غير محفوظة","Unsaved changes")},h('header',{},h('h2',{},T("التغييرات غير محفوظة","Unsaved changes"))),h('p',{},T("إذا طلعت هلق، بتنحذف مسوّدة فاتورة الشراء.","Leaving now will discard this purchase draft.")),h('div',{class:'row'},h('button',{class:'mp-outline',type:'button',autofocus:true,onclick:()=>d.close()},T("أكمل التعديل","Keep editing")),h('button',{class:'mp-outline',type:'button',onclick:()=>{d.close();done();}},T("اترك المسودة","Discard draft"))));more.close();d.addEventListener('close',()=>d.remove(),{once:true});purchasePage.append(d);d.showModal();}};
  return purchasePage;
}

// ---------------- الأصناف والجهات ----------------
async function items(ctx) {
  const actor=getSession()?.user?.id,businessId=B(),device=SY.state.device,initialHash=location.hash;
  const scope=()=>!!actor&&!!device&&B()===businessId&&device===SY.state.device&&getSession()?.user?.id===actor&&location.hash===initialHash;
  const permissions=()=>SY.state.pullAccess?.business===businessId?SY.state.pullAccess.permissions:ctx.perms;
  const mayCatalog=()=>scope()&&can(permissions(),'catalog.manage');
  const mayFinance=()=>scope()&&can(permissions(),'finance.manage');
  const editScope=(active)=>({actor,business:businessId,active});
  const canEdit=mayCatalog();
  const [p,q]=location.hash.split('?'),[, ,mode,id,tab]=p.split('/');
  if(mode==='file'&&id){
    const biz=B(),actor=getSession()?.user?.id,business=ctx.businesses.find(x=>x.id===biz),params=new URLSearchParams(q);
    const active=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&['sales.create','reports.view','reports.view_cost','inventory.adjust'].some(x=>can(ctx.perms,x));
    if(!business||!active())return h('div',{},top(mkText('ملف الصنف','Product profile')),h('p',{role:'alert'},mkText('ما عندك صلاحية لقراءة ملف المخزون.','Your account cannot view this product profile.')),h('a',{href:'#/items'},mkText('إدارة الأصناف','Manage products')));
    return mountProductProfile({ctx,business,id,active,view:['overview','moves','units','suppliers','refs'].includes(tab)?tab:'overview',initial:statementRange(params.get('from'),params.get('to')),canCost:()=>active()&&can(ctx.perms,'reports.view_cost'),canOpen:source=>active()&&(source==='sales_invoices'||can(ctx.perms,'purchases.create')),read:rpc,select:dbSelect,classic:()=>product360(id,{canEdit}),backHref:'#/inventory',applyTheme:()=>document.getElementById('themebtn')?.click()});
  }
  const mayImport=()=>mayCatalog()&&mayFinance()&&can(permissions(),'inventory.adjust');
  const copy=workspaceLocale(),{node:N}=copy;
  const count=cat.conflicts?.length?` (${cat.conflicts.length})`:'';
  const workTabs=tabs([['products',N('الأصناف','Products')],['parties',N('الزبائن والموردون','Customers and suppliers')],['accounts',N('الصناديق والبنوك','Cash and bank accounts')],['more',N('مستودعات وتصنيفات','Warehouses and categories')],['conflicts',N('تعارض الباركودات'+count,'Barcode conflicts'+count)],...(mayImport()?[['import',N('استيراد من شيت','Import from spreadsheet')]]:[])],'products',async t=>{
    if(t==='import')return mayImport()?sheetImport(copy,mayImport):h('p',{role:'alert'},N('ما عندك صلاحية للاستيراد.','Your account cannot import products.'));
    if(t==='products')return productsTab(canEdit,copy);
    if(t==='conflicts')return await conflictsTab(can(ctx.perms,'users.manage'),copy);
    if(t==='parties')return partiesTab(mayCatalog(),editScope(mayCatalog),copy);
    if(t==='accounts')return accountsTab(editScope(mayFinance),ctx.businesses.find(x=>x.id===businessId),copy);
    return moreTab(editScope(mayCatalog),editScope(mayFinance),copy);
  });
  const work=h('div',{class:'mk-workspace mk-catalog-workspace'},workspaceHeading(N('الكتالوج','Catalog'),N('الأصناف والجهات','Products and contacts'),N('الأصناف ووحداتها، والجهات المرتبطة بشغلك.','Manage products, units and business contacts.'),'package'),workTabs);copy.mount(work);return work;
}
const PSTATUS = [['active', 'فعّال'], ['paused', 'موقوف مؤقتاً'], ['no_sale', 'ممنوع البيع'], ['no_purchase', 'ممنوع الشراء'], ['discontinued', 'متوقف نهائياً']];
const PSTATUS_VISIBLE = ['active', 'no_sale', 'no_purchase'];
const PSTATUS_HINT = { active: 'يظهر في البيع والشراء وكل القوائم.', paused: 'يختفي من الفواتير والبحث مؤقتاً؛ تبقى حركاته وأرصدته.', no_sale: 'يمكن شراؤه واستلامه وجرده لكن لا يُباع.', no_purchase: 'يمكن بيعه حتى نفاد المخزون لكن لا يُشترى.', discontinued: 'لا يُباع ولا يُشترى؛ يبقى سجله وحركاته للمراجعة.' };
const statusBadge = (r,T=x=>x) => { const st = r.status || (r.is_active === false ? 'paused' : 'active'); return badge(T(PSTATUS.find(x => x[0] === st)?.[1] || st), st === 'active' ? 'processed' : 'pending'); };
function productsTab(canEdit,copy) {
  const {T}=catalogAdminLocale(copy);
  const biz=B(),actor=getSession()?.user?.id;
  const scanned=(code,visible)=>{if(!actor||B()!==biz||getSession()?.user?.id!==actor)return false;const hit=matchProductScan(code,false);if(hit.state!=='matched'||!visible.some(r=>r.id===hit.product.id))return false;product360(hit.product.id,{canEdit,canCost:false});return true;};
  return manageList({ idp: 'plist', copy, scanned, rows: () => cat.allProducts, searchKeys: ['name', 'sku', 'brand', 'notes'], filter: cat.categories.length ? { options: [['', 'كل التصنيفات'], ...cat.categories.map(c => [c.id, c.name])], test: (r, v) => r.category_id === v } : undefined, canEdit, addLabel: '+ صنف جديد', onAdd: () => productForm(), onEdit: r => productForm(r), onToggle: r => setActive('products', r, { status: r.is_active === false ? 'active' : 'paused', base_updated_at: r.updated_at }),
    cols: [['الصنف', r => h('div', {}, h('a', { href: '#', class: 'p360-link', onclick: e => { e.preventDefault(); product360(r.id, { canEdit, canCost: false }); } }, r.name), r.brand ? h('div', { class: 'u-hint' }, r.brand) : null)], ['التصنيف', r => cat.catById?.[r.category_id]?.name || ''], ['الوحدات', r => (cat.unitsOf[r.id] || []).map(u => u.unit_name + (u.is_base ? '' : ' ×' + fmt(u.conversion_to_base, 3))).join(' ، ')], ['الباركود', r => cat.barcodes.filter(b => b.product_id === r.id).map(b => b.barcode).join(' ، '), 'num'], ['الحالة', r => statusBadge(r,T)]] });
}
function productForm(p, onSaved, presetName = '', opts = {}) {
  const locale=currentLanguage(),copy=workspaceLocale(),{T}=catalogAdminLocale(copy);
  const say=(ar,en)=>locale==='en'?en:ar;
  const sale=opts.sale,locked=new Set(opts.lockedUnits||[]),derived=!opts.inPurchase;
  const biz=B(),actor=getSession()?.user?.id;
  const allowed=()=>opts.canWrite?opts.canWrite():!derived||!!actor&&B()===biz&&getSession()?.user?.id===actor&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:[],'catalog.manage');
  const must=()=>{if(!allowed())throw Error('تغيّر الحساب أو صلاحية إدارة الأصناف.');};
  const scopedPut=(store,row)=>sale?D.putScopedCatalog(store,row,sale.business,sale.actor,sale.active):D.put(store,row);
  const enqueue=(...args)=>{must();return SY.enqueue(...args);};
  const isNew = !p; p = p || { id: uuid(), name: presetName, sku: '', reorder_level_base: 0, allow_fractional: true };
  const units = (cat.unitsOf[p.id] || []).map(u => ({ ...u, barcodes: cat.barcodes.filter(b => b.product_unit_id === u.id).map(b => b.barcode) }));
  if (!units.length) units.push({ id: uuid(), unit_name: '', conversion_to_base: 1, is_base: true, default_sale_price: '', level_no: 1, barcodes: opts.presetBarcode ? [opts.presetBarcode] : [], _new: true});
  const name = h('input', { id: 'p-name', value: p.name, required: true, autocomplete: 'off' }), sku = h('input', { id: 'p-sku', value: p.sku || '', autocomplete: 'off' }), rl = numInput({ kind: 'qty', value: p.reorder_level_base || 0, attrs: { id: 'p-reorder' } });
  const offUnits = [];   // وحدات موجودة أُزيلت من النموذج → تُوقف عند الحفظ (تبقى في سجل الفواتير)
  const frac = toggle(T('يقبل كسوراً في الوحدة الأساسية (مثل 0.5 كيلو)'), { id: 'p-frac', checked: p.allow_fractional !== false }); const catSel = sel([['', T('— بلا تصنيف —')], ...cat.categories.map(c => [c.id, c.name])], p.category_id || '', { id: 'p-cat' }); const brand = h('input', { id: 'p-brand', value: p.brand || '', autocomplete: 'off', placeholder: T('اختياري') }); const pnotes = notesField('p-notes', T('ملاحظات عن الصنف (اختياري)')); pnotes.value = p.notes || ''; const statusSel = sel(PSTATUS.map(([key,label])=>[key,T(label)]), p.status || (p.is_active === false ? 'paused' : 'active'), { id: 'p-status' }); const statusHint = h('div', { class: 'u-hint', id: 'p-status-hint' }, T(PSTATUS_HINT[statusSel.value])); statusSel.addEventListener('change', () => { statusHint.textContent = T(PSTATUS_HINT[statusSel.value]); }); const nameHint = hint();
  name.addEventListener('input', () => { const n = norm(name.value); const x = n.length >= 2 && cat.allProducts.find(y => y.id !== p.id && norm(y.name) === n); nameHint.set(x ? T('يوجد صنف بنفس الاسم') + (x.is_active === false ? T(' (موقوف: فعّله بدل إنشاء جديد)') : '') : '', x ? 'warn' : ''); });
  const supplierRows=sale?[]:(cat.psOf[p.id]||[]);
  const inactiveLinks=supplierRows.filter(x=>x.is_active===false).map(x=>({...x,is_default:false,_bc:''}));
  const links=supplierRows.filter(x=>x.is_active!==false).map(x=>({...x,_bc:''})); const supBox = h('div', { class: 'supbox'+(opts.inPurchase?' mp-product-rows':' mk-catalog-suppliers') });
  const drawSup = () => supBox.replaceChildren(...(links.length ? links : inactiveLinks.length?[]:[null]).map((l, i) => { if (!l) return h('p', { class: 'muted' }, T('لا موردين مرتبطون بعد. اربط المورد لحفظ رمزه وباركوده وسعره الخاص (يظل لكل فاتورة سعرها المستقل).'));
    const unitOpts = [['', T('— الوحدة الأساسية —')], ...units.filter(u=>!!u.unit_name.trim()).map(u => [u.id, u.unit_name])];
    const sup = l._isNew ? sel([['', T('— اختر المورد —')], ...cat.parties.filter(x=>x.party_type!=='customer'&&!inactiveLinks.some(v=>v.supplier_id===x.id)).map(x=>[x.id,x.name])], l.supplier_id || '', { class: 'ps-sup', onchange: e => { l.supplier_id = e.target.value; } }) : h('b', {}, cat.allParties.find(x => x.id === l.supplier_id)?.name || T('مورد'));
    const price = numInput({ kind: 'money', value: l.contract_price ?? '', attrs: { class: 'ps-price' }, onValue: (v, inp) => { l.contract_price = inp.value.trim() === '' ? null : v; } });
    const def = toggle(T('المورد الافتراضي'), { checked: !!l.is_default, onchange: on => { if (on) links.forEach(x => { x.is_default = x === l; }); else l.is_default = false; drawSup(); } });
    const info = h('div', { class: 'u-hint ps-info' }, l._isNew ? '' : T('يُحمَّل آخر سعر وتاريخ توريد…')); if (!sale && !l._isNew && navigator.onLine) rpc('product_supplier_summary', { p_business: B(), p_product: p.id }).then(r => { const x = (r || []).find(y => y.supplier_id === l.supplier_id); const lu = cat.unitById[x?.last_unit_id]; info.textContent = x?.last_supply_date ? say(`آخر سعر شراء: ${money(x.last_unit_price)} / ${lu?.unit_name || 'وحدة'} بتاريخ ${x.last_supply_date} — إجمالي المشترى ${fmt(x.total_qty_base, 3)} (أساسي) في ${x.invoice_count} فاتورة`,`Last purchase: ${money(x.last_unit_price)} / ${lu?.unit_name || 'unit'} on ${x.last_supply_date}. Total purchased: ${fmt(x.total_qty_base,3)} base units in ${x.invoice_count} invoices.`) : T('لا توريد مسجَّل من هذا المورد بعد'); }).catch(() => { info.textContent = ''; }); else if (!l._isNew) info.textContent = '';
    const sku=h('input',{class:'ps-sku',value:l.supplier_sku||'',autocomplete:'off',dir:'ltr',oninput:e=>{l.supplier_sku=e.target.value;}});
    const unit=sel(unitOpts,l.preferred_unit_id||'',{class:'ps-unit',onchange:e=>{l.preferred_unit_id=e.target.value||null;}});
    const barcode=h('input',{class:'ps-bc',dir:'ltr',inputmode:'numeric',placeholder:T('اختياري'),value:l._bc,oninput:e=>{l._bc=e.target.value;}});
    const stop=h('button',{type:'button',class:'btn sm bad ps-del',onclick:()=>{if(l._isNew)links.splice(i,1);else{l.is_active=false;l._gone=true;links.splice(i,1);gone.push(l);inactiveLinks.push({...l,is_default:false});}drawSup();}},iconEl(l._isNew?'x':'lock'),l._isNew?T('إزالة'):T('إيقاف الربط'));
    if(!derived)return h('section',{class:'card ps-row',dataset:{ps:l.id}},h('div',{class:'row'},sup),h('div',{class:'row'},field(T('رمز المنتج لدى المورد'),sku),field(T('سعر شراء المورّد لهذه الوحدة'),price),field(T('وحدة التسعير'),unit),field(T('باركود المورد (اختياري)'),barcode)),info,def,stop);
    const cell=field;
    const unitCell=field(T('وحدة التسعير'),unit);const unitWrap=h('span',{class:'mk-catalog-select'});unit.before(unitWrap);unitWrap.append(unit,iconEl('chevron-down'));
    const supCell=l._isNew?field(T('اسم المورد'),sup):sup;if(l._isNew){const wrap=h('span',{class:'mk-catalog-select'});sup.before(wrap);wrap.append(sup,iconEl('chevron-down'));}
    return h('section',{class:'ps-row mk-catalog-vendor',dataset:{ps:l.id}},
      h('header',{class:'mk-catalog-supplier-name'},h('span',{class:'mk-catalog-tile'},iconEl('users')),supCell,l.is_default?h('span',{class:'mk-catalog-chip'},iconEl('check'),T('افتراضي')):null),
      h('div',{class:'mk-vendor-grid'},cell(T('رمز المنتج لدى المورد'),sku),cell(T('سعر المورد الخاص'),price),unitCell,cell(T('باركود المورد'),barcode)),
      h('p',{class:'mk-vendor-caption'},T('السعر المتفق عليه للوحدة المختارة؛ ما بغيّر سعر الشراء الافتراضي.')),
      l._isNew?null:h('div',{class:'mk-catalog-history'},iconEl('receipt'),h('div',{},h('strong',{},T('آخر شراء مسجّل')),info)),
      h('footer',{class:'mk-catalog-vendor-actions'},def,stop));
  }),...inactiveLinks.map(l=>h('div',{class:derived?'ps-inactive mk-catalog-vendor':'card ps-inactive'},h('b',{},cat.allParties.find(x=>x.id===l.supplier_id)?.name||T('مورد')),h('p',{class:'muted'},T('الربط موقوف')),h('button',{type:'button',class:'btn sm sec ps-restore',onclick:()=>restoreSupplier(l)},derived?iconEl('undo-2'):null,T('إعادة تفعيل الربط')))));
  let gone=[];
  function restoreSupplier(row){const i=inactiveLinks.indexOf(row);if(i===-1)return;inactiveLinks.splice(i,1);gone=gone.filter(x=>x.id!==row.id);links.push({...row,is_active:true});drawSup();}
  drawSup();
  const ubox = h('div', { class: 'ubox' });const unitSummary=h('div',{class:'mk-catalog-unit-index'}); const bcBox=h('div',{class:'mp-product-rows'}); const baseU = () => units.find(x => x.is_base); const priceHint = u => { const bu = baseU(); if (!u || u.is_base || !bu || !(num(u.conversion_to_base) > 0) || !(num(u.default_sale_price) > 0)) return ''; return say(`الوحدة الأساسية تعادل ${fmt(num(u.default_sale_price) / num(u.conversion_to_base), 3)} من سعر هذه الوحدة`,`Price per base unit: ${fmt(num(u.default_sale_price) / num(u.conversion_to_base), 3)}`) + (num(bu.default_sale_price) > 0 && num(bu.default_sale_price) * num(u.conversion_to_base) < num(u.default_sale_price) ? T(' — تنبيه: أرخص منها مفردة!') : ''); };
  const ph = hint();
  // سلّم الوحدات: بطاقة لكل وحدة (الأكبر أولاً بصرياً). أسعار الشراء/البيع تُحسب تلقائياً للوحدات الأصغر من سعر الأكبر ما دامت لم تُكتب يدوياً.
  const hasV = v => v !== '' && v != null;
  for (const u of units) u._m ||= { buy: hasV(u.default_purchase_price), sale: hasV(u.default_sale_price) };
  const convOf = u => u.is_base ? 1 : num(u.conversion_to_base);
  const ladder = () => [...units].sort((a, b) => convOf(b) - convOf(a));
  const setBox = (inp, v) => { if (inp) inp.value = v === '' ? '' : String(Math.round(v * 10000) / 10000); };
  const recalc = () => {
    for (const [key, mk, ref] of [['default_purchase_price', 'buy', 'buy'], ['default_sale_price', 'sale', 'sale']]) {
      let prev = null;
      for (const u of ladder()) {
        if (!u._m[mk]) {
          const c = convOf(u);
          if (prev && prev.p > 0 && c > 0 && prev.c > c) { u[key] = Math.round(prev.p / (prev.c / c) * 10000) / 10000; setBox(u._r?.[ref], u[key]); u._r?.[ref]?.classList.add('auto'); }
          else { u[key] = ''; setBox(u._r?.[ref], ''); u._r?.[ref]?.classList.remove('auto'); }
        } else u._r?.[ref]?.classList.remove('auto');
        const pv = num(u[key]); prev = pv > 0 && convOf(u) > 0 ? { p: pv, c: convOf(u) } : prev;
      }
    }
    const bu = baseU();
    for (const u of units) { const b = num(u.default_purchase_price), s = num(u.default_sale_price); u._r?.profit && (u._r.profit.textContent = b > 0 && s > 0 ? say(`الربح للوحدة: ${fmt(s - b, 2)} (${fmt((s - b) / b * 100, 1)}% من سعر الشراء)`,`Profit per unit: ${fmt(s - b, 2)} (${fmt((s - b) / b * 100, 1)}% of purchase price)`) + (s < b ? T(' — تنبيه: البيع أقل من الشراء!') : '') : ''); u._r?.eq && (u._r.eq.textContent = !u.is_base && bu && convOf(u) > 0 ? `= ${fmt(convOf(u), 3)} ${bu.unit_name || say('وحدة أساسية','base unit')}` : ''); }
    if(derived){
      const activeEl=document.activeElement,retain=activeEl?.closest('.mk-catalog-unit-index');
      if(!retain)unitSummary.replaceChildren(...units.map(u=>h('button',{class:'btn sec',type:'button',onclick:()=>{const target=u._r?.name;if(target){target.scrollIntoView({block:'center',behavior:'instant'});target.focus({preventScroll:true});}}},iconEl(u.is_base?'circle-check':'layers'),h('span',{},u.unit_name||T('وحدة جديدة'),h('small',{},u.is_base?T('الأساسية'):convOf(u)>1?`× ${fmt(convOf(u),3)}`:T('المعامل غير محدّد'))))));
    }
    ph.set(units.filter(x => !x.is_base).map(priceHint).filter(Boolean).join(' • '));
  };
  const codeOk = (u, code) => { const t = cat.barcodes.find(b => b.barcode === code && b.product_unit_id !== u.id); if (t) return say(`الباركود ${code} مستعمل لصنف «${cat.byId[t.product_id]?.name || 'آخر'}»`, `Barcode ${code} is assigned to ${cat.byId[t.product_id]?.name || 'another product'}.`); const o = units.find(x => x !== u && x.barcodes.includes(code)); return o ? T('نفس الباركود مكتوب لوحدة أخرى في هذا الصنف') : ''; };
  const draw = () => {bcBox.replaceChildren();ubox.replaceChildren(...units.map((u, i) => {
    u._r = {}; const bcIn = h('input', { class: 'u-bc num', placeholder: derived?T('اكتب الباركود'):T('امسح بالكاميرا أو بالماسح أو اكتب'), inputmode: 'numeric', autocomplete: 'off', dir: 'ltr', value: u.barcodes.join(','), 'aria-label': T('باركود ') + (u.unit_name || 'الوحدة'),
      oninput: e => { u.barcodes = e.target.value.split(/[,،\s]+/).filter(Boolean); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const n = [...ubox.querySelectorAll('input')]; const k = n.indexOf(e.target); n[k + 1]?.focus(); } } });
    const setCode = (code,internal=false) => { const err = codeOk(u, code); if (err) return toast(err, 'error'); if(internal)(u._internal??=new Set()).add(code); if(!u.barcodes.includes(code))u.barcodes.push(code); bcIn.value = u.barcodes.join(','); toast(T('تم تسجيل الباركود ') + code, 'ok'); };
    u._r.eq = h('div', { class: 'u-hint', 'aria-live': 'polite' }); u._r.profit = h('div', { class: 'u-hint u-profit' });
    const buyI = numInput({ kind: 'money', value: u.default_purchase_price ?? '', attrs: { class: 'u-buy' }, onValue: (_, inp) => { u._m.buy = inp.value.trim() !== ''; u.default_purchase_price = inp.value; recalc(); } });
    const saleI = numInput({ kind: 'money', value: u.default_sale_price ?? '', attrs: { class: 'u-price' }, onValue: (_, inp) => { u._m.sale = inp.value.trim() !== ''; u.default_sale_price = inp.value; recalc(); } });
    u._r.buy = buyI; u._r.sale = saleI;
    const barcodeRow=field(T('باركود هذه الوحدة'), h('div', { class: 'bc-row' }, bcIn, h('button', { type: 'button', class: 'btn sm sec u-scan', 'aria-label': T('مسح الباركود بالكاميرا'), onclick: () => scanWithCamera(setCode,{locale:()=>locale,show:video=>barcodeSheet(video,locale)}) }, iconEl('scan-barcode')), h('button', { type: 'button', class: 'btn sm sec u-gen', 'aria-label': T('توليد باركود'), onclick: () => { const used = [...cat.barcodes.map(b => b.barcode), ...units.flatMap(x => x.barcodes)]; setCode(genBarcode(used),true); } }, T('توليد'))));
    if(opts.inPurchase){const label=h('b',{},u.unit_name||(u.is_base?T('الوحدة الأساسية'):T('وحدة أكبر')));u._r.bcLabel=label;bcBox.append(h('div',{class:'card'},label,barcodeRow));}
    const unitName=h('input',{class:'u-name',placeholder:u.is_base?T('مثال: حبة'):T('مثال: كرتونة'),value:u.unit_name,oninput:e=>{u.unit_name=e.target.value;if(u._r.bcLabel)u._r.bcLabel.textContent=u.unit_name||(u.is_base?T('الوحدة الأساسية'):T('وحدة أكبر'));if(u._r.title&&!u.is_base)u._r.title.textContent=u.unit_name||T('وحدة أكبر');recalc();},onchange:()=>drawSup()});u._r.name=unitName;
    u._r.title=h('span',{},u.is_base?T('الوحدة الأساسية'):u.unit_name||T('وحدة أكبر'));
    return h('div', { class: derived?'mk-catalog-unit card':'row card', dataset: { unit: i }, style: 'order:' + (-Math.round(num(u.conversion_to_base || 0) * 1000) || 0) },
      h('div', { class: 'u-head' }, h('b',{},derived?iconEl('package'):null,u._r.title), u.is_base||locked.has(u.id)?null:h('button', {type:'button',class:'btn sm bad fix','aria-label':T('حذف الوحدة'), onclick: () => { const [gone1] = units.splice(i, 1); if (cat.units.some(x => x.id === gone1.id)) offUnits.push(gone1); draw(); recalc(); if(!sale){for(const l of [...links,...inactiveLinks])if(l.preferred_unit_id===gone1.id)l.preferred_unit_id=null;drawSup();} } }, iconEl('trash'))),
      field(T('اسم الوحدة'),unitName),
      u.is_base ? null : field(T('عدد الوحدات الأساسية داخلها'), numInput({ kind: 'qty', value: u.conversion_to_base, attrs:{class:'u-conv',placeholder:T('مثال: 12'),disabled:locked.has(u.id)}, onValue: (_, inp) => { u.conversion_to_base = inp.value; const cd = inp.closest('.card'); if (cd) cd.style.order = String(-Math.round(num(inp.value) * 1000) || 0); recalc(); } })), u.is_base ? null : u._r.eq,locked.has(u.id)?h('p',{class:'u-hint'},T('ما بنغيّر عدد الوحدات لوحدة مستخدمة في هالمسوّدة.')):null,
      sale?null:field(derived?T('سعر الشراء الافتراضي'):T('سعر الشراء لهذه الوحدة'),buyI), field(derived?T('سعر البيع الافتراضي'):T('سعر البيع لهذه الوحدة'),saleI), sale?null:u._r.profit,
      opts.inPurchase?null:barcodeRow);
  }));};
  draw(); recalc();
  const pPrice = numInput({ kind: 'money', value: '', attrs: { id: 'p-buyprice' } }), pQty = numInput({ kind: 'qty', value: '', attrs: { id: 'p-buyqty' } });
  const optional=[controls(field(T('الرمز (SKU)'),sku),field(T('العلامة التجارية'),brand)),field(T('التصنيف'),catSel),field(T('حد إعادة الطلب (وحدة أساسية)'),rl),frac,field(T('حالة الصنف'),statusSel),statusHint];
  const identity=[field(T('اسم الصنف'),name),nameHint,opts.inPurchase?field(T('المواصفات والملاحظات (اختياري)'),pnotes):null,opts.inPurchase?h('details',{class:'mp-product-more'},h('summary',{},T('تفاصيل إضافية للصنف'),iconEl('chevron-down')),optional):[optional,field(T('ملاحظات'),pnotes)]];
  const draftFields=opts.purchase?h('div',{class:'card mp-product-invoice'},h('h4',{},T('لهذه الفاتورة فقط')),h('div',{class:'row'},field(T('سعر الشراء (لهذه الفاتورة)'),pPrice),field(T('الكمية المشتراة الآن (بالوحدة الأساسية)'),pQty))):null;
  // Existing levels, including inactive rows, are unique for this product in the database.
  const takeFreeLevel=()=>{const taken=new Set([...cat.units.filter(u=>u.product_id===p.id),...units].map(u=>Number(u.level_no)));for(let i=1;i<=12;i++)if(!taken.has(i))return i;return null;};
  const addUnit=h('button', { type: 'button', class: 'btn sm sec', id: 'add-unit', onclick: () => { const next=takeFreeLevel();if(next===null)return toast(T('ما في مكان لوحدة جديدة. الحد الأقصى 12 وحدة، وبتنحسب الوحدات الموقوفة لأنها محفوظة بسجل الفواتير.'),'error'); units.push({ id: uuid(), unit_name: '', conversion_to_base: '', is_base: false, default_sale_price: '', default_purchase_price: '', level_no: next, barcodes: [], _new: true, _m: { buy: false, sale: false } }); draw(); recalc();if(derived)units.at(-1)?._r?.name?.focus(); else ubox.querySelector('.card:last-child .u-name')?.focus(); } }, derived?iconEl('plus'):null,T('إضافة وحدة أكبر'));
  const addSupplier=h('button', { type: 'button', class: 'btn sm sec', id: 'add-supplier', onclick: () => { links.push({ id: uuid(), supplier_id: opts.inPurchase&&opts.supplierId&&![...links,...inactiveLinks].some(x=>x.supplier_id===opts.supplierId)?opts.supplierId:'', supplier_sku: '', contract_price: null, preferred_unit_id: null, is_default: false, is_active: true, _isNew: true, _bc: '' }); drawSup(); } }, derived?iconEl('plus'):null,T('ربط مورد'));
  let m;
  const inline=h('p',{class:'mk-catalog-error',role:'alert'});
  const issue=(text)=>{inline.textContent=text;toast(text,'error');};
  const saveProduct=h('button', { class:'btn',id:'save-product',onclick:async ev=>{
      inline.textContent='';if(!allowed())return issue(T('تغيّر الحساب أو صلاحية إدارة الأصناف. ما حفظنا الصنف.'));
      if (!name.value.trim()) return issue(T('اكتب اسم الصنف'));
      if(sale&&isNew&&['paused','discontinued','no_sale'].includes(statusSel.value))return issue(T('اختَر حالة بتسمح بالبيع عشان تضيف الصنف للفاتورة.'));
      if(opts.purchase&&['paused','discontinued','no_purchase'].includes(statusSel.value))return issue(T('اختَر حالة بتسمح بالشراء عشان تضيف الصنف للفاتورة.'));
      for (const u of units.filter(x => x._new && !x.is_base && !x.unit_name.trim() && !String(x.conversion_to_base).trim() && !x.barcodes.length)) units.splice(units.indexOf(u), 1);
      for (const u of units) { if (!u.unit_name.trim()) return issue(T('اسم الوحدة مطلوب')); if (!u.is_base && !(num(u.conversion_to_base) > 1)) return issue(T('الوحدة الأكبر يجب أن تساوي أكثر من وحدة أساسية')); }
      { const used = []; for (const u of units) { u.barcodes = u.barcodes.map(x => String(x).trim()).filter(Boolean); used.push(...u.barcodes); } for (const u of units) if (!u.barcodes.length && !cat.barcodes.some(b => b.product_unit_id === u.id)) { const c = genBarcode(used); u.barcodes = [c]; (u._internal??=new Set()).add(c); used.push(c); } }   // باركود تلقائي لكل وحدة بلا باركود
      const clash = []; for (const u of units) for (const bc of u.barcodes) { const t = cat.barcodes.find(b => b.barcode === String(bc).trim() && b.product_unit_id !== u.id); if (t) clash.push([u, String(bc).trim(), cat.byId[t.product_id]?.name || 'آخر']); }
      if(clash.length){const text=T('هذه الباركودات مستعملة لأصناف أخرى: ')+clash.map(c=>`${c[1]} (${c[2]})`).join('، ');const detail=T('ينحفظ الصنف بدون الرموز المتعارضة، وبتظهر في تعارض الباركودات للمراجعة.');if(!(derived?await workConfirm(T('تعارض باركود'),detail,warning(text),T('متابعة الحفظ'),'triangle-alert',{locale}):await confirmBox(text+'، '+detail)))return;}
      const allBc = units.flatMap(u => u.barcodes.map(x => String(x).trim())); if (new Set(allBc).size !== allBc.length) return issue(T('باركود مكرر داخل نفس الصنف'));
      for (const l of links) if (l._isNew && !l.supplier_id) return issue(T('اختر المورد أو أزل السطر'));
      { const ids = links.map(l => l.supplier_id); if (new Set(ids).size !== ids.length) return issue(T('مورد مكرر في قائمة الموردين')); }
      const save=ev.currentTarget; save.disabled = true;
      try {
      must();
      const base = (cat.byId?.[p.id]?.updated_at) || null;
      await enqueue('upsert', { table: 'products', row: { id: p.id, name: name.value.trim(), sku: sku.value.trim() || null, reorder_level_base: num(rl.value), allow_fractional: frac.input.checked, brand: brand.value.trim() || null, category_id: catSel.value || null, notes: pnotes.value.trim() || null, status: statusSel.value, is_active: PSTATUS_VISIBLE.includes(statusSel.value), ...(base ? { base_updated_at: base } : {}) } }, 'صنف ' + name.value);
      for (const u of offUnits) await enqueue('upsert', { table: 'product_units', row: { id: u.id, product_id: p.id, is_active: false } }, 'إيقاف وحدة ' + (u.unit_name || ''));
      for (const u of units) {
        await enqueue('upsert', { table: 'product_units', row: { id: u.id, product_id: p.id, unit_name: u.unit_name.trim(), level_no: u.level_no, conversion_to_base: u.is_base ? 1 : num(u.conversion_to_base), is_base: !!u.is_base, default_sale_price: u.default_sale_price === '' || u.default_sale_price == null ? null : num(u.default_sale_price), ...(sale?{}:{default_purchase_price:u.default_purchase_price===''||u.default_purchase_price==null?null:num(u.default_purchase_price)}) } }, 'وحدة ' + u.unit_name);
        const have = cat.barcodes.filter(b => b.product_unit_id === u.id).map(b => b.barcode);
        for(const bc of u.barcodes.filter(b=>!have.includes(b))){must();await addBarcode({id:u.id,product_id:p.id},bc,{kind:u._internal?.has(bc)?'internal':'standard',source:'manual',scope:sale});}
      }
      for (const l of (sale?[]:[...gone, ...links.slice().sort((a, b) => (a.is_default ? 1 : 0) - (b.is_default ? 1 : 0))])) {   // الافتراضي أخيراً حتى لا يتعارض مع فهرس «افتراضي واحد»
        const row = { id: l.id, product_id: p.id, supplier_id: l.supplier_id, supplier_sku: (l.supplier_sku || '').trim() || null, preferred_unit_id: l.preferred_unit_id || null, contract_price: l.contract_price == null || l.contract_price === '' ? null : num(l.contract_price), is_default: !!l.is_default && l.is_active !== false, is_active: l.is_active !== false };
        await enqueue('upsert', { table: 'product_suppliers', row }, 'مورد الصنف'); await D.put('product_suppliers', { ...row, business_id: B() });
        if ((l._bc || '').trim() && l.is_active !== false) { const un = units.find(x=>x.id===l.preferred_unit_id) || units.find(x => x.is_base) || units[0]; const r = await addBarcode({ id: un.id, product_id: p.id }, l._bc, { kind: 'supplier', supplier: l.supplier_id, source: 'manual' }); if (r.status === 'conflict') toast(say(`باركود المورد ${l._bc} مستعمل لصنف «${r.owner}» — سُجّل للمراجعة`, `Supplier barcode ${l._bc} is assigned to ${r.owner}. The conflict was logged for review.`), 'warn'); }
      }
      if (onSaved) {   // من داخل فاتورة: نحدّث الكتالوج المحلي فوراً دون إعادة رسم الصفحة (حتى دون اتصال)
        must();await scopedPut('products', { ...(cat.byId?.[p.id] || {}), id: p.id, business_id: B(), name: name.value.trim(), sku: sku.value.trim() || null, reorder_level_base: num(rl.value), allow_fractional: frac.input.checked, brand: brand.value.trim() || null, category_id: catSel.value || null, notes: pnotes.value.trim() || null, status: statusSel.value, is_active: PSTATUS_VISIBLE.includes(statusSel.value) });
        for (const u of offUnits) await scopedPut('product_units', { ...(cat.units.find(x => x.id === u.id) || {}), business_id:sale?.business||B(), is_active: false });
        for (const u of units) { await scopedPut('product_units', { ...(sale?(cat.unitById?.[u.id]||{}):{}), id: u.id, business_id: B(), product_id: p.id, unit_name: u.unit_name.trim(), level_no: u.level_no, conversion_to_base: u.is_base ? 1 : num(u.conversion_to_base), is_base: !!u.is_base, default_sale_price: u.default_sale_price === '' || u.default_sale_price == null ? null : num(u.default_sale_price), ...(sale?{}:{default_purchase_price:u.default_purchase_price===''||u.default_purchase_price==null?null:num(u.default_purchase_price)}), is_active: true });
          for (const bc of u.barcodes) if (!sale&&!opts.inPurchase&&!cat.barcodes.some(b => b.barcode === String(bc).trim())) await D.put('product_barcodes', { id: uuid(), business_id: B(), product_id: p.id, product_unit_id: u.id, barcode: String(bc).trim() }); }
        await loadCatalog(); m.close(); toast((sale||opts.inPurchase)?T('انحفظ الصنف عالجهاز. التأكيد بالخادم من سجلّ المزامنة.'):T('حُفظ الصنف'),(sale||opts.inPurchase)?'info':'ok'); onSaved(cat.byId[p.id], opts.purchase ? { price: num(pPrice.value), qty: num(pQty.value) } : null); SY.flush(); return;
      }
      m.close(); toast(T('حُفظ الصنف (يُرسل للخادم الآن أو عند الاتصال)'), 'ok'); await flushThenRerender();
    }catch(e){issue(catalogProductError(e,'Could not save the product.'));}finally{save.disabled=false;}
    } }, iconEl('check'),opts.purchase?T('احفظ وأضف للفاتورة'):derived?T('حفظ الصنف'):T('حفظ'));
  if(!derived){
    m=modal(h('div',{class:'mp-product-panel'},h('header',{class:'mp-product-head'},h('h3',{id:'mp-product-title'},isNew?T('صنف جديد'):T('تعديل صنف')),h('button',{type:'button',class:'mp-outline',onclick:()=>m.close()},T('إلغاء'))),identity,h('h4',{},T('الوحدات الحالية')),ubox,ph,addUnit,h('h4',{},T('الباركودات')),bcBox,h('h4',{},T('المورد المرتبط بالصنف')),supBox,addSupplier,draftFields,h('div',{class:'row mp-product-actions',style:'margin-top:12px'},saveProduct)),{native:true,className:'mp-product-backdrop',labelledBy:'mp-product-title'});m.el.lang=locale;m.el.dir=locale==='en'?'ltr':'rtl';
  }else{
    const sec=(k,title,...nodes)=>h('section',{class:'mk-catalog-section',id:'ca-'+k},h('h3',{},title),...nodes);
    const identityPanel=sec('item',T('بيانات الصنف'),field(T('اسم الصنف'),name),nameHint,h('details',{class:'mk-catalog-more'},h('summary',{},T('التصنيف والحالة وتفاصيل إضافية'),iconEl('chevron-down')),h('div',{class:'mk-ops-stack'},optional,field(T('ملاحظات'),pnotes))));
    const unitPanel=sec('units',T('الوحدات والباركود'),h('p',{class:'mk-catalog-caption'},T('رصيد واحد للصنف. كل وحدة إلها سعرها وباركودها.')),unitSummary,ubox,ph,workActions(addUnit));
    const vendors=sale?null:sec('vendors',T('الموردون والأسعار الخاصة'),supBox,workActions(addSupplier));
    const sections=[[T('بيانات الصنف'),identityPanel],[T('الوحدات'),unitPanel],...vendors?[[T('الموردون'),vendors]]:[]];
    const jump=(node)=>{scroller.scrollTop+=node.getBoundingClientRect().top-scroller.getBoundingClientRect().top-nav.offsetHeight-12;};
    const nav=h('nav',{class:'mk-catalog-sections','aria-label':T('أقسام تعديل الصنف')},sections.map(([label,node],i)=>h('button',{type:'button',class:i===0?'is-current':'',onclick:e=>{jump(node);for(const b of nav.children)b.classList.toggle('is-current',b===e.currentTarget);}},label)));
    const scroller=h('div',{class:'mk-catalog-editor-content'},nav,identityPanel,unitPanel,vendors,draftFields);
    scroller.addEventListener('scroll',()=>{const stop=scroller.getBoundingClientRect().top+nav.offsetHeight+22;const i=sections.reduce((a,[,node],i)=>node.getBoundingClientRect().top<=stop?i:a,0);for(const [j,b] of [...nav.children].entries())b.classList.toggle('is-current',i===j);},{passive:true});
    const footer=h('div',{class:'mk-catalog-footer-inner'},inline,saveProduct);
    const editor=catalogSheet(isNew?T('صنف جديد'):T('تعديل صنف'),sale?T('من فاتورة البيع · الكميات والأسعار المدخلة ما بتتغير.'):p.name||T('كل وحدة مرتبطة بنفس الصنف والرصيد.'),scroller,footer,{editor:true,kind:sale?'sale-item':'item',closeText:T('إلغاء'),onClose:opts.onClose});
    editor.querySelectorAll('select').forEach(control=>{if(control.closest('.mk-catalog-select'))return;const wrapper=h('span',{class:'mk-catalog-select'});control.before(wrapper);wrapper.append(control,iconEl('chevron-down'));});
    editor.lang=locale;editor.dir=locale==='en'?'ltr':'rtl';
    editor.querySelectorAll('#p-name,#p-brand,#p-notes,.u-name').forEach(i=>i.dir='auto');
    m={el:editor,close:()=>editor.close()};
  }
  name.focus({preventScroll:true});
  return m;
}
export function saleCatalogEditor(request,{active,changed,scope,signal}) {
  return new Promise(resolve=>{
    if(!active()||signal?.aborted){resolve();return;}
    let modalHandle;
    const abort=()=>modalHandle?.close();
    const closed=()=>{signal?.removeEventListener('abort',abort);resolve();};
    if(request.action==='link'){
      modalHandle=linkBarcodeModal(request.code,(p,u)=>changed(cat,p.id,u.id),{scope,onClose:closed});
    }else{
      const p=request.action==='edit'?cat.allProducts?.find(r=>r.id===request.id&&r.business_id===scope.business):null;
      if(request.action==='edit'&&!p){resolve();return;}
      modalHandle=productForm(p,np=>changed(cat,np?.id),request.query||'',{sale:scope,canWrite:active,presetBarcode:request.code,lockedUnits:request.lockedUnits,onClose:closed});
    }
    signal?.addEventListener('abort',abort,{once:true});
  });
}
async function conflictsTab(isOwner,copy) {
  const {T,N}=catalogAdminLocale(copy);
  const body=h('div',{class:'mk-ops-stack'});const st=sel([['open',N('المفتوحة')],['all',N('الكل')]],'open',{id:'cf-status',onchange:()=>load()});
  const act=async(c,action,note)=>{try{await rpc('resolve_barcode_conflict',{p_business:B(),p_conflict:c.id,p_action:action,p_note:note||null});await SY.pull();await loadCatalog();toast(action==='move_to_attempted'?T('نُقل الباركود إلى الصنف الجديد'):T('تم الحل'),'ok');load();}catch(e){toast(catalogProductError(e,'Could not resolve the conflict.'),'error');}};
  async function load(){
    let rows;try{rows=await rpc('list_barcode_conflicts',{p_business:B(),p_status:st.value});}
    catch(e){body.replaceChildren(h('p',{class:'muted'},e.offline?T('هذه الشاشة تحتاج اتصالاً بالإنترنت'):catalogProductError(e,'Could not load barcode conflicts.')));return;}
    body.replaceChildren(...(rows.length?rows.map(c=>{
      const note=h('input',{class:'cf-note',placeholder:T('ملاحظة (اختياري)')});
      const caption=[String(c.created_at).slice(0,10),T(KIND_LABEL[c.attempted_kind]),c.attempted_supplier].filter(Boolean).join(' · ');
      const head=h('header',{class:'mk-catalog-conflict-head'},sectionHead(T('باركود ')+c.barcode,caption,'barcode'),badge(({open:T('مفتوح'),kept_existing:T('أُبقي الحالي'),moved:T('نُقل'),dismissed:T('تُجوهل')})[c.status]||c.status,c.status==='open'?'pending':'processed'));
      const paths=metricRows([[T('مسجّل حالياً'),[c.existing_product,c.existing_unit].filter(Boolean).join(' · ')||T('غير متاح')],[T('محاولة تسجيله لـ'),[c.attempted_product,c.attempted_unit].filter(Boolean).join(' · ')||T('غير متاح')]]);
      const buttons=c.status==='open'&&isOwner?workActions(h('button',{type:'button',class:'btn sec cf-keep',onclick:()=>act(c,'keep_existing',note.value)},iconEl('check'),T('إبقاء الحالي')),h('button',{type:'button',class:'btn sec cf-move',onclick:()=>{
        const ok=h('button',{type:'button',class:'btn',id:'confirm-yes',onclick:()=>sheet.close('yes')},iconEl('check'),T('تأكيد النقل'));
        const direction=h('div',{class:'mk-catalog-compare'},h('div',{},h('small',{},T('من الصنف الحالي')),h('strong',{},c.existing_product),h('span',{},c.existing_unit)),h('div',{},h('small',{},T('إلى الصنف الجديد')),h('strong',{},c.attempted_product),h('span',{},c.attempted_unit)));
        const sheet=catalogSheet(T('نقل الباركود'),T('لا تتغير الفواتير السابقة.'),h('div',{class:'mk-catalog-sheet-content'},h('div',{class:'mk-catalog-code'},iconEl('barcode'),h('span',{},T('الباركود')),h('bdi',{},c.barcode)),direction,warning(T('المسح القادم لهذا الباركود بيفتح الصنف الجديد.'))),ok,{kind:'transfer',closeText:T('إلغاء'),onClose:r=>{if(r==='yes')act(c,'move_to_attempted',note.value);}});const locale=currentLanguage();sheet.lang=locale;sheet.dir=locale==='en'?'ltr':'rtl';sheet.querySelector('.mk-catalog-close').focus();
      }},iconEl('arrow-down-left'),T('نقل الباركود')),h('button',{type:'button',class:'btn sec cf-dismiss',onclick:()=>act(c,'dismiss',note.value)},iconEl('x'),T('تجاهل'))):null;
      return h('article',{class:'mk-work-panel cf-row',dataset:{cf:c.id}},head,paths,c.resolution_note?h('p',{class:'muted'},T('ملاحظة: '),h('bdi',{},c.resolution_note)):null,buttons?field(T('ملاحظة للحلّ'),note):null,buttons);
    }):[h('p',{class:'muted'},T('لا توجد تعارضات.'))]));
  }
  await load();return workPanel(N('تعارض الباركودات'),isOwner?N('راجع الصنفين قبل ما تختار وين يضل الباركود.'):N('حلّ التعارض للمالك فقط.'),'barcode',field(N('الحالة'),st),body);
}

const CATALOG_ADMIN_EN=Object.freeze({
  "تغيّر الحساب أو صلاحية إدارة الأصناف.": "The account or permission to manage products changed.",
  "يقبل كسوراً في الوحدة الأساسية (مثل 0.5 كيلو)": "Allow fractional base units (for example, 0.5 kg)",
  "— بلا تصنيف —": "No category",
  "اختياري": "Optional",
  "ملاحظات عن الصنف (اختياري)": "Product notes (optional)",
  "يوجد صنف بنفس الاسم": "A product already has this name",
  " (موقوف: فعّله بدل إنشاء جديد)": " (inactive: reactivate it instead of creating another)",
  "لا موردين مرتبطون بعد. اربط المورد لحفظ رمزه وباركوده وسعره الخاص (يظل لكل فاتورة سعرها المستقل).": "No suppliers linked yet. Link a supplier to save their SKU, barcode and price. Each invoice keeps its own price.",
  "— الوحدة الأساسية —": "Base unit",
  "— اختر المورد —": "Select supplier",
  "المورد الافتراضي": "Default supplier",
  "يُحمَّل آخر سعر وتاريخ توريد…": "Loading the latest price and delivery date…",
  "لا توريد مسجَّل من هذا المورد بعد": "No deliveries recorded for this supplier yet.",
  "إزالة": "Remove",
  "إيقاف الربط": "Deactivate link",
  "رمز المنتج لدى المورد": "Supplier SKU",
  "سعر شراء المورّد لهذه الوحدة": "Supplier purchase price for this unit",
  "وحدة التسعير": "Pricing unit",
  "باركود المورد (اختياري)": "Supplier barcode (optional)",
  "اسم المورد": "Supplier name",
  "افتراضي": "Default",
  "سعر المورد الخاص": "Agreed supplier price",
  "باركود المورد": "Supplier barcode",
  "السعر المتفق عليه للوحدة المختارة؛ ما بغيّر سعر الشراء الافتراضي.": "The agreed price is for the selected unit. It does not change the default purchase price.",
  "آخر شراء مسجّل": "Last recorded purchase",
  "الربط موقوف": "Link inactive",
  "إعادة تفعيل الربط": "Reactivate link",
  " — تنبيه: أرخص منها مفردة!": ". Individual units are cheaper.",
  " — تنبيه: البيع أقل من الشراء!": ". Sale price is below purchase price.",
  "وحدة جديدة": "New unit",
  "الأساسية": "Base unit",
  "المعامل غير محدّد": "Conversion not set",
  "نفس الباركود مكتوب لوحدة أخرى في هذا الصنف": "This barcode is already entered for another unit of this product.",
  "اكتب الباركود": "Enter the barcode",
  "امسح بالكاميرا أو بالماسح أو اكتب": "Scan with a camera or scanner, or type the barcode",
  "تم تسجيل الباركود ": "Barcode entered: ",
  "باركود هذه الوحدة": "Barcode for this unit",
  "مسح الباركود بالكاميرا": "Scan barcode with camera",
  "توليد باركود": "Generate barcode",
  "توليد": "Generate",
  "الوحدة الأساسية": "Base unit",
  "وحدة أكبر": "Larger unit",
  "مثال: حبة": "Example: piece",
  "مثال: كرتونة": "Example: carton",
  "حذف الوحدة": "Remove unit",
  "اسم الوحدة": "Unit name",
  "عدد الوحدات الأساسية داخلها": "Number of base units inside",
  "مثال: 12": "Example: 12",
  "ما بنغيّر عدد الوحدات لوحدة مستخدمة في هالمسوّدة.": "The conversion cannot change for a unit used in this draft.",
  "سعر الشراء لهذه الوحدة": "Purchase price for this unit",
  "سعر البيع الافتراضي": "Default sale price",
  "سعر البيع لهذه الوحدة": "Sale price for this unit",
  "الرمز (SKU)": "SKU",
  "العلامة التجارية": "Brand",
  "حد إعادة الطلب (وحدة أساسية)": "Reorder point (base units)",
  "حالة الصنف": "Product status",
  "اسم الصنف": "Product name",
  "المواصفات والملاحظات (اختياري)": "Specifications and notes (optional)",
  "تفاصيل إضافية للصنف": "Additional product details",
  "لهذه الفاتورة فقط": "For this invoice only",
  "سعر الشراء (لهذه الفاتورة)": "Purchase price (this invoice)",
  "الكمية المشتراة الآن (بالوحدة الأساسية)": "Quantity purchased now (base units)",
  "ما في مكان لوحدة جديدة. الحد الأقصى 12 وحدة، وبتنحسب الوحدات الموقوفة لأنها محفوظة بسجل الفواتير.": "This product has reached the 12-unit limit. Inactive units count because they are kept in invoice history.",
  "إضافة وحدة أكبر": "Add larger unit",
  "ربط مورد": "Link supplier",
  "تغيّر الحساب أو صلاحية إدارة الأصناف. ما حفظنا الصنف.": "The account or product permission changed. The product was not saved.",
  "اكتب اسم الصنف": "Enter the product name.",
  "اختَر حالة بتسمح بالبيع عشان تضيف الصنف للفاتورة.": "Select a status that allows sales to add this product to the invoice.",
  "اختَر حالة بتسمح بالشراء عشان تضيف الصنف للفاتورة.": "Select a status that allows purchases to add this product to the invoice.",
  "اسم الوحدة مطلوب": "Enter a name for each unit.",
  "الوحدة الأكبر يجب أن تساوي أكثر من وحدة أساسية": "A larger unit must contain more than one base unit.",
  "هذه الباركودات مستعملة لأصناف أخرى: ": "These barcodes are already assigned to other products: ",
  "ينحفظ الصنف بدون الرموز المتعارضة، وبتظهر في تعارض الباركودات للمراجعة.": "The product will be saved without the conflicting barcodes. Review them in Barcode conflicts.",
  "تعارض باركود": "Barcode conflict",
  "متابعة الحفظ": "Continue saving",
  "باركود مكرر داخل نفس الصنف": "This product contains a duplicate barcode.",
  "اختر المورد أو أزل السطر": "Select a supplier or remove the row.",
  "مورد مكرر في قائمة الموردين": "This supplier is already linked.",
  "انحفظ الصنف عالجهاز. التأكيد بالخادم من سجلّ المزامنة.": "Product saved on this device. Check the sync log to confirm it reached the server.",
  "حُفظ الصنف": "Product saved.",
  "حُفظ الصنف (يُرسل للخادم الآن أو عند الاتصال)": "Product saved. It will sync now or when you reconnect.",
  "احفظ وأضف للفاتورة": "Save and add to invoice",
  "حفظ الصنف": "Save product",
  "الوحدات الحالية": "Current units",
  "المورد المرتبط بالصنف": "Linked supplier",
  "بيانات الصنف": "Product details",
  "التصنيف والحالة وتفاصيل إضافية": "Category, status and more",
  "الوحدات والباركود": "Units and barcodes",
  "رصيد واحد للصنف. كل وحدة إلها سعرها وباركودها.": "All units share the same stock. Each has its own price and barcode.",
  "الموردون والأسعار الخاصة": "Suppliers and agreed prices",
  "الموردون": "Suppliers",
  "أقسام تعديل الصنف": "Product editor sections",
  "من فاتورة البيع · الكميات والأسعار المدخلة ما بتتغير.": "From the sales invoice. The quantities and prices on the invoice will not change.",
  "كل وحدة مرتبطة بنفس الصنف والرصيد.": "All units belong to this product and share its stock.",
  "يظهر في البيع والشراء وكل القوائم.": "Available for sales and purchases and visible in all lists.",
  "يختفي من الفواتير والبحث مؤقتاً؛ تبقى حركاته وأرصدته.": "Temporarily hidden from invoices and search. Stock and movements are kept.",
  "يمكن شراؤه واستلامه وجرده لكن لا يُباع.": "Can be purchased, received and counted, but not sold.",
  "يمكن بيعه حتى نفاد المخزون لكن لا يُشترى.": "Can be sold until stock runs out, but not purchased.",
  "لا يُباع ولا يُشترى؛ يبقى سجله وحركاته للمراجعة.": "Cannot be sold or purchased. History and movements remain available.",
  "كل التصنيفات": "All categories",
  "صنف جديد": "New product",
  "الصنف": "Product",
  "الوحدات": "Units",
  "الباركود": "Barcode",
  "باركود المصنع/عام": "Manufacturer / standard barcode",
  "باركود مورد": "Supplier barcode",
  "باركود داخلي": "Internal barcode",
  "موقوف مؤقتاً": "Paused",
  "ممنوع البيع": "Not for sale",
  "ممنوع الشراء": "Not for purchase",
  "متوقف نهائياً": "Discontinued",
  "المفتوحة": "Open",
  "الكل": "All",
  "نُقل الباركود إلى الصنف الجديد": "Barcode moved to the new product.",
  "تم الحل": "Conflict resolved.",
  "هذه الشاشة تحتاج اتصالاً بالإنترنت": "Connect to the internet to use this screen.",
  "ملاحظة (اختياري)": "Note (optional)",
  "مفتوح": "Open",
  "أُبقي الحالي": "Kept existing",
  "نُقل": "Moved",
  "تُجوهل": "Dismissed",
  "مسجّل حالياً": "Currently assigned to",
  "محاولة تسجيله لـ": "Attempted assignment",
  "إبقاء الحالي": "Keep existing",
  "تأكيد النقل": "Confirm move",
  "من الصنف الحالي": "From the current product",
  "إلى الصنف الجديد": "To the new product",
  "نقل الباركود": "Move barcode",
  "لا تتغير الفواتير السابقة.": "Past invoices stay unchanged.",
  "المسح القادم لهذا الباركود بيفتح الصنف الجديد.": "Future scans of this barcode will open the new product.",
  "تجاهل": "Dismiss",
  "ملاحظة للحلّ": "Resolution note",
  "لا توجد تعارضات.": "No conflicts.",
  "تعارض الباركودات": "Barcode conflicts",
  "راجع الصنفين قبل ما تختار وين يضل الباركود.": "Review both products before choosing where the barcode should stay.",
  "حلّ التعارض للمالك فقط.": "Only the owner can resolve conflicts.",
  "لا يوجد": "No data.",
  "الرصيد": "Balance",
  "بالوحدات": "By unit",
  "لا رصيد في أي مستودع": "No stock in any warehouse.",
  " (أساسية)": " (base unit)",
  "تعادل": "Equivalent to",
  "سعر البيع": "Sale price",
  "سعر الشراء الافتراضي": "Default purchase price",
  "عادي": "Standard",
  "لا باركودات": "No barcodes.",
  "جارٍ التحميل…": "Loading…",
  "رمز ": "SKU ",
  "الرصيد الكلي": "Total stock",
  "حد إعادة الطلب": "Reorder point",
  "الأرصدة بالمستودعات": "Stock by warehouse",
  "الوحدات والأسعار": "Units and prices",
  "الباركودات": "Barcodes",
  "الموردون وآخر سعر شراء": "Suppliers and last purchase price",
  "آخر الحركات (12 شهراً)": "Recent movements (12 months)",
  "تعديل الصنف": "Edit product",
  "تعديل صنف": "Edit product",
  "تحتاج اتصالاً بالإنترنت": "Internet connection required.",
  "رمز المورد": "Supplier SKU",
  "السعر المتفق": "Agreed price",
  "آخر سعر (للوحدة الأساسية)": "Last price (per base unit)",
  "آخر توريد": "Last delivery",
  "عدد الفواتير": "Invoice count",
  "لا موردين مربوطين": "No linked suppliers.",
  "التاريخ": "Date",
  "الكمية": "Quantity",
  "لا حركات": "No movements.",
  "باركود ": "Barcode ",
  "ملاحظة: ": "Note: ",
  "المستودع": "Warehouse",
  "الوحدة": "Unit",
  "المورد": "Supplier",
  "الصناديق والبنوك": "Cash and bank accounts",
  "الزبائن والموردون": "Customers and suppliers",
  "الجهة الواحدة ممكن تكون زبون ومورد بنفس السجل.": "One account can be both a customer and a supplier.",
  "إدارة الحسابات وظهورها بالدفعات الجديدة.": "Manage which accounts appear in new payments.",
  "الكتالوج": "Catalog",
  "تصنيفات الأصناف": "Product categories",
  "رتّب الأصناف بدون تغيير رصيدها.": "Organize products without changing stock.",
  "المستودعات": "Warehouses",
  "لكل مستودع رمز يميّزه إذا تكرر الاسم.": "A warehouse code distinguishes it from others with the same name.",
  "تصنيفات المصاريف": "Expense categories",
  "حدّد أي مصروف يدخل في تكلفة البضاعة.": "Choose which expenses are part of inventory cost.",
  "الاسم": "Name",
  "النوع": "Type",
  "الهاتف": "Phone",
  "ملاحظات": "Notes",
  "العنوان": "Address",
  "الحالة": "Status",
  "الرمز": "Code",
  "عدد الأصناف": "Product count",
  "تكلفة بضاعة": "Inventory cost",
  "العملة": "Currency",
  "كل الأنواع": "All types",
  "بحث…": "Search…",
  "بحث بالاسم": "Search by name",
  "عرض الموقوف": "Show inactive",
  "إعادة التفعيل": "Reactivate",
  "تفعيل": "Reactivate",
  "إيقاف": "Deactivate",
  "موقوف": "Inactive",
  "فعّال": "Active",
  "تعديل": "Edit",
  "حفظ": "Save",
  "إلغاء": "Cancel",
  "إغلاق": "Close",
  "لا توجد نتائج": "No results.",
  "لا توجد بيانات": "No data.",
  "لا": "No",
  "نعم": "Yes",
  "غير متاح": "Unavailable",
  "حُفظ": "Saved",
  "انحفظ على هالجهاز. راجع المزامنة للتأكيد.": "Saved on this device. Check Device activity for confirmation.",
  "تغيّر الحساب أو الصلاحية. ما حفظنا التعديل.": "The account or access changed. This edit was not saved.",
  "تغيّر الحساب أو الصلاحية.": "The account or access changed.",
  "زبون": "Customer",
  "مورد": "Supplier",
  "زبون ومورد": "Both",
  "الاثنان": "Customer and supplier",
  "كلاهما": "Customer and supplier",
  "نقدي": "Cash",
  "بنك": "Bank",
  "محفظة": "Wallet",
  "أخرى": "Other",
  "جهة جديدة": "Add contact",
  "مورد جديد": "Add supplier",
  "تعديل مورد": "Edit supplier",
  "تعديل جهة": "Edit contact",
  "حساب جديد": "Add account",
  "تعديل حساب": "Edit account",
  "مستودع جديد": "Add warehouse",
  "تعديل مستودع": "Edit warehouse",
  "تصنيف مصروف": "Add expense category",
  "تعديل تصنيف مصروف": "Edit expense category",
  "تصنيف أصناف": "Product category",
  "صندوق/بنك/محفظة": "Add cash, bank or wallet account",
  "مستودع": "Add warehouse",
  "فعّال (يظهر في الفواتير)": "Active (available on invoices)",
  "إيقاف الجهة يخفيها من الفواتير الجديدة دون حذف سجلها أو أرصدتها.": "Deactivation hides the account from new invoices without removing its record or balance.",
  "فعّال (يظهر في الدفعات)": "Active (available for payments)",
  "الإيقاف يخفي الحساب من الاختيار ولا يحذف سجله.": "Deactivation hides this account from selection without removing its record.",
  "يُضاف لتكلفة البضاعة (مثل المواصلات)": "Add to inventory cost (for example, transport)",
  "مش مؤكدة حالياً": "Not verified",
  "ما قدرنا نثبت عملة المنشأة. ما فتحنا حساب جديد.": "Could not verify the business currency. No new account form was opened.",
  "تعديل الاسم أو النوع ما بغيّر عملة الحساب.": "Changing the name or type does not change the currency.",
  "عملة الحساب مختلفة عن عملة المنشأة؛ الدفع بين عملتين مش مثبت. العملة محفوظة بدون تغيير.": "The account currency differs from the business currency. Cross-currency payments are not verified. The account currency is unchanged.",
  "عملة الحساب تبقى كما هي عند تعديل الاسم أو النوع.": "The currency stays the same when you edit the name or type.",
  "الحساب الجديد بعملة المنشأة. الدفع بين عملتين مش متاح من هالنموذج.": "The new account uses the business currency. This form does not support cross-currency payments."
});
function catalogProductError(error, fallback){
  if(currentLanguage()!=='en')return error?.offline?'هذه الشاشة تحتاج اتصالاً بالإنترنت':errText(error);
  if(error?.offline)return 'Connect to the internet and try again.';
  const msg=String(error?.message||'');
  if(/permission|denied/i.test(msg))return 'Your account does not have permission for this action.';
  return fallback;
}
function catalogAdminLocale(copy){
  const tr=label=>Object.hasOwn(CATALOG_ADMIN_EN,label)?CATALOG_ADMIN_EN[label]:label;
  return {N:label=>copy?copy.node(label,tr(label)):label,T:label=>copy?copy.text(label,tr(label)):label,A:(node,key,label)=>copy?copy.attr(node,key,label,tr(label)):(node.setAttribute(key,label),node)};
}
function simpleList(title,rows,cols,addLabel,form,canEdit,idp,copy) {
  const {N,T}=catalogAdminLocale(copy);const list=()=>dataTable(cols.map(([label,...r])=>[T(label),...r]),rows,{empty:T('لا توجد بيانات')});
  const box=h('div',{});copy.bind(()=>box.replaceChildren(list()));
  return h('div',{class:'mk-catalog-admin-list'},canEdit?workActions(h('button',{class:'btn sec',id:idp+'-new',onclick:()=>form()},iconEl('plus'),N(addLabel.replace(/^\+\s*/,'')))):null,box);
}
function entityForm(table,title,fields,base={},after,{existing,scope,detail,localize=false}={}) {
  const copy=localize?workspaceLocale():null,{N,T}=catalogAdminLocale(copy);
  const row = { id: uuid(), ...base };
  const mk = f => { const v = row[f.k] ?? f.def ?? '', id = 'e-' + f.k;
    if (f.type === 'select'||f.type==='bool-choice') return sel(f.options.map(([k,label])=>[k,N(label)]), v, { id });
    if (f.type === 'textarea') {const input=notesField(id,f.placeholder||'');if(copy)input.dir='auto';return input;}
    if (f.type === 'toggle') return toggle(N(f.label), { checked: row[f.k] ?? f.def ?? true, id });
    if(f.type==='readonly')return h('output',{id},f.localizedDefault?N(v):v);
    if (f.type === 'number') return numInput({ kind: 'qty', value: v, attrs: { id } });
    if (f.type === 'tel') return h('input', { id, type: 'tel', inputmode: 'tel', dir: 'ltr', autocomplete: 'off', value: v });
    return h('input', { id, type: 'text', ...(copy?{dir:'auto'}:{}), autocomplete: 'off', value: v });
  };
  const inputs = fields.map(f => [f, mk(f)]);
  for (const [f, i] of inputs) if (f.type === 'textarea') i.value = row[f.k] ?? '';
  const read=(f,i)=>f.type==='toggle'?i.input.checked:f.type==='number'?num(i.value):f.type==='bool-choice'?i.value==='true':(i.value.trim()===''?null:i.value.trim());
  const dup = hint();   // تنبيه تشابه الاسم أثناء الكتابة (لا يمنع الحفظ، فقد تتشابه الأسماء فعلاً)
  const nameIn = inputs.find(([f]) => f.k === 'name')?.[1];
  if (nameIn && existing) nameIn.addEventListener('input', () => { const n = norm(nameIn.value); const hit = n.length >= 2 && existing().find(x => x.id !== row.id && norm(x.name) === n); dup.set(hit?(copy?copy.text('يوجد «'+hit.name+'» بنفس الاسم','A record named '+hit.name+' already exists.'):'يوجد «'+hit.name+'» بنفس الاسم')+(hit.is_active===false?(copy?copy.text(' (موقوف: يمكنك إعادة تفعيله بدل إنشاء جديد)',' It is inactive. You can reactivate it instead of creating another one.'):' (موقوف: يمكنك إعادة تفعيله بدل إنشاء جديد)'):''):'',hit?'warn':''); });
  const fieldNodes=inputs.map(([f,i])=>{
    const tip=f.hint?h('p',{class:'u-hint'},N(f.hint)):null;
    if(f.type==='toggle')return h('div',{class:'mk-admin-span mk-admin-choice'},i,tip);
    const wrap=field(N(f.label),i);wrap.classList.add('mk-admin-field');if(fields.length===2&&fields[1]?.type==='bool-choice'||f.type==='textarea'||f.type==='readonly'||f.type==='bool-choice')wrap.classList.add('mk-admin-span');
    if(f.k==='name')wrap.append(dup);if(tip)wrap.append(tip);return wrap;
  });
  const issues=h('p',{class:'mk-catalog-error',role:'alert'});
  const issue=text=>{issues.textContent=text;toast(text,'error',copy?currentLanguage():null);};
  let m;
  const saveButton=h('button',{class:'btn',id:'entity-save',onclick:async ev=>{
    issues.textContent='';
    if(scope&&!scope.active())return issue(T('تغيّر الحساب أو الصلاحية. ما حفظنا التعديل.'));
    const payload={id:row.id};
    for(const [f,i] of inputs){if(f.type==='readonly')continue;payload[f.k]=read(f,i);if(f.req&&(payload[f.k]===null||payload[f.k]===''))return issue(copy?copy.text(f.label+' مطلوب','Enter '+T(f.label).toLowerCase()+'.'):f.label+' مطلوب');}
    const r={...row,...payload};const save=ev.currentTarget;save.disabled=true;
    try {
    await SY.enqueue('upsert',{table,row:payload},title+' '+(r.name||''));
    if(scope&&!scope.active()){m.close();return;}
    if(table==='product_categories'){const next={...(cat.catById?.[r.id]||{}),...r,business_id:scope?.business||B()};if(scope)await D.putScopedCatalog(table,next,scope.business,scope.actor,scope.active);else await D.put(table,next);await loadCatalog();m.close();toast(T('انحفظ على هالجهاز. راجع المزامنة للتأكيد.'),'info',copy?currentLanguage():null);rerender();SY.flush();return;}
    if (after) { if (table === 'parties') { const full = { ...(cat.parties.find(p => p.id === r.id) || {}), ...r, business_id: B(), is_active: r.is_active !== false }; await D.put('parties', full); await loadCatalog(); } m.close(); toast(T('حُفظ'), 'ok',copy?currentLanguage():null); after(r); SY.flush(); return; }
    m.close();await flushThenRerender();
    }catch(e){issue(copy?.text(errText(e),'Could not confirm the save. Check Device activity before trying again.')||errText(e));}finally{save.disabled=false;}
  }},N('حفظ'));
  const cancel=h('button',{class:'btn sec',onclick:()=>m.close()},N('إلغاء'));
  const body=h('div',{class:'mk-admin-form'},typeof detail==='function'?detail(N):detail,controls(...fieldNodes),issues);
  if(scope){
    const glyph={parties:'users',cash_accounts:'wallet',warehouses:'package',product_categories:'tag',expense_categories:'receipt'}[table]||'package';
    m=workSheet(N(title),N('الكتالوج'),glyph,body,workActions(saveButton,cancel),{locale:copy?currentLanguage():undefined});m.classList.add('mk-admin-sheet');
    if(copy){copy.attr(m.querySelector('.mk-ops-sheet-close'),'aria-label','إغلاق','Close');copy.mount(m);}
    const onLeave=()=>m.close();window.addEventListener('hashchange',onLeave,{once:true});m.addEventListener('close',()=>window.removeEventListener('hashchange',onLeave),{once:true});
    m.querySelector('.mk-ops-sheet-close')?.focus({preventScroll:true});
  }else{const panel=h('div',{},h('h3',{},N(localize&&table==='parties'?(base?.id?'تعديل مورد':'مورد جديد'):title)),body,h('div',{class:'row'},saveButton,cancel));m=modal(panel);copy?.mount(panel);}
}
const PARTY_FORM = types => [{ k: 'name', label: 'الاسم', req: true }, { k: 'party_type', label: 'النوع', type: 'select', options: Object.entries(PARTY_TYPES).filter(([k]) => types.includes(k) || k === 'both'), def: types[0] }, { k: 'phone', label: 'الهاتف', type: 'tel' }, { k: 'address', label: 'العنوان' }, { k: 'notes', label: 'ملاحظات', type: 'textarea' }, { k: 'is_active', label: 'فعّال (يظهر في الفواتير)', type: 'toggle', def: true, hint: 'إيقاف الجهة يخفيها من الفواتير الجديدة دون حذف سجلها أو أرصدتها.' }];
const badge = (t, cls = '') => h('span', { class: 'badge ' + cls }, t);
// قائمة عامة: بحث + فلتر + إظهار الموقوف + أزرار تعديل/إيقاف
function manageList({ idp, rows, cols, searchKeys, filter, canEdit, addLabel, onAdd, onEdit, onToggle, panel, scanned, copy }) {
  const {N,T,A}=catalogAdminLocale(copy);
  const q = A(h('input', { id: idp + '-q', type: 'search', autocomplete: 'off' }),'placeholder','بحث…'); const showOff = toggle(N('عرض الموقوف'), { id: idp + '-off' }); const box = h('div');
  const flt = filter ? sel(filter.options.map(([k,label])=>[k,N(label)]),'',{id:idp+'-flt'}) : null;
  const visible=()=>rows().filter(r=>(showOff.input.checked||r.is_active!==false)&&(!flt||!flt.value||filter.test(r,flt.value)));
  if(scanned){
    q.addEventListener('paste',e=>{if(scanned(e.clipboardData?.getData('text'),visible()))e.preventDefault();});
    q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&scanned(q.value,visible()))e.preventDefault();});
  }
  const draw=()=>{const n=norm(q.value);const list=visible().filter(r=>!n||searchKeys.some(k=>norm(r[k]||'').includes(n)));
    box.replaceChildren(dataTable([...cols.map(([label,...rest])=>[T(label),...rest]), ['', r => canEdit ? h('div', { class: 'row' }, h('button', { class: 'btn sm sec', onclick: () => onEdit(r) }, T('تعديل')), h('button', { class: 'btn sm sec', title: r.is_active === false ? T('إعادة التفعيل') : T('إيقاف'), onclick: () => onToggle(r) }, r.is_active === false ? T('تفعيل') : T('إيقاف'))) : null]], list, { empty: T('لا توجد نتائج'), stack: true })); box.dataset.count = list.length; };
  [q, flt, showOff.input].forEach(x => x && x.addEventListener(x === q ? 'input' : 'change', draw)); if(copy)copy.bind(()=>{if(q.isConnected)draw();});draw();
  const add=canEdit?h('button',{class:'btn',id:idp==='plist'?'new-product':idp+'-new',onclick:onAdd},iconEl('plus'),N(addLabel.replace(/^\+\s*/,''))):null;
  if(panel)return workPanel(N(panel[0]),N(panel[1]),panel[2],h('div',{class:'mk-catalog-admin-list'},controls(field(N('بحث بالاسم'),q),flt?field(N('النوع'),flt):null),h('div',{class:'mk-admin-list-tools'},showOff,add),box));
  return h('div',{},h('div',{class:'row toolbar'},h('div',{},q),flt,showOff,add),box);
}
const setActive = async (table,r,extra={},scope) => {if(scope&&!scope.active())return toast('تغيّر الحساب أو الصلاحية.','error');await SY.enqueue('upsert', { table, row: { id: r.id, is_active: r.is_active === false, ...extra } }, (r.is_active === false ? 'تفعيل ' : 'إيقاف ') + (r.name || '')); await flushThenRerender(); };
function partiesTab(canEdit,scope,copy) {
  const {T}=catalogAdminLocale(copy);
  const all = ['customer', 'supplier', 'both']; const form = r => entityForm('parties', r ? 'تعديل جهة' : 'جهة جديدة', PARTY_FORM(all), r || { party_type: 'customer' }, null, {existing:()=>cat.allParties,scope,localize:true});
  return manageList({ idp: 'party', copy, panel:['الزبائن والموردون','الجهة الواحدة ممكن تكون زبون ومورد بنفس السجل.','users'], rows: () => cat.allParties, searchKeys: ['name', 'phone', 'address', 'notes'], canEdit, addLabel: '+ جهة جديدة', onAdd: () => form(), onEdit: form, onToggle:r=>setActive('parties',r,{},scope),
    filter: { options: [['', 'كل الأنواع'], ...Object.entries(PARTY_TYPES)], test: (r, v) => r.party_type === v },
    cols: [['الاسم', r => r.name], ['النوع', r => T(PARTY_TYPES[r.party_type])], ['الهاتف', r => r.phone ? h('a', { href: 'tel:' + r.phone, class: 'num' }, r.phone) : '', 'num'], ['ملاحظات', r => (r.notes || '').slice(0, 40)], ['الحالة', r => r.is_active === false ? badge(T('موقوف'), 'pending') : badge(T('فعّال'), 'processed')]] });
}
function accountsTab(scope,business,copy) {
  const {T}=catalogAdminLocale(copy);
  const types={cash:'نقدي',bank:'بنك',wallet:'محفظة',other:'أخرى'};
  const baseCurrency=/^[A-Z]{3}$/.test(business?.currency||'')?business.currency:'';
  async function form(r){
    if(!scope.active())return;
    let currency='',unverified=true;
    if(r&&navigator.onLine){
      try{
        const q=new URLSearchParams({select:'id,business_id,currency_code',id:'eq.'+r.id,business_id:'eq.'+scope.business,limit:'2'});
        const rows=await dbSelect('cash_accounts',q.toString(),{signal:AbortSignal.timeout(7000)});
        if(Array.isArray(rows)&&rows.length===1&&rows[0].id===r.id&&rows[0].business_id===scope.business&&/^[A-Z]{3}$/.test(rows[0].currency_code||'')){currency=rows[0].currency_code;unverified=false;}
      }catch{ /* A missing read must never change the account currency. */ }
    }
    if(!scope.active())return;
    if(!r&&!baseCurrency)return toast(T('ما قدرنا نثبت عملة المنشأة. ما فتحنا حساب جديد.'),'error',currentLanguage());
    const currencyField=r?{k:'currency_label',label:'العملة',type:'readonly',localizedDefault:unverified,def:unverified?'مش مؤكدة حالياً':currency}:{k:'currency_code',label:'العملة',type:'select',options:[[baseCurrency,baseCurrency]],def:baseCurrency,req:true};
    const detail=N=>h('p',{class:'u-hint'},N(r?(unverified?'تعديل الاسم أو النوع ما بغيّر عملة الحساب.':currency!==baseCurrency?'عملة الحساب مختلفة عن عملة المنشأة؛ الدفع بين عملتين مش مثبت. العملة محفوظة بدون تغيير.':'عملة الحساب تبقى كما هي عند تعديل الاسم أو النوع.'):'الحساب الجديد بعملة المنشأة. الدفع بين عملتين مش متاح من هالنموذج.'));
    entityForm('cash_accounts',r?'تعديل حساب':'حساب جديد',[{k:'name',label:'الاسم',req:true},{k:'account_type',label:'النوع',type:'select',options:Object.entries(types),def:'cash'},currencyField,{k:'is_active',label:'فعّال (يظهر في الدفعات)',type:'toggle',def:true,hint:'الإيقاف يخفي الحساب من الاختيار ولا يحذف سجله.'}],r||{},null,{scope,detail,existing:()=>cat.allCash,localize:true});
  }
  return manageList({idp:'acct',copy,panel:['الصناديق والبنوك','إدارة الحسابات وظهورها بالدفعات الجديدة.','wallet'],rows:()=>cat.allCash,searchKeys:['name'],canEdit:scope.active(),addLabel:'+ صندوق/بنك/محفظة',onAdd:()=>form(),onEdit:form,onToggle:r=>setActive('cash_accounts',r,{},scope),cols:[['الاسم',r=>r.name],['النوع',r=>T(types[r.account_type])],['الحالة',r=>r.is_active===false?badge(T('موقوف'),'pending'):badge(T('فعّال'),'processed')]]});
}
function moreTab(catalog,finance,copy) {
  const {N,T}=catalogAdminLocale(copy);
  const canEdit=catalog.active(),canFin=finance.active();
  const wf=r=>entityForm('warehouses',r?'تعديل مستودع':'مستودع جديد',[{k:'code',label:'الرمز',req:true},{k:'name',label:'الاسم',req:true}],r||{},undefined,{scope:catalog,existing:()=>cat.warehouses,localize:true});
  const cf=r=>entityForm('expense_categories',r?'تعديل تصنيف مصروف':'تصنيف مصروف',[{k:'name',label:'الاسم',req:true},{k:'is_landed_cost',label:'يُضاف لتكلفة البضاعة (مثل المواصلات)',type:'bool-choice',options:[['false','لا'],['true','نعم']],def:'false'}],r||{},undefined,{scope:finance,existing:()=>cat.expcats,localize:true});
  const pcf=r=>entityForm('product_categories','تصنيف أصناف',[{k:'name',label:'الاسم',req:true}],r||{},undefined,{scope:catalog,existing:()=>cat.categories,localize:true});
  const edit=(allowed,open,r)=>allowed?h('button',{class:'btn sm sec',onclick:()=>open(r)},T('تعديل')):null;
  return h('div',{class:'mk-ops-stack'},
    workPanel(N('تصنيفات الأصناف'),N('رتّب الأصناف بدون تغيير رصيدها.'),'tag',simpleList('',cat.categories,[['الاسم',r=>r.name],['عدد الأصناف',r=>String(cat.allProducts.filter(p=>p.category_id===r.id&&p.business_id===catalog.business).length),'num'],['',r=>edit(canEdit,pcf,r)]],'+ تصنيف أصناف',pcf,canEdit,'pc',copy)),
    workPanel(N('المستودعات'),N('لكل مستودع رمز يميّزه إذا تكرر الاسم.'),'package',simpleList('',cat.warehouses,[['الرمز',r=>r.code],['الاسم',r=>r.name],['',r=>edit(canEdit,wf,r)]],'+ مستودع',wf,canEdit,'wh',copy)),
    workPanel(N('تصنيفات المصاريف'),N('حدّد أي مصروف يدخل في تكلفة البضاعة.'),'receipt',simpleList('',cat.expcats,[['الاسم',r=>r.name],['تكلفة بضاعة',r=>r.is_landed_cost===true?T('نعم'):r.is_landed_cost===false?T('لا'):T('غير متاح')],['',r=>edit(canFin,cf,r)]],'+ تصنيف مصروف',cf,canFin,'ec',copy)));

}

// ---------------- ملف الصنف 360° (قراءة فقط) ----------------
const MV_AR = { opening: 'افتتاحي', purchase_receipt: 'شراء', sale_issue: 'بيع', customer_return: 'مرتجع بيع', purchase_return: 'مرتجع شراء', damage: 'تالف', stock_count_increase: 'جرد (زيادة)', stock_count_decrease: 'جرد (نقص)', transfer_in: 'تحويل وارد', transfer_out: 'تحويل صادر', reversal: 'عكس' };
function product360(pid, { canEdit = false, canCost = false } = {}) {
  const copy=workspaceLocale(),{T}=catalogAdminLocale(copy);
  const p = cat.byId?.[pid] || cat.allProducts.find(x => x.id === pid); if (!p) return;
  const units = cat.units.filter(u => u.product_id === pid && u.is_active !== false).sort((a, b) => a.level_no - b.level_no);
  const base = units.find(u => u.is_base) || units[0]; const tot = cat.warehouses.reduce((a, w) => a + stockOf(pid, w.id), 0);
  const sec = (title, body) => h('div', { class: 'card p360-sec' }, h('h4', {}, title), body);
  const tbl = (cols, rows, empty) => dataTable(cols, rows, { empty: empty || T('لا يوجد'), stack: true });
  const stockBox = tbl([[T('المستودع'), r => r.name], [T('الرصيد'), r => fmt(r.q, 3) + ' ' + (base?.unit_name || ''), 'num'], [T('بالوحدات'), r => unitsText(pid, r.q)]], cat.warehouses.map(w => ({ name: w.name, q: stockOf(pid, w.id) })).filter(r => r.q !== 0 || cat.warehouses.length === 1), T('لا رصيد في أي مستودع'));
  const unitsBox = tbl([[T('الوحدة'), r => r.unit_name + (r.is_base ? T(' (أساسية)') : '')], [T('تعادل'), r => fmt(r.conversion_to_base, 3) + ' ' + (base?.unit_name || ''), 'num'], [T('سعر البيع'), r => r.default_sale_price != null ? money(r.default_sale_price) : '—', 'num'], [T('سعر الشراء الافتراضي'), r => r.default_purchase_price != null ? money(r.default_purchase_price) : '—', 'num']], units);
  const bcs = cat.barcodes.filter(b => units.some(u => u.id === b.product_unit_id) || b.product_id === pid);
  const bcBox = tbl([[T('الباركود'), r => h('span', { dir: 'ltr' }, r.barcode)], [T('النوع'), r => T(KIND_LABEL?.[r.barcode_kind]) || r.barcode_kind || T('عادي')], [T('الوحدة'), r => cat.unitById[r.product_unit_id]?.unit_name || ''], [T('المورد'), r => r.supplier_id ? partyName(r.supplier_id) : '']], bcs, T('لا باركودات'));
  const supBox = h('div', {}, h('p', { class: 'muted' }, T('جارٍ التحميل…'))); const mvBox = h('div', {}, h('p', { class: 'muted' }, T('جارٍ التحميل…')));
  const panel=h('div', { class: 'p360', dataset: { p360: pid } },
    h('h3', {}, p.name, ' ', statusBadge(p,T)), h('div', { class: 'u-hint' }, [p.brand, p.sku && T('رمز ') + p.sku, cat.catById?.[p.category_id]?.name].filter(Boolean).join(' • ')),
    h('div', { class: 'kpis' }, kpi(T('الرصيد الكلي'), fmt(tot, 3) + ' ' + (base?.unit_name || ''), tot <= 0 ? 'warn' : ''), kpi(T('حد إعادة الطلب'), fmt(p.reorder_level_base || 0, 3))),
    h('div', { class: 'u-hint' }, unitsText(pid, tot)),
    sec(T('الأرصدة بالمستودعات'), stockBox), sec(T('الوحدات والأسعار'), unitsBox), sec(T('الباركودات'), bcBox), sec(T('الموردون وآخر سعر شراء'), supBox), sec(T('آخر الحركات (12 شهراً)'), mvBox),
    p.notes ? sec(T('ملاحظات'), h('p', {dir:'auto'}, p.notes)) : null,
    h('div', { class: 'row' }, canEdit ? h('button', { class: 'btn sec', id: 'p360-edit', onclick: () => { m.close(); productForm(p); } }, T('تعديل الصنف')) : null, h('button', { class: 'btn ghost', onclick: () => m.close() }, T('إغلاق'))));
  const m=modal(panel);copy.mount(panel);
  if (!navigator.onLine) { supBox.replaceChildren(h('p', { class: 'muted' }, T('تحتاج اتصالاً بالإنترنت'))); mvBox.replaceChildren(h('p', { class: 'muted' }, T('تحتاج اتصالاً بالإنترنت'))); return m; }
  rpc('product_supplier_summary', { p_business: B(), p_product: pid }).then(rows => supBox.replaceChildren(tbl([[T('المورد'), r => r.supplier + (r.is_default ? ' ★' : '')], [T('رمز المورد'), r => r.supplier_sku || '', 'num'], [T('السعر المتفق'), r => r.contract_price != null ? money(r.contract_price) : '—', 'num'], [T('آخر سعر (للوحدة الأساسية)'), r => r.last_price_per_base != null ? money(r.last_price_per_base) : '—', 'num'], [T('آخر توريد'), r => r.last_supply_date || '—'], [T('عدد الفواتير'), r => String(r.invoice_count || 0), 'num']], rows, T('لا موردين مربوطين')))).catch(e => supBox.replaceChildren(h('p', { class: 'muted' }, catalogProductError(e,'Could not load this section.'))));
  const to = today(); const from = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  rpc('report_item_movement', { p_business: B(), p_product: pid, p_from: from, p_to: to }).then(r => { const rows = (r.rows || []).slice().reverse(); const sum = t => (r.rows || []).filter(x => t.includes(x.type)).reduce((a, x) => a + Math.abs(Number(x.qty)), 0);
    mvBox.replaceChildren(h('div', { class: 'u-hint' }, [['مشترى: ','Purchased: ','purchase_receipt'],['مباع: ','Sold: ','sale_issue'],['مرتجع بيع: ','Sales returns: ','customer_return'],['مرتجع شراء: ','Purchase returns: ','purchase_return']].map(([ar,en,key])=>mkText(ar,en)+fmt(sum([key]),3)).join(' • ')), tbl([[T('التاريخ'), x => x.date], [T('النوع'), x => mkText(MV_AR[x.type]||x.type,CLASSIC_MOVEMENT_TYPES[x.type]?.[1]||x.type)], [T('الكمية'), x => (Number(x.qty) > 0 ? '+' : '') + fmt(x.qty, 3), 'num']], rows.slice(0, 15), T('لا حركات')));
  }).catch(e => mvBox.replaceChildren(h('p', { class: 'muted' }, catalogProductError(e,'Could not load this section.'))));
  return m;
}

// ---------------- المخزون والجرد ----------------
async function inventory(ctx) {
  const canAdj = can(ctx.perms, 'inventory.adjust'); const canCost = can(ctx.perms, 'reports.view_cost');
  const [path,q]=location.hash.split('?'),[, ,mode,pid]=path.split('/');
  if(!mode||mode==='list'||mode==='quick'){
    const biz=B(),actor=getSession()?.user?.id,business=ctx.businesses.find(r=>r.id===biz);
    const active=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&['sales.create','reports.view','reports.view_cost','inventory.adjust'].some(perm=>can(ctx.perms,perm));
    if(!business||!active())return h('div',{},top('المخزون'),h('p',{role:'alert'},'ما عندك صلاحية لقراءة أرصدة المخزون.'),h('a',{href:'#/dashboard'},'رجوع للرئيسية'));
    return mountMikyalStock({ctx,business,active,canCost:()=>active()&&can(ctx.perms,'reports.view_cost'),canAdjust:canAdj,read:rpc,applyTheme:()=>document.getElementById('themebtn')?.click(),product:mode==='quick'?(pid||'invalid'):'',params:new URLSearchParams(q)});
  }
  const modeCount=mode==='count',modeDamage=mode==='damage',copy=workspaceLocale(),{node:N,attr:A}=copy;
  const links=A(h('nav',{class:'mk-ops-switch'},...[['#/inventory','الأرصدة','Balances','package',false],...(canAdj?[['#/inventory/count','الجرد','Stock count','clipboard-list',modeCount],['#/inventory/damage','التالف والفاقد','Damage and loss','triangle-alert',modeDamage]]:[])].map(([href,ar,en,glyph,current])=>h('a',{href,'aria-current':current?'page':null},iconEl(glyph),N(ar,en)))),'aria-label','أقسام المخزون','Inventory sections');
  const body=(!modeCount&&!modeDamage)?stockTab(canCost,can(ctx.perms,'catalog.manage'),copy):!canAdj?workPanel(N('الوصول مقيّد','Access restricted'),null,'lock',h('p',{role:'alert'},N('ليست لديك صلاحية الجرد والتالف','You do not have access to stock counts or damage.'))):modeCount?countTab(can(ctx.perms,'catalog.manage'),ctx,copy):damageTab(copy);
  const root=workspace(N('المخزون','Inventory'),modeCount?N('الجرد','Stock count'):modeDamage?N('التالف والفاقد','Damage and loss'):N('الأرصدة','Balances'),modeCount?N('عدّ البضاعة، واحفظ المسودة قبل الاعتماد.','Count your stock and save a draft before approving it.'):modeDamage?N('سجّل الصنف والكمية وسبب التالف أو الفاقد.','Enter the product, quantity and reason for damage or loss.'):N('راجع الأرصدة حسب المستودع.','Review balances by warehouse.'),'package',links,body);
  root.classList.add('mk-classic-inventory');copy.mount(root);return root;
}
function stockTab(canCost,canCat,copy) {
  const {node:N,text:T,bind}=copy,wh=sel([['',N('كل المستودعات','All warehouses')],...whOpts()],'',{id:'stock-wh'}),box=h('div');
  let ready=null,seq=0;
  const paint=()=>{if(!ready)return;const {rows,costs}=ready;box.replaceChildren(dataTable([[T('الصنف','Product'),r=>h('a',{href:'#',class:'p360-link',onclick:e=>{e.preventDefault();product360(r.p.id,{canEdit:canCat});}},r.p.name)],[T('الرصيد (وحدة أساسية)','Balance (base units)'),r=>fmt(r.qty,3),'num'],[T('بالوحدات','By unit'),r=>unitsText(r.p.id,r.qty)],...(canCost?[[T('القيمة','Value'),r=>costs[r.p.id]?money(costs[r.p.id].value):T('غير متاح','Unavailable'),'num']]:[])],rows,{empty:T('لا توجد بيانات','No data.'),stack:true}));};
  const draw=async()=>{
    const job=++seq,biz=B(),id=wh.value;const costs={};if(canCost&&navigator.onLine){try{(await rpc('report_stock',{p_business:biz,p_warehouse:id||null})).forEach(r=>costs[r.product_id]=r);}catch{}}
    if(seq!==job||biz!==B()||wh.value!==id)return;
    ready={costs,rows:cat.products.map(p=>({p,qty:cat.warehouses.filter(w=>!id||w.id===id).reduce((a,w)=>a+stockOf(p.id,w.id),0)}))};paint();
  };
  wh.addEventListener('change',draw);bind(paint);void draw();return h('div',{},field(N('المستودع','Warehouse'),wh),box);
}
function unitsText(pid, q) { let left = q; const us = [...(cat.unitsOf[pid] || [])].sort((a, b) => b.conversion_to_base - a.conversion_to_base); const out = []; for (const u of us) { const n = Math.floor(left / u.conversion_to_base + 1e-9); if (n > 0 && u.conversion_to_base > 1) { out.push(`${n} ${u.unit_name}`); left -= n * u.conversion_to_base; } } if (left > 1e-9 || !out.length) out.push(`${fmt(left, 3)} ${baseUnit(pid)?.unit_name || ''}`); return out.join(' + '); }
const diffText = (l, sys) => { if (l.qty === '' || l.qty == null) return ''; const d = num(l.qty) * (cat.unitById[l.unit_id]?.conversion_to_base || 1) - sys; return Math.abs(d) < 1e-9 ? 'مطابق' : (d > 0 ? '+' : '') + fmt(d, 3); };
// ===== الجرد: مسودات + نطاق (كل/تصنيف/مورد/يدوي) + إدخال بعدة وحدات في سطر واحد =====
const CNT_STALE_DAYS = 7;
function countStorage(business, actor) {
  const key=business&&actor ? 'cnt-local:v2:'+encodeURIComponent(business)+':'+encodeURIComponent(actor) : '';
  const all=()=>{try{return key?JSON.parse(localStorage.getItem(key)||'{}'):{};}catch{return {};}};
  const write=items=>{try{if(key)localStorage.setItem(key,JSON.stringify(items));}catch{ /* local storage unavailable */ }};
  return {all,put(id,st){const entries=all();entries[id]={...st,_savedAt:Date.now()};write(entries);},del(id){const entries=all();delete entries[id];write(entries);}};
}
function inventoryError(e, fallback='Could not confirm this action. Check Device activity before trying again.'){
  if(currentLanguage()!=='en')return errText(e);
  const code=(e?.message||'').split(/[:\s]/)[0];
  const known={DRAFT_NOT_EDITABLE:'This draft is no longer editable (approved or discarded).',DRAFT_NOT_FOUND:'The stock count draft was not found.',MOVED_AFTER_COUNT:'Stock moved after the count date. Review and confirm, or count again.',INVALID_QTY:'The quantity is invalid.',INVALID_UNIT:'This unit does not belong to the product.',OPENING_NOT_ALLOWED:'Opening count is not allowed because this product already has stock movements.',COST_REQUIRED:'Enter the base unit cost.',REASON_REQUIRED:'Enter a reason.',FRACTION_NOT_ALLOWED:'This product does not allow fractional quantities.',INSUFFICIENT_STOCK:'There is not enough stock for this product.'};
  return Object.hasOwn(known,code)?known[code]:e?.offline?'Connect to the internet to finish this action.':fallback;
}
async function cntSubmit(type,payload,label,okMsg,copy){
  const T=copy.text,Q=(text,kind)=>toast(text,kind,currentLanguage());
  try{const op=await SY.submit(type,payload,label);
    if(op.status==='processed')Q(T(...okMsg),'ok');
    else if(op.status==='conflict'||op.status==='rejected')Q(T('رُفضت العملية: '+errText({message:op.error||''}),'Transaction not recorded. '+inventoryError({message:op.error},'Check Device activity for the reason.')),'error');
    else Q(T('حُفظت محلياً وستُرسل عند عودة الاتصال','Saved on this device and waiting to sync.'),'info');
    _cash=null;return op;
  }catch(e){Q(inventoryError(e),'error');return {status:'rejected'};}
}
const scopeProducts = st => { const all = cat.products.filter(p => (cat.unitsOf[p.id] || []).length);
  if (st.scope_type === 'category') return all.filter(p => p.category_id === st.scope_ref);
  if (st.scope_type === 'supplier') return all.filter(p => (cat.psOf[p.id] || []).some(x => x.supplier_id === st.scope_ref));
  if (st.scope_type === 'all') return all; return []; };
function countTab(canCat,ctx,copy) {
  const {node:N,text:T,attr:A,bind}=copy,Q=(message,kind)=>toast(message,kind,currentLanguage());
  let localeEditor=null;bind(()=>localeEditor?.());
  const scopeDisplay=r=>{
    const text=r.scope_label;
    if(r.scope_type==='all'&&text==='كل الأصناف')return N('كل الأصناف','All products');
    if(r.scope_type==='manual'&&text==='اختيار يدوي')return N('اختيار يدوي','Pick products manually');
    const catScope=r.scope_type==='category',supScope=r.scope_type==='supplier';
    const ref=r.scope_ref&&(catScope?cat.categories:supScope?cat.parties:[]).find(x=>x.id===r.scope_ref);
    if(ref&&text===(catScope?'تصنيف: ':'مورد: ')+ref.name)return h('span',{},catScope?N('تصنيف: ','Category: '):N('مورد: ','Supplier: '),h('bdi',{},ref.name));
    return text?h('bdi',{},text):N('نطاق الجرد','Count scope');
  };
  const root = h('div',{class:'mk-ops-stack'}); const biz=B(),actor=getSession()?.user?.id,route=location.hash;
  const validScope=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&route===location.hash;
  const active=()=>validScope()&&root.isConnected&&can(permsNow(),'inventory.adjust');
  const cntLocal=countStorage(biz,actor); let listRequest=0, openRequest=0;
  const currency=ctx.businesses.find(x=>x.id===biz)?.currency;
  const currencyOk=typeof currency==='string'&&/^[A-Z]{3}$/.test(currency);
  const permsNow=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:[];
  const canSeeCost=()=>can(permsNow(),'reports.view_cost');
  const fresh = () => ({ id: uuid(), type: 'periodic', wh: defaultWh(), date: today(), scope_type: 'all', scope_ref: null, scope_label: 'كل الأصناف', notes: '', order: [], rows: {} });
  const unitsOrdered = pid => [...(cat.unitsOf[pid] || [])].sort((a, b) => b.conversion_to_base - a.conversion_to_base);
  const rowBase = (st, pid) => { const r = st.rows[pid]; if (!r) return null; let any = false, t = 0; for (const u of unitsOrdered(pid)) { const v = r.parts[u.id]; if (v !== undefined && v !== '') { any = true; t += num(v) * Number(u.conversion_to_base); } } return any ? Math.round(t * 1e6) / 1e6 : null; };
  const ensureRow = (st, p, pinned) => { if (!st.rows[p.id]) st.rows[p.id] = { parts: {}, disp: 'adjust_stock', cost: '', bc: {} }; const r = st.rows[p.id]; if (pinned) r.pinned = true; if (!st.order.includes(p.id)) { if (pinned) st.order.unshift(p.id); else st.order.push(p.id); } else if (pinned) { st.order = [p.id, ...st.order.filter(x => x !== p.id)]; } return r; };
  const home = async () => {
    localeEditor=null;const listId=++listRequest; ++openRequest;
    const scope = sel([['all',N('كل الأصناف','All products')], ['category', N("حسب التصنيف","By category")], ['supplier', N("حسب المورد","By supplier")], ['manual',N('اختيار يدوي','Pick products manually')]], 'all', { id: 'cnt-scope' }); const ref = h('select', { id: 'cnt-ref', hidden: true });
    const type = sel([['periodic', N("جرد دوري","Periodic count")], ['opening', N("جرد افتتاحي","Opening count")]], 'periodic', { id: 'count-type' }); const wh = sel(whOpts(),defaultWh(),{id:'wh'}); const date = financeDate(copy);
    const fillRef = () => { const k = scope.value; ref.hidden = !(k === 'category' || k === 'supplier'); ref.replaceChildren(...(k === 'category' ? cat.categories.map(c => [c.id, c.name]) : k === 'supplier' ? cat.parties.filter(x => x.party_type !== 'customer').map(x => [x.id, x.name]) : []).map(([v, t]) => h('option', { value: v }, t))); };
    scope.addEventListener('change', fillRef); fillRef();
    const start = h('button', { class: 'btn', id: 'cnt-start', onclick: () => { if(!active()||!wh.value||!date.value)return Q(T("اختَر المستودع والتاريخ أولاً.","Choose a warehouse and date first."),'error'); const st = fresh(); st.type = type.value; st.wh = wh.value; st.date = date.value; st.scope_type = scope.value;
      if (scope.value === 'category' || scope.value === 'supplier') { if (!ref.value) return Q(scope.value==='category'?T('اختر التصنيف','Choose a category.'):T('اختر المورد','Choose a supplier.'),'error'); st.scope_ref = ref.value; st.scope_label = (scope.value === 'category' ? 'تصنيف: ' : 'مورد: ') + ref.selectedOptions[0].textContent; } else st.scope_label = scope.value === 'all' ? 'كل الأصناف' : 'اختيار يدوي';
      for (const p of scopeProducts(st)) ensureRow(st, p); if (scope.value !== 'manual' && !st.order.length) return Q(T("لا توجد أصناف في هذا النطاق","There are no products in this scope."), 'error'); cntLocal.put(st.id, st); edit(st); } }, N("ابدأ الجرد","Start count"));
    const draftsBox = h('div', { id: 'cnt-drafts' }, h('p', { class: 'mk-wireframe-status',role:'status' }, N("جارٍ تحميل المسودات…","Loading drafts…")),loadingSkeleton('list'));
    const localBox=h('div',{id:'cnt-local-drafts'});
    const refWrap=field(N("التصنيف أو المورد","Category or supplier"),ref);const toggleRef=()=>{refWrap.hidden=ref.hidden;};scope.addEventListener('change',toggleRef);toggleRef();
    root.replaceChildren(workPanel(N("جرد جديد","New count"),N("حدّد نوع الجرد والمستودع والأصناف.","Choose a count type, warehouse and products."),'clipboard-list',controls(field(N("النوع","Type"),type),field(N("المستودع","Warehouse"),wh),field(N("التاريخ","Date"),date),field(N("النطاق","Scope"),scope),refWrap),workActions(start)),
      h('div',{class:'mk-ops-drafts'},workPanel(N("على هذا الجهاز","On this device"),N("مسودات محفوظة محلياً.","Drafts saved on this device."),'save',localBox),workPanel(N("على الخادم","On the server"),N("مسودات غير مكتملة للمنشأة.","Unfinished drafts for this business."),'refresh-cw',draftsBox)));
    const renderList=(box,list,local)=>box.replaceChildren(list.length?h('ul',{class:'mk-ops-list'},list.map(r=>h('li',{},h('div',{},h('strong',{},scopeDisplay(r),r.snapshot?N(' · نسخة من آخر حفظ على الخادم',' · Copy of the last server save'):null),h('small',{},[whName(r.warehouse_id),r.date].filter(Boolean).join(' · ')),h('small',{},r.items==null?N('العدد غير متاح','Count unavailable'):N(`${r.items} أصناف معدودة`,`${r.items} products counted`),N(' · آخر حفظ: ',' · Last saved: '),String(r.updated_at||'').slice(0,10)||N('غير متاح','Unavailable'))),((Date.now()-new Date(r.updated_at||Date.now()))/864e5>CNT_STALE_DAYS)?badge(N('قديمة','Older draft'),'pending'):null,h('button',{class:'btn sec',dataset:{draft:r.id},onclick:()=>open(r.id,local)},N("متابعة","Continue"))))):h('p',{class:'muted'},N("لا توجد مسودات","No drafts.")));
    const local=Object.values(cntLocal.all()).map(x=>({id:x.id,date:x.date,warehouse_id:x.wh,scope_label:x.scope_label,scope_type:x.scope_type,scope_ref:x.scope_ref,snapshot:x._source==='server-snapshot',items:x.order.filter(pid=>rowBase(x,pid)!==null).length,updated_at:new Date(x._savedAt).toISOString()})).sort((x,y)=>y.updated_at.localeCompare(x.updated_at));
    renderList(localBox,local,true);
    try{
      const rows=await rpc('list_stock_count_drafts',{p_business:biz,p_status:'draft'});
      if(listId!==listRequest||!validScope()||!draftsBox.isConnected)return;
      if(!Array.isArray(rows)||rows.some(r=>!validPartyAccountId(r.id)||r.status!=='draft'))throw Error('UNVERIFIED_DRAFTS');
      renderList(draftsBox,rows,false);
    }catch(e){if(listId===listRequest&&validScope())draftsBox.replaceChildren(h('p',{role:'status',class:'muted'},e.offline?N("لا اتصال بالخادم. المسودات المحلية ظاهرة بشكل منفصل.","The server is offline. Device drafts are listed separately."):N("ما قدرنا نتحقق من مسودات الخادم. المسودات المحلية ظاهرة بشكل منفصل.","Could not verify server drafts. Device drafts are listed separately.")));}
  };
  const open = async (id, local) => {
    if(!active())return;
    const job=++openRequest;let st=local?cntLocal.all()[id]:null;
    if(!st){
      try{
        const d=await rpc('get_stock_count_draft',{p_business:biz,p_id:id});
        if(job!==openRequest||!active())return;
        if(d.id!==id||d.status!=='draft'||!Array.isArray(d.items)||!cat.warehouses.some(w=>w.id===d.warehouse_id))throw Error('DRAFT_NOT_EDITABLE');
        st={id:d.id,type:d.type,wh:d.warehouse_id,date:d.date,scope_type:d.scope_type,scope_ref:d.scope_ref,scope_label:d.scope_label,notes:d.notes||'',order:[],rows:{},_source:'server-snapshot',_onServer:true};
        for(const p of scopeProducts(st))ensureRow(st,p);
        for(const it of d.items){const p=cat.byId[it.product_id];if(!p||!Array.isArray(it.parts)||it.parts.some(pt=>!unitsOrdered(p.id).some(u=>u.id===pt.unit_id)))throw Error('UNVERIFIED_DRAFT_ITEMS');ensureRow(st,p);const r=st.rows[p.id];r.disp=it.disposition;r.cost=it.unit_cost_base??'';for(const pt of it.parts)r.parts[pt.unit_id]=String(pt.qty);}
      }catch(e){if(active())Q(inventoryError(e),'error');return;}
    }
    if(!active()||!st||job!==openRequest)return;
    ++listRequest;
    if(st.order.some(pid=>!cat.byId[pid]))return Q(T("ما قدرنا نطابق كل أصناف المسودة مع الكتالوج الحالي.","Could not match every draft product to the current catalog."),'error');
    edit(st);
  };
  const edit = st => {
    let running=false;const rowLocales=new Map();
    const tbody = h('div',{class:'mk-count-lines'}); const prog = h('b', { id: 'cnt-prog' }); const onlyLeft = h('input', { type: 'checkbox', id: 'cnt-left' }); const q = A(h('input', { id: 'cnt-q', type: 'search' }),'placeholder','بحث في الأصناف','Search products');
    const counted = () => st.order.filter(pid => rowBase(st, pid) !== null).length;
    const estimates=h('p',{class:'mk-count-estimate-note',role:'status'});
    const approvalNote=h('p',{class:'mk-count-estimate-note',role:'status',hidden:true});
    const hasMark=()=>st.order.some(pid=>st.rows[pid]?.out);
    const figures=h('div',{class:'mk-count-value-figures'});
    const totalsPanel=workPanel(N("قيمة البضاعة المعدودة","Value of counted stock"),N("تقدير للمسودة، مش قيمة المخزون المؤكدة.","Draft estimate, not the verified value of inventory."),'wallet',figures,estimates);
    const refreshPrice=h('button',{type:'button',class:'btn sec',id:'cnt-value-refresh',onclick:()=>loadEstimate(true)},N("تحديث الأسعار والرصيد","Refresh prices and balances"));
    totalsPanel.append(workActions(refreshPrice));
    const sumText=n=>n===null||!currencyOk?T("غير متاح","Unavailable"):`${fmt(n,2)} ${currency}`;
    const includeBuy=()=>canSeeCost()&&view.buyOK===true;
    const includeCost=()=>canSeeCost()&&view.costOK===true;
    let view={state:'idle',items:new Map(),costs:new Map()},loading=null,priceSheet=null,detailPaint=null,expires,scanPaint=null;
    let lastScan=null;
    const resume=()=>{if(openEditor()){paintTotals();scanPaint?.();detailPaint?.();}};
    const disposePreview=()=>{window.removeEventListener('offline',resume);window.removeEventListener('hashchange',disposePreview);clearTimeout(expires);};
    window.addEventListener('offline',resume);window.addEventListener('hashchange',disposePreview,{once:true});
    const openEditor=()=>active()&&totalsPanel.isConnected&&can(permsNow(),'inventory.adjust');
    const usable=()=>openEditor()&&navigator.onLine&&st.date===today()&&currencyOk&&view.state==='ready'&&performance.now()-view.at<120000;
    const currentRow=pid=>{const x=usable()?view.items.get(pid):null;return x&&sameUnits(x.units,unitsOrdered(pid))?x:null;};
    const average=pid=>includeCost()&&currentRow(pid)?view.costs.get(pid)?.avg:null;
    function paintTotals(){
      if(!totalsPanel.isConnected)return;
      const prices=usable();
      const rows=st.order.map(pid=>{const u=currentRow(pid);return u?countValueLine(u.units,st.rows[pid].parts,average(pid)):null;});
      const t=countValueTotals(rows);
      const summary=(key,heading,sub,show)=>h('div',{class:'mk-count-value-card',dataset:{value:key}},h('span',{},heading),h('strong',{},show?sumText(t[key].amount):T("غير متاح","Unavailable")),h('small',{},show&&t[key].missing?T(`مجموع جزئي · ${t[key].missing} من الأصناف بدون سعر مؤكد`,`Partial total · ${t[key].missing} products without a verified price`):sub));
      figures.replaceChildren(summary('cost',T("بسعر تكلفة الشراء","At purchase cost"),T("متوسط التكلفة من رصيد هذا المستودع","Average cost for this warehouse"),prices&&includeCost()),summary('retail',T("بسعر البيع","At sale price"),T("أسعار البيع الافتراضية للوحدات المعدودة","Default sale prices for the counted units"),prices));
      const pending=counted()-t.count;
      estimates.textContent=st.type!=='periodic'?T("تقدير القيمة هون للجرد الدوري فقط.","This value estimate is only for periodic counts."):st.date!==today()?T("ما منستخدم سعر اليوم لتقدير جرد بتاريخ ثاني.","Today's prices are not used to estimate a count from another date."):!currencyOk?T("عملة المنشأة غير مؤكدة.","Could not verify the business currency."):view.state==='loading'?T("جارٍ التحقق من رصيد المستودع والأسعار…","Checking warehouse balances and prices…"):!navigator.onLine?T("اتصل بالإنترنت لعرض قيم مؤكدة المصدر.","Connect to the internet to verify these values."):!prices?T("حدّث الرصيد والأسعار عشان يظهر التقدير.","Refresh balances and prices to see an estimate."):!counted()?T("عدّ الأصناف أولاً.","Count products first."):T(`${counted()} من ${st.order.length} معدود`,`${counted()} of ${st.order.length} counted`)+(pending?T(` · ${pending} تعذّر مطابقتها`,` · ${pending} could not be matched`):'')+(!includeCost()?T(' · تكلفة الشراء غير متاحة',' · Purchase cost unavailable'):'');
      refreshPrice.disabled=!!loading||st.type!=='periodic'||st.date!==today();
    }
    function loadEstimate(force=false){
      if(!openEditor()||st.type!=='periodic'||st.date!==today()||!navigator.onLine||!currencyOk)return Promise.resolve();
      if(loading)return loading;
      if(usable()&&!force)return Promise.resolve();
      view={state:'loading',items:new Map(),costs:new Map()};resume();
      loading=(async()=>{
        const signal=AbortSignal.timeout(12000), args={p_business:biz};
        try{
          const raw=await rpc('sync_pull',args,{signal});
          if(!openEditor()||!raw?.permissions?.includes('inventory.adjust'))throw Error('COUNT_SCOPE');
          const catalog=verifiedStockCatalog(raw,biz);
          if(!catalog.warehouses.some(w=>w.id===st.wh))throw Error('COUNT_WAREHOUSE');
          const list=stockItems(catalog,st.wh);let costs=new Map(),costOK=false;
          const buyOK=canSeeCost()&&raw.permissions.includes('reports.view_cost');
          if(buyOK){
            try{const rawCosts=await rpc('report_stock',{...args,p_warehouse:st.wh},{signal});costs=verifiedStockCosts(rawCosts,list);costOK=canSeeCost();}catch{ /* No matching cost is safer than a guessed one. */ }
          }
          if(openEditor()&&navigator.onLine){view={state:'ready',items:new Map(list.map(x=>[x.id,x])),costs,buyOK,costOK,at:performance.now()};clearTimeout(expires);expires=setTimeout(resume,120100);}
        }catch{view={state:'error',items:new Map(),costs:new Map()};}
      })().finally(()=>{loading=null;resume();});
      refreshPrice.disabled=true;
      return loading;
    }
    function showCountItem(pid,unitId=null){
      if(!openEditor()||priceSheet)return;
      const r=st.rows[pid],p=cat.byId[pid];if(!r||!p)return;
      const stats=h('div',{class:'mk-count-price-body'});
      const close=h('button',{type:'button',class:'btn',id:'cnt-value-close',onclick:()=>priceSheet.close()},N("رجوع للجرد","Back to count"));
      priceSheet=workSheet(p.name,r.out?T('إحصائيات النفاد · تقدير','Stockout estimate'):T('أسعار الصنف أثناء الجرد','Product prices during count'),'package',stats,workActions(close),{locale:currentLanguage()});
      priceSheet.classList.add('mk-count-price-sheet');priceSheet.dataset.out=String(!!r.out);
      root.querySelector(`[data-pid="${CSS.escape(pid)}"]`)?.scrollIntoView({block:'start'});
      const chosen=unitId||r.scanUnit||baseUnit(pid)?.id;
      const override=numInput({kind:'money',value:r.estimatePrice??'',attrs:{id:'cnt-sold-price',placeholder:T('من سعر البيع المسجّل','From recorded sale price'),autocomplete:'off'},onValue:(_,i)=>{r.estimatePrice=i.value;refresh(true);paintStats();}});
      const priceForm=field(N("سعر البيع للتقدير","Sale price for estimate"),override);priceForm.className='mk-count-price-override';priceForm.hidden=true;
      const lines=h('div',{class:'mk-count-estimate-lines'});
      const recorded=()=>canSeeCost()?h('a',{class:'btn sec mk-count-realized-link',href:'#/items/file/'+encodeURIComponent(pid)+'/overview'},T("الربح المسجّل في ملف الصنف","Recorded profit in the product profile")):null;
      function paintStats(){
        const x=currentRow(pid),base=x?.base,unit=x?.units.find(u=>u.id===chosen)||base;
        if(!unit){priceForm.hidden=true;lines.replaceChildren(h('p',{class:'mk-count-estimate-note'},view.state==='loading'?T("جارٍ التحقق من أسعار الصنف…","Checking product prices…"):T("الأسعار والرصيد المؤكد مش متاحين حالياً.","Could not verify current prices and stock.")));return;}
        const buy=includeBuy()?previewNumber(unit.default_purchase_price):null;
        const sale=previewNumber(unit.default_sale_price),avg=previewNumber(average(pid));
        const cap=avg===null?null:avg*Number(unit.conversion_to_base);
        const priceRows=metricRows([[T("الوحدة حسب الباركود","Unit for the barcode"),unit.unit_name],[T("شراء افتراضي","Default purchase price"),sumText(buy)],[T("بيع افتراضي","Default sale price"),sumText(sale)],[T("متوسط التكلفة","Average cost"),sumText(cap)]]);
        if(!r.out){priceForm.hidden=true;lines.replaceChildren(priceRows,h('p',{class:'mk-count-estimate-note'},T("سعر الشراء الافتراضي غير متوسط تكلفة المخزون. لا تغيّر الأسعار من الجرد.","The default purchase price differs from the average inventory cost. Counting does not change prices.")),...[recorded()].filter(Boolean));return;}
        priceForm.hidden=false;priceForm.querySelector('label').textContent=T('سعر البيع للتقدير','Sale price for estimate')+' ('+(base?.unit_name||T('وحدة الأساس','base unit'))+')';
        const saleBase=previewNumber(base?.default_sale_price);const typed=String(r.estimatePrice??'').trim();
        if(!typed&&document.activeElement!==override)override.value=saleBase===null?'':String(saleBase);
        override.placeholder=saleBase===null?T("اكتب سعر التقدير","Enter an estimate price"):String(saleBase);
        const priceTip=typed?T("سعر عدّلته لهالتقدير بس. ما بغيّر الكتالوج.","This change is for the estimate only. It does not change the catalog."):saleBase===null?T("سعر البيع مش مسجّل. ممكن تكتب سعر للتقدير فقط.","No sale price is recorded. Enter a price for the estimate only."):T("من سعر البيع الافتراضي؛ التعديل هون ما بغيّر الكتالوج.","Uses the default sale price. Editing it here does not change the catalog.");
        const est=stockoutEstimate({marked:r.out,counted:rowBase(st,pid),confirmed:x.qty,price:typed?previewNumber(typed):saleBase,averageCost:avg});
        const profit=est&&est.profit!==null?sumText(est.profit):T("غير متاح","Unavailable"),loss=est&&est.loss!==null?sumText(est.loss):T("غير متاح","Unavailable");
        lines.replaceChildren(h('details',{class:'mk-ops-info mk-count-price-reference'},h('summary',{},T("الأسعار المسجّلة للوحدة","Recorded prices for this unit"),iconEl('chevron-down')),priceRows),h('p',{class:'mk-count-estimate-note'},priceTip),metricRows([[T("مبيع تقديري (وحدة أساس)","Estimated sales (base units)"),est?fmt(est.quantity,3):T("غير متاح","Unavailable")],[T("قيمة البيع التقديرية","Estimated sale value"),sumText(est?.revenue??null)],[T("رأس المال (تكلفة الكمية)","Capital (cost of the quantity)"),sumText(est?.capital??null)],[T("الربح التقديري","Estimated profit"),profit],[T("الخسارة التقديرية","Estimated loss"),loss],[T("نسبة الربح من البيع","Profit margin"),est?.margin==null?T("غير متاح","Unavailable"):`${fmt(est.margin,2)}%`]]),warning(T("من الرصيد المتبقي بالنظام بعد المبيعات المسجّلة. ما بنسجّل بيع جديد ولا قبض من هون.","Based on remaining stock after recorded sales. This estimate does not record a sale or a receipt.")),...[recorded()].filter(Boolean));
        if(typed&&previewNumber(typed)===null)override.setAttribute('aria-invalid','true');else override.removeAttribute('aria-invalid');
      }
      detailPaint=paintStats;
      stats.append(priceForm,lines);
      const hide=()=>priceSheet?.close();window.addEventListener('hashchange',hide,{once:true});
      priceSheet.addEventListener('close',()=>{window.removeEventListener('hashchange',hide);priceSheet=null;detailPaint=null;},{once:true});
      detailPaint();loadEstimate();close.focus();
    }
    function markOut(pid){
      if(!openEditor())return;
      const r=st.rows[pid],base=baseUnit(pid);if(!base)return;
      if(r.out){r.out=false;draw();refresh(true);return;}
      if(Object.values(r.parts).some(v=>String(v).trim()&&previewNumber(v)!==0))return Q(T("في كمية معدودة لهالصنف. عدّل الكميات قبل ما تعلّمه نافد.","This product already has a counted quantity. Edit it before marking it out of stock."),'error');
      r.parts={[base.id]:'0'};r.out=true;draw();refresh(true);showCountItem(pid);
    }
    const refresh = (edited=false) => { prog.textContent = T(`عُدّ ${counted()} من ${st.order.length}`,`Counted ${counted()} of ${st.order.length}`); if(edited&&active()){st._source='device-draft';cntLocal.put(st.id,st);}
      const local=hasMark();approvalNote.hidden=!local;approvalNote.textContent=local?T("مسودة النفاد والتقدير بتنحفظ على هالجهاز فقط. الاعتماد لهالسطور بانتظار تثبيت طريقة التسجيل.","The stockout estimate stays on this device. These lines cannot be approved yet."):'';
      saveBtn.textContent=local?T("حفظ على الجهاز","Save on this device"):T("حفظ كمسودة","Save draft");paintTotals(); };
    const drawRow = pid => { const p=cat.byId[pid],sys=stockOf(pid,st.wh),r=st.rows[pid];const tot=h('bdi',{class:'c-tot'}),diff=h('bdi',{class:'c-diff'});
      const upd = (edited=false) => { const t = rowBase(st, pid); tot.textContent = t === null ? '' : fmt(t, 3); diff.textContent = t === null ? '' : (Math.abs(t - sys) < 1e-9 ? T("مطابق","Matches") : (t - sys > 0 ? '+' : '') + fmt(t - sys, 3)); if(edited)refresh(true); };
      const outFlag=h('span',{class:'mk-count-out-flag',hidden:!r.out},T("نافد","Out of stock"));
      const mark=h('button',{type:'button',class:'btn sec cnt-out','aria-pressed':!!r.out,onclick:()=>markOut(pid)},r.out?T("شيل علامة النفاد","Unmark stockout"):T("نفد","Out of stock"));
      const detail=h('button',{type:'button',class:'btn sec cnt-item-prices',onclick:()=>showCountItem(pid)},r.out?T("إحصائيات الصنف","Product estimates"):T("الأسعار","Prices"));
      const scanInfo=lastScan?.pid===pid?h('div',{class:'mk-count-scan-prices'}):null;
      if(scanInfo){scanPaint=()=>{const x=currentRow(pid),u=x?.units.find(v=>v.id===lastScan?.uid),local=unitsOrdered(pid).find(v=>v.id===lastScan?.uid);scanInfo.replaceChildren(h('strong',{},T("الوحدة من الباركود: ","Unit from barcode: ")+(u?.unit_name||local?.unit_name||T("غير متاحة","Unavailable"))),u?metricRows([[T("شراء افتراضي","Default purchase price"),sumText(includeBuy()?previewNumber(u.default_purchase_price):null)],[T("بيع افتراضي","Default sale price"),sumText(previewNumber(u.default_sale_price))]]):h('small',{},view.state==='loading'?T("جارٍ التحقق من السعر…","Checking the price…"):T("السعر غير مؤكد حالياً","Price not verified")));};scanPaint();}
      const inputs = h('div', { class: 'cnt-parts' }, unitsOrdered(pid).map(u => h('label', { class: 'cnt-part' }, h('span', {}, u.unit_name), r.pinned && !barcodesOfUnit(u.id).length ? A(A(h('input',{class:'c-bc num',value:(r.bc||{})[u.id]||'',oninput:e=>{(r.bc||={})[u.id]=e.target.value;refresh(true);}}),'placeholder','باركود '+u.unit_name,'Barcode for '+u.unit_name),'aria-label','باركود الوحدة','Unit barcode') : null, r.pinned && barcodesOfUnit(u.id).length ? h('span', { class: 'num u-hint' }, barcodesOfUnit(u.id).join('، ')) : null, numInput({ kind: 'qty', value: r.parts[u.id] ?? '', attrs: { class: 'c-qty', 'aria-label': `${p.name} — ${u.unit_name}`, dataset: { unit: u.id } }, onValue: (_, i) => { r.parts[u.id] = i.value;if(r.out&&(rowBase(st,pid)!==0||Object.values(r.parts).some(v=>v!==''&&previewNumber(v)!==0))){r.out=false;outFlag.hidden=true;mark.textContent=T("نفد","Out of stock");mark.setAttribute('aria-pressed','false');detail.textContent=T("الأسعار","Prices");}upd(true); } }))));
      const last=st.type==='opening'?field(N("تكلفة الوحدة الأساسية","Base unit cost"),h('input',{class:'c-cost num',type:'number',min:'0',step:'any',value:r.cost,placeholder:T('التكلفة','Cost'),oninput:e=>{r.cost=e.target.value;refresh(true);}})):
        field(N("تصنيف الفرق","Classify the difference"),sel([['adjust_stock',N("نقص حقيقي (خسارة)","Stock loss")],['unitemized_sales',N("مبيعات غير مفصلة","Unitemized sales")],['informational',N("للعلم فقط","Informational only")]],r.disp,{class:'c-disp',onchange:e=>{r.disp=e.target.value;refresh(true);}}));
      const remove=st.scope_type==='manual'?h('button',{type:'button',class:'btn bad','aria-label':T('حذف','Remove product'),onclick:()=>{st.order=st.order.filter(x=>x!==pid);delete st.rows[pid];draw();refresh(true);}},iconEl('x')):null;
      const row=h('article',{class:'mk-count-line',dataset:{pid,line:String(st.order.indexOf(pid))}},h('header',{},h('strong',{},p.name),outFlag,remove),scanInfo,inputs,
        h('dl',{class:'mk-work-metrics'},...[[N("رصيد النظام","Recorded stock"),fmt(sys,3)],[N("المجموع (أساسي)","Counted total (base)"),tot],[N("الفرق (أساسي)","Difference (base)"),diff]].map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},value)))),st.type==='periodic'?workActions(detail,mark):null,last);rowLocales.set(pid,()=>{upd();outFlag.textContent=T('نافد','Out of stock');mark.textContent=r.out?T('شيل علامة النفاد','Unmark stockout'):T('نفد','Out of stock');detail.textContent=r.out?T('إحصائيات الصنف','Product estimates'):T('الأسعار','Prices');remove?.setAttribute('aria-label',T('حذف','Remove product'));last.querySelector('.c-cost')?.setAttribute('placeholder',T('التكلفة','Cost'));});upd();return row;};
    const draw = () => { const nq = norm(q.value || ''); rowLocales.clear();scanPaint=null;tbody.replaceChildren(...st.order.filter(pid => (!onlyLeft.checked || rowBase(st, pid) === null) && (!nq || norm(cat.byId[pid]?.name || '').includes(nq))).map(drawRow)); refresh(); };
    onlyLeft.addEventListener('change', draw); q.addEventListener('input', draw);
    const buildDoc = () => ({ id: st.id, date: st.date, warehouse_id: st.wh, type: st.type, scope_type: st.scope_type, scope_ref: st.scope_ref, scope_label: st.scope_label, notes: st.notes,
      items: st.order.filter(pid => rowBase(st, pid) !== null).map(pid => { const r = st.rows[pid]; return { product_id: pid, parts: unitsOrdered(pid).filter(u => r.parts[u.id] !== undefined && r.parts[u.id] !== '').map(u => ({ unit_id: u.id, qty: num(r.parts[u.id]) })), disposition: r.disp, ...(st.type === 'opening' && r.cost !== '' ? { unit_cost_base: num(r.cost) } : {}) }; }) });
    const persistBcs = async () => { for (const pid of st.order) { const r = st.rows[pid]; for (const [uid_, v] of Object.entries(r?.bc || {})) { const u = cat.unitById[uid_]; if (v && v.trim() && u) { const err = await persistBarcode(u, v); if (err) { Q(currentLanguage()==='en'?'Could not save the barcode. Check its status in the catalog.':err,'error'); return false; } r.bc[uid_] = ''; } } } return true; };
    const use=async fn=>{
      if(running||!active())return;
      running=true;root.inert=true;
      try{await fn();}catch(e){if(active())Q(inventoryError(e),'error');}finally{running=false;root.inert=false;}
    };
    const saveBtn=h('button',{type:'button',class:'btn sec',id:'cnt-save-draft',onclick:()=>use(async()=>{
      if(hasMark()){st._source='device-draft';cntLocal.put(st.id,st);Q(T("انحفظت المسودة على هالجهاز.","Draft saved on this device."),'info');return;}
      if(!(await persistBcs())||!active())return;
      const op=await cntSubmit('stock_count_save',buildDoc(),'مسودة جرد',['حُفظت المسودة','Draft saved.'],copy);
      if(active()){if(op.status==='processed'){st._source='server-snapshot';st._onServer=true;st._queuedSave=false;}else if(['pending','queued','sending'].includes(op.status))st._queuedSave=true;cntLocal.put(st.id,st);}
    })},N("حفظ كمسودة","Save draft"));
    const approve=h('button',{type:'button',class:'btn',id:'save-count',onclick:()=>use(async()=>{
      if(!counted())return Q(T("اكتب الكمية المعدودة لصنف واحد على الأقل","Enter a counted quantity for at least one product."),'error');
      if(hasMark())return Q(T("علامة النفاد والتقدير في هالمعاينة محليين. احفظ المسودة؛ الاعتماد لهالسطور بانتظار تثبيت طريقة التسجيل.","This stockout and estimate are local to the device. Save the draft; these lines cannot be approved yet."),'error');
      if(st.type==='opening'&&st.order.some(pid=>rowBase(st,pid)>0&&(String(st.rows[pid].cost).trim()===''||!Number.isFinite(Number(st.rows[pid].cost))||Number(st.rows[pid].cost)<0)))return Q(T("الجرد الافتتاحي يحتاج تكلفة الوحدة الأساسية لكل صنف كميته أكبر من صفر","For an opening count, enter a base unit cost for every product with a quantity above zero."),'error');
      if(!navigator.onLine)return Q(T("الاعتماد يحتاج اتصالاً للتحقق من تحركات المخزون. يمكنك حفظ المسودة.","Approval needs an internet connection to check stock movements. You can still save a draft."),'error');
      if(!(await persistBcs())||!active())return;
      const snapshot=buildDoc();
      const sv=await cntSubmit('stock_count_save',snapshot,'مسودة جرد',['حُفظت المسودة','Draft saved.'],copy);
      if(!active())return;
      if(sv.status!=='processed'){if(['pending','queued','sending'].includes(sv.status)){st._queuedSave=true;cntLocal.put(st.id,st);}return;}
      st._source='server-snapshot';st._onServer=true;st._queuedSave=false;cntLocal.put(st.id,st);
      let ck;
      try{ck=await rpc('stock_count_draft_check',{p_business:biz,p_id:st.id});}catch{if(active())Q(T("المسودة محفوظة، لكن تعذّر فحص التحركات. أعد التحقق قبل الاعتماد.","The draft was saved, but stock movements could not be verified. Check again before approving."),'error');return;}
      if(!active())return;
      const expected=new Map(snapshot.items.map(i=>[i.product_id,rowBase(st,i.product_id)]));
      const checked=new Set(Array.isArray(ck?.items)?ck.items.map(i=>i.product_id):[]);
      if(ck?.id!==st.id||ck.status!=='draft'||!Array.isArray(ck.items)||ck.items.length!==expected.size||checked.size!==expected.size||ck.items.some(i=>!expected.has(i.product_id)||!Number.isFinite(Number(i.counted_base))||i.counted_base==null||Math.abs(Number(i.counted_base)-expected.get(i.product_id))>0.000001||typeof i.moved_after!=='boolean'||typeof i.name!=='string'))return Q(T("لم نتأكد من كل الأصناف في المسودة. لم يُعتمد الجرد.","Could not verify all products in the draft. The count was not approved."),'error');
      const moved=ck.items.filter(i=>i.moved_after).map(i=>i.name);
      const notice=moved.length?warning(h('span',{},T('أصناف تحركت بعد تاريخ الجرد: ','Products with movements after the count date: '),moved.map((name,i)=>h('span',{},i?T('، ',', '):null,h('bdi',{},name))),T('. الفرق يُحسب من رصيد النظام بتاريخ الجرد.','. Differences use the recorded balance as of the count date.'))):null;
      if(!(await workConfirm(T("مراجعة اعتماد الجرد","Review count approval"),T("الاعتماد يسجّل الفروق في المخزون والحسابات ولا يمكن حذفه.","Approval records differences in inventory and the ledger. The approved count cannot be deleted."),notice,T('اعتماد الجرد','Approve count'),'triangle-alert',{locale:currentLanguage()}))||!active())return;
      if(!navigator.onLine)return Q(T("انقطع الاتصال قبل الاعتماد. المسودة محفوظة. أعد الفحص بعد عودة الاتصال.","The connection dropped before approval. The draft is saved. Check again when online."),'error');
      const op=await cntSubmit('stock_count_approve',{id:st.id,confirm_moved:moved.length>0},'اعتماد جرد',['تم اعتماد الجرد','Count approved.'],copy);
      if(active()&&op.status==='processed'){disposePreview();cntLocal.del(st.id);home();}
    })},N("اعتماد الجرد","Approve count"));
    const discard=h('button',{type:'button',class:'btn bad sm',id:'cnt-discard',onclick:()=>use(async()=>{
      if(!(await workConfirm(T('إلغاء المسودة','Discard draft'),T("إلغاء المسودة لا يغيّر أرصدة المخزون.","Discarding this draft does not change inventory balances."),null,T('إلغاء المسودة','Discard draft'),'triangle-alert',{locale:currentLanguage()}))||!active())return;
      if(!st._onServer&&!st._queuedSave){disposePreview();cntLocal.del(st.id);home();return;}
      const op=await cntSubmit('stock_count_discard',{id:st.id},'إلغاء مسودة جرد',['أُلغيت المسودة','Draft discarded.'],copy);
      if(active()&&op.status==='processed'){disposePreview();cntLocal.del(st.id);home();}
    })},N("إلغاء المسودة","Discard draft"));
    const back=h('button',{type:'button',class:'btn sec sm',id:'cnt-back',onclick:()=>{disposePreview();home();}},iconEl('left'),N("رجوع","Back"));
    const addP = (p, u) => { if (!(cat.unitsOf[p.id] || []).length) return Q(T("الصنف بلا وحدات","This product has no units."), 'error'); onlyLeft.checked = false; q.value = ''; const row=ensureRow(st,p,true);const un=u||baseUnit(p.id);row.scanUnit=un?.id;if(u&&st.type==='periodic')lastScan={pid:p.id,uid:u.id};draw();refresh(true);if(u&&st.type==='periodic')loadEstimate(); setTimeout(() => root.querySelector(`[data-pid="${p.id}"] input[data-unit="${un?.id}"]`)?.focus(), 0); };
    const picker = h('div', { style: 'margin:10px 0' }, productPicker(addP, { compact:true,restyled:true,locale:currentLanguage,placeholder:'أضف صنفاً بالاسم أو الباركود',onNew: canCat ? n => productForm(null, np => addP(np), n) : null, onLink: canCat ? n => linkBarcodeModal(n, p => addP(p)) : null }));
    const valueJump=h('button',{type:'button',class:'btn sec',id:'cnt-value-jump',onclick:()=>{totalsPanel.scrollIntoView({block:'start'});loadEstimate();}},N("قيمة المعدود","Counted value"));
    const notes=A(h('input',{id:'cnt-notes',dir:'auto',value:st.notes,oninput:e=>{st.notes=e.target.value;refresh(true);}}),'placeholder','ملاحظات (اختياري)','Notes (optional)');
    const old = st.date < today() ? h('p', { class: 'u-hint', id: 'cnt-asof' }, N("تاريخ الجرد سابق لليوم: الفرق المعروض تقريبي؛ يُحسب عند الاعتماد من رصيد النظام بتاريخ الجرد.","This count is dated in the past. The difference shown is an estimate; approval uses the recorded balance as of the count date.")) : null;
    root.replaceChildren(workPanel(st.type==='opening'?N("الجرد الافتتاحي","Opening stock count"):N("عدّ البضاعة","Count stock"),h('span',{},h('bdi',{},whName(st.wh)),` · ${st.date} · `,scopeDisplay(st)),'clipboard-list',
      h('div',{class:'mk-count-status'},prog,st.type==='periodic'?valueJump:null,back),old,h('div',{class:'mk-count-controls'},q,h('label',{},onlyLeft,N(" غير المعدود فقط"," Uncounted only"))),picker,tbody,
      field(N("ملاحظات","Notes"),notes),approvalNote,workActions(approve,saveBtn,discard)),st.type==='periodic'?totalsPanel:null);
    localeEditor=()=>{picker.firstElementChild?.refreshLocale?.();refresh();for(const apply of rowLocales.values())apply();scanPaint?.();if(priceSheet){const close=priceSheet.querySelector('.mk-ops-sheet-close');priceSheet.lang=currentLanguage();priceSheet.dir=priceSheet.lang==='en'?'ltr':'rtl';close.setAttribute('aria-label',T('إغلاق','Close'));priceSheet.querySelector('.mk-work-section-head p').textContent=priceSheet.dataset.out==='true'?T('إحصائيات النفاد · تقدير','Stockout estimate'):T('أسعار الصنف أثناء الجرد','Product prices during count');priceSheet.querySelector('#cnt-value-close').textContent=T('رجوع للجرد','Back to count');priceSheet.querySelector('label[for=cnt-sold-price]').textContent=T('سعر البيع للتقدير','Sale price for estimate');detailPaint?.();}};
    draw();
  };
  home(); return root;
}
function damageTab(copy) {
  const {node:N,text:T,attr:A,bind}=copy,Q=(message,kind)=>toast(message,kind,currentLanguage());
  const route=location.hash,biz=B(),actor=getSession()?.user?.id;
  const wh = sel(whOpts(),defaultWh(),{id:'wh'}); let prod = null; const info = h('p', { id: 'dmg-prod', class: 'muted', dir:'auto' }, N('اختر الصنف','Choose a product')); const unit = h('select', { id: 'dmg-unit' });
  const qty = numInput({ kind: 'qty', value: '', attrs: { id: 'dmg-qty' } }), reason = A(h('input',{id:'dmg-reason',dir:'auto'}),'placeholder','السبب (مطلوب)','Reason (required)'), type = sel([['damage', N('تالف','Damage')], ['expiry', N("منتهي الصلاحية","Expired")], ['breakage', N("كسر","Breakage")], ['theft', N("سرقة","Theft")], ['loss', N("فقد","Loss")], ['other', N("أخرى","Other")]], 'damage', { id: 'dmg-type' }), date = financeDate(copy);
  const pick = (p, u) => { prod = p; info.textContent = p.name; unit.replaceChildren(...(cat.unitsOf[p.id] || []).map(x => h('option', { value: x.id, selected: u ? x.id === u.id : x.is_base }, x.unit_name))); };
  const save = h('button', { class: 'btn', id: 'save-damage', onclick: async () => {
    if(SY.state.pullAccess?.business!==biz||!['inventory.adjust','sync.use'].every(p=>can(SY.state.pullAccess.permissions,p)))return Q(T('ليست لديك صلاحية الجرد والتالف','You do not have access to record damage or loss.'),'error');
    if (!prod || !(num(qty.value) > 0)) return Q(T("اختر الصنف والكمية","Choose a product and enter a quantity."), 'error'); if (reason.value.trim().length < 3) return Q(T("اكتب السبب","Enter a reason."), 'error');
    const op = await submitDoc('damage', { date: date.value, warehouse_id: wh.value, product_id: prod.id, unit_id: unit.value, qty: num(qty.value), event_type: type.value, reason: reason.value.trim() }, 'تالف', ['تم تسجيل التالف','Damage or loss recorded.'], save, {ok:()=>location.hash===route&&B()===biz&&getSession()?.user?.id===actor}); if (op.status === 'processed') { qty.value = ''; reason.value = ''; }
  } }, N("تسجيل","Record"));
  const picker=productPicker(pick,{compact:true,restyled:true,locale:currentLanguage,placeholder:'ابحث عن صنف أو باركود'});bind(()=>picker.refreshLocale());
  return workPanel(N('تسجيل تالف أو فاقد','Record damage or loss'),null,'triangle-alert',picker,info,controls(field(N("المستودع","Warehouse"),wh),field(N("الوحدة","Unit"),unit),field(N("الكمية","Quantity"),qty),field(N("النوع","Type"),type)),field(N("التاريخ","Date"),date),field(N("السبب","Reason"),reason),workActions(save));
}

// ---------------- المال ----------------
async function finance(ctx) {
  const [, ,financeView,financeParty,financeOrigin,financeFrom,financeTo]=location.hash.split('/');
  const en=currentLanguage()==='en',T=(ar,eng)=>en?eng:ar;
  const paymentBlocked=(title,message,back,backLabel)=>h('div',{lang:en?'en':'ar',dir:en?'ltr':'rtl'},top(title),h('p',{role:'alert'},message),h('a',{href:back},backLabel));
  if(financeView==='supplier-pay'){
    const biz=B(),actor=getSession()?.user?.id,business=ctx.businesses.find(b=>b.id===biz),parts=location.hash.split('/');
    const canUse=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&can(ctx.perms,'finance.manage')&&can(ctx.perms,'purchases.create');
    if(!business||!canUse())return paymentBlocked(T('دفعة لمورد','Supplier payment'),T('دفعة المورّد تحتاج صلاحية المشتريات والحسابات.','Supplier payments require purchases and finance access.'),'#/dashboard',T('ارجع للرئيسية','Back to Home'));
    const valid=id=>/^[A-Za-z0-9-]{1,64}$/.test(id||'')?id:'';
    const start={party:valid(parts[3]),invoice:valid(parts[4])};
    const fromStatement=parts[5]==='statement'&&validPartyAccountId(start.party)?statementPath(start.party,true,statementRange(parts[6],parts[7])):null;
    return mountSupplierPayment({ctx,business,active:canUse,canPost:()=>canUse()&&can(ctx.perms,'sync.use'),parties:cat.parties.filter(p=>['supplier','both'].includes(p.party_type)),cashAccounts:cat.cash,read:rpc,submit:SY.submit,readOp:id=>D.get('outbox',id),start,backHref:fromStatement||(start.invoice?'#/purchases/list':'#/finance/pay'),backLabel:fromStatement?['كشف الحساب','Account statement']:start.invoice?['سجل المشتريات','Purchase invoices']:['الحسابات','Accounts'],applyTheme:()=>document.getElementById('themebtn')?.click()});
  }
  if(financeView==='customer-receipt'||(financeView==='receive'&&financeOrigin==='statement')){
    const biz=B(),actor=getSession()?.user?.id,business=ctx.businesses.find(b=>b.id===biz),parties=cat.parties.filter(row=>['customer','both'].includes(row.party_type));
    const cashier=(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms).includes('cashier.workspace');
    if(cashier){
      const route=location.hash,back='#/dashboard',allowed=()=>{
        const p=SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:[];
        return !!actor&&getSession()?.user?.id===actor&&B()===biz&&location.hash===route&&!!SY.state.device&&!SY.state.deviceBlocked&&['sales.create','sync.use','cashier.sales_actions'].every(k=>can(p,k));
      };
      const blocked=()=>paymentBlocked(T('قبض من عميل','Customer receipt'),T('ما قدرنا نتحقق من العملاء أو الصناديق المسموحة.','Could not verify your available customers or cash accounts.'),back,T('رجوع للرئيسية','Back to Home'));
      if(!business||!allowed()||!navigator.onLine||financeOrigin&&financeOrigin!=='sale')return blocked();
      try{
        const o={signal:AbortSignal.timeout(12000)};
        const [people,accounts]=await Promise.all([rpc('list_cashier_receipt_customers_v1',{p_business:biz},o),rpc('list_cashier_receipt_cash_accounts_v1',{p_business:biz},o)]);
        const valid=x=>saleId(x?.id)&&x.business_id===biz&&typeof x.name==='string'&&!!x.name.trim();
        if(!allowed()||!Array.isArray(people)||!Array.isArray(accounts)||!people.every(x=>valid(x)&&['customer','both'].includes(x.party_type))||!accounts.every(x=>valid(x)&&x.is_active===true))return blocked();
        const start={party:saleId(financeParty)?financeParty:'',invoice:financeOrigin==='sale'&&saleId(financeFrom)?financeFrom:''};
        return mountSupplierPayment({ledger:'customer',ctx,business,active:allowed,canPost:allowed,parties:people,cashAccounts:accounts,read:rpc,submit:SY.submit,readOp:id=>D.get('outbox',id),start,backHref:back,backLabel:['الرئيسية','Home'],applyTheme:()=>document.getElementById('themebtn')?.click()});
      }catch{return blocked();}
    }
    if(financeOrigin==='sale'){
      const id=financeFrom,party=financeParty,route=location.hash,back=saleId(id)?'#/sales/detail/'+id:'#/sales/list';
      const denied=(ar,eng)=>paymentBlocked(T('قبض لهذه الفاتورة','Receipt for this invoice'),T(ar,eng),back,T('رجوع للفاتورة','Back to invoice'));
      const active=()=>{const perms=SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:[];return !!actor&&getSession()?.user?.id===actor&&B()===biz&&location.hash===route&&SY.state.business===biz&&!!SY.state.device&&['sales.create','finance.manage','sync.use'].every(p=>can(perms,p));};
      if(!business||!active()||!saleId(party)||!saleId(id)||financeTo||!parties.some(row=>row.id===party&&row.business_id===biz&&row.is_active!==false))return denied('ما قدرنا نثبت الفاتورة والعميل وصلاحية القبض.',"Couldn't verify the invoice, customer or permission to record a receipt.");
      const verifyExact=async (owner,options)=>{
        if(!active()||owner!==party||!navigator.onLine)throw Error('SALE_RECEIPT_SCOPE');
        const inv=saleDetail(await rpc('get_invoice',{p_business:biz,p_kind:'sale',p_id:id},options),id);
        const meta=(await saleMetadata(dbSelect,biz,[inv],options)).get(id);
        const exact=verifiedSaleReceipt(inv,meta,party,business.currency);
        if(!exact||!active())throw Error('SALE_RECEIPT_SCOPE');
        const available=await rpc('open_invoices',{p_business:biz,p_party:party,p_ledger:'customer'},options);
        const selected=saleReceiptOpen(available,exact);
        if(!selected||!active())throw Error('SALE_RECEIPT_SCOPE');
        return [selected];
      };
      try{
        const options={signal:AbortSignal.timeout(12000)};
        const [,boxes]=await Promise.all([verifyExact(party,options),dbSelect('cash_accounts',new URLSearchParams({select:'id,business_id,is_active,currency_code',business_id:`eq.${biz}`,is_active:'eq.true',currency_code:`eq.${business.currency}`}).toString(),options)]);
        if(!Array.isArray(boxes)||!active())return denied('ما قدرنا نثبت الصناديق بنفس عملة الفاتورة.',"Couldn't verify cash accounts in the invoice currency.");
        const verifiedBoxIds=new Set(boxes.filter(x=>saleId(x?.id)&&x.business_id===biz&&x.is_active===true&&x.currency_code===business.currency).map(x=>x.id));
        return mountSupplierPayment({ledger:'customer',ctx,business,active,canPost:active,parties:parties.filter(row=>row.id===party),cashAccounts:cat.cash.filter(box=>box.business_id===biz&&verifiedBoxIds.has(box.id)&&box.is_active!==false),read:rpc,readOp:()=>null,start:{party,invoice:id,previewOnly:true,verifyExact},backHref:back,backLabel:['فاتورة البيع','Sales invoice'],applyTheme:()=>document.getElementById('themebtn')?.click()});
      }catch{return denied('ما قدرنا نثبت إن الفاتورة الحالية مفتوحة لهالعميل وبنفس عملة القبض. ما تسجّل شي.',"Couldn't verify that this invoice is open for this customer in the receipt currency. Nothing was recorded.");}
    }
    const exact=financeOrigin==='statement'&&validPartyAccountId(financeParty),back=exact?statementPath(financeParty,false,statementRange(financeFrom,financeTo)):'#/finance';
    const canUse=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&can(ctx.perms,'finance.manage')&&can(ctx.perms,'sales.create');
    if(!business||!canUse()||(financeOrigin==='statement'&&(!exact||!parties.some(row=>row.id===financeParty))))return paymentBlocked(T('قبض من عميل','Customer receipt'),T('ما قدرنا نثبت صلاحية القبض لهالعميل.','Could not verify permission to record a receipt for this customer.'),back,exact?T('رجوع لكشف الحساب','Back to account statement'):T('رجوع للحسابات','Back to accounts'));
    return mountSupplierPayment({ledger:'customer',ctx,business,active:canUse,canPost:()=>canUse()&&can(ctx.perms,'sync.use'),parties,cashAccounts:cat.cash,read:rpc,submit:SY.submit,readOp:id=>D.get('outbox',id),start:{party:exact?financeParty:''},backHref:back,backLabel:exact?['كشف الحساب','Account statement']:['الحسابات','Accounts'],classicHref:'#/finance',applyTheme:()=>document.getElementById('themebtn')?.click()});
  }
  const actor=getSession()?.user?.id, biz=B(), route=location.hash;
  const copy=workspaceLocale(),{node:N,text:live}=copy;
  const financePage=(...body)=>{const root=workspace(N('مساحة العمل','Workspace'),N('المال والحسابات','Money and accounts'),N('اختَر الحركة اللي بدك تسجّلها أو تراجعها.','Choose a transaction to record or review.'),'wallet',...body);root.classList.add('mk-classic-finance');copy.mount(root);return root;};
  const scoped=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&location.hash===route;
  const allowed=permission=>scoped()&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms,permission);
  const formScope=(same,required='finance.manage')=>{
    const canRead=permission=>same()&&allowed(required)&&(!permission||allowed(permission));
    const access=permission=>canRead(permission)&&allowed('sync.use');
    const save=(type,payload,label,success,btn,permission)=>{
      if(access(permission))return submitDoc(type,payload,label,success,btn,{ok:()=>access(permission)});
      if(same())actionIssue(btn,copy.text('ما قدرنا نثبت صلاحية تسجيل الحركة.','Could not verify permission to record this transaction.'),copy.text('تأكّد من المنشأة والصلاحية قبل إعادة المحاولة.','Check the active business and your access before trying again.'));
      return Promise.resolve({status:'blocked'});
    };
    return {copy,biz,same,save,access,canRead};
  };
  if(!actor||!biz||!ctx.businesses.some(x=>x.id===biz))return financePage(h('p',{role:'alert'},N('ما قدرنا نتحقق من الحساب والمنشأة.','Could not verify the account and business.')));
  if(!allowed('finance.manage')){
    if(allowed('documents.reverse'))return financePage(workPanel(N('عكس مستند','Reverse a document'),null,'undo-2',financeDocumentList(formScope(scoped,'documents.reverse'),true)));
    return financePage(workPanel(N('الوصول مقيّد','Access restricted'),null,'lock',h('p',{role:'alert'},N('ما عندك صلاحية لعرض عمليات الحسابات.','You do not have access to finance transactions.')),h('a',{class:'btn sec',href:'#/dashboard'},N('رجوع للرئيسية','Back to Home'))));
  }
  const sections=[['receive','قبض من زبون','Customer receipt','arrow-down-left'],['pay','دفع لمورد','Supplier payment','arrow-up-right'],['expense','تسجيل مصروف','Record an expense','receipt'],['transfer','تحويل بين حسابين','Transfer between accounts','refresh-cw'],['unitemized','مبيعات غير مفصّلة','Unitemized sales','shopping-cart'],['settle','تسوية غير المفصّلة','Settle unitemized sales','circle-check'],['workers','العمال','Employees','users'],['owners','الملاك','Owners','users'],['discount','خصم مورد','Supplier discount','tag'],['opening','رصيد افتتاحي','Opening balance','wallet'],...(allowed('documents.reverse')?[['reverse','عكس مستند','Reverse a document','undo-2']]:[])];
  const manualLink=(sales)=>allowed(sales?'sales.create':'purchases.create')?h('a',{class:'btn sec mk-finance-manual',href:sales?'#/finance/customer-receipt':'#/finance/supplier-pay'},iconEl('wallet'),sales?N('قبض من عميل للتوزيع اليدوي','Customer receipt with manual allocation'):N('دفعة بتوزيع يدوي','Supplier payment with manual allocation')):null;
  const content=h('div',{class:'mk-ops-stack'});let current=location.hash==='#/finance/pay'?'pay':'receive',serial=0;
  const open=h('button',{type:'button',class:'btn sec mk-ops-choose',id:'fin-choose',onclick:()=>{
    const menu=h('div',{class:'mk-ops-menu'},...sections.map(([key,ar,eng,glyph])=>h('button',{type:'button',class:'btn sec','aria-pressed':current===key,dataset:{tab:key},onclick:()=>{sheet.close();return show(key);}},iconEl(glyph),live(ar,eng))));
    const sheet=workSheet(live('اختَر الحركة','Choose a transaction'),null,'layout-grid',menu,null,{locale:currentLanguage()});
  }},iconEl('layout-grid'),N('تغيير الحركة','Change transaction'),iconEl('chevron-down'));
  const show=async key=>{
    const job=++serial;current=key;const [,ar,eng,glyph]=sections.find(x=>x[0]===key);
    const inner=h('div',{class:'mk-ops-form-content','aria-busy':'true'},h('p',{role:'status',class:'mk-wireframe-status'},N('جارٍ التحميل…','Loading…')),loadingSkeleton('form'));
    content.replaceChildren(workPanel(N(ar,eng),null,glyph,inner));
    const same=()=>job===serial&&inner.isConnected&&scoped();
    const form=formScope(same);
    const render={receive:()=>h('div',{},manualLink(true),paymentForm('customer',form)),pay:()=>h('div',{},manualLink(false),paymentForm('supplier',form)),expense:()=>expenseForm(form),transfer:()=>transferForm(form),unitemized:()=>unitemizedForm(form),discount:()=>discountForm(form),workers:()=>financePeople(false,form),owners:()=>financePeople(true,form),opening:()=>openingForm(form),reverse:()=>financeDocumentList(form,true),settle:()=>financeDocumentList(form,false)};
    try{const result=await render[key]();if(job===serial)inner.replaceChildren(result);}
    catch{if(job===serial)inner.replaceChildren(h('p',{role:'alert'},N('ما قدرنا نعرض الحركة. اخترها من جديد للمحاولة.','Could not show this transaction. Choose it again to retry.')));}
    finally{inner.removeAttribute('aria-busy');}
  };
  const root=financePage(open,content);show(current);return root;
}

function financeToast(copy,ar,en,type='error'){toast(copy.text(ar,en),type,currentLanguage());}
function financeDate({node:N}){return dateField(today(),'doc-date',{todayLabel:N('اليوم','Today'),yesterdayLabel:N('أمس','Yesterday')});}
function paymentForm(ledger,{copy,biz,same,save:submit,access}) {
  const {node:N,text:T}=copy,permission=ledger==='customer'?'sales.create':'purchases.create';
  const parties=partyOpts(ledger==='customer'?['customer','both']:['supplier','both']);
  const party=sel([['',N('اختر…','Choose…')],...parties],'',{id:'pay-party'}),cash=sel(cat.cash.map(c=>[c.id,c.name]),'',{id:'pay-cash'}),amt=numInput({kind:'money',value:'',attrs:{id:'pay-amount'}}),date=financeDate(copy),box=h('div',{id:'mk-classic-open-invoices'});
  const auto=h('input',{type:'checkbox',id:'pay-auto',checked:true}),prev=hint(),cg=cashGuard(cash,amt,()=>ledger==='supplier',{copy});
  let open=[],version=0,verifiedParty='',phase='idle';
  const calc=()=>{let left=num(amt.value),parts=[];if(auto.checked&&phase==='ready'&&verifiedParty===party.value)for(const inv of open){if(left<=0)break;const amount=Math.min(left,Number(inv.outstanding));if(amount<=0)continue;parts.push({inv,amount:Number(amount.toFixed(6))});left-=amount;}return {left,parts};};
  const showPrev=()=>{if(!(num(amt.value)>0))return prev.set('');if(!auto.checked)return prev.set(T('بلا توزيع تلقائي: يُسجَّل المبلغ رصيداً غير موزع','Automatic allocation is off. The full amount stays unallocated.'));
    if(phase!=='ready'||verifiedParty!==party.value)return prev.set(T('التوزيع غير مؤكد. اختَر الطرف وتحقّق من الفواتير أو أوقف التوزيع.','Allocation is not verified. Choose an account and verify its invoices, or turn off automatic allocation.'));
    const {left,parts}=calc();const amounts=parts.map(({inv,amount})=>`${inv.doc_no}: ${money(amount)}`).join(T(' ، ',', '));
    prev.set((parts.length?T('سيُوزَّع على: ','Will be allocated to: ')+amounts:T('لا فواتير مفتوحة','No open invoices.'))+(left>0.000001?T(`. غير موزع: ${money(left)} (رصيد للطرف)`,`. Unallocated: ${money(left)} (account credit).`):''));};
  function invoices(){
    if(phase==='idle')box.replaceChildren();
    else if(phase==='loading')box.replaceChildren(h('p',{class:'mk-wireframe-status',role:'status'},T('جارٍ التحقق من الفواتير…','Checking open invoices…')),loadingSkeleton('list'));
    else if(phase==='unavailable')box.replaceChildren(h('p',{class:'muted',role:'status'},T('ما قدرنا نتحقق من الفواتير. أعد التحميل أو أوقف التوزيع لتسجيلها بلا توزيع.','Could not verify open invoices. Reload or turn off automatic allocation to record an unallocated payment.')),h('button',{type:'button',class:'btn sec',onclick:load},T('أعد التحميل','Reload invoices')));
    else box.replaceChildren(h('h4',{},T('الفواتير المفتوحة','Open invoices')),dataTable([[T('الرقم','Number'),r=>h('bdi',{},r.doc_no)],[T('التاريخ','Date'),r=>h('bdi',{},r.date)],[T('المتبقي','Balance due'),r=>money(r.outstanding),'num']],open,{empty:T('لا توجد فواتير مفتوحة. سيُسجَّل المبلغ رصيداً غير موزع.','No open invoices. The amount will remain unallocated.'),stack:true}));
    showPrev();
  }
  async function load(){const seq=++version,id=party.value;open=[];verifiedParty='';phase=id?'loading':'idle';invoices();if(!id)return;
    try{
      const items=await rpc('open_invoices',{p_business:biz,p_party:id,p_ledger:ledger},{signal:AbortSignal.timeout(12000)});
      if(!same()||seq!==version||party.value!==id)return;
      if(!Array.isArray(items)||items.some(r=>!r?.id||typeof r.doc_no!=='string'||!(Number(r.outstanding)>0)))throw Error('UNVERIFIED_OPEN_INVOICES');
      open=items;verifiedParty=id;phase='ready';
    }catch{if(!same()||seq!==version||party.value!==id)return;phase='unavailable';}
    invoices();
  }
  party.addEventListener('change',load);amt.addEventListener('input',showPrev);auto.addEventListener('change',showPrev);copy.bind(invoices);
  const save=h('button',{class:'btn',id:'save-payment',onclick:async()=>{
    if(!access(permission))return actionIssue(save,copy.text('ما قدرنا نثبت صلاحية تسجيل الحركة.','Could not verify permission to record this transaction.'),copy.text('تأكّد من الصلاحية وأعد فتح النموذج.','Check your access and reopen the form.'));
    const amount=num(amt.value);if(!parties.some(([id])=>id===party.value)||!(amount>0)||!cat.cash.some(x=>x.id===cash.value)||!date.value)return actionIssue(save,copy.text('اختر الطرف والصندوق وأدخل المبلغ والتاريخ.','Choose an account and cash account, then enter the amount and date.'));
    if(auto.checked&&(phase!=='ready'||verifiedParty!==party.value||!navigator.onLine))return actionIssue(save,copy.text('تحقّق من الفواتير أو أوقف التوزيع التلقائي أولاً.','Verify the open invoices or turn off automatic allocation first.'));
    const {parts}=calc(),allocations=parts.map(({inv,amount:x})=>({[ledger==='customer'?'sales_invoice_id':'purchase_invoice_id']:inv.id,amount:x}));
    const op=await submit('payment',{date:date.value,party_id:party.value,cash_account_id:cash.value,amount,direction:ledger==='customer'?'in':'out',ledger,allocations},ledger==='customer'?'قبض':'دفع',['تم الحفظ','Transaction recorded.'],save,permission);
    if(op.status==='processed'&&same()){amt.value='';void load();}
  }},N('حفظ','Save'));
  return h('div',{class:'mk-ops-form'},controls(field(N('الطرف','Account'),party),h('div',{},field(N('الصندوق','Cash account'),cash),cg),h('div',{},field(N('المبلغ','Amount'),amt),prev),field(N('التاريخ','Date'),date)),h('label',{},auto,N(' وزّع تلقائياً على الأقدم فالأحدث (والباقي رصيد غير موزع)',' Automatically allocate oldest first. Any remainder stays unallocated.')),box,workActions(save));
}
function expenseForm({copy,save:submit,same}) {
  const {node:N,attr:A}=copy;
  const c=sel(cat.expcats.map(x=>[x.id,x.name]),'',{id:'exp-cat'}),cash=sel(cat.cash.map(x=>[x.id,x.name]),'',{id:'exp-cash'}),amt=numInput({kind:'money',attrs:{id:'exp-amount'}}),date=financeDate(copy),notes=A(notesField('exp-notes'),'placeholder','ملاحظات (اختياري)','Notes (optional)'),cg=cashGuard(cash,amt,undefined,{copy});
  const categoryHint=h('p',{class:'muted',id:'exp-cost-hint'},N('يُوزّع على تكلفة البضاعة إذا وُجدت مشتريات مؤهلة.','Allocated to stock cost where purchases are eligible.'));
  const updateCategory=()=>{categoryHint.hidden=!cat.expcats.some(x=>x.id===c.value&&x.is_landed_cost);};c.addEventListener('change',updateCategory);updateCategory();c.setAttribute('aria-describedby',categoryHint.id);
  const save=h('button',{class:'btn',id:'save-expense',onclick:async()=>{if(!(num(amt.value)>0))return actionIssue(save,copy.text('المبلغ مطلوب','Enter an amount greater than zero.'));const op=await submit('expense',{date:date.value,category_id:c.value,cash_account_id:cash.value,amount:num(amt.value),notes:notes.value},'مصروف',['تم تسجيل المصروف','Expense recorded.'],save);if(same()&&op.status==='processed')amt.value='';}},N('حفظ','Save'));
  return h('div',{class:'mk-ops-form'},h('details',{class:'mk-ops-info'},h('summary',{},iconEl('info'),N('كيف تُحسب المواصلات؟','How are transport costs recorded?'),iconEl('chevron-down')),h('p',{class:'muted'},N('المصاريف المعلّمة للإضافة إلى التكلفة تتوزّع على المشتريات المؤهلة بنفس التاريخ، إذا وُجدت، حسب قيمة البنود. حصة البضاعة المتبقية تضاف لتكلفة المخزون، وحصة المبيع أو الفاقد تسجّل كتسوية في تاريخ المصروف، من غير تعديل الفواتير.','Expenses marked as stock costs are allocated by line value to eligible purchases on the same date, if any. The share for remaining units adds to stock cost. Shares for sold or lost units are recorded as cost adjustments on the expense date without editing invoices.'))),h('div',{class:'row mk-transfer-fields mk-expense-fields'},h('div',{},field(N('التصنيف','Category'),c),categoryHint),field(N('الصندوق','Cash account'),cash),h('div',{class:'mk-transfer-hint'},cg),field(N('المبلغ','Amount'),amt),field(N('التاريخ','Date'),date)),field(N('ملاحظات','Notes'),notes),workActions(save));
}
function transferForm({copy,save:submit,same}) {
  const {node:N}=copy,o=cat.cash.map(x=>[x.id,x.name]),f=sel(o,'',{id:'tr-from'}),t=sel(o,o[1]?.[0]||'',{id:'tr-to'}),amt=numInput({kind:'money',attrs:{id:'tr-amount'}}),fee=numInput({kind:'money',value:0,attrs:{id:'tr-fee'}}),date=financeDate(copy),cg=cashGuard(f,amt,undefined,{copy,additional:()=>num(fee.value)});fee.addEventListener('input',()=>cg.update());
  const save=h('button',{class:'btn',id:'save-transfer',onclick:async()=>{if(f.value===t.value)return actionIssue(save,copy.text('اختر حسابين مختلفين','Choose two different accounts.'));if(!(num(amt.value)>0))return actionIssue(save,copy.text('المبلغ مطلوب','Enter an amount greater than zero.'));const op=await submit('transfer',{date:date.value,from_account_id:f.value,to_account_id:t.value,amount:num(amt.value),fee:num(fee.value)},'تحويل',['تم التحويل','Transfer recorded.'],save);if(same()&&op.status==='processed')amt.value='';}},N('تحويل','Transfer'));
  return h('div',{class:'mk-ops-form'},h('p',{class:'muted'},N('العمولة تُخصم من الحساب المحوِّل وتُسجَّل مصروفاً.','The fee is charged to the sending account and recorded as an expense.')),h('div',{class:'row mk-transfer-fields'},field(N('من','From'),f),field(N('إلى','To'),t),h('div',{class:'mk-transfer-hint'},cg),field(N('المبلغ','Amount'),amt),field(N('العمولة','Fee'),fee),field(N('التاريخ','Date'),date)),workActions(save));
}
function unitemizedForm({copy,save:submit,same}) {
  const {node:N}=copy,cash=sel(cat.cash.map(x=>[x.id,x.name]),'',{id:'un-cash'}),amt=numInput({kind:'money',attrs:{id:'un-amount'}}),date=financeDate(copy),desc=h('input',{id:'un-desc',dir:'auto'});
  const save=h('button',{class:'btn',id:'save-unitemized',onclick:async()=>{if(!(num(amt.value)>0))return actionIssue(save,copy.text('المبلغ مطلوب','Enter an amount greater than zero.'));const op=await submit('unitemized_sale',{date:date.value,cash_account_id:cash.value,amount:num(amt.value),description:desc.value},'مبيعات غير مفصلة',['تم التسجيل','Unitemized sale recorded.'],save);if(same()&&op.status==='processed')amt.value='';}},N('حفظ','Save'));
  return h('div',{class:'mk-ops-form'},h('p',{class:'muted'},N('مبلغ مقبوض دون تفصيل أصناف: يدخل الصندوق ويبقى معلّقاً حتى تُصنَّف تكلفته من الجرد (خيار «مبيعات غير مفصلة»).','Cash received without item lines goes into the cash account. The sale remains pending until its costs are matched in stock count under Unitemized sales.')),controls(field(N('الصندوق','Cash account'),cash),field(N('المبلغ','Amount'),amt),field(N('التاريخ','Date'),date)),field(N('وصف','Description'),desc),workActions(save));
}
function financePersonEditor(owner,form){
  // This is the existing people upsert, scoped to the active Finance form.
  const copy=workspaceLocale(),{node:N}=copy,id=uuid(),key=owner?'ownership_ratio':'monthly_salary';
  const title=owner?N('إضافة مالك','Add owner'):N('إضافة عامل','Add employee');
  const name=h('input',{id:'e-name',dir:'auto',autocomplete:'off',required:true});
  const value=numInput({kind:'qty',value:owner?1:0,attrs:{id:'e-'+key}});
  const error=h('p',{class:'mk-catalog-error',role:'alert'}),issue=()=>actionIssue(save,copy.text('الاسم مطلوب.','A name is required.'),copy.text('اكتب الاسم وبعدين احفظ.','Enter the name, then save.'));
  const close=h('button',{class:'btn sec',type:'button',onclick:()=>sheet.close()},N('إلغاء','Cancel'));
  const save=h('button',{class:'btn',type:'button',id:'entity-save',onclick:async()=>{
    error.replaceChildren();
    if(!name.value.trim())return issue();
    const label=(owner?'مالك ':'عامل ')+name.value.trim();
    const op=await form.save('upsert',{table:owner?'owners':'employees',row:{id,name:name.value.trim(),[key]:num(value.value)}},label,owner?['تم تسجيل المالك','Owner recorded.']:['تم تسجيل العامل','Employee recorded.'],save);
    if(form.same()&&!['blocked','unknown','conflict','rejected'].includes(op.status)){sheet.close();rerender();}
  }},N('حفظ','Save'));
  const sheet=workSheet(title,null,'users',h('div',{class:'mk-admin-form'},controls(field(N('الاسم','Name'),name),field(owner?N('نسبة الملكية (٠ إلى ١)','Ownership ratio (0 to 1)'):N('الراتب الشهري','Monthly salary'),value)),error),workActions(save,close),{locale:currentLanguage()});
  copy.bind(()=>sheet.querySelector('.mk-ops-sheet-close').setAttribute('aria-label',copy.text('إغلاق','Close')));copy.mount(sheet);
  const onLeave=()=>sheet.close();window.addEventListener('hashchange',onLeave,{once:true});sheet.addEventListener('close',()=>window.removeEventListener('hashchange',onLeave),{once:true});
}
function financePersonTransaction(owner,people,{copy,same,save:submit}){
  const {node:N}=copy,types=owner?[['capital_contribution',N('إيداع رأس مال','Capital contribution')],['personal_withdrawal',N('سحب شخصي','Personal withdrawal')]]:[['wage_accrual',N('استحقاق أجر','Wage accrual')],['cash_advance',N('سلفة','Cash advance')],['payment',N('دفعة','Payment')]];
  const e=sel(people,'',{id:'tx-entity',dir:'auto'}),t=sel(types,'',{id:'tx-type'}),cash=sel(cat.cash.map(x=>[x.id,x.name]),'',{id:'tx-cash',dir:'auto'}),amt=numInput({kind:'money',value:'',attrs:{id:'tx-amount'}}),date=financeDate(copy);
  const cg=cashGuard(cash,amt,()=>['cash_advance','payment','personal_withdrawal'].includes(t.value),{copy});t.addEventListener('change',cg.update);
  const save=h('button',{class:'btn',type:'button',id:'save-tx',onclick:async()=>{
    const amount=num(amt.value);
    if(!(amount>0))return actionIssue(save,copy.text('المبلغ مطلوب','Enter an amount greater than zero.'));
    const op=await submit(owner?'owner_tx':'employee_tx',{date:date.value,[owner?'owner_id':'employee_id']:e.value,type:t.value,amount,cash_account_id:cash.value},'حركة',['تم التسجيل','Transaction recorded.'],save);
    if(same()&&op.status==='processed')amt.value='';
  }},N('حفظ','Save'));
  return h('div',{class:'mk-ops-form'},controls(field(owner?N('المالك','Owner'):N('العامل','Employee'),e),field(N('النوع','Type'),t),h('div',{},field(N('الصندوق','Cash account'),cash),cg),field(N('المبلغ','Amount'),amt),field(N('التاريخ','Date'),date)),workActions(save));
}
async function financePeople(owner,form){
  const {copy,biz,same,canRead,access}=form,{node:N}=copy;
  let list=null;
  if(canRead())try{
    const report=await rpc('report_workers_owners',{p_business:biz,p_from:'2000-01-01',p_to:'2999-12-31'},{signal:AbortSignal.timeout(12000)});
    const rows=report?.[owner?'owners':'employees'],key=owner?'owner_id':'employee_id';
    if(same()&&canRead()&&Array.isArray(rows)&&rows.every(row=>saleId(row?.[key])&&typeof row.name==='string'))list=rows.map(row=>[row[key],row.name]);
  }catch{}
  const add=h('button',{class:'btn sec',type:'button',id:owner?'new-owner':'new-employee',onclick:()=>{
    if(!access())return financeToast(copy,'ما قدرنا نثبت صلاحية تسجيل الحركة.','Could not verify permission to record this transaction.');
    financePersonEditor(owner,form);
  }},iconEl('plus'),owner?N('إضافة مالك','Add owner'):N('إضافة عامل','Add employee'));
  const unavailable=()=>h('p',{class:'muted',role:'status'},navigator.onLine?N('ما قدرنا نتحقق من القائمة. اختر الحركة من جديد للمحاولة.','Could not verify the list. Choose this transaction again to retry.'):N('اتصل بالإنترنت لعرض القائمة، وبعدين اختر الحركة من جديد.','Connect to the internet, then choose this transaction again to load the list.'));
  return h('div',{class:'mk-ops-stack'},workActions(add),list?.length?financePersonTransaction(owner,list,form):list?h('p',{class:'muted',role:'status'},owner?N('أضف مالكاً أولاً.','Add an owner first.'):N('أضف عاملاً أولاً.','Add an employee first.')):unavailable());
}
const FINANCE_KINDS = [['payments','قبض ودفع','Receipts and payments'],['expenses','مصاريف','Expenses'],['cash_transfers','تحويلات','Transfers'],['employee_transactions','حركات العمال','Employee transactions'],['owner_transactions','حركات الملاك','Owner transactions'],['supplier_discounts','خصومات الموردين','Supplier discounts']];
const FINANCE_STATUS = {posted:['مرحّل','Posted'],reversed:['معكوس','Reversed'],pending:['معلّق','Pending'],settled:['مسوّى','Settled']};
function financeBadge(N,status){return h('span',{class:'badge '+(status==='reversed'?'discarded':status==='pending'?'pending':'processed')},Object.hasOwn(FINANCE_STATUS,status)?N(...FINANCE_STATUS[status]):status);}
function financeTable(copy,cols,rows,empty){
  const {node:N,text:T,attr}=copy;
  if(!rows.length)return h('p',{class:'muted'},N(...empty));
  const table=dataTable(cols.map(([labels,draw,cls])=>[T(...labels),draw,cls]),rows,{stack:true});
  table.querySelectorAll('th').forEach((el,i)=>el.replaceChildren(N(...cols[i][0])));
  table.querySelectorAll('td').forEach((el,i)=>attr(el,'data-label',...cols[i%cols.length][0]));
  return table;
}
function financeReason({copy,title,documentLabel,warn,action,icon,danger,valid,onOk}){
  const {node:N,attr}=copy;
  const reason=attr(h('input',{id:'rv-reason',autocomplete:'off',dir:'auto'}),'placeholder','ثلاثة أحرف على الأقل','At least three characters');
  const body=h('div',{class:'mk-ops-stack'},warning(N(...warn)),h('div',{class:'mk-ops-reason'},field(N('السبب (يُحفظ في سجل التدقيق)','Reason (kept in the audit log)'),reason)));
  reason.addEventListener('input',()=>reason.classList.remove('invalid'));
  let sending=false;
  const save=h('button',{type:'button',class:'btn '+(danger?'reverse':''),id:'rv-ok',onclick:async()=>{
    if(sending)return;
    if(!valid()){financeToast(copy,'تغيّرت القائمة أو الصلاحية. افتح المستند من جديد.','The list or your access changed. Open the document again.');sheet.close();return;}
    const value=reason.value.trim();if(value.length<3){reason.classList.add('invalid');reason.focus();actionIssue(save,copy.text('السبب لازم يكون ثلاث حروف على الأقل.','The reason must be at least three characters.'),copy.text('اكتب السبب وبعدين أكّد العملية.','Enter the reason, then confirm again.'));return;}
    sending=true;save.disabled=true;
    try{if(await onOk(value))sheet.close();}finally{sending=false;save.disabled=false;}
  }},iconEl(icon),N(...action));
  const safe=h('button',{type:'button',class:'btn sec',onclick:()=>sheet.close()},N('إلغاء','Cancel'));
  const sheet=workSheet(N(...title),documentLabel?h('bdi',{},documentLabel):null,icon,body,workActions(save,safe),{locale:currentLanguage()});
  attr(sheet.querySelector('.mk-ops-sheet-close'),'aria-label','إغلاق','Close');copy.mount(sheet);
  const leave=()=>sheet.close();window.addEventListener('hashchange',leave,{once:true});sheet.addEventListener('close',()=>window.removeEventListener('hashchange',leave),{once:true});
  safe.focus({preventScroll:true});
}
function financeDocumentList({copy,biz,same,canRead,access,save:submit},reverse){
  const {node:N}=copy,permission=reverse?'documents.reverse':undefined;
  const kind=reverse?sel(FINANCE_KINDS.map(([id,...label])=>[id,N(...label)]),'payments',{id:'rv-kind'}):sel([['pending',N('معلّقة','Pending')],['settled',N('مسوّاة','Settled')],['',N('الكل','All')]],'pending',{id:'un-status'});
  const date=(day,id)=>dateField(day,id,{todayLabel:N('اليوم','Today'),yesterdayLabel:N('أمس','Yesterday')});
  const from=reverse?date(iso(new Date(Date.now()-30*864e5)),'rv-from'):null,to=reverse?date(today(),'rv-to'):null;
  const box=h('div',{id:reverse?'mk-reversal-results':'mk-settlement-results'});let serial=0;
  const notice=(ar,en,retry=false)=>box.replaceChildren(h('p',{class:'muted',role:'status'},N(ar,en)),retry?h('button',{type:'button',class:'btn sec',onclick:load},N('حاول من جديد','Try again')):null);
  const load=async()=>{
    const job=++serial,selected=kind.value,start=from?.value,end=to?.value;
    const valid=()=>job===serial&&kind.value===selected&&from?.value===start&&to?.value===end&&same()&&canRead(permission)&&box.isConnected;
    if(!canRead(permission))return notice('ما قدرنا نثبت صلاحية عرض القائمة.','Could not verify access to this list.');
    if(reverse&&(!start||!end||start>end))return notice('اختَر فترة صحيحة.','Choose a valid date range.');
    if(!navigator.onLine)return notice('اتصل بالإنترنت لعرض القائمة.','Connect to the internet to load the list.',true);
    box.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},N('جارٍ التحميل…','Loading…')),loadingSkeleton('table'));
    try{
      const rows=await rpc(reverse?'list_finance_documents':'list_unitemized_sales',reverse?{p_business:biz,p_kind:selected,p_from:start,p_to:end,p_limit:200}:{p_business:biz,p_status:selected||null},{signal:AbortSignal.timeout(12000)});
      if(!valid())return;
      if(!Array.isArray(rows)||rows.some(r=>!validPartyAccountId(r?.id)||typeof r.date!=='string'||r.amount==null||!Number.isFinite(Number(r.amount))))throw Error('UNVERIFIED_DOCUMENTS');
      const copyValue=value=>h('bdi',{},value??'');
      const action=r=>{
        if(reverse&&r.status==='reversed')return null;
        if(reverse&&r.landed)return h('span',{class:'muted'},N('موزَّع على التكلفة: لا يُعكس','Allocated to stock cost: cannot reverse'));
        if(!reverse&&r.status==='settled')return r.settle_reason?copyValue(r.settle_reason):null;
        if(r.status!==(reverse?'posted':'pending'))return null;
        return h('button',{type:'button',class:'btn sm '+(reverse?'bad':'sec'),dataset:{id:r.id},onclick:()=>{
          if(!valid()||!access(permission))return financeToast(copy,'ما قدرنا نثبت صلاحية تسجيل الحركة.','Could not verify permission to record this transaction.');
          financeReason({copy,title:reverse?['عكس المستند','Reverse document']:['تسوية مبيعات غير مفصلة','Settle unitemized sales'],documentLabel:reverse?(r.label??'')+(r.doc_no?' · '+r.doc_no:''):r.description,
            warn:reverse?[`يُسجَّل عكس للمستند (${money(r.amount)}) بتاريخ الترحيل، ويبقى الأصل في السجل. لا يمكن التراجع.`,`A reversal for this document (${money(r.amount)}) is dated when it is posted. The original stays in the records. This cannot be undone.`]:[`تُعلّم الدفعة (${money(r.amount)}) كمسوّاة، ويُسجَّل قيد يخفض رصيد الصندوق بهذا المبلغ. يُحفظ السبب في السجل.`,`This marks the payment (${money(r.amount)}) as settled and posts an entry that reduces its cash account balance by that amount. The reason is kept in the audit log.`],
            action:reverse?['عكس المستند','Reverse document']:['تسوية','Settle'],icon:reverse?'undo-2':'check',danger:reverse,valid:()=>valid()&&access(permission),
            onOk:async reason=>{
              const op=await submit(reverse?'reverse_document':'settle_unitemized',reverse?{table:selected,id:r.id,reason}:{id:r.id,reason},reverse?'عكس '+r.label:'تسوية غير مفصلة',reverse?['تم عكس المستند','Document reversed.']:['تمت التسوية','Settlement recorded.'],null,permission);
              if(op.status==='processed'&&valid())load();return ['processed','pending'].includes(op.status);
            }});
        }},iconEl(reverse?'undo-2':'check'),reverse?N('عكس','Reverse'):N('تسوية','Settle'));
      };
      box.replaceChildren(financeTable(copy,[[['التاريخ','Date'],r=>copyValue(r.date)],[reverse?['البيان','Description']:['الوصف','Description'],r=>copyValue(reverse?(r.label??'')+(r.doc_no?' · '+r.doc_no:''):r.description)],[['الصندوق','Cash account'],r=>copyValue(r.account)],[['المبلغ','Amount'],r=>money(r.amount),'num'],[['الحالة','Status'],r=>financeBadge(N,r.status)],[['',''],action]],rows,reverse?['لا توجد مستندات في هذه الفترة','No documents in this date range.']:['لا توجد مبيعات غير مفصلة','No unitemized sales match this filter.']));
    }catch{if(valid())notice('ما قدرنا نحمّل القائمة.','Could not load the list.',true);}
  };
  [kind,from?.input,to?.input].filter(Boolean).forEach(el=>el.addEventListener('change',load));load();
  return h('div',{class:'mk-ops-form'},h('p',{class:'muted'},reverse?N('العكس يحتاج صلاحية خاصة وسبباً. القوائم تحتاج اتصالاً.','Reversing a document needs permission and a reason. An internet connection is required to load the list.'):N('المبالغ المقبوضة دون تفصيل أصناف تبقى معلّقة. راجع الجرد قبل التسوية.','Payments received without item details stay pending. Check the stock count before settling them.')),field(reverse?N('النوع','Type'):N('الحالة','Status'),kind),reverse?controls(field(N('من','From'),from),field(N('إلى','To'),to)):null,box);
}
function discountForm({copy,save:submit,same}) {
  const {node:N}=copy,s=sel(partyOpts(['supplier','both']),'',{id:'ds-sup'}),amt=numInput({kind:'money',attrs:{id:'ds-amount'}}),date=financeDate(copy);
  const save=h('button',{class:'btn',id:'save-discount',onclick:async()=>{const op=await submit('supplier_discount',{date:date.value,supplier_id:s.value,amount:num(amt.value)},'خصم مورد',['تم تسجيل الخصم','Supplier discount recorded.'],save);if(same()&&op.status==='processed')amt.value='';}},N('حفظ','Save'));
  return h('div',{class:'mk-ops-form'},controls(field(N('المورد','Supplier'),s),field(N('المبلغ','Amount'),amt),field(N('التاريخ','Date'),date)),workActions(save));
}
function openingForm({copy,biz,same,save:submit,canRead}) {
  const {node:N}=copy,active=()=>same()&&canRead()&&w.isConnected;
  const kind = sel([['party',N('زبون/مورد','Customer or supplier')],['cash',N('صندوق/بنك','Cash or bank account')],['employee',N('عامل','Employee')]], 'party', { id:'op-kind' });
  const ent=h('select',{id:'op-entity'}), dir=sel([['',N('اختر…','Choose…')],['party_owes_business',N('الطرف مدين لنا','They owe us')],['business_owes_party',N('نحن مدينون للطرف','We owe them')]], '', {id:'op-dir'});
  const amt=numInput({kind:'money',value:'',attrs:{id:'op-amount'}}),date=financeDate(copy);
  const status=h('p',{role:'status',class:'muted'}),direction=field(N('الاتجاه','Direction'),dir);
  const employeeSkeleton=loadingSkeleton('compact');
  let seq=0,options=new Set(),sending=false;
  const choose = list => { options=new Set(list.map(([id])=>id)); ent.replaceChildren(h('option',{value:''},N('اختر…','Choose…')),...list.map(([id,name])=>h('option',{value:id},name))); ent.disabled=!options.size; save.disabled=!options.size||sending; };
  const fill = async () => {
    const req=++seq,key=kind.value;direction.hidden=key!=='party';status.textContent='';status.classList.remove('mk-wireframe-status');employeeSkeleton.remove();
    if(key!=='employee'){
      const rows=key==='party'?cat.parties:cat.cash;
      choose(rows.filter(x=>x.business_id===biz&&x.is_active!==false).map(x=>[x.id,x.name]));return;
    }
    choose([]);
    if(!navigator.onLine){status.replaceChildren(N('اتصل بالإنترنت للتحقق من قائمة العمال.','Connect to the internet to verify the employee list.'));return;}
    status.replaceChildren(N('جارٍ التحقق من العمال…','Checking employees…'));status.classList.add('mk-wireframe-status');status.after(employeeSkeleton);
    try {
      const q=new URLSearchParams({select:'id,business_id,name,is_active',business_id:'eq.'+biz,is_active:'eq.true',order:'name.asc,id.asc'});
      const rows=await dbSelect('employees',q.toString(),{signal:AbortSignal.timeout(12000)});
      if(req!==seq||!active())return;
      if(!Array.isArray(rows)||rows.some(x=>x.business_id!==biz||x.is_active!==true||!validPartyAccountId(x.id)||typeof x.name!=='string'||!x.name.trim()))throw Error('UNVERIFIED_EMPLOYEES');
      choose(rows.map(x=>[x.id,x.name]));status.replaceChildren(rows.length?'':N('لا يوجد عمال نشطون في هذه المنشأة.','This business has no active employees.'));
    }catch{if(req===seq&&active())status.replaceChildren(N('ما قدرنا نتحقق من قائمة العمال. اختر نوعاً آخر ثم أعد المحاولة.','Could not verify the employee list. Choose another type and then try again.'));}finally{if(req===seq){employeeSkeleton.remove();status.classList.remove('mk-wireframe-status');}}
  };
  const save = h('button',{class:'btn',id:'save-opening',onclick:async()=>{
    if(sending||!active())return;
    const key=kind.value,entity=ent.value,amount=num(amt.value);
    if(!options.has(entity)||!(amount>0)||!date.value||(key==='party'&&!dir.value))return financeToast(copy,'اختر الجهة وأدخل مبلغاً أكبر من صفر وتاريخاً واتجاهاً عند الحاجة.','Choose an account or employee, enter an amount greater than zero and select a date. Choose a direction if required.');
    sending=true;save.disabled=true;
    try {
      const payload={kind:key,entity_id:entity,amount,date:date.value,...(key==='party'?{direction:dir.value}:{})};
      const op=await submit('opening_balance',payload,'رصيد افتتاحي',['تم تسجيل الرصيد الافتتاحي','Opening balance recorded.']);
      if(active()&&op.status==='processed')amt.value='';
    }finally{sending=false;save.disabled=!options.size;}
  }},N('حفظ','Save'));
  const w=h('div',{class:'mk-ops-form'},h('p',{class:'muted'},N('رصيد افتتاحي واحد لكل طرف أو صندوق أو عامل. جرد البضاعة الافتتاحي من المخزون والجرد.','One opening balance per customer, supplier, cash account or employee. Use Inventory and Counts for starting stock.')),controls(field(N('النوع','Type'),kind),field(N('الجهة','Account or employee'),ent),direction,field(N('المبلغ','Amount'),amt),field(N('التاريخ','Date'),date)),status,workActions(save));
  kind.addEventListener('change',fill);fill();return w;
}

// ---------------- التقارير ----------------
const REPORTS = [['summary','الملخص وصافي الربح','Summary and net profit'],['compare','مقارنة فترتين','Compare two periods'],['profit','ربح الأصناف','Product profit'],['stock','قيمة المخزون','Inventory value'],['debts','الديون','Account balances'],['statement','كشف حساب','Account statement'],['cash','حركة الصناديق','Cash account activity'],['expenses','المصاريف','Expenses'],['counts','الجرد والتالف','Stock counts and damage'],['people','العمال والملاك','Employees and owners'],['item','حركة صنف','Product movements'],['integrity','فحص السلامة','Ledger checks']];
const classicDatedAccess=Object.freeze({summary:'reports.view_cost',compare:'reports.view_cost',profit:'reports.view_cost',stock:'reports.view_cost',debts:'reports.view',statement:'reports.view',cash:'reports.view',expenses:'reports.view',counts:'reports.view_cost',people:'finance.manage',item:'reports.view_cost',integrity:'reports.view_cost'});
export function classicDatedDestination(ctx,applyTheme){
  const [path,query]=location.hash.split('?'),[, ,view,id,origin,from,to]=path.split('/');
  const biz=B(),actor=getSession()?.user?.id,hash=location.hash,params=new URLSearchParams(query||'');
  const permitted=permission=>!!actor&&location.hash===hash&&B()===biz&&getSession()?.user?.id===actor&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms,permission);
  const copy=workspaceLocale(),company=ctx.businesses.find(x=>x.id===biz),list=REPORTS.filter(([item])=>permitted(classicDatedAccess[item]));
  const deep=view==='statement-classic',requested=deep?'statement':REPORTS.some(([item])=>id===item)?id:null;
  const selected=requested||(list.some(([item])=>item==='summary')?'summary':list[0]?.[0]);
  const active=()=>!!selected&&permitted(classicDatedAccess[selected]);
  if(!active())return datedClassicShell({key:'unavailable',ctx,company,copy,list,applyTheme,
    report:datedNotice(copy.node(...(deep?['عرض الحسابات يحتاج صلاحية التقارير.','Your account needs report access to view statements.']:requested?['حسابك ما معه صلاحية لهالتقرير.','Your account does not have access to this report.']:['لا توجد تقارير متاحة لهالصلاحية.','No reports are available with your access.'])),'denied')});
  const first=statementRange(params.get('from'),params.get('to'));
  const period=deep?statementRange(from,to):selected==='compare'?{...first,second:statementRange(params.get('f2'),params.get('t2'))}:first;
  if(selected==='statement')return classicStatementDestination({ctx,company,copy,list,period,biz,active,applyTheme,id:deep?id:null,deep,origin});
  return datedClassicShell({key:selected,ctx,company,copy,list,report:reportTab(selected,period,{copy,biz,active}),applyTheme});
}
async function classicStatementDestination({ctx,company,copy,list,period,biz,active,applyTheme,id,deep,origin}){
  const {node:N,bind}=copy;
  let row;
  if(id&&validPartyAccountId(id)&&navigator.onLine){
    try{const rows=await dbSelect('parties',new URLSearchParams({select:'id,business_id,name,party_type',id:'eq.'+id,business_id:'eq.'+biz,limit:'2'}).toString(),{signal:AbortSignal.timeout(10000)});
      if(Array.isArray(rows)&&rows.length===1&&rows[0].id===id&&rows[0].business_id===biz&&typeof rows[0].name==='string'&&rows[0].name.trim()&&['customer','supplier','both'].includes(rows[0].party_type))row=rows[0];}catch{}
  }
  if(!active())return datedClassicShell({key:'unavailable',ctx,company,copy,list:[],applyTheme,report:datedNotice(N('حسابك ما معه صلاحية لهالتقرير.','Your account does not have access to this report.'),'denied')});
  const reference=id?h('a',{href:statementPath(id,origin==='suppliers',period),class:'rdp-action quiet'},N('رجوع لكشف الحساب','Back to account statement')):null;
  const head=h('span',{});let displayed=row;
  const paintTitle=()=>head.replaceChildren(...(displayed?[N('كشف حساب ','Account statement: '),h('bdi',{dir:'auto'},displayed.name)]:[N('كشف الحساب','Account statement')]));
  bind(paintTitle);paintTitle();
  const onView=(entry,range)=>{displayed=entry;paintTitle();if(reference)reference.href=statementPath(entry?.id||id,entry?.party_type==='supplier'||(!entry||entry.party_type==='both')&&origin==='suppliers',range||period);};
  const report=(!company||!/^[A-Z]{3}$/.test(company.currency||'')||deep&&!row)?h('p',{class:'rdp-notice',role:'alert',dataset:{phase:'failed'}},N('ما قدرنا نتحقق من الجهة أو عملتها لكشف الحساب. تأكد من الاتصال وارجع للحسابات.','Could not verify the account or its currency. Check your connection and return to Accounts.')):classicStatementTab({copy,initialParty:row,initialPeriod:period,company,active,onView});
  return datedClassicShell({key:'statement',ctx,company,copy,list,report,applyTheme,reference,title:head,extraClass:'mk-classic-statement-layout'});
}
async function reports(ctx) {
  const [path,query]=location.hash.split('?');const [, ,view,partyId,origin,from,to]=path.split('/'),params=new URLSearchParams(query||'');
  const biz=B(),actor=getSession()?.user?.id,canReport=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms,'reports.view');
  const canInventoryReport=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms,'reports.view_cost');
  if(view==='stock-report'||view==='counts'){
    const business=ctx.businesses.find(x=>x.id===biz);
    if(!business||!canInventoryReport())return h('div',{},top(mkText('تقارير المخزون','Inventory reports')),h('p',{role:'alert'},mkText('عرض تقارير المخزون يحتاج صلاحية تكلفة التقارير.','Your account needs cost report access to view inventory reports.')),h('a',{href:'#/reports'},mkText('رجوع للتقارير','Back to Reports')));
    if(view==='stock-report'&&!/^[A-Z]{3}$/.test(business.currency||''))return h('div',{},top(mkText('قيمة المخزون','Inventory value')),h('p',{role:'alert'},mkText('ما قدرنا نتحقق من عملة التقرير.','Could not verify the report currency.')),h('a',{href:'#/reports'},mkText('رجوع للتقارير','Back to Reports')));
    return mountInventoryReport({ctx,business,active:canInventoryReport,kind:view,read:rpc,select:dbSelect,applyTheme:()=>document.getElementById('themebtn')?.click()});
  }
  if(['accounts','statement'].includes(view)){
    if(!canReport())return h('div',{},top(view!=='accounts'?mkText('كشف الحساب','Account statement'):mkText('الحسابات','Accounts')),h('p',{role:'alert'},mkText('عرض الحسابات يحتاج صلاحية التقارير.',view!=='accounts'?'Your account needs report access to view statements.':'Your account needs report access to view balances.')),h('a',{href:'#/dashboard'},mkText('ارجع للرئيسية','Back to Home')));
    if(view==='accounts'){
      const company=ctx.businesses.find(x=>x.id===biz);if(!company||!(/^[A-Z]{3}$/.test(company.currency||'')))return h('div',{},top(mkText('الحسابات','Accounts')),h('p',{role:'alert'},mkText('ما قدرنا نتحقق من عملة الحسابات. حدّث الصفحة.','Could not verify the accounts currency. Reload the page.')));
      return mountPartyAccounts({ctx,biz,company,supplier:partyId==='suppliers',active:canReport,read:rpc,applyTheme:()=>document.getElementById('themebtn')?.click()});
    }
    const period=statementRange(from,to);
    if(view==='statement'){
      const company=ctx.businesses.find(x=>x.id===biz);
      if(!company||!(/^[A-Z]{3}$/.test(company.currency||'')))return h('div',{},top(mkText('كشف الحساب','Account statement')),h('p',{role:'alert'},mkText('ما قدرنا نتحقق من عملة الحسابات. حدّث الصفحة.','Could not verify the statement currency. Reload the page.')));
      return mountPartyStatement({ctx,biz,company,id:partyId,supplier:origin==='suppliers',initialRange:period,active:canReport,canOpen:source=>source==='sales_invoices'||can(ctx.perms,'purchases.create'),canPay:(supplier,id)=>can(ctx.perms,'finance.manage')&&can(ctx.perms,supplier?'purchases.create':'sales.create')&&can(ctx.perms,'sync.use')&&cat.parties.some(row=>row.id===id&&(row.party_type==='both'||row.party_type===(supplier?'supplier':'customer'))),read:rpc,select:dbSelect,applyTheme:()=>document.getElementById('themebtn')?.click()});
    }
  }
  const active=()=>!!actor&&B()===biz&&getSession()?.user?.id===actor;
  const permitted=key=>active()&&can(SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms,key);
  const business=ctx.businesses.find(x=>x.id===biz);
  if(view==='supplier-purchases'||view==='supplier-payments'){
    const active=()=>permitted('reports.view');
    if(!business||!active())return workspace(mkText('التقارير','Reports'),mkText('الموردون','Suppliers'),mkText('ما عندك صلاحية لعرض التقرير.','You do not have access to this report.'),'lock',h('a',{class:'btn sec',href:'#/reports'},mkText('رجوع للتقارير','Back to reports')));
    return mountSupplierReport({ctx,business,active,applyTheme:()=>document.getElementById('themebtn')?.click(),kind:view==='supplier-purchases'?'purchase':'payment',read:rpc,select:dbSelect,params,canOpen:()=>permitted('purchases.create')});
  }
  if(!business||!/^[A-Z]{3}$/.test(business.currency||''))return h('div',{},top(mkText('التقارير','Reports')),h('p',{role:'alert'},mkText('ما قدرنا نتحقق من بيانات المنشأة للتقارير.','Could not verify the business details for reports.')));
  return mountReportsBoard({ctx,business,active,permitted,read:rpc,select:dbSelect,applyTheme:()=>document.getElementById('themebtn')?.click(),view:Object.hasOwn(reportPages,view)||view==='report-unavailable'?view:'',params});
}
const sumBy = (a, f) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
function classicStatementTab({copy,initialParty,initialPeriod,company,active,onView}) {
  const {text:T,node:N,bind}=copy,biz=company?.id;
  const cached=(cat.parties||[]).filter(p=>p.business_id===biz&&validPartyAccountId(p.id)&&['customer','supplier','both'].includes(p.party_type));
  const choices=new Map(cached.map(p=>[p.id,p]));if(initialParty)choices.set(initialParty.id,initialParty);
  const party=sel([['',''],...[...choices].map(([id,p])=>[id,p.name])],initialParty?.id||choices.keys().next().value||'',{id:'r-party',dir:'auto'});
  party.options[0].replaceChildren(N('اختَر الطرف','Choose account'));
  const from=h('input',{type:'date',id:'r-from',value:initialPeriod?.from||monthStart()}),to=h('input',{type:'date',id:'r-to',value:initialPeriod?.to||today()});
  const out=h('div',{id:'report-out'}),root=h('div',{class:'rdp-content mk-statement-paper'});
  const life=new AbortController(),signal=life.signal;let request=null,result=null,phase='idle',imageJob=null,shareJob=null,shareFile=null;
  const allowed=()=>active()&&!!biz&&/^[A-Z]{3}$/.test(company.currency||'');
  const usable=()=>root.isConnected&&!signal.aborted&&allowed();
  const formMatches=(id,range)=>party.value===id&&from.value===range.from&&to.value===range.to;
  const current=(ctrl,id,range)=>usable()&&navigator.onLine&&request===ctrl&&!ctrl.signal.aborted&&formMatches(id,range);
  const issuerOk=value=>typeof value==='string'&&!!value.trim();
  const canExport=()=>usable()&&navigator.onLine&&phase==='ready'&&result&&!result.metadataPending&&formMatches(result.id,result.range);
  const canPaperExport=()=>canExport()&&issuerOk(result.issuer.name);
  const cols=()=>[T('التاريخ','Date'),T('البيان','Description'),T('مدين','Debit'),T('دائن','Credit'),T('الرصيد','Balance')];
  const rows=()=>result.report.rows.map(r=>[r.date,statementMemo(r,result.metadata,currentLanguage()),r.debit,r.credit,r.balance]);
  const safeCsvCell=v=>typeof v==='string'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(v)?"'"+v:v;
  const fileName=()=> (currentLanguage()==='en'?'statement':'كشف-الحساب')+'-'+result.range.from+'-'+result.range.to;
  const amount=v=>h('bdi',{dir:'ltr'},fmt(v,Math.max(2,Math.min(6,(String(v).split('.')[1]||'').length))),' ',company.currency);
  const screenTable=()=>datedRecordTable({labels:cols(),rows:rows(),empty:T('ما في حركات مسجّلة لهالفترة.','No movements were posted for this period.'),title:T('حركات الحساب','Account transactions'),titleId:'rdp-statement-lines',primary:1,kind:null,precision:6,nowrap:[0]});
  const screenBalances=()=>datedPerformanceMetrics({heading:T('الأرصدة','Balances'),metrics:[[T('الرصيد الافتتاحي','Opening balance'),amount(result.report.opening),'wallet'],[T('الرصيد الختامي','Closing balance'),amount(result.report.closing),'wallet']]});
  const makeExportModel=()=>{const lang=currentLanguage();return {lang,T:(ar,en)=>mkText(ar,en,lang),company,issuer:result.issuer,account:result.entry.name,range:result.range,opening:result.report.opening,closing:result.report.closing,note:statementNote(result.note,lang),columns:cols(),rows:rows()};};
  const print=()=>{
    if(!canPaperExport()||document.getElementById('mk-ledger-print'))return;
    const paper=classicStatementExportPaper(makeExportModel());
    document.body.append(paper);document.body.classList.add('mk-ledger-printing');
    const done=()=>{clearTimeout(timer);window.removeEventListener('afterprint',done);paper.remove();document.body.classList.remove('mk-ledger-printing');};
    const timer=setTimeout(done,120000);window.addEventListener('afterprint',done,{once:true});try{printPage();}catch{done();}
  };
  const control=(id,label,onclick,glyph,tone)=>datedPaperAction(label,{id,onclick,glyph,tone});
  const xls=control('exp-xlsx','Excel',()=>{if(canExport())download(fileName()+'.xlsx',toXlsx([cols(),...rows()],T('كشف الحساب','Statement'),{rtl:currentLanguage()!=='en',statement:true,issuer:result.issuer.name,brand:statementIdentity(T).brand,issuedBy:statementIdentity(T).issuedBy,issuerContact:issuerDetails(result.issuer,T).map(([label,value])=>label+' '+value).join('  ·  ')}));},'layout-grid');
  const csv=control('exp-csv','CSV',()=>{if(canExport())download(fileName()+'.csv',toCsv([cols(),...rows()].map(r=>r.map(safeCsvCell))));},'list');
  const printControl=control('exp-print',N('طباعة','Print'),()=>{closeExport();print();},'printer');
  const imageFeedback=h('p',{class:'mse-art-status',role:'status',hidden:true});
  const setImageFeedback=(ar,en,phase='info')=>{imageFeedback.hidden=!ar;imageFeedback.dataset.phase=phase;imageFeedback.textContent=ar?T(ar,en):'';};
  const stopImage=()=>{imageJob?.abort();imageJob=null;setImageFeedback('','');};
  async function saveVisual(format){
    if(!canPaperExport()||imageJob)return;
    const bound=result,lang=currentLanguage(),name=fileName(),ctrl=new AbortController();imageJob=ctrl;
    const same=()=>usable()&&result===bound&&lang===currentLanguage()&&imageJob===ctrl&&!ctrl.signal.aborted&&canExport();
    const pdf=format==='pdf';syncExports();setImageFeedback('','');
    try{
      const model=makeExportModel(),{statementImageFile,statementSharePdf}=await import('./mikyal-statement-image.js');if(!same())return;
      const budget=AbortSignal.any([signal,ctrl.signal,AbortSignal.timeout(pdf?20000:15000)]);
      const blob=await (pdf?statementSharePdf(model,budget):statementImageFile(model,format,budget));if(!same())return;
      download(name+'.'+format,blob);setImageFeedback('بدأ تنزيل '+format.toUpperCase()+'.',format.toUpperCase()+' download started.');
    }catch(e){if(!same())return;
      if(pdf)setImageFeedback('ما قدرنا ننزّل PDF مباشرة. اختَر الطباعة واحفظ الكشف الكامل بصيغة PDF.','Could not download the PDF directly. Use Print to save the complete statement as a PDF.','failed');
      else if(e.message==='STATEMENT_PNG_TOO_LONG')setImageFeedback('الكشف طويل لصورة PNG واحدة. نزّل SVG أو اختَر الطباعة للكشف الكامل، أو اختَر فترة أقصر.','This statement is too long for one PNG. Download SVG or use Print for the full statement, or choose a shorter period.','failed');
      else if(e.message==='STATEMENT_IMAGE_TOO_LONG')setImageFeedback('الكشف طويل لملف صورة واحد. اختَر الطباعة أو نزّل Excel للكشف الكامل، أو اختَر فترة أقصر.','This statement is too long for one image. Use Print or download Excel for the full statement, or choose a shorter period.','failed');
      else setImageFeedback('ما قدرنا نجهّز الصورة. جرّب مرة ثانية أو نزّل PDF.','Could not prepare the image. Try again or download a PDF.','failed');
    }finally{if(imageJob===ctrl){imageJob=null;if(lang!==currentLanguage())setImageFeedback('','');syncExports();}}
  }
  const pdf=control('exp-pdf-download',N('PDF','PDF'),()=>saveVisual('pdf'),'file-text');
  copy.attr(pdf,'aria-label','تنزيل PDF','Download PDF');
  const png=control('exp-png','PNG',()=>saveVisual('png'),'download');
  const svg=control('exp-svg','SVG',()=>saveVisual('svg'),'download');
  copy.attr(png,'aria-label','تنزيل PNG','Download PNG');copy.attr(svg,'aria-label','تنزيل SVG','Download SVG');
  const shareNote=h('p',{role:'status',class:'mse-share-note'});
  const closeShare=()=>{shareJob?.abort();shareJob=null;shareFile=null;if(shareSheet.open)shareSheet.close();};
  const canShareFile=file=>{try{return typeof navigator.share==='function'&&!!navigator.canShare?.({files:[file]});}catch{return false;}};
  const shareNative=control('statement-share-native',N('مشاركة PDF','Share PDF'),()=>{
    if(!canPaperExport()||!shareFile||!shareSheet.open||!canShareFile(shareFile))return;
    const file=shareFile;shareNative.disabled=true;
    const failed=e=>{if(!shareSheet.open||shareFile!==file)return;shareNative.disabled=false;if(e?.name!=='AbortError')shareNote.textContent=T('ما اكتملت المشاركة. نزّل PDF وشاركه من جهازك.','Sharing did not complete. Download the PDF and share it from your device.');};
    try{return navigator.share({title:T('كشف الحساب','Account statement'),files:[file]}).then(()=>{if(shareFile===file)closeShare();}).catch(failed);}catch(e){failed(e);}
  },'share-2','primary');
  const shareSave=control('statement-share-save',N('تنزيل PDF','Download PDF'),()=>{
    if(!canPaperExport()||!shareSheet.open||!shareFile)return;download(shareFile.name,shareFile);shareNote.textContent=T('بدأ تنزيل PDF. بتقدر تشاركه من جهازك.','PDF download started. You can share it from your device.');
  },'download');
  const sharePrint=control('statement-share-print',N('طباعة / PDF','Print / PDF'),()=>{closeShare();print();},'printer');
  const shareSheet=h('dialog',{class:'mp-picker-sheet mse-share-sheet','aria-labelledby':'mse-share-title'},h('header',{},h('h2',{id:'mse-share-title'},N('مشاركة كشف الحساب','Share account statement')),control('statement-share-close',N('إغلاق','Close'),closeShare,'x')),
    shareNote,h('div',{class:'mse-share-actions'},shareNative,shareSave,sharePrint));
  shareSheet.addEventListener('close',()=>{if(!shareSheet.open){shareJob?.abort();shareJob=null;shareFile=null;}});
  async function openShare(){
    if(!canPaperExport()||shareSheet.open)return;
    closeExport();const bound=result,lang=currentLanguage(),name=fileName(),ctrl=new AbortController();shareJob=ctrl;
    const same=()=>shareJob===ctrl&&shareSheet.open&&result===bound&&lang===currentLanguage()&&canPaperExport()&&!ctrl.signal.aborted;
    shareNote.textContent=T('جارٍ تجهيز PDF للمشاركة…','Preparing the PDF for sharing…');shareNative.hidden=true;shareNative.disabled=true;shareSave.hidden=true;sharePrint.hidden=true;
    shareSheet.lang=lang;shareSheet.dir=lang==='en'?'ltr':'rtl';shareSheet.showModal();
    try{
      const model=makeExportModel(),{statementSharePdf}=await import('./mikyal-statement-image.js');if(!same())return;
      const blob=await statementSharePdf(model,AbortSignal.any([ctrl.signal,signal,AbortSignal.timeout(20000)]));if(!same())return;
      shareFile=new File([blob],name+'.pdf',{type:'application/pdf'});const native=canShareFile(shareFile);
      shareNative.hidden=!native;shareNative.disabled=!native;shareSave.hidden=false;
      shareNote.textContent=native?T('اختر التطبيق من قائمة المشاركة، أو نزّل نسخة PDF.','Choose an app from your device’s share menu, or download a PDF copy.'):T('المشاركة المباشرة مش متاحة بهالمتصفح. نزّل PDF وشاركه من جهازك.','Direct sharing is not available in this browser. Download the PDF and share it from your device.');
    }catch(e){if(same()){
      shareNote.textContent=e.message==='STATEMENT_SHARE_TOO_LONG'?T('الكشف طويل للمشاركة المباشرة. استخدم الطباعة واحفظه PDF كامل.','This statement is too long for direct sharing. Use Print to save the complete PDF.'):
        T('ما قدرنا نجهّز ملف المشاركة. استخدم الطباعة واحفظه PDF.','Could not prepare the sharing file. Use Print to save it as a PDF.');sharePrint.hidden=false;
    }}
  }
  const share=control('exp-share',N('مشاركة','Share'),()=>openShare(),'share-2');
  const closeExport=()=>{if(exportSheet.open)exportSheet.close();};
  const openExport=()=>{if(!canExport()||exportSheet.open)return;exportSheet.showModal();exportTrigger.setAttribute('aria-expanded','true');};
  const exportTrigger=control('statement-export-trigger',N('تصدير الكشف','Export statement'),openExport,'download','outline');
  exportTrigger.setAttribute('aria-haspopup','dialog');exportTrigger.setAttribute('aria-controls','statement-export-menu');exportTrigger.setAttribute('aria-expanded','false');
  const exportClose=control('statement-export-close',null,closeExport,'x','outline');
  copy.attr(exportClose,'aria-label','إغلاق','Close');exportClose.setAttribute('autofocus','');
  const exportSheet=h('dialog',{class:'mk-dock-menu mse-export-menu noprint',id:'statement-export-menu','aria-labelledby':'mse-export-title'},
    h('header',{class:'mk-dock-menu-head'},h('h2',{id:'mse-export-title'},N('تصدير الكشف','Export statement')),exportClose),
    h('div',{class:'mk-dock-menu-links mse-export-options'},xls,csv,pdf,printControl,png,svg,share),imageFeedback);
  exportSheet.addEventListener('close',()=>{
    if(!exportSheet.open){exportTrigger.setAttribute('aria-expanded','false');if(!shareSheet.open&&exportTrigger.isConnected&&!exportTrigger.disabled)exportTrigger.focus({preventScroll:true});}
  },{signal});
  exportSheet.addEventListener('click',e=>{if(e.target===exportSheet){const r=exportSheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeExport();}},{signal});
  shareSheet.addEventListener('close',()=>{if(!shareSheet.open&&exportTrigger.isConnected&&!exportTrigger.disabled)exportTrigger.focus({preventScroll:true});},{signal});
  function syncExports(){const ready=!!canExport();exportTrigger.disabled=!ready;for(const el of [xls,csv])el.disabled=!ready;printControl.disabled=share.disabled=!canPaperExport();for(const el of [pdf,png,svg])el.disabled=!canPaperExport()||!!imageJob;}
  const runBtn=control('run-report',N('عرض','Show statement'),()=>run(),'chart-bar','primary');
  const stateCopy={idle:['اختَر الطرف والفترة، واضغط عرض.','Choose an account and dates, then select Show statement.'],loading:['جارٍ تحميل كشف الحساب…','Loading statement…'],offline:['كشف الحساب المؤكّد يحتاج إنترنت.','Connect to the internet to verify the statement.'],denied:['ما عندك صلاحية لعرض كشف الحساب.','You do not have access to this account statement.'],invalidParty:['اختَر الطرف أولاً.','Choose an account first.'],invalidRange:['اختر فترة صحيحة.','Enter a valid date range.'],failed:['ما قدرنا نتحقق من كشف الحساب للفترة المختارة.','Could not verify the statement for the selected dates.']};
  function paint(){
    root.lang=currentLanguage();root.dir=root.lang==='en'?'ltr':'rtl';
    const state=allowed()?phase:'denied';runBtn.disabled=!allowed()||state==='loading';
    syncExports();
    if(state==='ready'&&result){out.replaceChildren(...[screenBalances(),result.note?h('p',{class:'rdp-statement-note',dir:'auto'},statementNote(result.note,currentLanguage())):null,screenTable(),result.metadataPending?h('p',{class:'muted',role:'status'},T('جارٍ التحقق من المستندات المرتبطة…','Verifying linked documents…')):null].filter(Boolean));return;}
    if(state==='loading'){out.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T(...stateCopy[state])),loadingSkeleton('statement'));return;}
    out.replaceChildren(datedNotice(T(...stateCopy[state]),['invalidParty','invalidRange'].includes(state)?'failed':state));
  }
  function reset(next='idle'){stopImage();closeShare();closeExport();request?.abort();request=null;result=null;phase=next;if(next!=='loading'||party.value!==initialParty?.id)onView?.(null,null);paint();}
  async function run(){
    if(!usable())return;
    if(!navigator.onLine){reset('offline');return;}
    const id=party.value,range=statementRange(from.value,to.value);
    if(!id||!choices.has(id)){reset('invalidParty');return;}
    if(!range){reset('invalidRange');return;}
    reset('loading');const ctrl=request=new AbortController(),check=AbortSignal.any([signal,ctrl.signal,AbortSignal.timeout(15000)]);
    try{
      const query=new URLSearchParams({select:'id,business_id,name,party_type',id:'eq.'+id,business_id:'eq.'+biz,limit:'2'}).toString();
      const issuerRequest=rpc('get_store_settings',{p_business:biz},{signal:AbortSignal.any([check,AbortSignal.timeout(2500)])}).catch(()=>null);
      const [found,raw,store]=await Promise.all([dbSelect('parties',query,{signal:check}),rpc('report_party_statement',{p_business:biz,p_party:id,p_from:range.from,p_to:range.to},{signal:check}),issuerRequest]);
      if(!current(ctrl,id,range))return;
      const entry=Array.isArray(found)&&found.length===1&&found[0];
      if(!entry||entry.id!==id||entry.business_id!==biz||typeof entry.name!=='string'||!entry.name.trim()||!['customer','supplier','both'].includes(entry.party_type))throw Error('STATEMENT_PARTY_INVALID');
      const report=verifiedStatement(raw,id,range);party.selectedOptions[0].textContent=entry.name;party.dispatchEvent(new Event('selectionlabel'));onView?.(entry,range);const scopedStore=store&&(!store.business_id||store.business_id===biz)?store:null;
      const issuer={name:issuerOk(scopedStore?.store_name)?scopedStore.store_name:issuerOk(company.name)?company.name:null,phone:issuerOk(scopedStore?.phone)?scopedStore.phone:'',address:issuerOk(scopedStore?.address)?scopedStore.address:''};
      result={id,range,entry,report,issuer,note:typeof raw.note==='string'?raw.note:'',metadata:null,metadataPending:report.rows.length>0};phase='ready';paint();
      if(!result.metadataPending)return;
      const metadata=await readStatementMetadata(report.rows,{select:dbSelect,biz,party:id,signal:check});
      if(current(ctrl,id,range)){result.metadata=metadata.results;result.metadataPending=false;paint();}
    }catch{if(current(ctrl,id,range))reset('failed');}
  }
  root.append(...classicStatementControls({N,bind,party,from,to,quickDates:()=>PRESETS.map(([ar,fn],i)=>[String(i),T(ar,['Today','This week','This month','Last month','This year'][i]),fn]),reset:()=>reset(),run:runBtn,exportTrigger,out}),exportSheet,shareSheet);
  for(const field of [from,to,party])field.addEventListener('change',()=>reset(),{signal});
  window.addEventListener('offline',()=>reset('offline'),{signal});window.addEventListener('online',()=>reset(),{signal});
  window.addEventListener('hashchange',()=>{stopImage();closeShare();closeExport();life.abort();request?.abort();},{once:true,signal});
  window.addEventListener('mikyal:language',()=>{if(root.isConnected){stopImage();closeShare();closeExport();syncExports();}},{signal});
  window.addEventListener('syncstate',()=>{if(root.isConnected&&!allowed())reset('denied');},{signal});
  bind(paint);if(initialParty)setTimeout(()=>{if(usable())run();},0);else setTimeout(()=>{if(usable())paint();},0);return root;
}
const CLASSIC_COUNT_DISPOSITION=Object.freeze({adjust_stock:['تعديل المخزون','Stock adjustment'],unitemized_sales:['مبيعات غير مفصلة','Unitemized sales'],informational:['للعلم فقط','Informational only']});
const CLASSIC_PARTY_TYPES=Object.freeze({customer:['زبون','Customer'],supplier:['مورد','Supplier'],both:['زبون ومورد','Customer and supplier']});
const CLASSIC_MOVEMENT_TYPES=Object.freeze({opening:['رصيد افتتاحي','Opening stock'],purchase_receipt:['استلام مشتريات','Purchase receipt'],sale_issue:['صرف للبيع','Sale issue'],customer_return:['مرتجع زبون','Customer return'],purchase_return:['مرتجع شراء','Purchase return'],damage:['تالف','Damage'],stock_count_increase:['زيادة جرد','Count increase'],stock_count_decrease:['نقص جرد','Count decrease'],transfer_in:['تحويل وارد','Transfer in'],transfer_out:['تحويل صادر','Transfer out'],reversal:['عكس','Reversal'],cost_adjustment:['تسوية تكلفة','Cost adjustment'],reallocation_return:['إرجاع لإعادة التخصيص','Reallocation return'],reallocation_issue:['صرف بإعادة التخصيص','Reallocation issue']});
const CLASSIC_LEDGER_CHECKS=Object.freeze({trial_balance_diff:['فرق ميزان القيود','Trial balance difference'],inventory_gl:['المخزون في الدفتر','Inventory in the ledger'],inventory_movements:['قيمة حركات المخزون','Inventory movements value'],inventory_diff:['فرق المخزون','Inventory difference'],negative_batches:['دفعات برصيد سالب','Batches with negative stock'],ok:['الفحص سليم','Check passed']});

function reportTab(k,initialPeriod,{copy,biz,active}){
  const {node:N,text:T,bind}=copy;
  const from=h('input',{type:'date',id:'r-from',value:initialPeriod?.from||monthStart()}),to=h('input',{type:'date',id:'r-to',value:initialPeriod?.to||today()}),out=h('div',{id:'report-out','aria-live':'polite'});
  let rows=[],phase='idle',result=null,unitDetails=null,serial=0,request=null;
  let prod,f2,t2;
  const movementProducts=()=>cat.products.filter(p=>p.business_id===biz);
  if(k==='item')prod=sel(movementProducts().map(p=>[p.id,p.name]),'',{id:'r-prod',dir:'auto'});
  if(k==='compare'){f2=h('input',{type:'date',id:'r-from2',value:initialPeriod?.second?.from});t2=h('input',{type:'date',id:'r-to2',value:initialPeriod?.second?.to});}
  const summaryLabels=[['net_sales', ['صافي المبيعات',"Net sales"]], ['cogs', ['تكلفة البضاعة المباعة (FIFO + تسويات المواصلات)',"Cost of goods sold (FIFO plus transport adjustments)"]], ['gross_profit', ['مجمل الربح',"Gross profit"]], ['damage_and_count_loss', ['تالف وفروق جرد',"Damage and count differences"]], ['operating_expenses', ['مصاريف تشغيلية',"Operating expenses"]], ['salaries', ['رواتب',"Wages"]], ['transfer_fees', ['عمولات تحويل',"Transfer fees"]], ['supplier_discounts', ['خصومات موردين',"Supplier discounts"]], ['supplier_return_difference', ['فروق مرتجعات الموردين',"Supplier return differences"]], ['net_profit', ['صافي الربح',"Net profit"]], ['purchases', ['المشتريات',"Purchases"]], ['unitemized_pending_amount', ['مبيعات غير مفصلة معلّقة',"Pending unitemized sales"]], ['unitemized_cost_from_count', ['تكلفتها من الجرد',"Their cost from stock counts"]], ['unitemized_estimated_profit', ['ربحها التقديري (غير داخل في صافي الربح)',"Estimated profit (excluded from net profit)"]], ['stock_value_now', ['قيمة المخزون الآن',"Current inventory value"]], ['receivables', ['ديون الزبائن',"Customer receivables"]], ['payables', ['ديون الموردين',"Supplier payables"]], ['cash_total', ['إجمالي الصناديق',"Total cash accounts"]]];
  const hasRange=!['stock','debts','integrity'].includes(k);
  const enumName=(list,code)=>Object.hasOwn(list,code)?T(...list[code]):code;
  const checkValue=v=>typeof v==='boolean'?(v?T('نعم','Yes'):T('لا','No')):String(v);
  const notices={loading:['جارٍ جلب التقرير…','Fetching the report…'],offline:['اتصل بالإنترنت لعرض التقرير.','Connect to the internet to view the report.'],denied:['حسابك ما معه صلاحية لهالتقرير.','Your account does not have access to this report.'],failed:['ما قدرنا نتحقق من التقرير. حاول من جديد.','Could not verify the report. Try again.'],invalid:['تحقّق من الفترة والصنف المطلوبين.','Check the date range and selected product.']};
  function paint(){
    rows=[];
    if(!active()){out.replaceChildren(datedNotice(T(...notices.denied),'denied'));return;}
    if(!result){if(phase==='loading')out.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T(...notices[phase])),loadingSkeleton('report'));else out.replaceChildren(notices[phase]?datedNotice(T(...notices[phase]),phase):document.createTextNode(''));return;}
    const SUM=summaryLabels.map(([key,label])=>[key,T(...label)]);
    const empty=T('لا توجد بيانات','No data.');
    const tbl=(cols,data,presentation)=>{
      rows=[cols.map(c=>c[0]),...data.map(r=>cols.map(c=>{const v=c[1](r);return typeof v==='string'||typeof v==='number'?v:'';}))];
      return datedRecordTable({labels:rows[0],rows:rows.slice(1),empty,...presentation});
    };
    let el;
    if(k==='summary'){
      const r=result,net=T('صافي الربح','Net profit');
      const block=(heading,metrics,theme)=>datedPerformanceMetrics({heading,metrics,theme});
      el=h('div',{class:'rdp-results rdp-performance'},
        block(null,[[net,money(r.net_profit),Number(r.net_profit)<0?'arrow-down-left':'trending-up']],'hero'),
        block(T('نتائج الفترة','Period results'),[[T('صافي المبيعات','Net sales'),money(r.net_sales),'shopping-cart'],[T('مجمل الربح','Gross profit'),money(r.gross_profit),'trending-up'],[T('مصاريف تشغيلية','Operating expenses'),money(r.operating_expenses),'receipt']]),
        block(T('الأرصدة الحالية','Current balances'),[[T('قيمة المخزون','Inventory value'),money(r.stock_value_now),'package'],[T('ديون الزبائن','Customer receivables'),money(r.receivables),'users'],[T('ديون الموردين','Supplier payables'),money(r.payables),'users'],[T('إجمالي الصناديق','Total cash accounts'),money(r.cash_total),'wallet']]),
        tbl([[T('البند','Line item'),x=>x[1]],[T('القيمة','Value'),x=>Number(r[x[0]])]],SUM,{title:T('تفاصيل الملخص','Summary line items'),titleId:'rdp-summary-lines',primary:0,kind:null,precision:2}));
    }
    else if(k==='compare'){
      const r=result;
      const printScope=h('dl',{class:'rdp-comparison-print-scope'},[r.period1,r.period2].map((period,i)=>h('div',{},h('dt',{},i?T('الفترة الثانية','Second period'):T('الفترة الأولى','First period')),h('dd',{},h('bdi',{dir:'ltr'},period.from+' / '+period.to)))));
      const lines=tbl([[T('البند','Line item'),x=>x[1]],[T('الفترة 1','First period'),x=>Number(r.period1[x[0]])],[T('الفترة 2','Second period'),x=>Number(r.period2[x[0]])],[T('الفرق','Difference'),x=>Number(r.period1[x[0]])-Number(r.period2[x[0]])]],SUM,{title:T('تفاصيل المقارنة','Comparison line items'),titleId:'rdp-comparison-lines',primary:0,kind:null,precision:2});
      el=h('div',{},printScope,lines);
    }
    else if(k==='profit'){
      const d=result;
      el=h('div',{class:'rdp-results rdp-performance'},datedPerformanceMetrics({heading:T('ملخص ربح الأصناف','Product profit summary'),metrics:[[T('المبيعات','Sales'),money(sumBy(d,r=>r.sales)),'shopping-cart'],[T('التكلفة','Cost'),money(sumBy(d,r=>r.cogs)),'receipt'],[T('الربح','Profit'),money(sumBy(d,r=>r.profit)),'trending-up']]}),
        tbl([[T('الصنف','Product'),r=>r.name],[T('الكمية','Quantity'),r=>Number(r.qty_base)],[T('المبيعات','Sales'),r=>Number(r.sales)],[T('التكلفة','Cost'),r=>Number(r.cogs)],[T('الربح','Profit'),r=>Number(r.profit)],[T('الهامش','Margin'),r=>r.margin==null?'':(r.margin*100).toFixed(1)+'%']],d,{title:T('الربح لكل صنف','Profit by product'),titleId:'rdp-profit-products',primary:0,kind:'package'}));
    }
    else if(k==='stock'){
      const d=result;
      el=h('div',{class:'rdp-results rdp-performance'},datedPerformanceMetrics({heading:T('ملخص المخزون','Inventory summary'),metrics:[[T('قيمة المخزون','Inventory value'),money(sumBy(d,r=>r.value)),'layers'],[T('عدد الأصناف','Product count'),String(d.length),'package'],[T('تحت حد الطلب','At or below reorder level'),String(d.filter(r=>r.below_reorder).length),'receipt']]}),
        tbl([[T('الصنف','Product'),r=>r.name],[T('الكمية','Quantity'),r=>Number(r.qty_base)],[T('القيمة','Value'),r=>Number(r.value)],[T('متوسط التكلفة','Average cost'),r=>r.avg_unit_cost==null?'':Number(r.avg_unit_cost)],[T('تحت حد الطلب','At or below reorder level'),r=>r.below_reorder?T('نعم','Yes'):'']],d,{title:T('تفاصيل الأصناف','Product details'),titleId:'rdp-stock-products',primary:0,badges:[4]}));
    }
    else if(k==='debts'){
      const d=result;
      el=h('div',{class:'rdp-results rdp-performance'},datedPerformanceMetrics({heading:T('ملخص الأرصدة','Balances summary'),metrics:[[T('لنا عند الزبائن','Customer receivables'),money(sumBy(d,r=>Math.max(Number(r.balance),0))),'users'],[T('علينا للموردين','Supplier payables'),money(sumBy(d,r=>Math.max(-Number(r.balance),0))),'wallet']]}),
        tbl([[T('الطرف','Account'),r=>r.name],[T('النوع','Type'),r=>enumName(CLASSIC_PARTY_TYPES,r.type)],[T('الرصيد (موجب = مدين لنا)','Balance (positive means owed to us)'),r=>Number(r.balance)]],d,{title:T('الأرصدة حسب الطرف','Balances by account'),titleId:'rdp-account-balances',primary:0,kind:'users',badges:[1]}));
    }

    else if(k==='cash'){
      const d=result;
      const metrics=[[T('إجمالي الرصيد الختامي','Total closing balance'),money(sumBy(d,r=>r.closing)),'k-pos','wallet'],[T('داخل','Money in'),money(sumBy(d,r=>r.in)),'k-pos','trending-up'],[T('خارج','Money out'),money(sumBy(d,r=>r.out)),'k-neg','receipt']];
      const table=tbl([[T('الحساب','Account'),r=>r.name],[T('افتتاحي','Opening balance'),r=>Number(r.opening)],[T('داخل','Money in'),r=>Number(r.in)],[T('خارج','Money out'),r=>Number(r.out)],[T('ختامي','Closing balance'),r=>Number(r.closing)]],d,{title:T('أرصدة الصناديق','Balances by cash account'),titleId:'rdp-cash-ledger',primary:0,kind:'wallet'});
      el=datedFinanceResults({label:T('ملخص حركة الصناديق','Cash activity summary'),metrics,table});
    }
    else if(k==='expenses'){
      const d=result;
      const metrics=[[T('إجمالي المصاريف','Total expenses'),money(sumBy(d,r=>r.total)),'k-warn','receipt'],[T('عدد التصنيفات','Category count'),String(d.length),'k-info','layers']];
      const table=tbl([[T('التصنيف','Category'),r=>r.category],[T('الإجمالي','Total'),r=>Number(r.total)],[T('يضاف للتكلفة','Added to stock cost'),r=>r.landed?T('نعم','Yes'):'']],d,{title:T('المصاريف حسب التصنيف','Expenses by category'),titleId:'rdp-expense-categories',primary:0,kind:'receipt',badges:[2]});
      el=datedFinanceResults({label:T('ملخص المصاريف','Expense summary'),metrics,table});
    }
    else if (k === 'counts') {
      const r=result,countsTitle=T('الجرد','Stock counts'),damageTitle=T('التالف','Damage');
      const details=(entries,units,kind)=>entries.map((row,i)=>{const u=units?.[i];return datedLineDetails({base:u?.base,parts:u?.parts,unitCost:postedAverageBaseCost(row,kind,u?.zeroVerified),T});});
      const counts=tbl([[T('الرقم','Number'),x=>x.count_no],[T('التاريخ','Date'),x=>x.date],[T('الصنف','Product'),x=>x.product],[T('النظام','System quantity'),x=>Number(x.system)],[T('المعدود','Counted quantity'),x=>Number(x.counted)],[T('الفرق','Difference'),x=>Number(x.diff)],[T('التصنيف','Category'),x=>enumName(CLASSIC_COUNT_DISPOSITION,x.disposition)],[T('التكلفة','Cost'),x=>Number(x.cost)]],r.counts,{title:countsTitle,titleId:'rdp-counts',primary:2,kind:'clipboard-list',badges:[6],nowrap:[0,1],details:details(r.counts,unitDetails?.counts,'count')});
      // Preserve Classic export parity: the shared writer still receives the final table (Damage).
      const damage=tbl([[T('التاريخ','Date'),x=>x.date],[T('الصنف','Product'),x=>x.product],[T('الكمية','Quantity'),x=>Number(x.qty)],[T('السبب','Reason'),x=>x.reason],[T('التكلفة','Cost'),x=>Number(x.cost)]],r.damage,{title:damageTitle,titleId:'rdp-damage',primary:1,wide:[3],nowrap:[0],details:details(r.damage,unitDetails?.damage,'damage')});
      el=h('div',{class:'rdp-results'},counts,damage);
    }
    else if(k==='people'){
      const employeesTitle=T('العمال','Employees'),ownersTitle=T('الملاك','Owners');
      const employees=tbl([[T('العامل','Employee'),x=>x.name],[T('المستحق الآن','Amount owed now'),x=>Number(x.due_to_employee)],[T('استحقاق الفترة','Accrued in period'),x=>Number(x.period_accrued)],[T('مدفوع الفترة','Paid in period'),x=>Number(x.period_paid)]],result.employees,{title:employeesTitle,titleId:'rdp-employees',primary:0,kind:'users'});
      // Preserve Classic export parity: the last table, Owners, is the export.
      const owners=tbl([[T('المالك','Owner'),x=>x.name],[T('إيداعات','Contributions'),x=>Number(x.contributions)],[T('سحوبات','Withdrawals'),x=>Number(x.withdrawals)]],result.owners,{title:ownersTitle,titleId:'rdp-owners',primary:0,kind:'users'});
      el=h('div',{class:'rdp-results'},employees,owners);
    }
    else if(k==='item'){
      const r=result;
      // Opening quantity is displayed and printed, as before; exports contain the movement rows only.
      el=h('div',{class:'rdp-results rdp-performance'},datedPerformanceMetrics({metrics:[[T('الرصيد الافتتاحي','Opening quantity'),fmt(r.opening_qty,3),'package']]}),
        tbl([[T('التاريخ','Date'),x=>x.date],[T('النوع','Type'),x=>enumName(CLASSIC_MOVEMENT_TYPES,x.type)],[T('الكمية','Quantity'),x=>Number(x.qty)],[T('التكلفة','Cost'),x=>Number(x.cost)]],r.rows,{title:T('الحركات','Movements'),titleId:'rdp-movements',primary:1,nowrap:[0]}));
    }
    else if(k==='integrity'){
      const r=result;
      el=h('div',{class:'rdp-results'},classicIntegrityResult({ok:r.ok,T}),
        tbl([[T('الفحص','Check'),x=>enumName(CLASSIC_LEDGER_CHECKS,x[0])],[T('القيمة','Value'),x=>checkValue(x[1])]],Object.entries(r),{title:T('تفاصيل الفحص','Check details'),titleId:'rdp-check-details',primary:0,kind:null,nowrap:[1]}));
    }
    out.replaceChildren(el);
  }
  function clear(next='idle'){serial++;request?.abort();request=null;result=null;unitDetails=null;phase=next;paint();}
  async function run(){
    if(!active()){clear('denied');return;}
    if(!navigator.onLine){clear('offline');return;}
    const range=hasRange&&statementRange(from.value,to.value),second=k==='compare'&&statementRange(f2.value||from.value,t2.value||to.value);
    if(hasRange&&!range||k==='compare'&&!second||k==='item'&&!movementProducts().some(p=>p.id===prod.value)){clear('invalid');return;}
    const base={p_business:biz},period=range&&{...base,p_from:range.from,p_to:range.to};
    const [method,args]=({summary:['report_summary',period],compare:['report_period_comparison',second&&{...base,p_f1:range?.from,p_t1:range?.to,p_f2:second.from,p_t2:second.to}],profit:['report_profit_by_product',period],stock:['report_stock',{...base,p_warehouse:null}],debts:['report_debts',base],cash:['report_cash_movement',period],expenses:['report_expenses',period],counts:['report_counts_damage',period],people:['report_workers_owners',period],item:['report_item_movement',{...period,p_product:prod?.value}],integrity:['report_integrity_check',base]})[k];
    clear('loading');const seq=serial,controller=request=new AbortController();
    const current=()=>out.isConnected&&seq===serial&&active();
    try{const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),raw=await rpc(method,args,{signal});if(!current())return;
      if(!validClassicReport(k,raw,range,second,summaryLabels))throw Error('CLASSIC_REPORT_INVALID');
      result=raw;phase='ready';paint();
      if(k==='counts'){
        const details=await readCountDamageUnits(raw,{biz,range,select:dbSelect,signal,active:current}).catch(()=>null);
        if(current()&&details){unitDetails=details;paint();}
      }
    }catch{if(current())clear(navigator.onLine?'failed':'offline');}
  }
  const exportRows=(type)=>{
    if(!active()||phase!=='ready'||!rows.length)return toast(T('شغّل التقرير أولاً','Run the report first.'),'error',currentLanguage());
    const filename=T('تقرير','report')+'-'+k;
    download(`${filename}.${type}`,type==='csv'?toCsv(rows):toXlsx(rows,k));
  };
  const menu=classicReportExportMenu({N,exportRows,print:()=>{if(active())printPage();}});
  const life=new AbortController(),{signal}=life;
  prod?.addEventListener('change',()=>clear(),{signal});
  window.addEventListener('syncstate',()=>{if(out.isConnected&&!active())clear('denied');},{signal});
  window.addEventListener('hashchange',()=>{life.abort();request?.abort();},{once:true,signal});
  const dispose=bind(()=>{if(out.isConnected)paint();});
  const container=out;const observer=new MutationObserver(()=>{if(!container.isConnected){observer.disconnect();dispose();life.abort();request?.abort();}});
  setTimeout(()=>{const card=out.parentElement;if(card?.parentElement&&out.isConnected)observer.observe(card.parentElement,{childList:true});else{dispose();life.abort();}},0);
  if(k==='summary'||k==='compare')setTimeout(()=>{if(out.isConnected)run();},0);
  if(!hasRange)return classicSnapshotActions({N,run,menu,out});
  return datedActions({N,bind,from,to,product:prod,secondFrom:f2,secondTo:t2,quickDates:()=>PRESETS.map(([ar,fn],i)=>[String(i),T(ar,['Today','This week','This month','Last month','This year'][i]),fn]),onPeriodChange:()=>clear(),autoRunShortcut:k==='summary'||k==='compare',run,menu,out});
}

function validClassicReport(k,r,range,second,summary){
  const text=v=>typeof v==='string'&&!!v.trim(),number=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v));
  const keys=(r,ks)=>r&&ks.every(k=>number(r[k]));
  const list=(rs,fields,name)=>Array.isArray(rs)&&rs.every(x=>keys(x,fields)&&(!name||text(x[name])));
  const dated=(rs,fields,name)=>list(rs,fields,name)&&rs.every(x=>statementRange(x.date,x.date)&&x.date>=range.from&&x.date<=range.to);
  const sums=(x,p)=>x?.from===p?.from&&x?.to===p?.to&&keys(x,summary.map(([k])=>k));
  const checks={summary:()=>sums(r,range),compare:()=>sums(r?.period1,range)&&sums(r?.period2,second),profit:()=>list(r,['qty_base','sales','cogs','profit'],'name')&&r.every(x=>x.margin===null||number(x.margin)),stock:()=>list(r,['qty_base','value'],'name')&&r.every(x=>typeof x.below_reorder==='boolean'&&(x.avg_unit_cost===null||number(x.avg_unit_cost))),debts:()=>list(r,['balance'],'name')&&r.every(x=>Object.hasOwn(CLASSIC_PARTY_TYPES,x.type)),cash:()=>list(r,['opening','in','out','closing'],'name'),expenses:()=>list(r,['total'],'category')&&r.every(x=>typeof x.landed==='boolean'),counts:()=>dated(r?.counts,['system','counted','diff','cost'],'product')&&r.counts.every(x=>text(x.count_no)&&text(x.disposition))&&dated(r?.damage,['qty','cost'],'product')&&r.damage.every(x=>x.reason===null||typeof x.reason==='string'),people:()=>list(r?.employees,['due_to_employee','period_accrued','period_paid'],'name')&&list(r?.owners,['contributions','withdrawals'],'name'),item:()=>number(r?.opening_qty)&&dated(r?.rows,['qty','cost'],'type'),integrity:()=>typeof r?.ok==='boolean'&&keys(r,['trial_balance_diff','inventory_gl','inventory_movements','inventory_diff','negative_batches'])};
  return checks[k]();
}

// ---------------- لوحة التحكم / المزامنة / الإعدادات ----------------
async function syncView(ctx) {
  const [, ,path,kind,id]=location.hash.split('?')[0].split('/');
  if(path==='classic')return syncClassicView();
  const biz=B(),actor=getSession()?.user?.id,business=ctx.businesses.find(x=>x.id===biz);
  const active=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz;
  const perms=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms;
  const mayServer=()=>active()&&can(perms(),'users.manage');
  const mayAudit=()=>active()&&(can(perms(),'reports.view_cost')||mayServer());
  const mayTeam=()=>active()&&business?.roles?.includes('owner')===true;
  const mayInvoice=kind=>active()&&['sale','purchase'].includes(kind)&&(can(perms(),kind==='sale'?'sales.create':'purchases.create')||can(perms(),'reports.view')||can(perms(),'reports.view_cost'));
  if(!business||!active())return h('div',{},top(mkText('المزامنة','Sync')),h('p',{role:'alert'},mkText('ما قدرنا نتحقق من المنشأة والسجل.','Could not verify the business and log.')));
  return mountOperationLogs({onLanguage:(_lang,sheet)=>{sheet.close();window.dispatchEvent(new Event('mikyal:refresh-logs'));},ctx,business,actor,device:()=>SY.state.device,deviceBlocked:()=>SY.state.deviceBlocked,mode:['local','server','audit','personal','team','revisions'].includes(path)?path:'history',kind,id,active,mayAudit,mayServer,mayTeam,mayInvoice,read:rpc,select:dbSelect,local:SY.list,retry:SY.retry,applyTheme:()=>document.getElementById('themebtn')?.click()});
}
const logDate=(s,language)=>Number.isFinite(Date.parse(s))?new Date(s).toLocaleString(language==='en'?'en-GB':'ar'):'—';
const logDirection=s=>s?h('bdi',{dir:'auto'},s):'';
const logStates={pending:['معلّقة','Waiting to send'],sending:['قيد الإرسال','Sending'],processed:['تمت','Recorded by Mikyal'],conflict:['تعارض','Conflict'],rejected:['مرفوضة','Rejected'],discarded:['ملغاة','Discarded on this device'],queued:['وصلت، لم تُسجّل','Received, not recorded'],accepted:['مقبولة للإجراء','Accepted for processing']};
const logState=(key,T)=>Object.hasOwn(logStates,key)?T(...logStates[key]):logDirection(key);
async function syncClassicView() {
  const copy=workspaceLocale(),{node:N,text:T,bind}=copy,root=h('div',{class:'mk-workspace mk-classic-sync'}),box=h('div',{class:'mk-work-panel',id:'mk-classic-outbox'});
  const scope={actor:getSession()?.user?.id,business:B(),route:location.hash},device=SY.state.device;
  const matches=()=>!!scope.actor&&scope.actor===getSession()?.user?.id&&scope.business===B()&&scope.route===location.hash&&device===SY.state.device;
  const active=()=>matches()&&root.isConnected;
  let snap=null,job=0,busy=false;
  const language=()=>currentLanguage();
  const safeError=(o)=>{const local=o.error_code?logCopy('code',o.error_code,language()):null;return local&&local!==o.error_code?local:logDirection(o.error||o.error_code);};
  const liveRow=async o=>{if(!active())return null;const rows=await SY.list();return active()?rows.find(x=>x.op_id===o.op_id&&['conflict','rejected'].includes(x.status)):null;};
  const act=fn=>async ev=>{if(busy||!active())return;const button=ev.currentTarget;busy=true;let refresh=false;try{await fn();refresh=true;}catch{actionIssue(button,T('تعذّر تأكيد التغيير.','Could not confirm the change.'),T('راجع السجل قبل إعادة المحاولة.','Check the log before trying again.'));}finally{busy=false;if(refresh&&active())await load();}};
  const paint=()=>{
    if(!snap){box.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},T('جارٍ قراءة سجل الجهاز…','Reading this device’s log…')),loadingSkeleton('table'));return;}
    if(snap.error){box.replaceChildren(h('p',{role:'alert'},T('ما قدرنا نقرأ سجل هالجهاز.','Could not read this device’s log.')));return;}
    const {ops,c,last}=snap;
    box.replaceChildren(h('dl',{class:'mk-work-metrics'},[[T('معلّقة','Waiting to send'),c.pending],[T('فاشلة','Need review'),c.failed],[T('تمت','Recorded'),c.processed]].map(([name,num])=>h('div',{},h('dt',{},name),h('dd',{},String(num))))),
      h('div',{class:'mk-work-actions'},h('button',{type:'button',class:'btn',id:'sync-now',onclick:act(async()=>{if(!navigator.onLine){toast(T('المزامنة تحتاج إنترنت.','Connect to the internet to sync.'),'error',language());return;}await SY.flush();})},T('مزامنة الآن','Sync now'))),
      ...(last?[h('p',{class:'warn'},T('آخر خطأ: ','Last error: '),logDirection(last))]:[]),
      dataTable([[T('الوقت','Time'),o=>logDate(o.created_at,language())],[T('العملية','Operation'),o=>{
        const type=logCopy('type',o.type,language());return language()==='en'&&type!==o.type?h('span',{},type,o.label?h('small',{class:'mk-log-original'},logDirection(o.label)):null):logDirection(o.label||type);
      }],[T('الحالة','Status'),o=>h('span',{class:'badge '+o.status,dataset:{status:o.status}},logState(o.status,T))],
        [T('التفاصيل','Details'),o=>o.status==='processed'?logDirection(o.result?.doc_no):safeError(o)],
        ['',o=>['conflict','rejected'].includes(o.status)?h('div',{class:'mk-work-actions'},h('button',{type:'button',class:'btn sm mk-log-retry',onclick:act(async()=>{const live=await liveRow(o);if(live)await SY.retry(live);})},T('إعادة المحاولة','Retry')),
          h('button',{type:'button',class:'btn sm bad mk-log-discard',onclick:act(async()=>{if(!await liveRow(o))return;if(!await confirmBox(T('تجاهل هالعملية؟ ما رح تنعاد من هالجهاز.','Discard this operation? It won’t be retried from this device.'),{locale:language()}))return;const live=await liveRow(o);if(live)await SY.discard(live);})},T('تجاهل','Discard'))):null]],ops,{empty:T('لا توجد عمليات','No operations on this device.'),stack:true}));
  };
  const load=async()=>{const serial=++job;try{const ops=await SY.list();if(serial!==job||!matches())return;const c={pending:0,failed:0,processed:0};for(const o of ops){if(o.status==='pending'||o.status==='processed')c[o.status]++;else if(['conflict','rejected'].includes(o.status))c.failed++;}snap={ops,c,last:SY.state.lastError};}catch{if(serial!==job||!matches())return;snap={error:true};}paint();};
  root.append(workspaceHeading(N('مساحة العمل','Workspace'),N('المزامنة وسجل العمليات','Sync and operation history'),N('السجل القديم وإجراءات هذا الجهاز.','Classic log and sync actions for this device.'),'refresh-cw'),h('div',{class:'mk-work-actions'},h('a',{href:'#/sync/local',class:'btn sec'},N('إرسال هذا الجهاز','This device’s outbox'))),box);
  bind(paint);copy.mount(root);
  const life=new AbortController();window.addEventListener('hashchange',()=>life.abort(),{once:true,signal:life.signal});window.addEventListener('syncstate',()=>{if(active())void load();},{signal:life.signal});await load();return root;
}
function lazyCard(id,title,note,loader,render,copy,active){
  const {node:N,text:T,bind}=copy,body=h('div'),d=h('details',{class:'sect',id},h('summary',{},N(...title)),h('p',{class:'muted'},N(...note)),body);
  let state='idle',rows=null,error=null;
  const paint=()=>{
    if(state==='idle')return;
    if(!active()){rows=null;state='denied';body.replaceChildren(h('p',{role:'alert'},T('حسابك ما معه صلاحية قراءة هالسجل.','Your account cannot read this log.')));return;}
    if(state==='ready'){body.replaceChildren(render(rows));return;}
    if(state==='loading'){body.replaceChildren(h('p',{class:'muted',role:'status'},T('جارٍ التحميل…','Loading the log…')));return;}
    body.replaceChildren(h('p',{role:'alert',class:'muted'},error?.offline?T('هذا السجل يحتاج اتصالاً بالإنترنت','Connect to the internet to read this log.'):T('ما قدرنا نقرأ هالسجل.','Could not read this log.'),error?.message&&!error.offline?h('span',{class:'mk-log-original'},T('تفاصيل الخادم: ','Server details: '),logDirection(error.message)):null));
  };
  bind(paint);
  d.addEventListener('toggle',async()=>{
    if(!d.open)return;
    if(!active()){state='denied';paint();return;}
    if(state==='loading'||state==='ready')return;
    state='loading';error=null;paint();
    try{const next=await loader();if(!d.isConnected)return;if(!active()){state='denied';paint();return;}if(!Array.isArray(next))throw Error();rows=next;state='ready';paint();}catch(e){if(!d.isConnected)return;error=e;state='error';paint();}
  });
  return h('div',{class:'card'},d);
}
const serverLogCard=(copy,biz,active)=>lazyCard('server-log',['سجل المزامنة على الخادم','Server sync log'],['آخر العمليات الواردة من كل الأجهزة وحالتها (يشمل المرفوضة وسبب الرفض).','Latest operations received from all devices, including rejections and their reasons.'],()=>rpc('list_sync_log',{p_business:biz,p_limit:100}),rows=>{
  const {text:T}=copy,l=currentLanguage();return dataTable([[T('الوقت','Time'),r=>logDate(r.received_at,l)],[T('الجهاز','Device'),r=>logDirection(r.device)],[T('العملية','Operation'),r=>logDirection(logCopy('table',r.type,l))],[T('الحالة','Status'),r=>h('span',{class:'badge '+r.status},logState(r.status,T))],[T('السبب','Reason'),r=>logDirection(r.reason||r.error)]],rows,{empty:T('لا توجد عمليات','No operations received.'),stack:true});
},copy,active);
const auditCard=(copy,biz,active)=>lazyCard('audit-log',['سجل التدقيق','Audit log'],['العمليات الحساسة (عكس، تسوية، اختيار دفعة يدوياً، استيراد، إدارة المستخدمين) وبيظهر السبب إذا كان مسجّل. للقراءة فقط.','Sensitive actions, including reversals, settlements, manual batch selection, imports and user management. Includes a reason when recorded. Read only.'],()=>dbSelect('audit_logs',`business_id=eq.${biz}&order=occurred_at.desc&limit=100`),rows=>{
  const {text:T}=copy,l=currentLanguage();return dataTable([[T('الوقت','Time'),r=>logDate(r.occurred_at,l)],[T('الإجراء','Action'),r=>logDirection(logCopy('action',r.action,l))],[T('الجدول','Table'),r=>logDirection(logCopy('table',r.entity_table,l))],[T('السبب','Reason'),r=>logDirection(r.reason)]],rows,{empty:T('لا توجد سجلات','No audit entries.'),stack:true});
},copy,active);
function workspaceLocale(){
  const bindings=[],strings=new WeakMap(),attrs=new WeakMap();const text=(ar,en)=>mkText(ar,en);
  const bind=paint=>{bindings.push(paint);paint();return ()=>{const i=bindings.indexOf(paint);if(i>=0)bindings.splice(i,1);};};
  const node=(ar,en)=>{const n=document.createTextNode(text(ar,en));strings.set(n,[ar,en]);return n;};
  const attr=(el,key,ar,en)=>{const local=attrs.get(el)||[];local.push([key,ar,en]);attrs.set(el,local);el.setAttribute(key,text(ar,en));return el;};
  const mount=root=>{
    const paint=()=>{root.lang=currentLanguage();root.dir=root.lang==='en'?'ltr':'rtl';for(const update of bindings)update();const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);for(let n; (n=walk.nextNode());){const pair=strings.get(n);if(pair)n.data=text(...pair);for(const [key,ar,en] of attrs.get(n)||[])n.setAttribute(key,text(ar,en));}};
    paint();const initial=location.hash;const life=new AbortController();
    window.addEventListener('hashchange',()=>life.abort(),{once:true,signal:life.signal});
    window.addEventListener('mikyal:language',()=>{if(root.isConnected&&location.hash===initial)paint();else life.abort();},{signal:life.signal});
  };
  return {text,bind,node,attr,mount};
}
async function storeCard({node:N,bind,text:T},run){
  const c=await loadStore();const F=(id,v)=>h('input',{id,value:v??'',autocomplete:'off',dir:'auto'});
  const f={store_name:F('st-name',c.store_name),phone:F('st-phone',c.phone),address:F('st-addr',c.address),stamp_text:F('st-stamp',c.stamp_text),currency_symbol:F('st-cur',c.currency_symbol),invoice_footer:F('st-foot',c.invoice_footer)};
  bind(()=>f.invoice_footer.placeholder=T('شكراً لتعاملكم معنا','Thank you for shopping with us'));
  const th=toggle(N('الورق الحراري 80مم افتراضياً','Use 80 mm thermal paper by default'),{id:'st-thermal',checked:!!c.thermal_default});
  return h('div',{class:'card',id:'store-card'},h('h3',{},N('بيانات المحل على الفاتورة','Store details on invoices')),
    h('p',{class:'muted'},N('تظهر في الفواتير المطبوعة والمصدّرة والمشاركة (الاسم، الجوال، العنوان، الختم، العملة).','These details appear on printed, exported and shared invoices (store name, phone, address, stamp and currency).')),
    h('div',{class:'row'},field(N('اسم المحل','Store name'),f.store_name),field(N('الجوال','Phone'),f.phone),field(N('العنوان','Address'),f.address)),
    h('div',{class:'row'},field(N('نص الختم','Stamp text'),f.stamp_text),field(N('رمز العملة','Currency symbol'),f.currency_symbol),field(N('تذييل الفاتورة','Invoice footer'),f.invoice_footer)),h('div',{class:'mk-settings-store-actions'},th,
    h('button',{class:'btn',id:'store-save',onclick:run(async()=>{await saveStore({...Object.fromEntries(Object.entries(f).map(([k,i])=>[k,i.value])),thermal_default:th.input.checked});toast(T('حُفظت بيانات المحل','Store details saved'),'ok');})},N('حفظ','Save'))));
}
async function settings(ctx){
  const {doLogout}=await import('./app.js');const canU=can(ctx.perms,'users.manage');let members=null;
  if(canU&&navigator.onLine){try{const rows=await rpc('list_members',{p_business:B()});if(Array.isArray(rows))members=rows;}catch{}}
  const copy=workspaceLocale(),{node:N,text:T}=copy;
  const run=fn=>async ev=>{const button=ev.currentTarget;try{return await fn();}catch(e){actionIssue(button,e.offline?T('هالعملية بدها اتصال بالإنترنت.','This action needs an internet connection.'):T('ما قدرنا نتأكد من حفظ التغيير.','Could not confirm the settings change.'),e.offline?T('اتصل بالإنترنت وراجع الإعدادات قبل المحاولة.','Reconnect and check the settings before trying again.'):T('راجع الإعدادات والصلاحيات قبل المحاولة.','Check the current settings and your access before trying again.'));}};
  const ask=msg=>confirmBox(msg,{locale:currentLanguage()});
  const roles={owner:['مالك','Owner'],manager:['مدير','Manager'],cashier:['بائع','Cashier']};
  const email=h('input',{id:'m-email',type:'email',dir:'ltr',autocomplete:'off'});
  const role=sel([['cashier',N(...roles.cashier)],['manager',N(...roles.manager)]],'cashier',{id:'m-role'});
  const self=getSession()?.user?.id;
  const memberRows=members?(members.length?h('ul',{class:'mk-member-list'},members.map(m=>{
    const names=index=>m.roles.map(code=>Object.hasOwn(roles,code)?roles[code][index]:code).join(index?', ':'، ');
    return h('li',{},h('span',{class:'mk-member-icon','aria-hidden':'true'},iconEl('users')),
      h('div',{class:'mk-member-main'},h('bdi',{dir:'ltr'},m.email),h('span',{},N(names(0),names(1)),m.user_id===self?N(' · حسابك',' · Your account'):null)),
      h('span',{class:'mk-member-status',dataset:{active:String(m.active)}},m.active?N('نشط','Active'):N('موقوف','Disabled')),
      m.active&&m.user_id!==self?h('button',{type:'button',class:'btn sec bad',dataset:{user:m.user_id},onclick:async ev=>{
        const button=ev.currentTarget;
        if(!(await ask(T(`إيقاف المستخدم ${m.email}؟ لن يستطيع الدخول لهذه المنشأة، وتبقى سجلاته.`,`Disable ${m.email}? They will lose access to this business. Their records will be kept.`))))return;
        await run(async()=>{await rpc('deactivate_member',{p_business:B(),p_user:m.user_id});toast(T('أُوقف المستخدم','User disabled'),'ok');rerender();})({currentTarget:button});
      }},N('إيقاف','Disable')):null);
  })):h('p',{class:'muted'},N('ما في مستخدمين مسجّلين لهالمنشأة.','No users are registered for this business.'))):h('p',{role:'status'},navigator.onLine?N('ما قدرنا نتحقق من المستخدمين. حدّث الصفحة لتعيد المحاولة.','Could not verify users. Reload the page to retry.'):N('اتصل بالإنترنت لعرض المستخدمين.','Connect to the internet to see users.'));
  const add=h('button',{type:'button',class:'btn',id:'add-member',onclick:run(async()=>{
    await rpc('add_member',{p_business:B(),p_email:email.value,p_role_code:role.value});toast(T('أُضيف المستخدم','User added'),'ok');rerender();
  })},iconEl('plus'),N('إضافة مستخدم','Add user'));
  const membersPanel=canU?h('section',{class:'mk-work-panel',id:'mk-members'},sectionHead(N('المستخدمون','Users'),N('الأدوار وحالة الوصول لهالمنشأة.','Roles and access to this business.'),'users'),memberRows,
    h('details',{class:'mk-work-add',open:true},h('summary',{},N('إضافة مستخدم موجود','Add an existing user'),iconEl('chevron-down')),h('div',{class:'mk-work-fields'},field(N('بريد مستخدم مسجّل في النظام','Email of a registered user'),email),field(N('الدور','Role'),role)),add)):null;
  const biz=B(),start=location.hash;
  const logAccess=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms;
  const logScope=()=>!!self&&self===getSession()?.user?.id&&biz===B()&&start===location.hash;
  const mayServerLog=()=>logScope()&&can(logAccess(),'users.manage');
  const mayAuditLog=()=>logScope()&&(can(logAccess(),'users.manage')||can(logAccess(),'reports.view_cost'));
  const language=h('button',{type:'button',class:'btn sec mk-settings-language-switch',id:'settings-language',onclick:()=>useLanguage(currentLanguage()==='en'?'ar':'en')});
  copy.bind(()=>{
    language.lang=T('en','ar');language.textContent=T('EN','ع');
    language.setAttribute('aria-label',T('تبديل لغة التطبيق إلى الإنجليزية','Switch app language to Arabic'));
  });
  const languagePanel=h('section',{class:'mk-work-panel mk-settings-language','aria-labelledby':'mk-settings-language-title'},
    h('div',{class:'mk-settings-language-copy'},h('h2',{id:'mk-settings-language-title'},N('لغة التطبيق','App language')),h('p',{class:'muted'},N('العربية','English'))),language);
  const shopOwner=canU&&ctx.businesses.find(x=>x.id===biz)?.roles?.includes('owner')===true;
  const marginPanel=shopOwner?ownerMarginPanel({business:biz,lang:currentLanguage,read:rpc,active:logScope}):null;
  if(marginPanel)copy.bind(marginPanel.localize);
  const deviceRows=h('div',{class:'mk-work-device-rows','aria-live':'polite'});
  const deviceZone=ctx.businesses.find(x=>x.id===biz)?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lastDeviceTime=value=>{
    if(!value||!Number.isFinite(Date.parse(value)))return T('غير متوفر','Unavailable');
    const fmt=zone=>new Date(value).toLocaleString(T('ar','en-GB'),{timeZone:zone,timeZoneName:'short'});
    try{return fmt(deviceZone);}catch{return fmt('UTC');}
  };
  let busyDevices=false;
  const showDevices=h('button',{type:'button',class:'btn sec',onclick:()=>loadDevices()},N('اعرض الأجهزة المسجّلة','Show registered devices'));
  async function loadDevices(){
    if(!logScope()||busyDevices)return;busyDevices=true;const finish=actionBusy(showDevices);
    deviceRows.replaceChildren(h('p',{role:'status'},T('جارٍ قراءة الأجهزة…','Loading devices…')));
    try{
      const rows=await rpc('list_mikyal_devices_v1',{p_business:biz,p_team:shopOwner});
      if(!logScope())return;
      if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||!validPartyAccountId(x.id)||typeof x.active!=='boolean'))throw Error('DEVICE_LIST_UNVERIFIED');
      if(!rows.length)return deviceRows.replaceChildren(h('p',{role:'status'},T('ما في أجهزة مسجّلة.','No registered devices.')));
      deviceRows.replaceChildren(...rows.map(row=>{
        const identity=row.name||T('جهاز بلا اسم','Unnamed device');
        const current=row.id===SY.state.device;
        const stop=h('button',{type:'button',class:'btn sec bad',onclick:async ev=>{
          const b=ev.currentTarget;clearActionIssue(b);
          if(!logScope()||!(await ask(T('توقف مزامنة هذا الجهاز؟ العمليات المحفوظة عليه بتظل موجودة، بس ما بتنبعت. هاد مش تسجيل خروج عن بعد.','Stop this device from syncing? Saved work stays on it but will not send. This does not sign out the device.')))||!logScope())return;
          const end=actionBusy(b);
          try{
            const done=await rpc('revoke_mikyal_device_v1',{p_business:biz,p_device:row.id,p_current:SY.state.device||null});
            if(!logScope())return;
            if(done?.id!==row.id||!done.revoked_at||!Number.isFinite(Date.parse(done.revoked_at)))throw Error('DEVICE_STATUS_UNVERIFIED');
            if(current){SY.state.deviceBlocked=true;window.dispatchEvent(new CustomEvent('syncstate'));}
            await loadDevices();
          }catch{if(logScope())actionIssue(b,T('ما تأكّدنا من إيقاف الجهاز.','Could not confirm the device was disabled.'),T('حدّث القائمة قبل ما تعيد المحاولة.','Refresh the list before retrying.'));}
          finally{end?.();}
        }},T('أوقف المزامنة','Stop syncing'));
        return h('div',{class:'mk-work-member'},h('div',{},h('strong',{},identity),h('p',{class:'muted'},[current?T('هالجهاز','This device'):null,row.account||null,row.active?T('مسجّل','Registered'):T('موقوف','Disabled')].filter(Boolean).join(' · ')),h('p',{class:'muted'},T('آخر ظهور: ','Last seen: '),h('bdi',{},lastDeviceTime(row.last_seen)))),row.active?stop:null);
      }));
    }catch{if(logScope())deviceRows.replaceChildren(h('p',{role:'status'},T('ما قدرنا نتحقق من الأجهزة.','Could not verify the devices.')));}
    finally{busyDevices=false;finish?.();}
  }
  const work=h('div',{class:'mk-workspace mk-settings-workspace'},workspaceHeading(N('مساحة العمل','Workspace'),N('الإعدادات','Settings'),N('المستخدمون، بيانات الفاتورة وأدوات المنشأة.','Users, invoice details and business tools.'),'settings'),
    h('div',{class:'mk-settings-grid'},languagePanel,marginPanel?.panel,membersPanel,canU?await storeCard(copy,run):null,canU?saleSignatureCard(B(),copy):null,
      canU?serverLogCard(copy,biz,mayServerLog):null,(canU||can(ctx.perms,'reports.view_cost'))?auditCard(copy,biz,mayAuditLog):null,
      (can(ctx.perms,'catalog.manage')&&can(ctx.perms,'finance.manage')&&can(ctx.perms,'inventory.adjust'))?importCard(copy):null,
      h('section',{class:'mk-work-panel'},sectionHead(N('هالجهاز','This device'),null,'lock'),h('p',{},N('الجهاز: ','Device: '),h('bdi',{dir:'ltr'},SY.state.device||'—')),
        shopOwner?showDevices:null,shopOwner?deviceRows:null,
        h('button',{type:'button',class:'btn sec bad',id:'logout',onclick:async()=>{const c=await SY.counts(),waiting=c.pending+c.sending;if(waiting&&!(await ask(T(`توجد ${waiting} عملية لم تُرسل بعد؛ الخروج قد يفقدها إن مُسحت بيانات الجهاز. متابعة؟`,`${waiting} ${waiting===1?'operation has':'operations have'} not been sent yet. If this device’s data is cleared after you sign out, they could be lost. Continue?`))))return;doLogout();}},N('تسجيل الخروج','Sign out')))));
  copy.mount(work);return work;
}
// ---------------- كاشف الفواتير ----------------
async function invoices(ctx){
  const [path,query]=location.hash.split('?'),[, ,mode,type,id]=path.split('/'),params=new URLSearchParams(query||''),biz=B(),actor=getSession()?.user?.id;
  const scope=()=>!!actor&&getSession()?.user?.id===actor&&B()===biz;
  const permissions=()=>SY.state.pullAccess?.business===biz?SY.state.pullAccess.permissions:ctx.perms;
  const allowed=k=>scope()&&(can(permissions(),k==='sale'?'sales.create':'purchases.create')||can(permissions(),'reports.view')||can(permissions(),'reports.view_cost'));
  const business=ctx.businesses.find(x=>x.id===biz);
  const correction=['current','edit','history'].includes(mode);
  const kind=correction||mode==='classic'?type:Object.hasOwn(correctionKinds,mode)?mode:allowed('sale')?'sale':'purchase';
  if(!business||!Object.hasOwn(correctionKinds,kind)||!allowed(kind))return h('div',{},top(mkText("كاشف الفواتير","Invoice finder")),h('p',{role:'alert'},mkText("عرض هالفواتير يحتاج صلاحية.","Your account cannot view these invoices.")),allowed(kind==='sale'?'purchase':'sale')?h('a',{href:findPath(kind==='sale'?'purchase':'sale')},mkText("افتح نوع الفاتورة المتاح","Open the available invoice type")):h('a',{href:'#/dashboard'},mkText("رجوع للرئيسية","Back to Home")));
  if(mode==='classic')return invoicesClassic({biz,allowed,initialKind:kind,ctx,business});
  if(!/^[A-Z]{3}$/.test(business.currency||''))return h('div',{},top(mkText("كاشف الفواتير","Invoice finder")),h('p',{role:'alert'},mkText("ما قدرنا نتحقق من عملة الفواتير.","Could not verify the invoice currency.")));
  if(correction){
    if(!validPartyAccountId(id))return h('div',{},top(mkText('كاشف الفواتير','Invoice finder')),h('p',{role:'alert'},mkText('معرّف الفاتورة مش صحيح.','The invoice ID is invalid.')),h('a',{href:findPath(kind)},mkText('رجوع للفواتير','Back to invoices')));
    const ownSalesActions=k=>k==='sale'&&allowed(k)&&can(permissions(),'cashier.sales_actions')&&can(permissions(),'sync.use');
    const mayEdit=k=>ownSalesActions(k)||allowed(k)&&can(permissions(),'documents.edit')&&can(permissions(),k==='sale'?'sales.create':'purchases.create')&&can(permissions(),'sync.use');
    const canCost=()=>scope()&&can(permissions(),'reports.view_cost');
    const canFinance=()=>scope()&&can(permissions(),'finance.manage')&&can(permissions(),'documents.reverse');
    const canAllocation=()=>scope()&&['finance.manage','reports.view','reports.view_cost'].some(x=>can(permissions(),x));
    const existing=async (original,opId)=>{if(!scope())return null;const rows=await SY.list();return scope()?rows.find(o=>o.type===(kind==='sale'?'sale_edit':'purchase_edit')&&o.actor_id===actor&&o.device_id===SY.state.device&&o.payload?.invoice===original&&(opId?o.op_id===opId:['pending','sending','processed'].includes(o.status)||needsMarginReview(o)))||null:null;};
    return mountInvoiceCorrection({ctx,business,kind,id,mode,params,active:allowed,isCashier:()=>permissions().includes('cashier.workspace'),ownSalesActions:()=>ownSalesActions(kind),openOwnActions:(active,signal,refresh)=>showInvoice(id,'sale',refresh,{biz,classicLocale:currentLanguage(),active,signal}),retry:SY.retry,discard:SY.discard,device:()=>SY.state.device,mayEdit,canFinance,canCost,canAllocation,read:rpc,select:dbSelect,existing,submit:SY.submit,onLanguage:()=>window.dispatchEvent(new Event('mikyal:refresh-correction')),applyTheme:()=>document.getElementById('themebtn')?.click()});
  }
  return mountInvoiceFinder({onLanguage:()=>window.dispatchEvent(new Event('mikyal:refresh-finder')),ctx,business,active:allowed,allowed,kind,params,read:rpc,select:dbSelect,applyTheme:()=>document.getElementById('themebtn')?.click()});
}
async function invoicesClassic({biz,allowed,initialKind,ctx,business}) {
  const copy=workspaceLocale(),{node:N,text:T,attr:A,bind}=copy,initialHash=location.hash,life=new AbortController();
  let root;
  let kind=initialKind,paymentState='all',rows=[],state='loading',report=null,request,invoiceRequest,scanning;
  const active=()=>!life.signal.aborted&&location.hash===initialHash&&allowed(kind);
  const q=h('input',{id:'fnd-q',type:'search',autocomplete:'off',enterkeyhint:'search',dir:'auto'});
  A(q,'placeholder','رقم، باركود أو اسم','No., barcode or name');
  const from=h('input',{type:'date',id:'fnd-from',value:new Date(Date.now()-90*864e5).toISOString().slice(0,10)}),to=h('input',{type:'date',id:'fnd-to',value:today()});
  const box=h('div',{id:'fnd-list','aria-live':'polite'}),sum=h('div',{id:'fnd-sum'});
  const classicLink=finderAction(N('كاشف الفواتير الجديد','New invoice finder'),{href:findPath(kind),kind:'mcf-outline'});
  const st=r=>{const total=Number(r.total),outstanding=Number(r.outstanding);return outstanding<=0.005?'paid':outstanding>=total-0.005?'debt':'partial';};
  const states={paid:['مدفوعة','Paid in full','ok'],partial:['دفع جزئي','Partly unpaid','warn'],debt:['آجلة','Full amount unpaid','bad']};
  const open=r=>{
    if(!active()||state!=='ready'||!rows.includes(r))return;
    invoiceRequest?.abort();invoiceRequest=new AbortController();const current=kind,ctrl=invoiceRequest;
    return showInvoice(r.id,current,()=>load(),{biz,classicLocale:currentLanguage(),active:()=>active()&&kind===current&&ctrl===invoiceRequest,signal:ctrl.signal,onError:e=>toast(e?.offline?T('افتح تفاصيل الفاتورة وأنت متصل.','Connect to the internet to open the invoice.'):T('ما قدرنا نقرأ تفاصيل الفاتورة.','Could not read the invoice details.'),'error',currentLanguage())});
  };
  function draw(){
    root?.refreshFinderTypes();
    if(!active()){sum.replaceChildren();box.replaceChildren(finderNotice(T('عرض هالفواتير يحتاج صلاحية.','Your account cannot view these invoices.'),'denied'));return;}
    if(state!=='ready'){
      sum.replaceChildren();const msg=state==='loading'?T('جارٍ التحميل…','Loading invoices…'):state==='offline'?T('الكاشف يحتاج اتصالاً','Connect to the internet to find invoices.'):T('ما قدرنا نقرأ الفواتير.','Could not read the invoices.');
      if(state==='loading')box.replaceChildren(h('p',{role:'status',class:'mk-wireframe-status'},msg),loadingSkeleton('table'));else box.replaceChildren(finderNotice(msg,state,report?h('small',{class:'mk-log-original'},T('تفاصيل الخادم: ','Server details: '),logDirection(report)):null));return;
    }
    const text=norm(q.value),f=paymentState;
    const list=rows.filter(r=>(!text||norm(r.doc_no).includes(text)||norm(r.party||'').includes(text))&&(f==='all'||(f==='open'?st(r)!=='paid':st(r)===f)));
    const total=list.reduce((a,r)=>a+Number(r.total),0),out=list.reduce((a,r)=>a+Number(r.outstanding),0);
    sum.replaceChildren(classicFinderTotals({T,count:list.length,total:money(total),remaining:money(out)}));
    box.replaceChildren(classicFinderRows({rows:list,T,money,state:st,labels:states,open}));
  }
  async function load(){
    request?.abort();const ctrl=new AbortController();request=ctrl;rows=[];report=null;
    if(!active()){draw();return;}
    if(!navigator.onLine){state='offline';draw();return;}
    const type=kind,period={from:from.value||'2000-01-01',to:to.value||'2999-12-31'};state='loading';draw();
    const now=()=>active()&&kind===type&&request===ctrl&&!ctrl.signal.aborted;
    try{const result=await rpc('list_documents',{p_business:biz,p_kind:type,p_from:period.from,p_to:period.to,p_limit:500},{signal:ctrl.signal});if(!now())return;if(!Array.isArray(result))throw Error();rows=result;state='ready';draw();}
    catch(e){if(!now())return;state=e.offline?'offline':'error';report=e.offline?null:e.message;draw();}
  }
  async function go(code){
    const text=String(code||'').trim();if(!text||!active())return;const type=kind;q.value=text;
    if(!rows.some(r=>String(r.doc_no).toLowerCase()===text.toLowerCase())&&from.value>'2000-01-02'){from.value='2000-01-01';await load();}
    if(!active()||kind!==type||q.value!==text||state!=='ready')return;
    const hits=rows.filter(r=>String(r.doc_no).toLowerCase()===text.toLowerCase());draw();
    if(hits.length===1)void open(hits[0]);
    else if(!hits.length&&!rows.some(r=>norm(r.doc_no).includes(norm(text))||norm(r.party||'').includes(norm(text))))toast(T('لا توجد فاتورة بهذا الرقم/الباركود في الفترة المحددة','No invoice matches that number or barcode in the selected period.'),'error',currentLanguage());
  }
  const signal=life.signal;
  window.addEventListener('hashchange',()=>{life.abort();request?.abort();invoiceRequest?.abort();scanning?.abort();},{once:true,signal});
  window.addEventListener('offline',load,{signal});window.addEventListener('online',load,{signal});
  q.addEventListener('input',draw,{signal});from.addEventListener('change',load,{signal});to.addEventListener('change',load,{signal});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void go(q.value);}},{signal});
  const onKind=k=>{invoiceRequest?.abort();scanning?.abort();kind=k;classicLink.href=findPath(kind);return load();};
  const cam=cameraSupported()?A(finderAction('',{id:'fnd-cam',kind:'mcf-icon',glyph:'scan-barcode',click:()=>{
    if(!active())return;scanning?.abort();scanning=new AbortController();scanWithCamera(go,{signal:scanning.signal,locale:currentLanguage,show:v=>barcodeSheet(v,currentLanguage()),error:m=>toast(m,'error',currentLanguage())});
  }}),'aria-label','مسح باركود الفاتورة بالكاميرا','Scan invoice barcode'):null;
  bind(draw);
  root=classicFinderPaper({ctx,business,copy,applyTheme:()=>document.getElementById('themebtn')?.click(),kind:()=>kind,allowed,onKind,search:q,scan:cam,from,to,paymentState:()=>paymentState,onPaymentState:value=>{paymentState=value;draw();},modern:classicLink,sum,list:box});
  void load();
  return root;
}

export const views = { purchases, invoices, items, inventory, finance, reports, sync: syncView, settings };
