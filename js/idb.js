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
// Session replacement from a delayed network response must still match the shared browser state.
export async function replaceIf(key,value,test){
  const t=(await db()).transaction('kv','readwrite'),store=t.objectStore('kv');let changed=false;
  return new Promise((resolve,reject)=>{
    const current=store.get(key);
    current.onsuccess=()=>{if(test(current.result?.value)){store.put({key,value});changed=true;}};
    t.oncomplete=()=>resolve(changed);t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error);
  });
}

// Remove cost fields left by older releases from this cashier's own saved sale results.
export async function redactCashierSaleResults(business,actor,active){
  const d=await db();if(!active())return false;
  const t=d.transaction('outbox','readwrite'),r=t.objectStore('outbox').openCursor();
  r.onsuccess=()=>{const c=r.result;if(!c)return;if(!active()){t.abort();return;}
    const x=c.value;if(x.type==='sale'&&x.business_id===business&&x.actor_id===actor&&x.result&&typeof x.result==='object'){
      const {cogs,profit,reallocated,manual_override,...result}=x.result;
      if([cogs,profit,reallocated,manual_override].some(v=>v!==undefined))c.update({...x,result});
    }c.continue();};
  return await new Promise((resolve,reject)=>{t.oncomplete=()=>resolve(true);t.onabort=()=>resolve(false);t.onerror=()=>reject(t.error);});
}

export const CATALOG_STORES = STORES.slice(2);
// A catalog and its authorization marker are one snapshot, including across tabs.
export async function replaceCatalog(rows, metadata, active) {
  const d=await db(); if(!active())return false;
  const t=d.transaction(['kv',...CATALOG_STORES],'readwrite');
  try {
    for(const store of CATALOG_STORES){const s=t.objectStore(store);s.clear();for(const row of rows[store])s.put(row);}
    for(const [key,value] of Object.entries(metadata))t.objectStore('kv').put({key,value});
  } catch(e) { t.abort(); throw e; }
  await new Promise((res,rej)=>{t.oncomplete=res;t.onabort=()=>rej(t.error);t.onerror=()=>rej(t.error);});
  return true;
}
// An optimistic catalog row must land only in the snapshot it was composed for.
export async function putScopedCatalog(store,row,business,user,active){
  if(!CATALOG_STORES.includes(store)||row.business_id!==business||!user)throw Error('CATALOG_SCOPE_CHANGED');
  const d=await db(),t=d.transaction(['kv',store],'readwrite');
  return new Promise((resolve,reject)=>{
    let saved=false;const req=t.objectStore('kv').get('mikyal_sale_access');
    req.onsuccess=()=>{const m=req.result?.value;if(active()&&m?.business===business&&m.user===user){t.objectStore(store).put(row);saved=true;}};
    t.oncomplete=()=>saved?resolve():reject(Error('CATALOG_SCOPE_CHANGED'));
    t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error);
  });
}
export async function scopedCatalog(business, user, {metadata=false}={}) {
  const empty=()=>metadata?null:CATALOG_STORES.map(()=>[]);
  if(!business||!user)return empty();
  const d=await db();const t=d.transaction(['kv',...CATALOG_STORES]);
  return new Promise((resolve,reject)=>{
    const req=t.objectStore('kv').get('mikyal_sale_access');
    t.onabort=()=>reject(t.error);
    req.onerror=()=>reject(req.error);
    // Queue the reads during the IDB callback to keep the transaction active on WebKit.
    req.onsuccess=()=>{
      const marker=req.result?.value;
      if(marker?.business!==business||marker.user!==user){resolve(empty());return;}
      Promise.all(CATALOG_STORES.map(k=>wrap(t.objectStore(k).getAll()))).then(rows=>resolve(metadata?{rows,marker}:rows),reject);
    };
  });
}
