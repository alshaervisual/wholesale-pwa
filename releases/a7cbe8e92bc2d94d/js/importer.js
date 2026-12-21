// استيراد Excel v7.4 (قرار 5): الأصناف ووحداتها وباركوداتها والأرصدة الافتتاحية فقط — لا حركات ولا فواتير تاريخية.
// القراءة محلية بالكامل في المتصفح (ZIP + XML دون مكتبات)، ثم تُرسل حمولة منظَّمة إلى RPC import_opening_data (معاينة ثم تنفيذ ذرّي).
import { h, toast, errText, money } from './util.js';
import { field, confirmBox } from './ui.js';
import { sectionHead, metricRows, checkNotice } from './mikyal-workspace-ui.js';
import { rpc, getSession } from './api.js';
import * as SY from './sync.js';

// ---------- قراءة xlsx ----------
const u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true);
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw'); const w = ds.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
async function unzip(buf) {
  const d = new DataView(buf); let e = buf.byteLength - 22;
  while (e >= 0 && u32(d, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('الملف ليس xlsx صالحاً');
  const n = u16(d, e + 10); let p = u32(d, e + 16); const files = {}; const dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = u16(d, p + 10), csize = u32(d, p + 20), nl = u16(d, p + 28), xl = u16(d, p + 30), cl = u16(d, p + 32), lo = u32(d, p + 42);
    const name = dec.decode(new Uint8Array(buf, p + 46, nl)); p += 46 + nl + xl + cl;
    files[name] = { method, csize, lo };
  }
  const get = async name => {
    const f = files[name]; if (!f) return null;
    const nl = u16(d, f.lo + 26), xl = u16(d, f.lo + 28); const start = f.lo + 30 + nl + xl; const raw = new Uint8Array(buf, start, f.csize);
    const bytes = f.method === 0 ? raw : await inflateRaw(raw); return dec.decode(bytes);
  };
  return { get, has: n => !!files[n] };
}
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const colNum = ref => { let n = 0; for (const c of ref.replace(/[0-9]/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n; };
export async function readWorkbook(buf) {
  const z = await unzip(buf);
  const wb = xml(await z.get('xl/workbook.xml')), rels = xml(await z.get('xl/_rels/workbook.xml.rels'));
  const relMap = {}; for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
  const sst = []; if (z.has('xl/sharedStrings.xml')) for (const si of xml(await z.get('xl/sharedStrings.xml')).getElementsByTagName('si')) sst.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
  const sheets = {};
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let target = relMap[rid]; target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    sheets[s.getAttribute('name')] = { target, cells: null };
  }
  const load = async name => {
    const sh = sheets[name]; if (!sh) return null; if (sh.cells) return sh.cells;
    const doc = xml(await z.get(sh.target)); const cells = {};
    for (const c of doc.getElementsByTagName('c')) {
      const ref = c.getAttribute('r'), t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
      let val = null;
      if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (v) val = t === 's' ? sst[+v.textContent] : (t === 'str' || t === 'e' || t === 'b') ? v.textContent : (v.textContent === '' ? null : Number(v.textContent));
      if (val !== null && val !== '') cells[ref] = val;
    }
    sh.cells = cells; return cells;
  };
  return { sheetNames: Object.keys(sheets), load };
}
const serialToIso = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10);
const text = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
const numv = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };

