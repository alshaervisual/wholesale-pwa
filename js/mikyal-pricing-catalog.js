import { recordedDecimal } from './mikyal-pricing-math.js';
import { productScan } from './mikyal-product-scan.js';
import { norm, warehouseLabel } from './util.js';

// Accept only active, same-business rows from the authenticated catalog snapshot.
export function priceCatalog(raw,business,canCost=false){
  const scoped=(key)=>Array.isArray(raw?.[key])?raw[key].filter(x=>x?.business_id===business&&x.is_active!==false):[];
  const products=scoped('products').filter(x=>typeof x.id==='string'&&typeof x.name==='string'&&x.name.trim());
  const warehouses=scoped('warehouses').filter(x=>typeof x.id==='string'&&typeof x.name==='string'&&x.name.trim());
  const productById=Object.fromEntries(products.map(x=>[x.id,x]));
  const warehouseById=Object.fromEntries(warehouses.map(x=>[x.id,x]));
  const units=scoped('product_units').filter(x=>Object.hasOwn(productById,x.product_id)&&typeof x.id==='string'&&typeof x.unit_name==='string').map(x=>({
    id:x.id,business_id:business,product_id:x.product_id,unit_name:x.unit_name,level_no:x.level_no,is_base:x.is_base===true,
    conversion:recordedDecimal(x.conversion_to_base),sale:recordedDecimal(x.default_sale_price),...(canCost?{purchase:recordedDecimal(x.default_purchase_price)}:{})
  }));
  const unitById=Object.fromEntries(units.map(x=>[x.id,x]));
  const barcodes=scoped('product_barcodes').filter(x=>typeof x.barcode==='string');
  const stock=new Map();
  // Existing sync stock summaries may omit business_id. They are inside the scoped snapshot and need both scoped parent IDs.
  for(const r of Array.isArray(raw?.stock)?raw.stock:[]){
    if(!r||r.business_id!=null&&r.business_id!==business)continue;
    if(!Object.hasOwn(warehouseById,r.warehouse_id)||!Object.hasOwn(productById,r.product_id))continue;
    if(r.qty_base==null||(typeof r.qty_base!=='number'&&typeof r.qty_base!=='string')||!String(r.qty_base).trim()||!Number.isFinite(Number(r.qty_base)))continue;
    stock.set(`${r.product_id}|${r.warehouse_id}`,Number(r.qty_base));
  }
  return {
    warehouses:warehouses.map(w=>({id:w.id,label:warehouseLabel(w,warehouses)})),
    scan:code=>productScan(code,{business,barcodes,productById,unitById}),
    find(query,warehouse='',exactId=null){
      const q=norm(query);if(!q&&!exactId)return [];
      if(warehouse&&!Object.hasOwn(warehouseById,warehouse))return [];
      const codes=new Set(q?barcodes.filter(b=>b.barcode===String(query).trim()).map(b=>b.product_id):[]);
      return products.filter(p=>exactId?p.id===exactId:norm(p.name).includes(q)||norm(p.sku).includes(q)||norm(p.sku_alt).includes(q)||codes.has(p.id)).flatMap(p=>{
        const qs=warehouse?[stock.get(p.id+'|'+warehouse)]:warehouses.map(w=>stock.get(p.id+'|'+w.id));
        const all=qs.filter(q=>q!==undefined),qty=all.length?all.reduce((a,b)=>a+b,0):null;
        if(warehouse&&!(qty>0))return [];
        return [{id:p.id,name:p.name,sku:p.sku,qty,units:units.filter(u=>u.product_id===p.id).sort((a,b)=>Number(a.level_no)-Number(b.level_no))}];
      }).slice(0,20);
    }
  };
}
