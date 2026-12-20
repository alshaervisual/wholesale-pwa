// استيراد مرن من شيت (xlsx أو CSV): اختيار الورقة وسطر العناوين، ربط الأعمدة، معاينة قابلة للتعديل، ثم تنفيذ ذرّي.
// الكتابة تمر عبر RPC import_opening_data الموجودة (فحص تجريبي ثم تنفيذ) — لا منطق محاسبي جديد: أصناف ووحداتها وباركوداتها + جرد افتتاحي بتكلفة.
// سعر الشراء لكل وحدة يُحفظ بعد الاستيراد عبر مسار الكتالوج العادي (product_units.default_purchase_price).
import { h, toast, errText, num, fmt, today, uuid } from './util.js';
import { field, confirmBox } from './ui.js';
import { sectionHead, metricRows, checkNotice } from './mikyal-workspace-ui.js';
import { readWorkbook, captureImportScope, sameImportScope } from './importer.js';
import { cat, loadCatalog } from './data.js';
import { rpc } from './api.js';
import * as SY from './sync.js';
import { get as localGet } from './idb.js';
const colName = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const colIdx = ref => { let n = 0; for (const c of ref.replace(/[0-9]/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const rowIdx = ref => parseInt(ref.replace(/[A-Z]/g, ''), 10) - 1;
const txt = v => v == null ? '' : (typeof v === 'number' ? String(v) : String(v)).replace(/\s+/g, ' ').trim();
const toNum = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : num(v); return Number.isFinite(n) ? n : NaN; };
const normName = s => String(s ?? '').replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();

function parseCsv(text) {
  const first = text.split('\n')[0] || ''; const d = [',', ';', '\t'].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === d) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); } return rows;
}
const gridOf = cells => { const g = []; let mc = 0; for (const [ref, v] of Object.entries(cells)) { const r = rowIdx(ref), c = colIdx(ref); (g[r] ||= [])[c] = v; mc = Math.max(mc, c + 1); } for (let r = 0; r < g.length; r++) g[r] ||= []; return { grid: g, cols: mc }; };

// الحقول التي يمكن ربطها بأعمدة، مع كلمات تخمين من عنوان العمود
const FIELDS = [
  { k: 'name', label: 'اسم الصنف', req: true, re: /اسم\s*الصنف|اسم\s*المنتج|^الصنف|^الاسم|\bname\b|item/i },
  { k: 'category', label: 'التصنيف', re: /تصنيف|فئة|قسم|category/i },
  { k: 'pack', label: 'اسم الوحدة الأكبر (كرتونة/علبة…)', re: /وحدة\s*الجرد|وحدة\s*الشراء|وحدة\s*العبوة|^الوحدة$|^وحدة$|unit/i },
  { k: 'contain', label: 'عدد الوحدات الصغيرة داخلها', re: /داخل\s*العبوة|عدد\s*الوحدات|معامل|يحتوي|contains|pack\s*size/i },
  { k: 'buy', label: 'سعر الشراء للعبوة (الوحدة الأكبر)', re: /سعر\s*الشراء|تكلفة|سعر\s*الجملة\s*للعبوة|buy|cost/i },
  { k: 'sale', label: 'سعر البيع للعبوة (الوحدة الأكبر)', re: /سعر\s*البيع|sale|sell|price/i },
  { k: 'bcPack', label: 'باركود العبوة', re: /باركود\s*(ال)?(عبوة|كرتونة|باكو)|^الباركود$|^باركود$|barcode/i },
  { k: 'bcSmall', label: 'باركود الوحدة الصغرى', re: /باركود\s*(ال)?(حبة|صغر|وحدة)/i },
  { k: 'qty', label: 'الكمية الموجودة (جرد)', re: /كمية\s*الجرد|^الكمية|المتبقي|الموجود|qty|quantity|stock/i }
];

// يبني صفاً قابلاً للتعديل من سطر الشيت
const buildRow = (grid, r, map, opt) => { const g = k => map[k] == null ? null : grid[r][map[k]];
  const R = { src: r + 1, include: true, name: txt(g('name')), category: txt(g('category')), pack: txt(g('pack')), contain: toNum(g('contain')), small: opt.small, buy: toNum(g('buy')), sale: toNum(g('sale')), bcPack: txt(g('bcPack')), bcSmall: txt(g('bcSmall')), qty: toNum(g('qty')) };
  return R; };

