// طابور العمليات (outbox) ومحرك المزامنة من جهة العميل.
// الضمانات: كل عملية تُحفظ محلياً أولاً (IndexedDB) ثم تُرسل بمعرّف فريد؛ إعادة الإرسال آمنة (الخادم idempotent)؛
// الفشل يظهر للمستخدم ولا يُحذف شيء تلقائياً؛ لا تُرسل عمليتان معاً (Web Locks).
import * as D from './idb.js';
import { rpc, ApiError, getSession } from './api.js';
import { uuid } from './util.js';

const S = { business: null, device: null, flushing: false, again: false, timer: null, backoff: 0, online: navigator.onLine, lastError: null, lastSync: null, pullAccess: null, deviceBlocked:false };
export const state = S;
const at = () => ({ business: S.business, actor: getSession()?.user?.id, device: S.device });
const same = a => !!a.actor && a.actor === getSession()?.user?.id && a.business === S.business && a.device === S.device;
const belongs = (r, a) => !!a.business && !!a.actor && !!a.device && r?.business_id === a.business && r.actor_id === a.actor && r.device_id === a.device;
let installed = false;
const emit = () => window.dispatchEvent(new CustomEvent('syncstate'));

export async function init(business, device) { S.business = business; S.device = device; S.pullAccess = null; S.deviceBlocked=false;
  // Do not recover, display, or resend work under a different account or device.
  await recoverSending();
  if (!installed) {
    installed = true;
    addEventListener('online', () => { S.online = true; emit(); flush(); }); addEventListener('offline', () => { S.online = false; emit(); });
    setInterval(() => { if (navigator.onLine) flush(); }, 30000);
  }
  emit(); }

export async function recoverSending() {
  const a = at();
  for (const o of await D.outboxByStatus(['sending'])) if (same(a) && belongs(o, a) && o.status === 'sending') { o.status = 'pending'; await D.put('outbox', o); }
}
let seqc = 0;
export async function enqueue(type, payload, label = '') {
  const a = at();
  if(S.deviceBlocked)throw new ApiError('الجهاز موقوف للمزامنة',403,'DEVICE_REVOKED');
  if (!a.business || !a.actor || !a.device) throw new ApiError('الجهاز غير مسجّل لهذا الحساب', 403, 'DEVICE_NOT_REGISTERED');
  const op = { op_id: uuid(), seq: Date.now() * 1000 + (seqc++ % 1000), type, payload: { ...payload, id: payload.id || uuid() }, status: 'pending', created_at: new Date().toISOString(),
    business_id: a.business, actor_id: a.actor, device_id: a.device, label, attempts: 0, error: null, result: null };
  await D.put('outbox', op); emit();
  return op;
}
export async function counts() {
  const o = await list(); const c = { pending: 0, sending: 0, conflict: 0, rejected: 0, processed: 0, discarded: 0 };
  o.forEach(x => { c[x.status] = (c[x.status] || 0) + 1; }); c.failed = c.conflict + c.rejected; return c;
}
export async function list() { const a = at(); const rows = await D.all('outbox'); return same(a) ? rows.filter(x=>belongs(x,a)).sort((x,y)=>y.seq-x.seq) : []; }

// ينتظر نتيجة عملية معيّنة لمدة محدودة (للواجهة: "تم الحفظ" مقابل "محفوظ محلياً")
export async function submit(type, payload, label) {
  const op = await enqueue(type, payload, label);
  const r = await flush();
  const cur = await D.get('outbox', op.op_id);
  return cur || op;
}

