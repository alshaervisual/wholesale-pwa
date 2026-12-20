export const isDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export const statementRange=(from,to)=>isDate(from)&&isDate(to)&&from<=to?{from,to}:null;
const dateWords=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const validProductRangeLabel=range=>dateWords.formatRange(new Date(range.from+'T12:00:00Z'),new Date(range.to+'T12:00:00Z'));
