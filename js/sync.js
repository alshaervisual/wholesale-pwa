// طابور العمليات (outbox) ومحرك المزامنة من جهة العميل.
// الضمانات: كل عملية تُحفظ محلياً أولاً (IndexedDB) ثم تُرسل بمعرّف فريد؛ إعادة الإرسال آمنة (الخادم idempotent)؛
// الفشل يظهر للمستخدم ولا يُحذف شيء تلقائياً؛ لا تُرسل عمليتان معاً (Web Locks).
import * as D from './idb.js';
import { rpc, ApiError, getSession } from './api.js';
import { uuid } from './util.js';

const S = { business: null, device: null, flushing: false, again: false, timer: null, backoff: 0, online: navigator.onLine, lastError: null, lastSync: null, pullAccess: null };
export const state = S;
const emit = () => window.dispatchEvent(new CustomEvent('syncstate'));

export async function init(business, device) { S.business = business; S.device = device; S.pullAccess = null;
  // استرجاع بعد انهيار: العمليات العالقة في "sending" ترجع للانتظار (آمن بسبب idempotency)
  for (const o of await D.all('outbox')) if (o.business_id === S.business && o.status === 'sending') { o.status = 'pending'; await D.put('outbox', o); }
  addEventListener('online', () => { S.online = true; emit(); flush(); }); addEventListener('offline', () => { S.online = false; emit(); });
  setInterval(() => { if (navigator.onLine) flush(); }, 30000);
  emit(); }

let seqc = 0;
export async function enqueue(type, payload, label = '') {
  const op = { op_id: uuid(), seq: Date.now() * 1000 + (seqc++ % 1000), type, payload: { ...payload, id: payload.id || uuid() }, status: 'pending', created_at: new Date().toISOString(),
    business_id: S.business, actor_id: getSession()?.user?.id||null, device_id: S.device, label, attempts: 0, error: null, result: null };
  await D.put('outbox', op); emit();
  return op;
}
export async function counts() {
  const o = await D.all('outbox'); const c = { pending: 0, sending: 0, conflict: 0, rejected: 0, processed: 0, discarded: 0 };
  o.filter(x=>x.business_id===S.business).forEach(x => { c[x.status] = (c[x.status] || 0) + 1; }); c.failed = c.conflict + c.rejected; return c;
}
export async function list() { return (await D.all('outbox')).filter(x=>x.business_id===S.business).sort((a, b) => b.seq - a.seq); }

// ينتظر نتيجة عملية معيّنة لمدة محدودة (للواجهة: "تم الحفظ" مقابل "محفوظ محلياً")
export async function submit(type, payload, label) {
  const op = await enqueue(type, payload, label);
  const r = await flush();
  const cur = await D.get('outbox', op.op_id);
  return cur || op;
}

