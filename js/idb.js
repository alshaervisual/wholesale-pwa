// طبقة IndexedDB أصلية (بدون مكتبات)
const DB_NAME = 'wholesale-pwa', VERSION = 3;
const STORES = ['kv', 'outbox', 'products', 'product_units', 'product_barcodes', 'product_categories', 'parties', 'warehouses', 'cash_accounts', 'expense_categories', 'stock', 'product_suppliers', 'barcode_conflicts'];
let dbp;
export function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      // إنشاء ما ينقص فقط: الترقية من الإصدار 1 تحافظ على صندوق الصادر والكتالوج المحلي
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'key' });
      if (!d.objectStoreNames.contains('outbox')) { const o = d.createObjectStore('outbox', { keyPath: 'op_id' }); o.createIndex('seq', 'seq'); o.createIndex('status', 'status'); }
      for (const s of STORES.slice(2)) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'stock' ? 'k' : 'id' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
export async function get(store, key) { return wrap((await db()).transaction(store).objectStore(store).get(key)); }
export async function all(store) { return wrap((await db()).transaction(store).objectStore(store).getAll()); }
// Read only active statuses using the existing index, in one consistent snapshot.
export async function outboxByStatus(statuses) {
  const index = (await db()).transaction('outbox').objectStore('outbox').index('status');
  return (await Promise.all(statuses.map(status => wrap(index.getAll(status))))).flat();
}
export async function put(store, val) { const t = (await db()).transaction(store, 'readwrite'); t.objectStore(store).put(val); return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export async function putMany(store, vals) { const t = (await db()).transaction(store, 'readwrite'); const s = t.objectStore(store); vals.forEach(v => s.put(v)); return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export async function del(store, key) { const t = (await db()).transaction(store, 'readwrite'); t.objectStore(store).delete(key); return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export async function clear(store) { const t = (await db()).transaction(store, 'readwrite'); t.objectStore(store).clear(); return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); }
// استبدال محتوى مخزن كاملاً في معاملة واحدة (للكتالوج بعد السحب)
export async function replaceAll(store, vals) { const t = (await db()).transaction(store, 'readwrite'); const s = t.objectStore(store); s.clear(); vals.forEach(v => s.put(v)); return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); }
export const kvGet = async k => (await get('kv', k))?.value;
export const kvSet = (k, value) => put('kv', { key: k, value });
