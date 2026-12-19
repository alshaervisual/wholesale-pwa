export {statementRange} from './mikyal-party-statement.js';
const dateWords=new Intl.DateTimeFormat('ar-PS',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const validProductRangeLabel=range=>dateWords.formatRange(new Date(range.from+'T12:00:00Z'),new Date(range.to+'T12:00:00Z'));