// تحويل الصفوف إلى حمولة RPC + قائمة مشاكل لكل صف
export function toPayload(rows, opt) {
  const products = [], stock = [], problems = []; const seen = new Set(), seenBc = new Set();
  rows.forEach((R, i) => { const P = []; R.problems = P; R.exists=false; if (!R.include) return;
    const key = normName(R.name); if (!key) { P.push('الاسم ناقص'); return; }
    if (seen.has(key)) P.push('اسم مكرر في الملف'); seen.add(key);
    if ((cat.allProducts || []).some(p => normName(p.name) === key)) { P.push('موجود مسبقاً في النظام — لن يُستورد (عدّل الاسم أو ألغِ التحديد)'); R.exists = true; }
    for (const [lbl, v] of [['العدد داخل العبوة', R.contain], ['سعر الشراء', R.buy], ['سعر البيع', R.sale], ['الكمية', R.qty]]) if (Number.isNaN(v) || (v != null && v < 0)) P.push(lbl + ' غير صالح');
    const twoUnits = R.pack && R.contain > 1 && R.small && normName(R.pack) !== normName(R.small);
    const units = [];
    const bcs = x => { const a = x ? [x] : []; for (const b of a) { if (seenBc.has(b)) P.push('باركود مكرر في الملف: ' + b); else if (cat.barcodes.some(c => c.barcode === b)) P.push('الباركود ' + b + ' موجود مسبقاً'); seenBc.add(b); } return a; };
    if (twoUnits) {
      units.push({ name: R.pack, conv_to_base: R.contain, price: R.sale ?? null, barcodes: bcs(R.bcPack) });
      units.push({ name: R.small, conv_to_base: 1, price: R.sale > 0 ? Math.round(R.sale / R.contain * 10000) / 10000 : null, barcodes: bcs(R.bcSmall) });
    } else units.push({ name: R.pack || R.small || 'حبة', conv_to_base: 1, price: R.sale ?? null, barcodes: bcs(R.bcPack || R.bcSmall) });
    R.units = units; R.conv = twoUnits ? R.contain : 1;
    R.buyBase = R.buy > 0 ? Math.round(R.buy / (twoUnits && !opt.qtyInSmall ? 1 : 1) / (twoUnits ? R.contain : 1) * 1e6) / 1e6 : null;
    if (R.qty > 0) { const qb = twoUnits && !opt.qtyInSmall ? R.qty * R.contain : R.qty; if (R.buyBase == null) P.push('الكمية موجودة لكن سعر الشراء ناقص (مطلوب لتقييم المخزون)'); else stock.push({ product: R.name, qty_base: qb, unit_cost_base: R.buyBase }); }
    if (!P.length || (P.length === 1 && R.exists)) { if (!R.exists) products.push({ name: R.name, category: R.category || null, units }); }
  });
  rows.forEach(R => { if (R.include && R.problems?.length && !(R.problems.length === 1 && R.exists)) problems.push(`الصف ${R.src} «${R.name || '—'}»: ${R.problems.join('، ')}`); });
  const names = new Set(products.map(p => p.name)); const stockOk = stock.filter(s => names.has(s.product));
  return { payload: { source_name: opt.fileName, opening_date: opt.date, products, opening_stock: stockOk }, problems };
}

const sha = async o => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(o))))].map(b => b.toString(16).padStart(2, '0')).join('');