export async function flush() {
  if (!S.business || !S.device || !navigator.onLine) return;
  // طلب إرسال أثناء إرسال جارٍ: لا يُهمل، بل تُعاد الدورة فور انتهاء الحالية (وإلا بقيت العملية معلّقة حتى الفحص الدوري)
  if (S.flushing) { S.again = true; return; }
  const run = async () => {
    S.flushing = true; emit();
    try {
      while (true) {
        const pending = (await D.all('outbox')).filter(o => o.status === 'pending' && o.business_id === S.business).sort((a, b) => a.seq - b.seq).slice(0, 20);
        if (!pending.length) break;
        for (const o of pending) { o.status = 'sending'; o.attempts++; await D.put('outbox', o); }
        let res;
        try { res = await rpc('sync_apply', { p_business: S.business, p_device: S.device, p_ops: pending.map(o => ({ op_id: o.op_id, type: o.type, payload: o.payload, client_time: o.created_at })) }); }
        catch (e) {
          for (const o of pending) { o.status = 'pending'; await D.put('outbox', o); }
          S.lastError = e.offline ? 'لا يوجد اتصال' : (e.message || 'خطأ'); S.backoff = Math.min((S.backoff || 1000) * 2, 60000);
          if (e.status >= 400 && e.status < 500 && e.status !== 401 && !e.offline) {
            // خطأ دائم على الدفعة كلها (مثل جهاز غير مسجل): نعلّم العمليات مرفوضة لتظهر ولا تدور للأبد
            for (const o of pending) { o.status = 'rejected'; o.error = e.message; await D.put('outbox', o); }
            S.backoff = 0;
          } else { clearTimeout(S.timer); S.timer = setTimeout(flush, S.backoff); }
          emit(); return;
        }
        S.backoff = 0; S.lastError = null;
        const byId = Object.fromEntries(res.map(r => [r.op_id, r]));
        let retry = false;
        for (const o of pending) {
          const r = byId[o.op_id];
          if (!r || r.status === 'retry') { o.status = 'pending'; retry = true; }
          else { o.status = r.status; o.result = r.result; o.error = r.reason || r.error_code || null; o.error_code = r.error_code || null; }
          await D.put('outbox', o);
        }
        emit();
        if (retry) { clearTimeout(S.timer); S.timer = setTimeout(flush, 3000); break; }
      }
      S.lastSync = new Date().toISOString();
      await pull().catch(() => {});
      await purge();
    } finally {
      S.flushing = false; emit();
      if (S.again) { S.again = false; setTimeout(flush, 0); }
    }
  };
  // لسان آخر يحمل القفل: نعيد المحاولة بعد قليل بدل أن نترك العملية للفحص الدوري
  if (navigator.locks) return navigator.locks.request('sync-flush', { ifAvailable: true }, l => { if (l) return run(); clearTimeout(S.timer); S.timer = setTimeout(flush, 2000); return null; });
  return run();
}
async function purge() { const o = (await D.all('outbox')).filter(x => x.status === 'processed').sort((a, b) => a.seq - b.seq); for (const x of o.slice(0, Math.max(0, o.length - 200))) await D.del('outbox', x.op_id); }

// تنزيل الكتالوج والمخزون (لا نكتب فوق بيانات تنتظر عمليات محلية معلّقة بنفس المعرّف)
export async function pull() {
  if (!S.business || !navigator.onLine) return;
  const business = S.business;
  const user = getSession()?.user?.id;
  const p = await rpc('sync_pull', { p_business: business });
  const unsent = (await D.all('outbox')).filter(o => o.status === 'pending' || o.status === 'sending');
  const pendingIds = new Set(unsent.filter(o => o.type === 'upsert').map(o => o.payload.row?.id));
  for (const t of ['products', 'product_units', 'product_barcodes', 'product_categories', 'parties', 'warehouses', 'cash_accounts', 'expense_categories', 'product_suppliers', 'barcode_conflicts']) {
    const cur = await D.all(t); const keep = cur.filter(x => pendingIds.has(x.id));
    // The existing RPC omits business_id from cash account summaries only. Scope those local rows when receiving them.
    const incoming = (p[t] || []).filter(x => !pendingIds.has(x.id));
    await D.replaceAll(t, [...(t === 'cash_accounts' ? incoming.map(x => ({ ...x, business_id: business })) : incoming), ...keep]);
  }
  await D.replaceAll('stock', p.stock.map(s => ({ k: s.product_id + '|' + s.warehouse_id, ...s })));
  await D.kvSet('permissions', p.permissions); await D.kvSet('last_pull', p.server_time);
  // Bind the offline sale grants to a successfully pulled business; never infer them from another business's cache.
  await D.kvSet('mikyal_sale_access', { business, user: user || null, permissions: Array.isArray(p.permissions) ? p.permissions : [] });
  // Keep the in-memory authorization identity stable when a periodic pull changes nothing.
  const nextAccess = Array.isArray(p.permissions) ? [...new Set(p.permissions)].sort() : null;
  if (!nextAccess) S.pullAccess = null;
  else if (S.pullAccess?.business !== business || S.pullAccess.permissions.join('|') !== nextAccess.join('|')) S.pullAccess = { business, permissions: nextAccess };
  emit();
}

export async function retry(op) {   // عملية فاشلة: نُنشئ عملية جديدة بنفس المحتوى (الخادم يخزّن النتيجة لكل معرّف عملية)
  const n = await enqueue(op.type, op.payload, op.label); op.status = 'discarded'; op.error = (op.error || '') + ' (أُعيدت المحاولة)'; await D.put('outbox', op); flush(); return n;
}
export async function discard(op) { op.status = 'discarded'; await D.put('outbox', op); emit(); }