export async function flush() {
  const a = at();
  if (!a.business || !a.actor || !a.device || S.deviceBlocked || !navigator.onLine) return;
  // طلب إرسال أثناء إرسال جارٍ: لا يُهمل، بل تُعاد الدورة فور انتهاء الحالية (وإلا بقيت العملية معلّقة حتى الفحص الدوري)
  if (S.flushing) { S.again = true; return; }
  const run = async () => {
    if (!same(a)) return;
    S.flushing = true; emit();
    try {
      while (same(a)) {
        const pending = (await D.outboxByStatus(['pending'])).filter(o => belongs(o,a)).sort((a, b) => a.seq - b.seq).slice(0, 20);
        if (!same(a) || !pending.length) break;
        for (const o of pending) { o.status = 'sending'; o.attempts++; await D.put('outbox', o); }
        let res;
        try {
          if (!same(a)) throw new Error('SESSION_SCOPE_CHANGED');
          res = await rpc('sync_apply', { p_business: a.business, p_device: a.device, p_ops: pending.map(o => ({ op_id: o.op_id, type: o.type, payload: o.payload, client_time: o.created_at })) }); }
        catch (e) {
          for (const o of pending) { o.status = 'pending'; await D.put('outbox', o); }
          if (!same(a)) return;
          if(['DEVICE_NOT_REGISTERED','DEVICE_REVOKED'].includes(e.message)) {S.deviceBlocked=true;S.lastError=e.message;emit();return;}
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
      if (!same(a)) return;
      S.lastSync = new Date().toISOString();
      await pull().catch(() => {});
      if (same(a)) await purge(a);
    } finally {
      S.flushing = false; emit();
      if (S.again) { S.again = false; setTimeout(flush, 0); }
    }
  };
  // لسان آخر يحمل القفل: نعيد المحاولة بعد قليل بدل أن نترك العملية للفحص الدوري
  if (navigator.locks) return navigator.locks.request('sync-flush', { ifAvailable: true }, l => { if (l) return run(); clearTimeout(S.timer); S.timer = setTimeout(flush, 2000); return null; });
  return run();
}
async function purge(a) { const o = (await D.all('outbox')).filter(x => belongs(x,a) && x.status === 'processed').sort((a, b) => a.seq - b.seq); for (const x of o.slice(0, Math.max(0, o.length - 200))) if (same(a)) await D.del('outbox', x.op_id); }

// تنزيل الكتالوج والمخزون (لا نكتب فوق بيانات تنتظر عمليات محلية معلّقة بنفس المعرّف)
export async function pull() {
  const a = at();
  if (!a.business || !a.actor || !navigator.onLine) return;
  const { business, actor: user } = a;
  const p = await rpc('sync_pull', { p_business: business });
  if (!same(a)) return;
  const unsent = (await D.outboxByStatus(['pending','sending'])).filter(o => belongs(o,a));
  const pendingIds = new Set(unsent.filter(o => o.type === 'upsert').map(o => o.payload.row?.id));
  const previous = pendingIds.size ? await D.scopedCatalog(business,user) : [];
  const rows = {};
  for (const [i,t] of D.CATALOG_STORES.entries()) {
    if(t==='stock'){rows[t]=p.stock.map(s=>({k:s.product_id+'|'+s.warehouse_id,...s}));continue;}
    const keep = (previous[i] || []).filter(x => pendingIds.has(x.id));
    // The cash summary RPC omits business_id. Bind those rows at the read boundary.
    const keepIds=new Set(keep.map(o=>o.id));
    const incoming=(p[t] || []).filter(x=>!keepIds.has(x.id));
    rows[t]=[...(t==='cash_accounts'?incoming.map(x=>({...x,business_id:business})):incoming),...keep];
  }
  const written=await D.replaceCatalog(rows,{permissions:p.permissions,last_pull:p.server_time,mikyal_sale_access:{business,user,permissions:Array.isArray(p.permissions)?p.permissions:[]}},()=>same(a));
  if(!written||!same(a))return;
  if(p.permissions?.includes('cashier.workspace'))await D.redactCashierSaleResults(business,user,()=>same(a));
  if(!same(a))return;
  // Keep the in-memory authorization identity stable when a periodic pull changes nothing.
  const nextAccess = Array.isArray(p.permissions) ? [...new Set(p.permissions)].sort() : null;
  if (!nextAccess) S.pullAccess = null;
  else if (S.pullAccess?.business !== business || S.pullAccess.permissions.join('|') !== nextAccess.join('|')) S.pullAccess = { business, permissions: nextAccess };
  emit();
}

export async function retry(op) {   // عملية فاشلة: نُنشئ عملية جديدة بنفس المحتوى (الخادم يخزّن النتيجة لكل معرّف عملية)
  if (!belongs(op, at())) return null;
  const n = await enqueue(op.type, op.payload, op.label); op.status = 'discarded'; op.error = (op.error || '') + ' (أُعيدت المحاولة)'; await D.put('outbox', op); flush(); return n;
}
export async function discard(op) { if (!belongs(op, at())) return; op.status = 'discarded'; await D.put('outbox', op); emit(); }
