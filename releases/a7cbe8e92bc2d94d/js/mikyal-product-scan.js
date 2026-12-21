// A scan supplies an exact stored code. Never use a partial/name match or change its unit.
export function productScan(code,{business,barcodes,productById,unitById,unitRequired=true}){
  const text=typeof code==='string'?code.trim():'';
  if(!text||!business)return {state:'missing'};
  const exact=barcodes.filter(b=>b?.business_id===business&&b.is_active!==false&&b.barcode===text);
  if(!exact.length)return {state:'missing'};
  const productIds=new Set(exact.map(b=>b.product_id));
  if(productIds.size!==1)return {state:'conflict'};
  const product=productById[exact[0].product_id];
  if(product?.business_id!==business)return {state:'unavailable'};
  const unitIds=new Set(exact.map(b=>b.product_unit_id));
  if(unitIds.size!==1)return unitRequired?{state:'conflict'}:{state:'matched',product,unit:null};
  const unit=unitById[exact[0].product_unit_id];
  if(unit?.business_id!==business||unit.product_id!==product.id||unit.is_active===false)return unitRequired?{state:'unavailable'}:{state:'matched',product,unit:null};
  return {state:'matched',product,unit};
}
