// وصول للكتالوج المحلي (IndexedDB) + بحث + باركود
import * as D from './idb.js';
import { norm } from './util.js';
import { getSession } from './api.js';
import { state } from './sync.js';
import { productScan } from './mikyal-product-scan.js';
export let cat = { products: [], units: [], barcodes: [], parties: [], warehouses: [], cash: [], expcats: [], stock: {} };
export async function loadCatalog() {
  const business=state.business, user=getSession()?.user?.id;
  const snapshot=await D.scopedCatalog(business,user);
  if(state.business!==business||getSession()?.user?.id!==user)return cat;
  const records=Object.fromEntries(D.CATALOG_STORES.map((key,i)=>[key,snapshot[i]]));
  const {products:p,product_units:u,product_barcodes:b,parties:pa,warehouses:w,cash_accounts:c,expense_categories:e,stock:s,product_categories:pc,product_suppliers:ps,barcode_conflicts:bc}=records;
  cat = { products: p.filter(x => x.is_active !== false).sort((a, b) => a.name.localeCompare(b.name, 'ar')), units: u, barcodes: b, parties: pa.filter(x => x.is_active !== false).sort((a, b) => a.name.localeCompare(b.name, 'ar')), warehouses: w.filter(x => x.is_active !== false), cash: c.filter(x => x.is_active !== false).sort((a, b) => a.name.localeCompare(b.name, 'ar')), expcats: e, stock: {} };
  cat.categories = [...pc].sort((a, b) => a.name.localeCompare(b.name, 'ar')); cat.catById = Object.fromEntries(pc.map(x => [x.id, x]));
  for (const r of s) cat.stock[r.k] = Number(r.qty_base);
  cat.allProducts = [...p].sort((a, b) => a.name.localeCompare(b.name, 'ar')); cat.allParties = [...pa].sort((a, b) => a.name.localeCompare(b.name, 'ar')); cat.allCash = [...c].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  cat.byId = Object.fromEntries(p.map(x => [x.id, x])); cat.unitsOf = {};
  for (const x of u.filter(x => x.is_active !== false)) (cat.unitsOf[x.product_id] ||= []).push(x);
  for (const k in cat.unitsOf) cat.unitsOf[k].sort((a, b) => a.level_no - b.level_no);
  cat.unitById = Object.fromEntries(u.map(x => [x.id, x]));
  cat.psOf = {}; cat.psKey = {}; for (const x of ps) { (cat.psOf[x.product_id] ||= []).push(x); cat.psKey[x.product_id + '|' + x.supplier_id] = x; }
  cat.conflicts = bc.filter(x => x.status === 'open');
  return cat;
}
export const stockOf = (pid, wh) => Number(cat.stock[pid + '|' + wh] || 0);
export async function adjustStock(pid, wh, delta) {   // تقدير محلي فقط حتى السحب القادم (الخادم هو المرجع)
  const k = pid + '|' + wh; const cur = cat.stock[k] || 0; cat.stock[k] = cur + delta; await D.put('stock', { k, product_id: pid, warehouse_id: wh, qty_base: cat.stock[k] });
}
export function searchProducts(q, limit = 30) {
  const n = norm(q); if (!n) return cat.products.slice(0, limit);
  const bc = cat.barcodes.filter(b => b.barcode.includes(q.trim())).map(b => b.product_id);
  return cat.products.filter(p => norm(p.name).includes(n) || norm(p.sku || '').includes(n) || bc.includes(p.id)).slice(0, limit);
}
// مطابقة باركود تامة: ترجع الصنف والوحدة المرتبطة بالباركود
export function matchProductScan(code,unitRequired=true) {
  return productScan(code,{business:state.business,barcodes:cat.barcodes,productById:cat.byId??{},unitById:cat.unitById??{},unitRequired});
}
export function byBarcode(code) {
  const match=matchProductScan(code);return match.state==='matched'?match:null;
}
export const partyName = id => cat.parties.find(p => p.id === id)?.name || '';
export const baseUnit = pid => (cat.unitsOf[pid] || []).find(u => u.is_base) || (cat.unitsOf[pid] || [])[0];
export const can = (perms, p) => (perms || []).includes(p);

// باركود داخلي تلقائي EAN-13 (يبدأ بـ 2 = استعمال داخلي) وفريد داخل الكتالوج المحلي
export function genBarcode(extra = []) {
  for (let n = 0; n < 50; n++) {
    const body = '2' + String(Date.now() % 1e8).padStart(8, '0') + String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    let s = 0; for (let i = 0; i < 12; i++) s += Number(body[i]) * (i % 2 ? 3 : 1);
    const code = body + ((10 - s % 10) % 10);
    if (!cat.barcodes.some(b => b.barcode === code) && !extra.includes(code)) return code;
  }
  throw new Error('تعذّر توليد باركود فريد');
}
export const barcodesOfUnit = id => cat.barcodes.filter(b => b.product_unit_id === id).map(b => b.barcode);
