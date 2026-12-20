// Product restrictions apply to new invoice lines, not to retained inventory history.
const known=new Set(['active','paused','no_sale','no_purchase','discontinued']);
export function invoiceProductBlock(product,kind){
  if(!product)return 'missing';
  const status=product.status ?? (product.is_active===false?'paused':'active');
  if(!known.has(status))return 'unknown';
  if(status==='paused'||status==='discontinued')return status;
  if(product.is_active===false)return 'paused';
  if((kind==='sale'&&status==='no_sale')||(kind==='purchase'&&status==='no_purchase'))return status;
  return null;
}
export const invoiceProductNotice={
  paused:'الصنف موقوف مؤقتاً',discontinued:'الصنف متوقف نهائياً',no_sale:'الصنف ممنوع البيع',no_purchase:'الصنف ممنوع الشراء',
  missing:'ما قدرنا نطابق الصنف مع الكتالوج',unknown:'ما قدرنا نتحقق من حالة الصنف',
};
