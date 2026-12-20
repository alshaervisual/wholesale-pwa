import { h } from './util.js';
import { iconEl as icon } from './icons.js';

// Shared, derived views for workflows not present in the accepted Apple design books.
export const workspaceHeading=(area,title,copy,glyph)=>h('header',{class:'mk-work-heading'},h('div',{},h('span',{class:'mk-work-kicker'},area),h('h1',{},title),h('p',{},copy)),h('span',{class:'mk-work-symbol','aria-hidden':'true'},icon(glyph)));
export const sectionHead=(title,copy,glyph)=>h('header',{class:'mk-work-section-head'},h('span',{class:'mk-work-symbol','aria-hidden':'true'},icon(glyph)),h('div',{},h('h2',{},title),copy?h('p',{},copy):null));
export const metricRows=rows=>h('dl',{class:'mk-work-metrics'},rows.map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},h('bdi',{},value==null?'غير متاح':String(value))))));
export const checkNotice=(id,text)=>h('p',{class:'mk-work-notice',id},icon('circle-check'),h('span',{},text));