// ---------- تحويل أوراق v7.4 إلى حمولة ----------
export async function buildPayload(buf, fileName, openingDateOverride, issue=(ar)=>ar) {
  const wb = await readWorkbook(buf); const problems = []; const warn = [];
  const need = ['الأصناف', 'الزبائن', 'الموردين', 'العمال', 'الصناديق', 'جرد_فعلي'];
  for (const n of need) if (!wb.sheetNames.includes(n)) problems.push(issue(`الورقة «${n}» غير موجودة: هذا ليس ملف النظام v7.4`,`Required sheet "${n}" is missing. This is not a v7.4 workbook.`));
  if (problems.length) return { payload: null, problems, warn };
  const S = {}; for (const n of need) S[n] = await wb.load(n);
  const rows = (sheet, from, to, keyCol = 'A') => { const out = []; for (let r = from; r <= to; r++) if (text(S[sheet][keyCol + r]) !== '') out.push(r); return out; };
  const cell = (sheet, col, r) => S[sheet][col + r];

  // الأصناف: D/F/H/J أسماء الوحدات، E/G/I «تحتوي كم من التالية»، K..N أسعار، O حد الطلب (بالوحدة 1)، Q..T باركودات
  const products = []; const conv = {}; // اسم الصنف → معاملات الوحدات
  const UN = ['D', 'F', 'H', 'J'], CT = ['E', 'G', 'I'], PR = ['K', 'L', 'M', 'N'], BC = ['Q', 'R', 'S', 'T'];
  for (const r of rows('الأصناف', 6, 305)) {
    const name = text(cell('الأصناف', 'A', r)); const names = UN.map(c => text(cell('الأصناف', c, r)));
    const used = names.map((x, i) => x ? i : -1).filter(i => i >= 0);
    if (!used.length) { problems.push(issue(`الصنف «${name}» (الصف ${r}): لا وحدة محددة`,`Product "${name}" (row ${r}): no unit specified.`)); continue; }
    if (used.some((x, i) => x !== i)) { problems.push(issue(`الصنف «${name}» (الصف ${r}): الوحدات غير متتالية (فراغ بين وحدتين)`,`Product "${name}" (row ${r}): fill the gap between units.`)); continue; }
    const cv = new Array(used.length).fill(1); let ok = true;
    for (let k = used.length - 2; k >= 0; k--) { const c = numv(cell('الأصناف', CT[k], r)); if (!(c > 0)) { problems.push(issue(`الصنف «${name}» (الصف ${r}): «تحتوي كم من ${names[k + 1]}» ناقص أو غير صالح`,`Product "${name}" (row ${r}): the number of "${names[k + 1]}" per unit is missing or invalid.`)); ok = false; break; } cv[k] = c * cv[k + 1]; }
    if (!ok) continue;
    const reorderU1 = numv(cell('الأصناف', 'O', r));
    const units = used.map((i, k) => { const p = numv(cell('الأصناف', PR[i], r)); const b = text(cell('الأصناف', BC[i], r));
      if (Number.isNaN(p)) problems.push(issue(`الصنف «${name}»: سعر بيع «${names[i]}» غير صالح`,`Product "${name}": the selling price for "${names[i]}" is invalid.`));
      return { name: names[i], conv_to_base: cv[k], price: p == null || Number.isNaN(p) ? null : p, barcodes: b ? [b] : [] }; });
    conv[name] = cv;
    products.push({ name, category: text(cell('الأصناف', 'B', r)) || null, brand: text(cell('الأصناف', 'C', r)) || null, notes: text(cell('الأصناف', 'P', r)) || null,
      reorder_level_base: reorderU1 > 0 ? reorderU1 * cv[0] : 0, units });
  }
  const party = (sheet, last) => rows(sheet, 6, last).map(r => { const bal = numv(cell(sheet, 'C', r));
    if (Number.isNaN(bal)) problems.push(issue(`${sheet} الصف ${r}: الرصيد السابق غير صالح`,`Sheet "${sheet}", row ${r}: the previous balance is invalid.`));
    return { name: text(cell(sheet, 'A', r)), phone: text(cell(sheet, 'B', r)) || null, opening_balance: bal || 0, notes: text(cell(sheet, 'D', r)) || null }; });
  const customers = party('الزبائن', 305), suppliers = party('الموردين', 155);
  const employees = rows('العمال', 6, 45).map(r => ({ name: text(cell('العمال', 'A', r)), role: text(cell('العمال', 'B', r)) || null, salary: numv(cell('العمال', 'C', r)) || 0, opening_balance: numv(cell('العمال', 'D', r)) || 0 }));
  const cash_accounts = rows('الصناديق', 6, 15).map(r => { const n = text(cell('الصناديق', 'A', r)); const b = numv(cell('الصناديق', 'B', r));
    if (Number.isNaN(b)) problems.push(issue(`الصندوق «${n}»: الرصيد الافتتاحي غير صالح`,`Cash account "${n}": the opening balance is invalid.`));
    return { name: n, type: /بنك|bank/i.test(n) ? 'bank' : /محفظة|جوال|wallet/i.test(n) ? 'wallet' : 'cash', opening_balance: b || 0 }; });

  // الجرد الافتتاحي: صفوف «افتتاحي» فقط (الجرد الدوري حركة تاريخية فلا يُستورد)
  const stock = {}; let skippedPeriodic = 0;
  for (const r of rows('جرد_فعلي', 6, 605, 'C')) {
    const type = text(cell('جرد_فعلي', 'D', r)); const pn = text(cell('جرد_فعلي', 'C', r));
    if (type !== 'افتتاحي') { skippedPeriodic++; continue; }
    const cv = conv[pn]; if (!cv) { problems.push(issue(`جرد افتتاحي لصنف غير موجود في ورقة الأصناف: «${pn}» (الصف ${r})`,`Opening count for product "${pn}" (row ${r}): this product is not on the products sheet.`)); continue; }
    const counts = ['E', 'F', 'G', 'H'].map(c => numv(cell('جرد_فعلي', c, r)) || 0);
    if (counts.every(x => x === 0) && numv(cell('جرد_فعلي', 'I', r))) { warn.push(issue(`«${pn}» (الصف ${r}): الجرد بعدد مسح الباركود فقط — لم يُستورد، أدخله يدوياً`,`"${pn}" (row ${r}): a barcode scan count alone was not imported. Enter the count manually.`)); continue; }
    const qty = counts.reduce((a, c, k) => a + (k < cv.length ? c * cv[k] : 0), 0);
    const c1 = numv(cell('جرد_فعلي', 'J', r));
    if (qty > 0 && (!Number.isFinite(c1) || c1 < 0)) { problems.push(issue(`جرد افتتاحي «${pn}» (الصف ${r}): تكلفة الوحدة 1 مطلوبة`,`Opening count for "${pn}" (row ${r}): unit 1 cost is required.`)); continue; }
    if (stock[pn]) { problems.push(issue(`جرد افتتاحي مكرر للصنف «${pn}» (الصف ${r}): اجمعه في صف واحد`,`Duplicate opening count for "${pn}" (row ${r}). Combine the counts into one row.`)); continue; }
    stock[pn] = { product: pn, qty_base: qty, unit_cost_base: qty > 0 ? c1 / cv[0] : null };
  }
  if (skippedPeriodic) warn.push(issue(`${skippedPeriodic} صف جرد دوري لم يُستورد (حركات تاريخية)`,`Skipped ${skippedPeriodic} ${skippedPeriodic===1?"periodic count row":"periodic count rows"} because ${skippedPeriodic===1?'it is a historical movement':'they are historical movements'}.`));
  const d = numv(S['جرد_فعلي'].B3); let opening_date = openingDateOverride || (typeof d === 'number' && d > 20000 ? serialToIso(d) : (/^\d{4}-\d{2}-\d{2}/.test(text(S['جرد_فعلي'].B3)) ? text(S['جرد_فعلي'].B3).slice(0, 10) : ''));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
  return { payload: { source_hash: hash, source_name: fileName, opening_date, products, customers, suppliers, employees, cash_accounts, opening_stock: Object.values(stock) }, problems, warn };
}

