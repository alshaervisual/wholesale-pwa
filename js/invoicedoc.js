import {actionIssue} from './mikyal-action-feedback.js';
// مستند الفاتورة: عرض مطبوع (A4 أو حراري 80مم) بترويسة المحل وباركود CODE128 وختم، مع طباعة وPDF وPNG ومشاركة وواتساب وSMS وبريد ونسخ وتصدير Excel/CSV.
// بلا مكتبات خارجية (يعمل دون اتصال): الصورة تُرسم على canvas، والـPDF يُبنى من صورة JPEG داخل ملف PDF بسيط.
// فواتير البيع تعرض أسعار البيع فقط — لا تكلفة ولا ربح في أي مخرج.
import { h, money, fmt, toast, errText } from './util.js';
import { modal } from './ui.js';
import { toXlsx, toCsv, download } from './export.js';
import { rpc } from './api.js';
import * as SY from './sync.js';
import { currentLanguage, mkText } from './mikyal-more.js';
import { iconEl } from './icons.js';
import { stampCanvas } from './mikyal-copy-marks.js';

// ---------- CODE128-B ----------
const PAT = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
export const code128Widths = text => {
  const s = String(text ?? '').replace(/[^\x20-\x7e]/g, '?') || '0'; const vals = [104]; let sum = 104;
  [...s].forEach((ch, i) => { const v = ch.charCodeAt(0) - 32; vals.push(v); sum += v * (i + 1); });
  vals.push(sum % 103, 106); return vals.map(v => PAT[v]).join('');
};
const barRects = (text, x0, y0, mod, hgt) => { const w = code128Widths(text); const out = []; let x = x0; [...w].forEach((c, i) => { const n = +c * mod; if (i % 2 === 0) out.push([x, y0, n, hgt]); x += n; }); return { rects: out, width: x - x0 }; };
export const barcodeSvg = (text, { mod = 1.6, height = 38, lang = 'ar' } = {}) => {
  const { rects, width } = barRects(text, 8, 0, mod, height); const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${width + 16} ${height + 14}`); svg.setAttribute('class', 'inv-bc'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', mkText('باركود الفاتورة ', 'Invoice barcode ', lang) + text); svg.style.maxWidth = '230px'; svg.style.height = 'auto';
  for (const [x, y, w, hh] of rects) { const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', hh); r.setAttribute('fill', '#000'); svg.append(r); }
  const t = document.createElementNS(NS, 'text'); t.setAttribute('x', (width + 16) / 2); t.setAttribute('y', height + 11); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '10'); t.setAttribute('font-family', 'monospace'); t.textContent = text; svg.append(t); return svg;
};

// ---------- إعدادات المحل ----------
const DEF = { store_name: 'محل الجملة', phone: '', address: '', stamp_text: 'معتمد', currency_symbol: '₪', invoice_footer: '', thermal_default: false };
const ck = () => 'store_cfg_' + (SY.state.business || '');
export async function loadStore(lang = 'ar') {
  const business = SY.state.business, key = ck();
  let c = null; try { c = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ }
  if (navigator.onLine) { try { const r = await rpc('get_store_settings', { p_business: business }); c = r; try { localStorage.setItem(key, JSON.stringify(r)); } catch { /* ignore */ } } catch { /* offline/denied: use cache */ } }
  const defaults = lang==='en' ? { ...DEF, store_name:'Wholesale store', stamp_text:'Approved' } : DEF;
  return { ...defaults, ...(c || {}) };
}
export async function saveStore(cfg) { const r = await rpc('save_store_settings', { p_business: SY.state.business, p_cfg: cfg }); try { localStorage.setItem(ck(), JSON.stringify(r)); } catch { /* ignore */ } return r; }

// ---------- بيانات الفاتورة الموحّدة ----------
const label = d => d.kind === 'sale' ? copy(d)('فاتورة مبيعات','Sales invoice') : copy(d)('فاتورة مشتريات','Purchase invoice');
const copy = d => (ar,en) => mkText(ar,en,d.lang||'ar');
const partyLabel = d => d.kind === 'sale' ? copy(d)('الزبون','Customer') : copy(d)('المورد','Supplier');
const ltr = value => '\u2066' + value + '\u2069';
const stamp = d => stampCanvas(d.store.store_name,d.date,d.lang==='en'?'ltr':'rtl','#0f766e',d.store.stamp_text);
async function readyFonts(){
  try { await Promise.all([400,700].flatMap(w => [document.fonts.load(`${w} 16px "Mikyal Arabic"`, 'مكيال'), document.fonts.load(`${w} 16px "Mikyal Inter"`, 'Mikyal')])); } catch { /* The system fallback keeps Classic exports available. */ }
}
const columns = d => ['#',copy(d)('الصنف','Item'),copy(d)('الوحدة','Unit'),copy(d)('الكمية','Quantity'),copy(d)('السعر','Price'),copy(d)('الإجمالي','Total')];
export const normInv = (inv, kind, store, lang = 'ar') => ({ kind, lang, no: inv.doc_no, date: inv.date, party: inv.party || (kind === 'sale' ? mkText('زبون نقدي','Cash customer',lang) : mkText('مورد نقدي','Cash supplier',lang)), phone: inv.phone || '', notes: inv.notes || '', subtotal: +inv.subtotal || 0, discount: +inv.discount || 0, total: +inv.total || 0, paid: inv.paid != null ? +inv.paid : null, outstanding: +inv.outstanding || 0,
  items: (inv.items || []).map(i => ({ name: i.name, unit: i.unit, qty: +i.qty, price: +i.price, discount: +i.discount || 0, total: +i.total })), store });
const cur = s => s.currency_symbol ? ' ' + s.currency_symbol : '';
export const invText = d => {
  const c = cur(d.store), t=copy(d); const L = [`🧾 ${d.store.store_name}`, `${label(d)} ${t('رقم:','No.')} ${d.no} | ${t('التاريخ','Date')}: ${d.date}`, `${partyLabel(d)}: ${d.party}`, '------------------'];
  d.items.forEach((i, k) => L.push(`${k + 1}. ${i.name} (${i.unit}) × ${fmt(i.qty, 3)} × ${money(i.price)} = ${money(i.total)}${c}`));
  L.push('------------------', `${t('المجموع','Subtotal')}: ${money(d.subtotal)}${c}`); if (d.discount > 0) L.push(`${t('الخصم','Discount')}: ${money(d.discount)}${c}`);
  L.push(`${t('الصافي','Net total')}: ${money(d.total)}${c}`); if (d.paid != null) L.push(`${t('المدفوع','Paid')}: ${money(d.paid)}${c}`); L.push(`${t('المتبقي','Balance remaining')}: ${money(d.outstanding)}${c}`);
  if (d.store.invoice_footer) L.push(d.store.invoice_footer); if (d.store.phone) L.push(t('للتواصل: ', 'Contact: ') + d.store.phone); return L.join('\n');
};

// ---------- العرض على الشاشة (للطباعة) ----------
export function paper(d, thermal) {
  const c = cur(d.store), t=copy(d); const bidi=v=>h('bdi',{dir:'auto'},v); const row = (a, b, cls = '') => h('div', { class: 'inv-tot-row ' + cls }, h('span', {}, a), h('b', { class: 'num' }, b));
  return h('div', { class: 'inv-paper' + (thermal ? ' thermal' : ''), id: 'inv-paper', lang:d.lang||'ar', dir:d.lang==='en'?'ltr':'rtl' },
    h('div', { class: 'inv-head' }, h('div', {}, h('div', { class: 'inv-store-name' }, bidi(d.store.store_name)), d.store.phone ? h('div', { class: 'inv-sub' }, t('هاتف: ', 'Phone: '), h('bdi',{dir:'ltr'},d.store.phone)) : null, d.store.address ? h('div', { class: 'inv-sub' }, t('العنوان: ', 'Address: ') + d.store.address) : null),
      h('div', { class: 'inv-title' }, h('div', { class: 'inv-kind' }, label(d)), h('div', { class: 'inv-sub' }, t('رقم: ', 'No. '), h('bdi',{dir:'ltr',class:'inv-id'},d.no)), h('div', { class: 'inv-sub' }, t('التاريخ: ', 'Date: '), h('bdi',{dir:'ltr',class:'inv-id'},d.date)))),
    h('div', { class: 'inv-meta' }, h('div', {}, (partyLabel(d) + ': '), h('b', {}, bidi(d.party))), d.phone ? h('div', {}, t('الجوال: ', 'Mobile: '), h('b', {}, h('bdi',{dir:'ltr'},d.phone))) : null),
    h('table', { class: 'inv-table' }, h('thead', {}, h('tr', {}, columns(d).map(t => h('th', {}, t)))),
      h('tbody', {}, d.items.map((i, k) => h('tr', {}, h('td', {}, String(k + 1)), h('td', {}, bidi(i.name)), h('td', {}, bidi(i.unit)), h('td', { class: 'num' }, fmt(i.qty, 3)), h('td', { class: 'num' }, money(i.price)), h('td', { class: 'num' }, money(i.total)))))),
    h('div', { class: 'inv-totals' }, row(t('المجموع','Subtotal'), money(d.subtotal) + c), d.discount > 0 ? row(t('الخصم','Discount'), '- ' + money(d.discount) + c, 'neg') : null, row(t('الصافي المطلوب','Net total'), money(d.total) + c, 'net'), d.paid != null ? row(t('المدفوع','Paid'), money(d.paid) + c) : null, row(t('المتبقي','Balance remaining'), money(d.outstanding) + c)),
    d.notes ? h('div', { class: 'inv-sub' }, t('ملاحظة: ', 'Note: ') + d.notes) : null,
    h('div', { class: 'inv-foot' }, h('div', {}, h('div', { class: 'inv-sub' }, d.store.invoice_footer || t('شكراً لتعاملكم معنا','Thank you for your business')), barcodeSvg(d.no,{lang:d.lang})), h('div',{class:'inv-stamp',role:'img','aria-label':t('ختم المحل: ','Store stamp: ')+[d.store.store_name,d.store.stamp_text,d.date].join(', ')},stamp(d))));
}

// ---------- الرسم على canvas (PNG/PDF/مشاركة) ----------
export async function toCanvas(d, thermal) {
  await readyFonts();
  const t=copy(d), en=d.lang==='en';
  const S = 2, W = thermal ? 302 : 794, M = thermal ? 10 : 36, c = cur(d.store); const F = (sz, w = 400) => `${w} ${sz}px "Mikyal Arabic", "Mikyal Inter", system-ui, sans-serif`;
  const [n,item,unit,qty,price,total]=columns(d);
  const cols = thermal ? [[item,.46],[t('كمية','Qty'),.14],[price,.18],[t('مجموع','Total'),.22]] : [[n,.05],[item,.33],[unit,.12],[qty,.12],[price,.18],[total,.2]];
  const rowH=thermal?22:30, lines=d.items.length, y0=M+10;
  const nameStep=thermal?20:26, contactStep=18, dividerGap=14, partyGap=16, bodyGap=24;
  const headerBottom=Math.max(y0+40,y0+nameStep+contactStep*(Number(!!d.store.phone)+Number(!!d.store.address)))+dividerGap;
  const stampOffset=70, stampSize=78, footerExtent=125; // Stamp stroke and paper-feed margin.
  const totals=[[t('المجموع','Subtotal'),money(d.subtotal)],...(d.discount>0?[[t('الخصم','Discount'),'- '+money(d.discount),{col:'#b42318'}]]:[]),
    [t('الصافي المطلوب','Net total'),money(d.total),{sz:16,w:700,col:'#0f766e',dy:26}],...(d.paid!=null?[[t('المدفوع','Paid'),money(d.paid)]]:[]),[t('المتبقي','Balance remaining'),money(d.outstanding),{w:700}]];
  const notesStep=22, totalsGap=10, footerGap=10;
  const footerY=headerBottom+partyGap+bodyGap+rowH*(lines+1)+totalsGap+totals.reduce((sum,[,,opt])=>sum+(opt?.dy??22),0)+(d.notes?notesStep:0)+footerGap;
  // Keep the 80 mm roll width; reserve the full footer before allocating the canvas.
  const H=thermal?footerY+footerExtent:460+lines*rowH+(d.discount>0?24:0)+(d.notes?24:0)+(d.store.address?20:0);
  const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const x = cv.getContext('2d'); x.scale(S, S); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.direction = en?'ltr':'rtl'; x.textBaseline = 'middle';
  const T = (t, px, y, o = {}) => { x.font = F(o.sz || 13, o.w || 400); x.fillStyle = o.col || '#111'; x.textAlign = o.al==='center'?'center':(o.al==='left')!==en?'left':'right'; x.fillText(String(t), en?W-px:px, y, o.max); };
  let y = y0; T(d.store.store_name, W - M, y, { sz: thermal ? 17 : 22, w: 700, col: '#0f766e', max:en?(W-2*M)*.52:undefined }); y += nameStep;
  if (d.store.phone) { T(t('هاتف: ', 'Phone: ') + ltr(d.store.phone), W - M, y, { sz: 12, col: '#4b5563' }); y += contactStep; } if (d.store.address) { T(t('العنوان: ', 'Address: ') + d.store.address, W - M, y, { sz: 12, col: '#4b5563' }); }
  T(label(d), M, y0, { sz: thermal ? 13 : 16, w: 700, al: 'left', col: '#0f766e', max:en?(W-2*M)*.44:undefined }); T(t('رقم: ', 'No. ') + ltr(d.no), M, y0 + 22, { sz: 12, al: 'left' }); T(t('التاريخ: ', 'Date: ') + ltr(d.date), M, y0 + 40, { sz: 12, al: 'left' }); y = headerBottom;
  x.strokeStyle = '#d1d5db'; x.beginPath(); x.moveTo(M, y); x.lineTo(W - M, y); x.stroke(); y += partyGap;
  T((partyLabel(d) + ': ') + d.party, W - M, y, { sz: 14, w: 700, max:en?(W-2*M)*(d.phone ? .55 : 1):undefined }); if (d.phone) T(t('الجوال: ', 'Mobile: ') + ltr(d.phone), M, y, { sz: 12, al: 'left' }); y += bodyGap;
  const tw = W - 2 * M; x.fillStyle = '#f0fdfa'; x.fillRect(M, y - rowH / 2, tw, rowH); let cx = W - M; const colX = [];
  cols.forEach(([t, f]) => { const w = tw * f; colX.push([cx, w]); T(t, cx - 6, y, { sz: 12, w: 700, max: w - 8 }); cx -= w; }); y += rowH;
  d.items.forEach((i, k) => { const vals = thermal ? [i.name, fmt(i.qty, 3), money(i.price), money(i.total)] : [String(k + 1), i.name, i.unit, fmt(i.qty, 3), money(i.price), money(i.total)];
    vals.forEach((v, j) => T(v, colX[j][0] - 6, y, { sz: 12, max: colX[j][1] - 8 })); x.strokeStyle = '#eef2f7'; x.beginPath(); x.moveTo(M, y + rowH / 2); x.lineTo(W - M, y + rowH / 2); x.stroke(); y += rowH; });
  y += totalsGap;
  for(const [a,b,o={}] of totals){T(a,W-M,y,{sz:o.sz||13,w:o.w||400,col:o.col});T(b+c,M,y,{sz:o.sz||13,w:o.w||700,al:'left',col:o.col});y+=o.dy??22;}
  if (d.notes) T(t('ملاحظة: ', 'Note: ') + d.notes, W - M, y, { sz: 12, col: '#4b5563' });
  y=footerY; T(d.store.invoice_footer || t('شكراً لتعاملكم معنا','Thank you for your business'), W - M, y, { sz: 12, col: '#4b5563' });
  const { rects } = barRects(d.no, 0, 0, thermal ? 1.2 : 1.6, 40); const lastBar=rects.at(-1); const barWidth=lastBar?lastBar[0]+lastBar[2]:0; const ox = en?Math.max(M,W-M-4-barWidth):M+4; rects.forEach(([rx, , rw, rh]) => { x.fillStyle = '#000'; x.fillRect(ox + rx, y + 14, rw, rh); }); x.textAlign = 'left'; x.font = '10px monospace'; x.fillStyle = '#000'; x.fillText(d.no, ox, y + 62);
  const sx=en?M+50:W-M-50, sy=y+stampOffset;
  x.drawImage(stamp(d),sx-stampSize/2,sy-stampSize/2,stampSize,stampSize);
  const hh=Math.min(H,Math.ceil(y+footerExtent));
  if(hh===H)return cv;
  const crop=document.createElement('canvas');crop.width=W*S;crop.height=hh*S;crop.getContext('2d').drawImage(cv,0,0);return crop;
}
const canvasBlob = (cv, type = 'image/png', q = .92) => new Promise(r => cv.toBlob(r, type, q));
export async function toPdf(cv, thermal) {
  const jpg = new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', .92)).arrayBuffer()); const enc = new TextEncoder();
  const mm = 72 / 25.4, pw = (thermal ? 80 : 210) * mm, ratio = cv.height / cv.width, ph = thermal ? pw * ratio : 297 * mm; const iw = thermal ? pw : pw - 24, ih = iw * ratio;
  const content = `q ${iw.toFixed(2)} 0 0 ${ih.toFixed(2)} ${thermal ? 0 : 12} ${(ph - ih - (thermal ? 0 : 12)).toFixed(2)} cm /Im0 Do Q`;
  const parts = []; const offs = []; let len = 0; const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
  push('%PDF-1.4\n'); const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); push(body); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offs[4] = len; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream\nendobj\n');
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xr = len; push(`xref\n0 6\n0000000000 65535 f \n` + [1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')); push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
export const sheetRows = d => { const t=copy(d); return [[d.store.store_name], [label(d), d.no, d.date, d.party], [], columns(d), ...d.items.map((i, k) => [k + 1, i.name, i.unit, i.qty, i.price, i.total]), [], [t('المجموع','Subtotal'), d.subtotal], [t('الخصم','Discount'), d.discount], [t('الصافي','Net total'), d.total], [t('المتبقي','Balance remaining'), d.outstanding]]; };
const waPhone = p => { let s = String(p || '').replace(/[^\d+]/g, ''); if (s.startsWith('00')) s = s.slice(2); if (/^05\d{8}$/.test(s)) s = '970' + s.slice(1); return s.replace(/^\+/, ''); };

// ---------- النافذة ----------
export async function showInvoiceDoc(inv, kind, { phone = '', lang = currentLanguage(), isCurrent = () => true } = {}) {
  if (!isCurrent()) return null;
  const [store] = await Promise.all([loadStore(lang),readyFonts()]);
  if (!isCurrent()) return null;
  const d = normInv({ ...inv, phone: inv.phone || phone }, kind, store,lang), t=copy(d); let thermal = !!store.thermal_default;
  const box = h('div', { class: 'inv-box' }); const draw = () => box.replaceChildren(paper(d, thermal)); draw();
  const fname = `${kind === 'sale' ? 'sale' : 'purchase'}-${d.no}`;
  const run = fn => async ev => { if (!isCurrent()) return; const b = ev.currentTarget; b.disabled = true; try { await fn(); } catch (e) { if (e?.name !== 'AbortError') actionIssue(b,t('المتصفح ما قدر يكمل العملية.','The browser could not finish the action.'),t('جرّب تنزيل PDF أو الصورة ومشاركتها من جهازك.','Download the PDF or image and share it from your device.')); } finally { b.disabled = false; } };
  const file = async type => { const cv = await toCanvas(d, thermal); return type === 'pdf' ? new File([await toPdf(cv, thermal)], fname + '.pdf', { type: 'application/pdf' }) : new File([await canvasBlob(cv)], fname + '.png', { type: 'image/png' }); };
  const phoneLabel=t('جوال للإرسال (واتساب / SMS)','Mobile number (WhatsApp / SMS)'), emailLabel=t('بريد إلكتروني (اختياري)','Email address (optional)');
  const phoneI = h('input', { id: 'inv-phone', type: 'tel', inputmode: 'tel', dir: 'ltr', placeholder: phoneLabel, 'aria-label': phoneLabel, value: d.phone, oninput: e => { d.phone = e.target.value; } });
  const emailI = h('input', { id: 'inv-email', type: 'email', dir: 'ltr', placeholder: emailLabel, 'aria-label': emailLabel });
  const B = (id, t, fn, cls = 'sec') => h('button', { class: 'btn sm ' + cls, id, type: 'button', 'data-action-progress':t('جارٍ التجهيز…','Preparing…'), onclick: run(fn) }, t);
  const m = modal(h('div', { id: 'invoice-doc',lang,dir:lang==='en'?'ltr':'rtl' }, h('header',{class:'inv-action-head noprint'},h('h3',{id:'inv-doc-title'},t('طباعة / مشاركة / تصدير','Print / share / export')),h('button',{type:'button',class:'btn sec',onclick:()=>m.close()},t('إغلاق','Close'))),h('div', { class: 'inv-actions noprint' },
    h('div', { class: 'row inv-downloads' }, B('inv-print', [iconEl('printer'),t('طباعة','Print')], async () => window.print(), ''), B('inv-pdf', 'PDF', async () => download(fname + '.pdf', await toPdf(await toCanvas(d, thermal), thermal))), B('inv-png', t('صورة PNG','PNG image'), async () => download(fname + '.png', await canvasBlob(await toCanvas(d, thermal)))),
      B('inv-xlsx', 'Excel', async () => download(fname + '.xlsx', toXlsx(sheetRows(d), t('فاتورة','Invoice')))), B('inv-csv', 'CSV', async () => download(fname + '.csv', toCsv(sheetRows(d)))), B('inv-txt', t('نص .txt','Text (.txt)'), async () => download(fname + '.txt', invText(d), 'text/plain;charset=utf-8'))),
    h('div',{class:'row inv-mode'},h('label', { class: 'seg-toggle' }, h('input', { type: 'checkbox', id: 'inv-thermal', checked: thermal, onchange: e => { thermal = e.target.checked; draw(); } }), t(' ورق حراري 80مم',' 80 mm thermal paper'))),
    h('div', { class: 'row inv-recipients' }, phoneI, B('inv-wa', t('واتساب','WhatsApp'), async () => { window.open(`https://wa.me/${waPhone(d.phone)}?text=${encodeURIComponent(invText(d))}`, '_blank', 'noopener'); }), B('inv-sms', 'SMS', async () => { location.href = `sms:${String(d.phone).replace(/[^\d+]/g, '')}?body=${encodeURIComponent(invText(d))}`; })),
    h('div', { class: 'row inv-recipients' }, emailI, B('inv-mail', t('بريد','Email'), async () => { location.href = `mailto:${encodeURIComponent(emailI.value)}?subject=${encodeURIComponent(label(d) + ' ' + d.no)}&body=${encodeURIComponent(invText(d))}`; })),
    h('div',{class:'row inv-local-share'},B('inv-share', t('مشاركة…','Share…'), async () => { const f = await file('pdf'); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: label(d) + ' ' + d.no, text: invText(d) }); else if (navigator.share) await navigator.share({ title: label(d) + ' ' + d.no, text: invText(d) }); else { await navigator.clipboard.writeText(invText(d)); toast(t('المشاركة غير مدعومة هنا؛ نُسخ نص الفاتورة','Sharing is not supported here. Invoice text copied.'), 'info',lang); } }),
      B('inv-share-img', t('مشاركة صورة','Share image'), async () => { const f = await file('png'); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: label(d) + ' ' + d.no }); else { download(fname + '.png', f); toast(t('نُزّلت الصورة (المشاركة المباشرة غير مدعومة)','Direct sharing is not supported. Image downloaded.'), 'info',lang); } }),
      B('inv-copy', t('نسخ النص','Copy text'), async () => { await navigator.clipboard.writeText(invText(d)); toast(t('نُسخ نص الفاتورة','Invoice text copied.'), 'ok',lang); }))),
    box),{labelledBy:'inv-doc-title'});
  m.el.querySelector('#inv-print')?.focus({preventScroll:true});
  return m;
}
