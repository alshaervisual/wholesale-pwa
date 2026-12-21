const six=n=>Math.round(n*1e6)/1e6;
// Mirrors the purchase RPC: the document total rounds the sum of the raw
// extended prices minus the draft line discounts, not the per-line UI totals.
export function purchaseTotals(items,payments){
 const total=six(items.reduce((a,i)=>a+i.qty*i.price-i.discount,0));
 const requested=six(payments.reduce((a,p)=>a+p.amount,0));
 return {total,requested,remaining:six(Math.max(total-requested,0)),over:six(Math.max(requested-total,0))};
}
export function purchaseIssue({items,payments,cashIds,warehouseId,supplierId,date,mode}){
 if(!supplierId)return 'supplier';
 if(!warehouseId)return 'warehouse';
 if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(`${date}T00:00:00Z`))||new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)!==date)return 'date';
 if(!items.length)return 'items';
 if(items.some(i=>!i.product_id||!i.unit_id||![i.qty,i.price,i.discount].every(Number.isFinite)||i.qty<=0||i.price<=0||i.discount<0||i.discount>i.qty*i.price))return 'line';
 if(payments.some(p=>!cashIds.has(p.cash_account_id)||!Number.isFinite(p.amount)||p.amount<=0)||(mode!=='debt'&&!payments.length))return 'payment';
 if(purchaseTotals(items,payments).over>0)return 'over';
 return null;
}