export function sheetImport() {
  const st = { wb: null, sheets: [], sheet: '', grid: [], cols: 0, headRow: 1, map: {}, rows: [], fileName: '' };
  const root = h('div', { class: 'mk-work-panel mk-work-import', id: 'sheet-import' });
  const scope=captureImportScope(), active=()=>sameImportScope(scope,root);
  let ready=null, busy=false, edition=0, selecting=0;
  const lock=b=>{busy=b; root.inert=b;};
  const file = h('input', { type: 'file', id: 'si-file', accept: '.xlsx,.csv,.txt' });
  const body = h('div', { id: 'si-body' }); const out = h('div', { id: 'si-out', 'aria-live':'polite' });
  const invalidate=()=>{edition++; ready=null; out.querySelector('#si-server')?.remove();};
  const resetRows=()=>{invalidate(); st.rows=[]; out.replaceChildren();};
  const dateI = h('input', { type: 'date', id: 'si-date', value: today() });
  const smallI = h('input', { id: 'si-small', value: 'حبة', placeholder: 'مثال: حبة' });
  const qtyUnit = h('select', { id: 'si-qtyunit' }, h('option', { value: 'pack' }, 'الكمية بالوحدة الأكبر (العبوة)'), h('option', { value: 'small' }, 'الكمية بالوحدة الصغرى'));

  const loadFile = async () => {
    if (busy) return;
    const f = file.files[0], job=++selecting;
    resetRows(); body.replaceChildren(); st.wb=null; if(!f)return;
    st.fileName=f.name;
    try {
      const data=await f.arrayBuffer();
      const wb=/\.xlsx$/i.test(f.name) ? await readWorkbook(data) : {csv:parseCsv(new TextDecoder('utf-8').decode(data)),sheetNames:['CSV']};
      if(!active() || job!==selecting || file.files[0]!==f)return;
      st.wb=wb; st.sheets=wb.sheetNames;
      if(!st.sheets.length)throw new Error('لا توجد أوراق في الملف');
      await pickSheet(st.sheets.find(n => /جرد|أصناف|الأصناف|items|stock/i.test(n)) || st.sheets[0]).catch(e=>{if(active())toast('تعذّر فتح الورقة. '+errText(e),'error');});
    } catch (e) { if(active()&&job===selecting)toast('تعذّرت قراءة الملف: ' + errText(e), 'error'); }
  };
  const pickSheet = async name => {
    if(busy || !st.wb)return;
    const sel=++selecting, wb=st.wb;
    resetRows(); body.replaceChildren();
    let g;
    if(wb.csv){const grid=wb.csv.map(r=>r.map(c=>(c??'').trim()===''?undefined:c));g={grid,cols:grid.reduce((m,r)=>Math.max(m,r.length),0)};}
    else { try{g=gridOf((await wb.load(name))||{});}catch(e){if(active()&&sel===selecting)toast('تعذّرت قراءة الورقة. '+errText(e),'error');return;} }
    if(!active()||sel!==selecting)return;
    st.sheet=name; st.grid=g.grid; st.cols=g.cols;
    // سطر العناوين: أول سطر (ضمن 15) فيه 3 نصوص غير رقمية على الأقل
    let hr = 1, best = 0;   // أفضل سطر عناوين = الأكثر مطابقة لأسماء الحقول المعروفة (ضمن أول 40 سطراً)، وإلا أول سطر فيه 3 نصوص قصيرة
    for (let r = 0; r < Math.min(40, st.grid.length); r++) { const cells = (st.grid[r] || []).map(v => txt(v)).filter(t => t && t.length < 60 && isNaN(Number(t))); const sc = FIELDS.filter(f => cells.some(t => f.re.test(t))).length; if (sc > best) { best = sc; hr = r + 1; } }
    if (best < 2) for (let r = 0; r < Math.min(15, st.grid.length); r++) { const t = (st.grid[r] || []).filter(v => typeof v === 'string' && txt(v) && txt(v).length < 60 && isNaN(Number(v))).length; if (t >= 3) { hr = r + 1; break; } }
    st.headRow = hr; guess(); render();
  };
  const heads = () => Array.from({ length: st.cols }, (_, c) => ({ c, t: txt((st.grid[st.headRow - 1] || [])[c]) }));
  const guess = () => { st.map = {}; const used = new Set(); for (const f of FIELDS) { const hit = heads().find(x => x.t && !used.has(x.c) && f.re.test(x.t)); if (hit) { st.map[f.k] = hit.c; used.add(hit.c); } } };

  const render = () => {
    const hd = heads(); const opts = [['', '— لا تستورد —'], ...hd.filter(x => x.t).map(x => [String(x.c), `${colName(x.c)} — ${x.t}`])];
    const sheetSel = h('select', { id: 'si-sheet', onchange: e => pickSheet(e.target.value).catch(e=>{if(active())toast(errText(e),'error');}) }, st.sheets.map(n => h('option', { value: n, selected: n === st.sheet }, n)));
    const headI = h('input', { id: 'si-head', type: 'number', min: '1', max: '50', value: st.headRow, style: 'max-width:90px', onchange: e => { st.headRow = Math.max(1, +e.target.value || 1); resetRows(); guess(); render(); } });
    const mapGrid = h('div', { class: 'si-map' }, FIELDS.map(f => field(f.label + (f.req ? ' *' : ''), h('select', { class: 'si-col', dataset: { k: f.k }, onchange: e => { st.map[f.k] = e.target.value === '' ? null : +e.target.value; resetRows(); } }, opts.map(([v, t]) => h('option', { value: v, selected: String(st.map[f.k] ?? '') === v }, t))))));
    body.replaceChildren(h('section',{class:'mk-work-stage'},sectionHead('ربط أعمدة الملف','عدّل الحقول اللي بدك تستوردها. الحقل المميّز بنجمة إلزامي.','list'),
      h('div',{class:'mk-work-fields'},field('الورقة (الشيت)',sheetSel),field('رقم سطر العناوين',headI),field('اسم الوحدة الصغرى (ثابت)',smallI)),mapGrid,
      h('div',{class:'mk-work-fields'},field('تاريخ الجرد الافتتاحي',dateI),field('وحدة الكمية',qtyUnit)),
      h('button',{type:'button',class:'btn',id:'si-preview',onclick:preview},'معاينة وتعديل الصفوف')));
  };

  const drawRows = () => {
    invalidate();
    const opt = { small: smallI.value.trim() || 'حبة', date: dateI.value, qtyInSmall: qtyUnit.value === 'small', fileName: st.fileName };
    st.rows.forEach(r=>r.small=opt.small);
    const { payload, problems } = toPayload(st.rows, opt); st.payload = payload; st.problems = problems;
    const inc = st.rows.filter(r => r.include).length;
    const cell = (R, k, w = 90, t = 'text') => h('input', { class: 'si-in', dataset: { k }, type: t, style: `min-width:${w}px`, value: R[k] ?? '', oninput: e => { invalidate(); R[k] = t === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value; }, onchange: drawRows });
    const tbl = h('div', { class: 'tw stack mk-work-import-rows' }, h('table', { class: 'si-table' }, h('thead', {}, h('tr', {}, ['✓', 'سطر', 'الاسم', 'الوحدة الأكبر', 'داخلها', 'سعر الشراء', 'سعر البيع', 'باركود العبوة', 'باركود الصغرى', 'الكمية', 'ملاحظات'].map(t => h('th', {}, t)))),
      h('tbody', {}, st.rows.map(R => h('tr', { class: R.problems?.length ? (R.exists ? 'si-skip' : 'si-bad') : '', dataset: { src: R.src } },
        h('td', { dataset: { label: 'استيراد' } }, h('input', { type: 'checkbox', class: 'si-inc', checked: R.include, 'aria-label': 'استيراد السطر ' + R.src, onchange: e => { R.include = e.target.checked; drawRows(); } })), h('td', { dataset: { label: 'السطر' } }, String(R.src)),
        h('td', { dataset: { label: 'الاسم' } }, cell(R, 'name', 160)), h('td', { dataset: { label: 'الوحدة الأكبر' } }, cell(R, 'pack', 80)), h('td', { dataset: { label: 'داخلها' } }, cell(R, 'contain', 70, 'number')), h('td', { dataset: { label: 'سعر الشراء' } }, cell(R, 'buy', 80, 'number')), h('td', { dataset: { label: 'سعر البيع' } }, cell(R, 'sale', 80, 'number')),
        h('td', { dataset: { label: 'باركود العبوة' } }, cell(R, 'bcPack', 120)), h('td', { dataset: { label: 'باركود الصغرى' } }, cell(R, 'bcSmall', 120)), h('td', { dataset: { label: 'الكمية' } }, cell(R, 'qty', 70, 'number')), h('td', { class: 'u-hint', dataset: { label: 'ملاحظات' } }, (R.problems || []).join('، ')))))));
    const s = payload;
    const metrics=metricRows([['صفوف محددة',inc],['ستُنشأ أصناف',s.products.length],['بجرد افتتاحي',s.opening_stock.length],['مشاكل',problems.length]]);metrics.id='si-summary';
    out.replaceChildren(h('section',{class:'mk-work-stage'},sectionHead('مراجعة الصفوف','اختَر الصفوف المطلوبة وراجع القيم قبل فحص الخادم.','clipboard-list'),metrics,
      problems.length?h('ul',{class:'warn',id:'si-problems'},problems.slice(0,40).map(x=>h('li',{},x))):null,
      h('div',{class:'mk-work-actions'},h('button',{type:'button',class:'btn sec',onclick:()=>{st.rows.forEach(r=>r.include=true);drawRows();}},'تحديد الكل'),h('button',{type:'button',class:'btn sec',onclick:()=>{st.rows.forEach(r=>r.include=false);drawRows();}},'إلغاء الكل'),h('button',{type:'button',class:'btn sec',onclick:()=>{st.rows.forEach(r=>{if(r.problems?.length)r.include=false;});drawRows();}},'استبعاد الصفوف ذات المشاكل')),
      tbl,h('button',{type:'button',class:'btn',id:'si-check',disabled:!s.products.length||!!problems.length,onclick:check},'فحص مع الخادم (بلا كتابة)')));
  };
  const preview = () => {
    if (st.map.name == null) return toast('اربط عمود «اسم الصنف» أولاً', 'error');
    const opt = { small: smallI.value.trim() || 'حبة' }; const rows = [];
    for (let r = st.headRow; r < st.grid.length; r++) { const row = st.grid[r] || []; const nm = txt(row[st.map.name]); if (!nm) continue; rows.push(buildRow(st.grid, r, st.map, opt)); }
    if (!rows.length) return toast('لا صفوف تحت سطر العناوين', 'error'); st.rows = rows; drawRows();
  };
  const status=(msg,title)=>{out.querySelector('#si-server')?.remove();const node=h('section',{id:'si-server',class:'mk-work-check'},title?sectionHead(title,'المعلومات اللي فحصها الخادم، قبل أي كتابة.','clipboard-list'):null,msg?h('p',{role:'status'},msg):null);out.prepend(node);return node;};
  const errors = (list, id)=>list?.length?h('ul',{class:'warn',id},list.map(x=>h('li',{},x.message))):null;
  const check = async () => {
    if(busy || !active())return;
    if (!navigator.onLine) return toast('الاستيراد يحتاج اتصالاً بالإنترنت', 'error');
    const {payload,problems}=toPayload(st.rows,{small:smallI.value.trim()||'حبة',date:dateI.value,qtyInSmall:qtyUnit.value==='small',fileName:st.fileName});
    if(problems.length || !payload.products.length)return;
    if(!payload.opening_date)return toast('اختر تاريخ الجرد الافتتاحي أولاً','error');
    ready=null; const rev=edition; lock(true); status('جارٍ فحص الصفوف، بلا كتابة…');
    try {
      const p = {...payload,source_hash:await sha(payload)};
      if(!active()||rev!==edition)return;
      const r = await rpc('import_opening_data', { p_business:scope.business, p_payload:p, p_dry_run:true });
      if(!active()||rev!==edition)return;
      const box=status(null,'نتيجة فحص جدول الأصناف');
      box.append(metricRows([['الأصناف',r.summary.products],['الوحدات',r.summary.units],['الباركودات',r.summary.barcodes],['أسطر الجرد',r.summary.opening_stock_lines],['قيمة المخزون',r.summary.opening_stock_value==null?null:fmt(r.summary.opening_stock_value)]]));
      box.append(...[errors(r.warnings,'si-srv-warn'), errors(r.errors,'si-srv-err')].filter(Boolean));
      if(r.ok && !r.errors.length){
        ready={p,rev,rows:st.rows.filter(x=>x.include&&!x.exists&&x.buy>0).map(x=>({name:x.name,buy:x.buy,conv:x.conv,units:x.units.map(u=>({...u}))}))};
        box.append(checkNotice('si-ok','الفحص ناجح: لن يُكتب شيء قبل «تنفيذ الاستيراد».'),h('button',{type:'button',class:'btn',id:'si-run',onclick:run},'تنفيذ الاستيراد'));
      }
    } catch (e) { if(active())status('تعذّر فحص الصفوف. '+errText(e)); }
    finally {lock(false);}
  };
  const run = async () => {
    const a=ready;
    if(busy||!active()||!a||a.rev!==edition)return;
    lock(true);
    try {
      if(!(await confirmBox(`سيُنشأ ${a.p.products.length} صنف وجرد افتتاحي لـ ${a.p.opening_stock.length} صنف بتاريخ ${a.p.opening_date}. متابعة؟`))||!active()||ready!==a||edition!==a.rev)return;
      if(!navigator.onLine)return toast('الاستيراد يحتاج اتصالاً بالإنترنت','error');
      ready=null; status('جارٍ التنفيذ. انتظر نتيجة الخادم…');
      const r = await rpc('import_opening_data', {p_business:scope.business,p_payload:a.p,p_dry_run:false});
      if(!active())return;
      if(!r.ok){const box=status('رفض الخادم الاستيراد.');const list=errors(r.errors,'si-srv-err');if(list)box.append(list);return;}
      const done=h('p',{class:'ok',id:'si-done'},`أكد الخادم الاستيراد: ${r.summary.products} صنف، ${r.summary.units} وحدة، ${r.summary.barcodes} باركود، وجرد افتتاحي ${r.summary.opening_stock_lines} صنف.`);
      const foot=h('p',{role:'status'},a.rows.length?'جارٍ التحقق من أسعار الشراء…':'');
      out.replaceChildren(done,...[errors(r.warnings,'si-srv-warn'),a.rows.length?foot:null].filter(Boolean));body.replaceChildren();
      try {
        await SY.pull(); await loadCatalog();
        if(!active()||!a.rows.length)return;
        const ops=[]; let unmatched=0;
        for(const R of a.rows){
          const matches=(cat.allProducts||[]).filter(x=>x.business_id===scope.business&&x.name===R.name);
          const units=matches.length===1?(cat.unitsOf[matches[0].id]||[]):[];
          if(units.length!==R.units.length || !units.every((u,i)=>u.business_id===scope.business&&u.unit_name===R.units[i].name&&Number(u.conversion_to_base)===R.units[i].conv_to_base)){unmatched+=R.units.length;continue;}
          for(const u of units){
            if(!active())return;
            const val=Math.round(R.buy/R.conv*u.conversion_to_base*1e6)/1e6;
            ops.push(await SY.enqueue('upsert',{table:'product_units',row:{id:u.id,product_id:u.product_id,unit_name:u.unit_name,level_no:u.level_no,conversion_to_base:u.conversion_to_base,is_base:!!u.is_base,default_sale_price:u.default_sale_price??null,default_purchase_price:val}},'سعر شراء '+u.unit_name));
          }
        }
        await SY.flush();
        const results=await Promise.all(ops.map(o=>localGet('outbox',o.op_id)));
        if(!active())return;
        const confirmed=results.filter(o=>o?.status==='processed').length;
        const failed=results.filter(o=>['conflict','rejected'].includes(o?.status)).length;
        foot.textContent=`أسعار الشراء: ${confirmed} مؤكدة، ${results.length-confirmed-failed} بانتظار التأكيد، ${failed} لم تُقبل، ${unmatched} لم تطابق وحدة مؤكدة.`;
      } catch { if(active()&&a.rows.length)foot.textContent='الاستيراد مؤكد، لكن أسعار الشراء الافتراضية غير مؤكدة. راجع الأصناف وسجلّ هذا الجهاز.'; }
    } catch (e) {if(active())status(e.offline?'لم يصل تأكيد التنفيذ. افحص نفس الصفوف للتحقق قبل أي محاولة أخرى.':'تعذّر تأكيد الاستيراد. '+errText(e));}
    finally {lock(false);}
  };
  for(const input of [dateI,smallI,qtyUnit])input.addEventListener('change',()=>{if(!busy&&st.rows.length)drawRows();});
  file.addEventListener('change', loadFile);
  root.append(sectionHead('استيراد جدول الأصناف','نزّل الجدول كملف Excel أو CSV. بتختار الأعمدة والصفوف، وبتراجعها قبل ما تنحفظ. الأصناف الموجودة بتنترك زي ما هي، والفواتير ما بتتنقل.','download'),
    h('div',{class:'mk-work-fields'},field('ملف الشيت (.xlsx / .csv)',file)),body,out);
  return root;
}