// ---------- الشاشة ----------
export const captureImportScope = () => ({ actor:getSession()?.user?.id, business:SY.state.business, route:location.hash });
export const sameImportScope = (a, root) => !!a.actor && !!a.business && a.actor === getSession()?.user?.id && a.business === SY.state.business && a.route === location.hash && root.isConnected;
export function importCard({node:N,text:T}) {
  const file = h('input', { type: 'file', id: 'imp-file', accept: '.xlsx' }); const date = h('input', { type: 'date', id: 'imp-date' });
  const out = h('div', { id: 'imp-out', 'aria-live':'polite' }); let current = null, busy = false;
  const root = h('div', { class:'mk-work-panel mk-work-import', id:'import-card' }), scope = captureImportScope();
  const active = () => sameImportScope(scope, root);
  const notify=(ar,en,kind)=>toast(T(ar,en),kind,T('ar','en'));
  const serverIssues=items=>items.length?h('div',{class:'mk-import-server-issues'},h('p',{class:'muted'},N('تفاصيل الخادم (النص الأصلي).','Details from the server (original text).')),show('err',items)):null;
  const show = (kind, items) => items.length ? h('ul', { class: kind === 'err' ? 'warn' : 'muted', dataset: { kind } }, ...items.map(x => h('li', {}, Array.isArray(x)?N(...x):h('bdi',{dir:'auto'},typeof x==='string'?x:x.message)))) : null;
  const summaryTable=s=>{
    const metrics=metricRows([[N('الأصناف','Products'),s.products],[N('الوحدات','Units'),s.units],[N('الباركودات','Barcodes'),s.barcodes],[N('الزبائن','Customers'),s.customers],[N('الموردون','Suppliers'),s.suppliers],[N('العمال','Employees'),s.employees],[N('الصناديق','Cash accounts'),s.cash_accounts],[N('أسطر الجرد','Opening count rows'),s.opening_stock_lines],[N('قيمة المخزون','Stock value'),s.opening_stock_value==null?null:money(s.opening_stock_value)]],N('غير متاح','Not available'));metrics.id='imp-summary';return metrics;
  };
  const lock = state => { busy = state; [file,date,checkBtn,root.querySelector('#imp-run')].filter(Boolean).forEach(x=>x.disabled=state); };
  const changed = () => { if(!current && !out.children.length)return; current = null; out.replaceChildren(h('p',{class:'muted'}, N('تغيّر الملف أو التاريخ. افحص الملف مرة ثانية قبل التنفيذ.','The file or date changed. Check the file again before importing.'))); };
  file.addEventListener('change',changed); date.addEventListener('input',changed);
  const check = async () => {
    if (busy || !active()) return;
    out.replaceChildren(); current = null; const f = file.files[0]; if (!f) return notify('اختر ملف Excel','Choose an Excel workbook.','error');
    if (!navigator.onLine) return notify('الاستيراد يحتاج اتصالاً بالإنترنت','Import requires an internet connection.','error');
    lock(true); out.replaceChildren(h('p',{class:'muted'},N('جارٍ فحص الملف، بلا كتابة…','Checking the file. Nothing will be written…')));
    try {
      const dateInput = date.value;
      const { payload, problems, warn } = await buildPayload(await f.arrayBuffer(), f.name, dateInput, (ar,en)=>[ar,en]);
      if (!active()) return;
      if (!payload || problems.length) { out.replaceChildren(show('err', problems)); return; }
      const r = await rpc('import_opening_data', { p_business: scope.business, p_payload: payload, p_dry_run: true });
      if (!active() || file.files[0] !== f || date.value !== dateInput) return;
      if (!date.value && payload.opening_date) date.value = payload.opening_date;
      const review=h('section',{class:'mk-work-check'},sectionHead(N('نتيجة فحص الأرصدة','Opening balance check'),N('قراءة من الخادم، بدون تسجيل.','Checked by the server. Nothing was written.'),'clipboard-list'),summaryTable(r.summary),serverIssues(r.errors),show('warn',[...warn,...r.warnings.map(w=>w.message)]));
      if(r.ok&&!r.errors.length){current={payload,file:f,date:date.value};review.append(checkNotice('imp-ok',N('الفحص ناجح: لن يُكتب شيء قبل أن تضغط «تنفيذ الاستيراد».','Check passed. Nothing will be written until you choose Run import.')),h('button',{type:'button',class:'btn',id:'imp-run',disabled:true,onclick:run},N('تنفيذ الاستيراد','Run import')));}
      else review.append(h('p',{class:'bad',id:'imp-blocked'},N('لا يمكن الاستيراد قبل إصلاح الأخطاء أعلاه في الملف.','The server did not clear this workbook for import. Review the details above.')));
      out.replaceChildren(review);
    } catch (e) { if(active()) out.replaceChildren(h('p',{class:'bad',role:'alert'},N('ما قدرنا نفحص الملف. ','Could not check the workbook. '),h('bdi',{dir:'auto'},errText(e)))); }
    finally { lock(false); }
  };
  const run = async () => {
    const snap = current;
    if (busy || !snap || !active() || file.files[0] !== snap.file || date.value !== snap.date) return;
    lock(true);
    try {
      if (!(await confirmBox(h('span',{},T('سيتم استيراد «','Import "'),h('bdi',{},snap.file.name),T('» بتاريخ ','" once with opening date '),h('bdi',{dir:'ltr'},snap.payload.opening_date),T(' مرة واحدة. متابعة؟','?')),{locale:T('ar','en')})) || !active() || current !== snap || file.files[0] !== snap.file || date.value !== snap.date) return;
      if (!navigator.onLine) return notify('الاستيراد يحتاج اتصالاً بالإنترنت','Import requires an internet connection.','error');
      current = null;
      out.replaceChildren(h('p',{class:'muted'},N('جارٍ التنفيذ. انتظر نتيجة الخادم…','Importing. Waiting for confirmation from the server…')));
      const r = await rpc('import_opening_data', { p_business:scope.business, p_payload:snap.payload, p_dry_run:false });
      if (!active()) return;
      if (!r.ok) { out.replaceChildren(...[serverIssues(r.errors), h('p',{class:'bad'},N('رفض الخادم الاستيراد.','The server rejected the import.'))].filter(Boolean)); return; }
      out.replaceChildren(h('p', { class: 'ok', id: 'imp-done' }, N('تم الاستيراد بنجاح','Import complete.')), summaryTable(r.summary)); notify('تم الاستيراد','Import complete.','ok');
      await SY.pull().catch(() => {});
    } catch (e) { if(active()) out.replaceChildren(h('p',{class:'bad',role:'alert'}, e.offline ? N('لم يصل تأكيد التنفيذ. افحص نفس الملف مرة ثانية للتحقق قبل إعادة المحاولة.','The server did not confirm the import. Check the same file again before trying to import it.') : [N('ما قدرنا نؤكد التنفيذ. ','Could not confirm the import. '),h('bdi',{dir:'auto'},errText(e))])); }
    finally { lock(false); }
  };
  const checkBtn = h('button', { type:'button', class: 'btn', id: 'imp-check', onclick: check }, N('فحص الملف','Check file'));
  root.append(sectionHead(N('استيراد الأرصدة الافتتاحية','Import opening balances'),N('ملف Excel v7.4 للأصناف والوحدات والباركودات وأرصدة الجهات والصناديق والمخزون. ما بيستورد فواتير أو حركات قديمة.','Use the Excel v7.4 workbook for products, units, barcodes and opening balances for contacts, cash accounts and inventory. It does not import past invoices or transactions.'),'download'),
    h('div',{class:'mk-work-fields'},field(N('ملف v7.4 (.xlsx)','v7.4 workbook (.xlsx)'),file),field(N('تاريخ الأرصدة الافتتاحية','Opening balance date'),date)),checkBtn,out);
  return root;
}
