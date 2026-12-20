import {validPartyAccountId as uuid,reportNumber as numeric} from './mikyal-report-validation.js';

const text=x=>typeof x==='string'&&x.trim()!=='';
const rangeExpression=(key,range)=>`(${key}.gte.${range.from},${key}.lte.${range.to})`;
const countSignature=r=>JSON.stringify([r.count_no,r.date,r.type,r.product,Number(r.system),Number(r.counted),Number(r.diff),r.disposition,Number(r.cost)]);
const damageSignature=r=>JSON.stringify([r.date,r.type,r.product,Number(r.qty),r.reason,Number(r.cost)]);
const optionalParts=value=>{
  if(!Array.isArray(value)||!value.length||!value.every(p=>uuid(p?.unit_id)&&numeric(p.qty)&&Number(p.qty)>=0))return null;
  const seen=new Set();if(value.some(p=>seen.has(p.unit_id)||!seen.add(p.unit_id)))return null;
  return value.map(p=>({id:p.unit_id,qty:Number(p.qty)}));
};
const mapCount=(r,biz)=>{
  const p=r?.product,c=r?.header;
  if(r?.business_id!==biz||!uuid(r.id)||!uuid(r.product_id)||p?.id!==r.product_id||p?.business_id!==biz||!text(p.name)||!uuid(r.stock_count_id)||c?.id!==r.stock_count_id||c?.business_id!==biz||!text(c.count_no)||!text(c.count_date)||!text(c.count_type)||!text(r.disposition)||![r.system_quantity_base,r.counted_quantity_base,r.difference_quantity_base,r.cost_amount].every(numeric))return null;
  return {line:r.id,productId:p.id,parts:optionalParts(r.parts),posted:c.status==='approved',zeroKnown:c.count_type==='opening'?numeric(r.opening_unit_cost_base)&&Number(r.opening_unit_cost_base)===0:true,data:{count_no:c.count_no,date:c.count_date,type:c.count_type,product:p.name,system:r.system_quantity_base,counted:r.counted_quantity_base,diff:r.difference_quantity_base,disposition:r.disposition,cost:r.cost_amount}};
};
const mapDamage=(r,biz)=>{
  const p=r?.product;
  if(r?.business_id!==biz||!uuid(r.id)||!uuid(r.product_id)||p?.id!==r.product_id||p?.business_id!==biz||!text(p.name)||!text(r.event_date)||!text(r.event_type)||!numeric(r.quantity_base)||!numeric(r.cost_amount)||!(r.reason===null||typeof r.reason==='string'))return null;
  return {line:r.id,productId:p.id,parts:null,posted:typeof r.posted_at==='string'&&Number.isFinite(Date.parse(r.posted_at)),zeroKnown:true,data:{date:r.event_date,type:r.event_type,product:p.name,qty:r.quantity_base,reason:r.reason,cost:r.cost_amount}};
};

// The canonical RPC supplies the rows but not IDs. Exact multiset corroboration
// with the normal RLS-protected tables is required before attaching current unit
// names. Never identify a product by display name or by row position.
export function matchCountDamageDetails(rows,records,{kind,biz}){
  if(!Array.isArray(records)||records.length!==rows.length)return rows.map(()=>null);
  const key=kind==='count'?countSignature:damageSignature,parse=kind==='count'?mapCount:mapDamage;
  const incoming=new Map(),expected=new Map(),seen=new Set();
  for(const row of rows){const k=key(row);expected.set(k,(expected.get(k)||0)+1);}
  for(const record of records){const source=parse(record,biz);if(!source||seen.has(source.line))return rows.map(()=>null);seen.add(source.line);
    const k=key(source.data);if(!expected.has(k))return rows.map(()=>null);
    incoming.set(k,[...(incoming.get(k)||[]),source]);
  }
  if([...expected].some(([k,n])=>incoming.get(k)?.length!==n))return rows.map(()=>null);
  return rows.map(row=>{
    const sources=incoming.get(key(row)),first=sources[0];
    return sources.every(s=>s.productId===first.productId&&JSON.stringify(s.parts)===JSON.stringify(first.parts))?{productId:first.productId,parts:first.parts,zeroVerified:sources.every(s=>s.posted&&s.zeroKnown)}:null;
  });
}

export async function readCountDamageUnits(report,{biz,range,select,signal,active}){
  const countQuery={select:'id,business_id,stock_count_id,product_id,system_quantity_base,counted_quantity_base,difference_quantity_base,disposition,cost_amount,opening_unit_cost_base,parts,header:stock_counts!stock_count_items_stock_count_id_business_id_fkey!inner(id,business_id,count_no,count_date,count_type,status),product:products!stock_count_items_product_id_business_id_fkey!inner(id,business_id,name)',business_id:'eq.'+biz,'header.business_id':'eq.'+biz,'header.and':rangeExpression('count_date',range),order:'id.asc',limit:'1000'};
  const damageQuery={select:'id,business_id,product_id,event_date,quantity_base,event_type,reason,cost_amount,posted_at,product:products!damage_events_product_id_business_id_fkey!inner(id,business_id,name)',business_id:'eq.'+biz,and:rangeExpression('event_date',range),order:'id.asc',limit:'1000'};
  const scoped=async(kind,rows,table,query)=>{
    if(!rows.length)return [];
    if(!active()||signal.aborted||rows.length>1000)return rows.map(()=>null);
    try{return matchCountDamageDetails(rows,await select(table,new URLSearchParams(query).toString(),{signal}),{kind,biz});}
    catch{return rows.map(()=>null);}
  };
  const [counts,damage]=await Promise.all([scoped('count',report.counts,'stock_count_items',countQuery),scoped('damage',report.damage,'damage_events',damageQuery)]);
  const ids=[...new Set([...counts,...damage].filter(Boolean).map(x=>x.productId))],units=new Map();
  for(let i=0;i<ids.length;i+=50){
    if(!active()||signal.aborted)break;
    const members=ids.slice(i,i+50), query=new URLSearchParams({select:'id,business_id,product_id,unit_name,is_base',business_id:'eq.'+biz,product_id:'in.('+members.join(',')+')',order:'id.asc',limit:'1000'});
    try{
      const rows=await select('product_units',query.toString(),{signal});
      if(!Array.isArray(rows)||rows.length>=1000||rows.some(u=>!uuid(u?.id)||u.business_id!==biz||!members.includes(u.product_id)||!text(u.unit_name)||typeof u.is_base!=='boolean')||new Set(rows.map(u=>u.id)).size!==rows.length)continue;
      for(const u of rows){const group=units.get(u.product_id)||[];group.push(u);units.set(u.product_id,group);}
    }catch{/* No catalog guess when read or permission fails. */}
  }
  const names=row=>{
    if(!row||!active()||signal.aborted)return null;
    const group=units.get(row.productId)||[],bases=group.filter(u=>u.is_base),base=bases.length===1?bases[0].unit_name:null;
    const parts=row.parts?.map(p=>({qty:p.qty,name:group.find(u=>u.id===p.id)?.unit_name||null}))||null;
    return {base,parts,zeroVerified:row.zeroVerified};
  };
  return {counts:counts.map(names),damage:damage.map(names)};
}

// Use the actual quantity that was priced, not the quantity entered for a
// periodic count. A zero total can also mean that no inventory was priced.
export function postedAverageBaseCost(row,kind,zeroVerified=false){
  if(!numeric(row?.cost))return null;
  const cost=Number(row.cost);if(cost<0||cost===0&&!zeroVerified)return null;
  let quantity;
  if(kind==='damage'&&numeric(row.qty))quantity=Number(row.qty);
  else if(kind==='count'&&row.type==='opening'&&numeric(row.counted))quantity=Number(row.counted);
  else if(kind==='count'&&row.type==='periodic'&&['adjust_stock','unitemized_sales'].includes(row.disposition)&&numeric(row.diff))quantity=Math.abs(Number(row.diff));
  if(!(quantity>0))return null;
  const average=cost/quantity;return Number.isFinite(average)?average:null;
}
