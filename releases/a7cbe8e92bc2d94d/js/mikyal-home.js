import {sectionEntries,sharedMore} from './mikyal-more.js';
import {mikyalMark} from './mikyal-pilot-ui.js';
import { h, loadingSkeleton } from './util.js';
import { iconEl as icon } from './icons.js';
import { rpc, select as dbSelect, getSession } from './api.js';
import { outboxByStatus } from './idb.js';
import { state as sync } from './sync.js';
import { QUEUE_STATES, monthRange, queueCounts, scopedQueueCounts, reportValues } from './mikyal-home-data.js';

import {statementRange} from './mikyal-product-range.js';

const TEXT = {
  ar: {
    brand: 'مكيال', workspace: 'مساحة العمل', fallback: 'محل الجملة', home: 'الرئيسية', sales: 'المبيعات', purchases: 'المشتريات',
    invoices: 'الفواتير', inventory: 'المخزون', items: 'الأصناف والجهات', finance: 'المال والحسابات', reports: 'التقارير', sync: 'المزامنة', settings: 'الإعدادات',
    skip: 'انتقل إلى المحتوى', nav: 'أقسام مكيال', more: 'المزيد', close: 'إغلاق', en: 'English', theme: 'الوضع الداكن', lightTheme: 'الوضع الفاتح',
    myWork:'شغلي', myToday:'مبيعاتي اليوم', myPostedCount:'الفواتير المسجّلة', myPostedTotal:'إجمالي فواتيري', myTodayHelp:'هاي الفواتير اللي سجلتها اليوم حسب توقيت المحل. المعلّق إله سجل لحاله.', myTodayError:'ما قدرنا نجيب مبيعاتك اليوم.', myInvoices:'فواتيري', tools:'الأدوات', pricing:'الحاسبة وكاشف الأسعار', pricingDesc:'احسب أو افحص سعر البيع', scanSales:'ابحث أو امسح فاتورة بيع',
    title: 'لوحة التحكم', intro: 'تابع أداء المحل وابدأ أعمالك اليومية من مكان واحد.', saleAction: 'فاتورة بيع', invoiceAction: 'عرض الفواتير',
    summary: 'ملخّص الشهر', confirmed: 'مؤكّد من الخادم', posted: 'مبالغ مسجّلة في الدفتر. العمليات المعلّقة لا تدخل في هذه المبالغ.',
    net_sales: 'صافي المبيعات', gross_profit: 'مجمل الربح', net_profit: 'صافي الربح', missing: 'غير متاح', loading: 'جارٍ جلب الملخّص…',
    restricted: 'الملخّص المالي يحتاج صلاحية عرض التكلفة.', offlineSummary: 'اتصل بالإنترنت لعرض آخر أرقام الخادم. لا نعرض أرقامًا قديمة أو أصفارًا بدلها.',
    verify: 'تعذّر التحقق من صلاحية الملخّص. راجع حالة المزامنة.', error: 'تعذّر جلب ملخّص الشهر. حاول مرة أخرى.', retry: 'إعادة المحاولة',
    checkedAt: 'وقت القراءة', refresh: 'تحديث الملخّص', openReport: 'عرض التقارير', local: 'محلي على هذا الجهاز', queue: 'حالة المزامنة',
    waiting: 'بانتظار المزامنة', failed: 'تحتاج مراجعة', noQueue: 'لا توجد عمليات معلّقة أو تحتاج مراجعة هنا.', queueLoad: 'جارٍ التحقق من حالة المزامنة…',
    queueError: 'تعذّر قراءة حالة المزامنة على هذا الجهاز.', queueNote: 'هذه العمليات منفصلة عن مؤشرات الدفتر في الأعلى.', openQueue: 'فتح سجل المزامنة',
    shortcuts: 'وصول سريع', shortcutsIntro: 'انتقل مباشرة إلى الأدوات اليومية.', inventoryDesc: 'راجع كميات الأصناف والجرد', invoicesDesc: 'ابحث عن فاتورة أو اعرض تفاصيلها', purchasesDesc: 'افتح شاشة فواتير الشراء', itemsDesc: 'اعرض الأصناف والزبائن والموردين',
    offline: 'غير متصل', online: 'متصل', syncing: 'جارٍ المزامنة', sample: 'بيانات تجريبية', dateRange: 'من {from} إلى {to}', other: 'عملية أخرى', month: 'هذا الشهر', prevMonth: 'الشهر الماضي', selected: 'الفترة', purchaseKpi: 'المشتريات الحالية', opx: 'مصاريف الشغل', positive: 'نتيجة موجبة', negative: 'نتيجة سالبة', balanced: 'بدون ربح أو خسارة', accountsNow: 'الأرصدة الحالية', accountsIntro: 'أرصدة اليوم منفصلة عن أرقام الفترة.', stock: 'المخزون والجرد', stockIntro: 'القيمة الحالية منفصلة عن الجرد والتالف في الفترة.', counts: 'بنود الجرد في الفترة', damage: 'حوادث التالف في الفترة', latest: 'آخر الفواتير المسجّلة', documentsWarning: 'ما قدرنا نتحقق من بعض الفواتير.', noDocuments: 'ما في فواتير حالية مسجّلة ضمن الأنواع المتاحة.', unnamedSale: 'بيع نقدي', saleLabel: 'فاتورة بيع', purchaseLabel: 'فاتورة شراء', receipt: 'تسجيل قبض', payout: 'تسجيل دفعة لمورد', actionsInfo: 'اختصارات للعمليات اليومية. بتظهر بحسب صلاحيتك.', olderQueue: 'في عمليات أقدم ما عليها هوية الجهاز والحساب. راجع السجل القديم.', periodIntro: 'اختَر بداية الفترة ونهايتها.', invalidDate: 'اختَر بداية ونهاية بالترتيب الصحيح، لغاية اليوم.', apply: 'تطبيق', from: 'من', to: 'إلى',
  },
  en: {
    brand: 'Mikyal', workspace: 'Workspace', fallback: 'Wholesale store', home: 'Home', sales: 'Sales', purchases: 'Purchases',
    invoices: 'Invoices', inventory: 'Inventory', items: 'Products & contacts', finance: 'Finance', reports: 'Reports', sync: 'Sync', settings: 'Settings',
    skip: 'Skip to content', nav: 'Mikyal sections', more: 'More', close: 'Close', en: 'العربية', theme: 'Dark mode', lightTheme: 'Light mode',
    myWork:'My work', myToday:'My sales today', myPostedCount:'Posted invoices', myPostedTotal:'My invoice total', myTodayHelp:'Invoices you posted today, in the shop’s timezone. Pending work is separate.', myTodayError:'Could not load your sales today.', myInvoices:'My invoices', tools:'Tools', pricing:'Calculator and price checker', pricingDesc:'Calculate or look up a sales price', scanSales:'Find or scan a sales invoice',
    title: 'Overview', intro: 'Track store performance and start your daily work in one place.', saleAction: 'New sales invoice', invoiceAction: 'View invoices',
    summary: 'Month to date', confirmed: 'Confirmed by server', posted: 'Amounts posted to the ledger. Pending activity is not included.',
    net_sales: 'Net sales', gross_profit: 'Gross profit', net_profit: 'Net profit', missing: 'Unavailable', loading: 'Loading your summary…',
    restricted: 'The financial summary requires permission to view costs.', offlineSummary: 'Connect to see the latest server figures. Old totals and placeholder zeros are not shown.',
    verify: 'Summary access could not be verified. Check sync status.', error: 'The month-to-date summary did not load. Try again.', retry: 'Try again',
    checkedAt: 'Read at', refresh: 'Refresh summary', openReport: 'View reports', local: 'On this device', queue: 'Sync status',
    waiting: 'Waiting to sync', failed: 'Needs review', noQueue: 'No queued operations or operations needing review on this device.', queueLoad: 'Checking sync status…',
    queueError: 'Could not read sync status on this device.', queueNote: 'These operations are separate from the posted figures above.', openQueue: 'Open sync log',
    shortcuts: 'Quick access', shortcutsIntro: 'Go straight to your everyday tools.', inventoryDesc: 'Review stock and stock counts', invoicesDesc: 'Find an invoice or view its details', purchasesDesc: 'Open the purchase invoice screen', itemsDesc: 'View products, customers and suppliers',
    offline: 'Offline', online: 'Online', syncing: 'Syncing', sample: 'Sample data', dateRange: '{from} to {to}', other: 'Other action', month: 'This month', prevMonth: 'Last month', selected: 'Period', purchaseKpi: 'Current purchases', opx: 'Operating expenses', positive: 'Profit', negative: 'Loss', balanced: 'Break-even', accountsNow: 'Current balances', accountsIntro: 'Today’s balances are separate from the selected period.', stock: 'Inventory and counts', stockIntro: 'Today’s value is separate from counts and damage in the period.', counts: 'Count lines in period', damage: 'Damage events in period', latest: 'Latest posted invoices', documentsWarning: 'Some invoices could not be verified.', noDocuments: 'No current posted invoices for the available types.', unnamedSale: 'Walk-in sale', saleLabel: 'Sales invoice', purchaseLabel: 'Purchase invoice', receipt: 'Record a receipt', payout: 'Record supplier payment', actionsInfo: 'Your everyday actions, based on the permissions on this account.', olderQueue: 'Some older operations do not identify their device and account. Check the old log.', periodIntro: 'Choose the start and end of the period.', invalidDate: 'Choose a valid date range ending no later than today.', apply: 'Apply', from: 'From', to: 'To',
  },
};

const LINKS = [
  ['home', 'dashboard', 'home'], ['sales', 'sales', 'shopping-cart', 'sales.create'], ['purchases', 'purchases', 'arrow-down-left', 'purchases.create'],
  ['invoices', 'sales/list', 'receipt'], ['pricing','pricing','chart-bar'], ['items', 'items', 'package'], ['inventory', 'inventory', 'package'],
  ['finance', 'finance', 'wallet', 'finance.manage'], ['reports', 'reports', 'chart-bar', 'reports.view'],
  ['sync', 'sync', 'refresh-cw'], ['settings', 'settings', 'settings'],
];
const navLink = key => LINKS.find(([label]) => label === key);
const linkTo = (route, attrs, ...content) => h('a', { href: `#/${route}`, ...attrs }, content);
const control = (label, glyph, fn, attrs = {}) => h('button', { type: 'button', class: 'mk-icon-btn', title: label, 'aria-label': label, onclick: fn, ...attrs }, icon(glyph));
const chip = (label, tone, glyph) => h('span', { class: `mk-chip mk-${tone}` }, glyph && icon(glyph), label);
const n = (name, ...kids) => h('div', { class: `mk-${name}` }, kids);
function arrow() {
  const svg = icon('chevron-down'); svg.classList.add('mk-chevron'); return svg;
}
function translateRange(template, from, to) { return template.replace('{from}', from).replace('{to}', to); }
function storePref(key, value) { try { localStorage.setItem(key, value); } catch {} }
function initialLocale() { try { return localStorage.getItem('mikyal.home.language') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; } }

// Dependency overrides are test-only and never chosen by URL or query string.
export function mountHome(container, ctx, { applyTheme, focus = false, read = rpc, select = dbSelect, readQueue = outboxByStatus, sample = false } = {}) {
  let locale = initialLocale();
  const business = ctx.businesses?.find(entry => entry.id === ctx.business);
  const actor=getSession()?.user?.id||null, biz=ctx.business;
  const currency = /^[A-Z]{3}$/.test(business?.currency || '') ? business.currency : null;
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const mode = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const isOnline = () => navigator.onLine;
  const sameUser=()=>!signal.aborted&&(!actor||getSession()?.user?.id===actor)&&ctx.business===biz;
  const enhanced=!!actor&&!!business;
  const roles = () => sync.pullAccess?.business === ctx.business ? sync.pullAccess.permissions : (isOnline() ? [] : ctx.perms || []);
  const myWork = () => roles().includes('cashier.workspace');
  const financialAccess = () => !isOnline() ? 'offline' : sync.pullAccess?.business !== ctx.business ? 'unknown' : roles().includes('reports.view_cost') ? 'allowed' : 'restricted';
  const allowed = ([key, , , perm]) => !perm || roles().includes(perm) || (key === 'reports' && (roles().includes('reports.view_cost')||roles().includes('finance.manage')));
  const root = h('div', { class: 'mk-home' });
  const initialDocument = { lang: document.documentElement.lang, dir: document.documentElement.dir, title: document.title };
  const live = container.getAttribute('aria-live');
  container.removeAttribute('aria-live');
  container.replaceChildren(root);
  let report = { kind: 'idle' }, queue = { kind: 'loading' }, period = monthRange(), selected=null, supplements={};
  let reportTask, extraTask, extraKey='', queueEpoch = 0;
  let heading, main, summary, syncPanel, summaryBody, summaryPeriod, summaryControls, queueBody, connection, layoutRoles, moreDialog, otherDialog, rangeDialog, balancesBody, stockBody, latestBody, readMark, rangeTitle;
  const t = key => TEXT[locale][key];
  const fmt = (amount, integer = false) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en', {
    minimumFractionDigits: integer ? 0 : 2, maximumFractionDigits: integer ? 0 : 6,
  }).format(amount);
  const date = (value, extra) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en', extra).format(value);
  const dateFrom = iso => new Date(`${iso}T12:00:00`);
  const bodyHeading = (id, text, intro) => n('section-title', h('h2', { id }, text), intro && h('p', {}, intro));
  const bodyStatus = (text, glyph) => n('message', icon(glyph), h('p', {}, text));
  const labelTime = checkedAt => date(checkedAt, { hour: 'numeric', minute: '2-digit', second: '2-digit' });

  function goto(entry, variant = '') {
    const [key, route, glyph] = entry;
    return linkTo(route, { class: `mk-nav-link ${variant}`.trim(), 'aria-current': key === 'home' ? 'page' : null }, icon(glyph), h('span', {}, t(key==='pricing'?'tools':key)));
  }
  function render(focusTarget) {
    for(const d of [moreDialog,otherDialog,rangeDialog])if(d?.open)d.close();
    root.lang = locale; root.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = root.lang; document.documentElement.dir = root.dir;
    const personal=myWork();
    document.title = `${t(personal?'myWork':'home')} | ${t('brand')}`;
    const entries = LINKS.filter(entry=>allowed(entry)&&(!personal||['home','sales','invoices','pricing','sync','settings'].includes(entry[0])));
    root.dataset.workspace=personal?'cashier':'business';
    layoutRoles = roles().join('|');
    const name = business?.name || t('fallback');
    const lead = entries.some(([key]) => key === 'sales');
    const primary = linkTo(lead ? 'sales' : 'sales/list', { class: 'mk-primary' }, icon(lead ? 'plus' : 'receipt'), t(lead ? 'saleAction' : 'invoiceAction'));
    heading = h('h1', { tabindex: '-1', id: 'mk-view-title' }, t(personal?'myWork':'title'));
    summaryBody = n('summary-body'); summaryBody.setAttribute('aria-live', 'polite');
    summaryPeriod = n('period');
    summaryControls = n('summary-controls');
    queueBody = n('queue-body'); queueBody.setAttribute('aria-live', 'polite');
    connection = n('connection'); connection.setAttribute('role', 'status');
    const counters = h('div',{class:'mk-board-visually-hidden'},bodyHeading('mk-summary-title',t(personal?'myToday':'summary')));
    summary = h('section', { class: 'mk-summary', 'aria-labelledby': 'mk-summary-title' }, counters, summaryBody);
    const quickKeys = personal?['invoices','pricing']:entries.some(([key]) => key === 'purchases') ? ['invoices', 'inventory', 'purchases'] : ['invoices', 'inventory', 'items'];
    const quick = h('section', { class: 'mk-panel mk-quick', 'aria-labelledby': 'mk-quick-title' },
      bodyHeading('mk-quick-title', t('shortcuts'), t('shortcutsIntro')),
      h('ul', { class: 'mk-quick-list' }, quickKeys.map(key => {
        const [, route, glyph] = navLink(key);
        return h('li', {}, linkTo(route, { class: 'mk-quick-link' }, n('tile', icon(glyph)), n('quick-text', h('b', {}, t(key)), h('span', {}, t(`${key}Desc`))), arrow()));
      })));
    quick.classList.add('mk-board-quick');
    syncPanel = h('section', { class: 'mk-queue mk-board-queue', 'aria-label': t('queue') },queueBody);
    balancesBody=n('board-balances');stockBody=n('board-stock');latestBody=n('board-latest');readMark=h('p',{class:'mk-board-readmark'});
    const brand = n('brand', n('brand-icon', mikyalMark()), n('brand-text', h('strong', {}, t('brand')), h('span', {}, t('workspace'))));
    const mobileKeys = ['home', 'invoices', personal?'pricing':'inventory'];
    const navPrimary = entries.filter(([key]) => mobileKeys.includes(key));
    const rail = h('aside', { class: 'mk-rail' }, brand,
      h('nav', { class: 'mk-rail-nav', 'aria-label': t('nav') }, n('nav-main', navPrimary.map(entry => goto(entry)), control(t('more'), 'ellipsis', e => moreDialog.openMore(e.currentTarget), {'aria-haspopup':'dialog'}))));
    const shortcuts=h('details',{class:'mk-board-shortcut-drawer'},h('summary',{},t('shortcuts')),quick);
    moreDialog=sharedMore({initialLanguage:locale,items:()=>sectionEntries(roles()),footer:shortcuts,onLanguage:(next,sheet)=>{sheet.close();locale=next;render('.mk-more');}});
    moreDialog.id='mk-more';
    const moreButton = h('button', { type:'button', class:'mk-nav-link mk-more', 'aria-haspopup':'dialog', 'aria-controls':'mk-more',
      onclick:e => moreDialog.openMore(e.currentTarget) }, icon('ellipsis'), h('span', {}, t('more')));
    const bottom = h('nav', { class:'mk-bottom mk-mobile-dock', 'aria-label':t('nav') }, mobileKeys.map(key => goto(navLink(key))), moreButton);
    function themeLabel() { return mode() === 'dark' ? t('lightTheme') : t('theme'); }
    const themeButton = control(themeLabel(), mode() === 'dark' ? 'sun' : 'moon', () => {
      const next = mode() === 'dark' ? 'light' : 'dark';
      applyTheme?.(next); storePref('theme', next);
      themeButton.title = themeLabel(); themeButton.setAttribute('aria-label', themeLabel());
      themeButton.replaceChildren(icon(next === 'dark' ? 'sun' : 'moon'));
    });
    const header = h('header', { class: 'mk-header' },
      n('business', n('business-icon', mikyalMark()), n('business-text', h('span', {}, t('brand')), h('bdi', { dir: 'auto' }, name))),
      n('header-tools', connection, themeButton));
    const openOther=h('button',{type:'button',class:'mk-secondary mk-board-other','aria-haspopup':'dialog',onclick:()=>otherDialog.showModal()},icon('chevron-down'),t('other'));
    const canFinance=roles().includes('finance.manage'),canSale=roles().includes('sales.create'),canPurchase=roles().includes('purchases.create');
    otherDialog=h('dialog',{class:'mk-dialog mk-board-sheet',dir:root.dir,'aria-labelledby':'mk-board-other-title'});
    const otherClose=h('button',{type:'button',class:'mk-secondary',onclick:()=>otherDialog.close()},t('close'));
    otherDialog.append(h('header',{class:'mk-board-sheet-head'},h('h2',{id:'mk-board-other-title'},t('other')),otherClose),h('p',{},t('actionsInfo')),h('div',{class:'mk-board-action-list'},
      canPurchase?linkTo('purchases',{class:'mk-secondary'},icon('file-text'),t('purchaseLabel')):null,
      canFinance&&canSale?linkTo('finance/customer-receipt',{class:'mk-secondary'},icon('arrow-down-left'),t('receipt')):null,
      canFinance&&canPurchase?linkTo('finance/supplier-pay',{class:'mk-secondary'},icon('arrow-up-right'),t('payout')):null,
      canFinance&&!canPurchase&&!canSale?linkTo('finance',{class:'mk-secondary'},icon('wallet'),t('finance')):null,
      !canPurchase&&!canFinance?linkTo('sales/list',{class:'mk-secondary'},icon('receipt'),t('invoiceAction')):null));
    otherDialog.addEventListener('close',()=>openOther.focus({preventScroll:true}));
    const start=h('input',{id:'mk-home-from',type:'date',required:true}),finish=h('input',{id:'mk-home-to',type:'date',required:true}),rangeError=h('p',{class:'mk-board-error',role:'alert'});
    rangeTitle=h('span',{},selected?t('selected'):t('month'));
    const openRange=h('button',{type:'button',class:'mk-secondary mk-board-period-button','aria-haspopup':'dialog',onclick:()=>{
      rangeError.textContent='';start.value=period.from;finish.value=period.to;start.max=monthRange().to;finish.max=start.max;rangeDialog.showModal();
    }},icon('calendar'),rangeTitle);
    rangeDialog=h('dialog',{class:'mk-dialog mk-board-sheet',dir:root.dir,'aria-labelledby':'mk-board-range-title'});
    const rangeClose=h('button',{type:'button',class:'mk-secondary',onclick:()=>rangeDialog.close()},t('close'));
    const changeRange=r=>{selected=r;period=selected||monthRange();rangeTitle.textContent=selected?t('selected'):t('month');rangeDialog.close();return refreshHome(true);};
    const lastMonth=()=>{const now=new Date(),end=new Date(now.getFullYear(),now.getMonth(),0);return monthRange(end);};
    rangeDialog.append(h('header',{class:'mk-board-sheet-head'},h('h2',{id:'mk-board-range-title'},t('selected')),rangeClose),
      h('div',{class:'mk-board-period-chips'},h('button',{type:'button',class:'mk-secondary',onclick:()=>changeRange(null)},t('month')),h('button',{type:'button',class:'mk-secondary',onclick:()=>changeRange(lastMonth())},t('prevMonth'))),
      h('form',{class:'mk-board-period-form',onsubmit:e=>{e.preventDefault();const r=statementRange(start.value,finish.value);if(!r||r.to>monthRange().to){rangeError.textContent=t('invalidDate');return;}return changeRange(r);}},h('p',{},t('periodIntro')),h('div',{class:'mk-board-period-fields'},h('label',{for:start.id},t('from'),start),h('label',{for:finish.id},t('to'),finish)),rangeError,h('button',{class:'mk-primary',type:'submit'},t('apply'))));
    rangeDialog.addEventListener('close',()=>openRange.focus({preventScroll:true}));
    if(personal&&roles().includes('cashier.sales_actions'))quick.querySelector('.mk-quick-list').append(h('li',{},linkTo('finance/customer-receipt',{class:'mk-quick-link'},n('tile',icon('arrow-down-left')),n('quick-text',h('b',{},t('receipt')),h('span',{},locale==='en'?'Record a payment from a customer.':'استلم دفعة من عميل.')),arrow())));
    const dock=h('div',{class:'mk-board-dock'},h('div',{class:'mk-board-dock-actions'},primary,personal?linkTo('invoices/sale',{class:'mk-secondary'},icon('scan-barcode'),t('scanSales')):openOther),bottom);
    main = h('main', { class: 'mk-content', id: 'mk-main', 'aria-labelledby': 'mk-view-title' },
      h('header',{class:'mk-board-title'},n('board-title-copy',h('p',{class:'mk-board-store'},name,sample?' · '+t('sample'):null),heading,summaryPeriod),personal?null:openRange),
      summary,balancesBody,latestBody,stockBody,syncPanel,readMark,personal?quick:null);
    const skip = linkTo('', { class: 'mk-skip', href: '#mk-main', onclick: event => { event.preventDefault(); heading.focus(); heading.scrollIntoView({ block: 'start' }); } }, t('skip'));
    root.classList.add('mk-home-board');root.replaceChildren(skip, rail, header, main, dock, moreDialog,otherDialog,rangeDialog);
    updateConnection(); paintReport(); paintQueue();paintSupplements();
    if (focusTarget) root.querySelector(focusTarget)?.focus({ preventScroll: true });
  }

  function updateConnection() {
    const kind = !isOnline() ? 'offline' : sync.flushing ? 'syncing' : 'online';
    if (connection.dataset.state === kind) return;
    connection.dataset.state = kind;
    connection.replaceChildren(chip(t(kind), kind === 'offline' ? 'offline' : kind === 'syncing' ? 'pending' : 'connected'));
  }

  const renderMoney=(amount,code=currency,hero=false)=>h('bdi',{dir:'ltr',class:Number(amount)<0?'mk-loss':null},fmt(amount),code?[' ',h('small',{class:hero?'mk-hero-currency':'mk-board-money-code'},code)]:null);
  const unavailable=()=>h('span',{class:'mk-missing'},t('missing'));
  const held=()=>h('span',{class:'mk-missing'},t('loading'));
  const infoNumber=(source,key,isMoney=true)=>source?.kind==='ok'&&Object.hasOwn(source.values,key)?isMoney?renderMoney(source.values[key]):h('bdi',{dir:'ltr'},fmt(source.values[key],true)):source?.kind==='loading'?held():unavailable();
  const boardRows=items=>h('dl',{class:'mk-board-rows'},items.map(([title,val])=>h('div',{},h('dt',{},title),h('dd',{},val))));
  const sectionTitle=(key,glyph,intro)=>h('header',{class:'mk-board-section-head'},n('board-section-copy',h('h2',{},t(key)),intro?h('p',{},t(intro)):null),icon(glyph));
  function paintReport() {
    const { kind, values, checkedAt } = report;
    summaryBody.dataset.state = kind;
    if(myWork()){
      const ok=kind==='my-ok',pending=kind==='loading'||kind==='idle';
      summaryPeriod.replaceChildren(ok?h('time',{datetime:values.date},date(dateFrom(values.date),{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})):null);
      const status=ok?h('p',{},t('myTodayHelp')):bodyStatus(t(pending?'loading':kind==='offline'?'offlineSummary':'myTodayError'),pending?'refresh-cw':'info');
      summaryBody.replaceChildren(sectionTitle('myToday','receipt'),status,
        ok?boardRows([[t('myPostedCount'),h('bdi',{dir:'ltr'},fmt(values.posted_count,true))],[t('myPostedTotal'),renderMoney(values.posted_total,values.currency)]]):pending?loadingSkeleton('dashboard'):null);
      readMark.replaceChildren();return;
    }
    const from = date(dateFrom(period.from), { day: 'numeric', month: 'long' });
    const to = date(dateFrom(period.to), { day: 'numeric', month: 'long', year: 'numeric' });
    summaryPeriod.replaceChildren(h('span', {}, (locale==='ar'?'الفترة: ':'Period: ')+translateRange(t('dateRange'), from, to)));
    const refresh = summaryControls.querySelector('button');
    if (kind === 'ok') {
      if (refresh) refresh.removeAttribute('aria-disabled');
      else summaryControls.append(control(t('refresh'), 'refresh-cw', () => { if (report.kind !== 'loading') return refreshHome(true); }, { 'data-refresh-summary': '1' }));
    } else if (refresh && kind === 'loading') refresh.setAttribute('aria-disabled', 'true');
    else if (refresh) {if (refresh === document.activeElement) heading.focus({ preventScroll: true });refresh.remove();}
    if (kind === 'ok') {
      const total=Number(values.net_profit),has=Object.hasOwn(values,'net_profit');
      const hero=has?h('dl',{class:'mk-hero'},h('dt',{},t('net_profit')),h('dd',{},renderMoney(total,currency,true)),total===0?null:h('dd',{class:'mk-board-hero-trend '+(total<0?'negative':'')},icon(total<0?'triangle-alert':'circle-check'),t(total>0?'positive':'negative'))):null;
      const expense=Object.hasOwn(values,'operating_expenses'),tiles=[['net_sales',t('net_sales')],...(enhanced?[['purchases',t('purchaseKpi')],['operating_expenses',t('opx')]]:expense?[['operating_expenses',t('opx')]]:[]),['gross_profit',t('gross_profit')]];
      const cells=tiles.map(([key,label])=>n('metric',h('dt',{class:'mk-metric-caption'},label),h('dd',{},key==='purchases'?infoNumber(supplements.purchases,'total'):Object.hasOwn(values,key)?renderMoney(values[key]):unavailable())));
      summaryBody.replaceChildren(...[hero,h('dl',{class:'mk-metrics'},cells)].filter(Boolean));
      readMark.replaceChildren(summaryControls,linkTo('reports/pnl',{class:'mk-text-link'},t('openReport'),arrow()),h('span',{},`${t('checkedAt')}: `,h('time',{datetime:checkedAt.toISOString()},labelTime(checkedAt))));return;
    }
    readMark.replaceChildren();
    const fallback = { idle:['loading','refresh-cw'], loading:['loading','refresh-cw'], offline:['offlineSummary','info'], restricted:['restricted','lock'], unknown:['verify','info'], error:['error','triangle-alert'] }[kind];
    const pending=kind==='idle'||kind==='loading';
    const stateCopy=bodyStatus(t(fallback[0]), fallback[1]);if(pending)stateCopy.classList.add('mk-wireframe-status');
    summaryBody.replaceChildren(n('state-panel', stateCopy,
      kind==='error'?h('button',{type:'button',class:'mk-secondary',onclick:()=>{heading.focus({preventScroll:true});return refreshHome(true);}},t('retry')):null,
      kind==='unknown'?linkTo('sync/local',{class:'mk-text-link'},t('openQueue'),arrow()):null,kind==='idle'||kind==='loading'?loadingSkeleton('dashboard'):null));
  }
  function paintQueue() {
    const {kind,values}=queue;
    queueBody.dataset.state=kind;
    const raise=kind==='error'||kind==='ok'&&(values.failed>0||values.unattributed);
    const anchor=raise?summary:readMark;
    const hadFocus=syncPanel.contains(document.activeElement);
    if(syncPanel.nextElementSibling!==anchor)main.insertBefore(syncPanel,anchor);
    if(kind!=='ok'){const failure=kind==='error';queueBody.replaceChildren(failure?bodyStatus(t('queueError'),'triangle-alert'):h('p',{role:'status',class:'mk-wireframe-status'},t('queueLoad')),...(failure?[]:[loadingSkeleton('compact')]));if(hadFocus)heading.focus({preventScroll:true});return;}
    const row=(k,v)=>n('queue-row',h('dt',{},t(k)),h('dd',{},fmt(v,true)));
    const warn=values.failed>0||values.unattributed,headline=values.failed>0?(locale==='ar'?'عمليات تحتاج مراجعة: ':'Operations needing review: ')+fmt(values.failed,true):values.pending>0?t('waiting'):values.unattributed?t('olderQueue'):t('noQueue');
    const detail=values.failed||values.pending?[t('local'),' · ',t('waiting'),': ',h('bdi',{dir:'ltr'},fmt(values.pending,true))]:null;
    queueBody.replaceChildren(...[linkTo('sync/local',{class:'mk-board-queue-banner '+(warn?'warn':values.pending?'pending':'quiet')},icon(warn?'triangle-alert':values.pending?'refresh-cw':'circle-check'),n('board-queue-label',h('strong',{},headline),detail?h('small',{},detail):null),arrow()),
      h('dl',{class:'mk-board-visually-hidden'},row('waiting',values.pending),row('failed',values.failed)),values.unattributed&&(values.failed||values.pending)?h('p',{class:'mk-board-local-note'},t('olderQueue')):null].filter(Boolean));
    if(hadFocus)queueBody.querySelector('a')?.focus({preventScroll:true});
  }
  function paintSupplements(){
    const hasCosts=financialAccess()==='allowed',hasAccounts=roles().includes('reports.view'),reportOk=report.kind==='ok';
    const bx=[],sx=[];
    const cash=locale==='ar'?'رصيد الصناديق':'Cash balances',owe=locale==='ar'?'فلوس إلنا':'Receivables',owed=locale==='ar'?'فلوس علينا':'Payables',stockValue=locale==='ar'?'قيمة المخزون الدفترية الآن':'Inventory value on the books';
    if(reportOk&&Object.hasOwn(report.values,'cash_total'))bx.push([cash,renderMoney(report.values.cash_total)]);
    if(hasAccounts&&enhanced){bx.push([owe,infoNumber(supplements.balances,'receivable')],[owed,infoNumber(supplements.balances,'payable')]);}
    if(reportOk&&Object.hasOwn(report.values,'stock_value_now'))sx.push([stockValue,renderMoney(report.values.stock_value_now)]);
    if(hasCosts&&enhanced)sx.push([t('counts'),infoNumber(supplements.activity,'counts',false)],[t('damage'),infoNumber(supplements.activity,'damage',false)]);
    balancesBody.replaceChildren(...(bx.length?[sectionTitle('accountsNow','wallet','accountsIntro'),boardRows(bx)]:[]));
    stockBody.replaceChildren(...(sx.length?[sectionTitle('stock','package','stockIntro'),boardRows(sx)]:[]));
    const access=Object.keys(supplements.docs||{});
    if(!access.length){latestBody.replaceChildren();return;}
    const visible=Object.values(supplements.docs).filter(x=>x?.kind==='ok'&&x.document).map(x=>x.document).sort((x,y)=>Date.parse(y.posted)-Date.parse(x.posted));
    const waiting=Object.values(supplements.docs).some(x=>x.kind==='loading'),failed=Object.values(supplements.docs).some(x=>x.kind==='error');
    const latestHead=sectionTitle('latest','receipt');
    if(visible.length&&visible.every(x=>x.date===visible[0].date))latestHead.firstChild.append(h('p',{},date(dateFrom(visible[0].date),{day:'numeric',month:'long',year:'numeric'}),visible.length===2?(locale==='ar'?' · بيع وشراء':' · Sales and purchases'):null));
    latestBody.replaceChildren(...[latestHead,visible.length?h('div',{class:'mk-board-latest-list'},visible.map(x=>h('a',{class:'mk-board-latest-row',href:x.href},n('tile',icon(x.kind==='sale'?'arrow-up-right':'arrow-down-left')),n('board-latest-label',h('strong',{},t(x.kind==='sale'?'saleLabel':'purchaseLabel')),h('small',{},x.party??t('unnamedSale'),' · ',h('bdi',{dir:'ltr'},x.code),' · ',date(dateFrom(x.date),{day:'numeric',month:'short'}))),renderMoney(x.total,x.currency)))):null,
      waiting?h('p',{role:'status',class:'mk-wireframe-status'},t('loading')):failed?h('p',{role:'status'},t('documentsWarning')):!visible.length?h('p',{role:'status'},t('noDocuments')):null,waiting?loadingSkeleton('compact'):null].filter(Boolean));
  }
  function loadSupplements(force=false){
    if(myWork()){extraTask?.abort();extraKey='';supplements={};paintSupplements();return;}
    const scope=roles(),reachable=enhanced&&sameUser()&&isOnline()&&sync.pullAccess?.business===biz&&currency;
    const keys=reachable?JSON.stringify([scope,period.from,period.to]):'';
    if(!force&&keys===extraKey)return;extraTask?.abort();extraKey=keys;supplements={};
    if(!reachable){paintReport();paintSupplements();return;}
    const r=new AbortController();extraTask=r;const limit={signal:AbortSignal.any([signal,r.signal,AbortSignal.timeout(12500)])},range={...period},p={p_business:biz,p_from:range.from,p_to:range.to};
    const has=x=>scope.includes(x),canDocuments=k=>has(k==='sale'?'sales.create':'purchases.create')||has('reports.view')||has('reports.view_cost');
    const put=(key,value)=>{supplements[key]=value;};
    // Keep report view modules out of the initial shell's dependency graph.
    let sources;
    const loadSources=()=>sources??=import('./mikyal-report-sources.js');
    function schedule(set,fn,convert){
      set({kind:'loading'});
      loadSources().then(source=>{
        if(!sameUser()||r.signal.aborted||extraKey!==keys||r!==extraTask)return;
        return Promise.resolve(fn(source)).then(value=>{
          if(sameUser()&&!r.signal.aborted&&extraKey===keys&&r===extraTask){set(convert(value,source));paintReport();paintSupplements();}
        });
      }).catch(()=>{if(sameUser()&&!r.signal.aborted&&extraKey===keys&&r===extraTask){set({kind:'error'});paintReport();paintSupplements();}});
    }
    if(has('reports.view_cost')){
      schedule(x=>put('purchases',x),source=>source.postedPurchaseTotal(select,business,range,limit),num=>({kind:'ok',values:{total:num}}));
      schedule(x=>put('activity',x),()=>read('report_counts_damage',p,limit),(raw,source)=>({kind:'ok',values:source.homeStockActivity(raw,range)}));
    }
    if(has('reports.view'))schedule(x=>put('balances',x),()=>read('report_debts',{p_business:biz},limit),(raw,source)=>({kind:'ok',values:source.homeBalances(raw)}));
    const docs={};supplements.docs=docs;
    for(const k of ['sale','purchase'])if(canDocuments(k))schedule(x=>{docs[k]=x;},source=>source.latestPostedDocument(select,business,k,limit),data=>({kind:'ok',document:data}));
    paintReport();paintSupplements();
  }
  function refreshHome(force=false){const summary=loadReport(force);loadSupplements(force);return summary;}
  async function loadQueue() {
    const epoch = ++queueEpoch;
    try {
      const records = await readQueue(QUEUE_STATES);
      if (!sameUser() || epoch !== queueEpoch) return;
      const values = enhanced?scopedQueueCounts(records,biz,actor,sync.device):queueCounts(records,biz);
      if (queue.kind === 'ok' && values.pending === queue.values.pending && values.failed === queue.values.failed&&values.unattributed===queue.values.unattributed) return;
      queue = { kind: 'ok', values };
    } catch {
      if (signal.aborted || epoch !== queueEpoch || queue.kind === 'error') return;
      queue = { kind: 'error' };
    }
    paintQueue();
  }

  async function loadReport(once = false) {
    if(!sameUser())return;
    if(myWork()){
      if(!isOnline()){reportTask?.abort();if(report.kind!=='offline'){report={kind:'offline'};paintReport();}return;}
      if(!once&&['loading','my-ok','error'].includes(report.kind)&&report.access===sync.pullAccess&&Date.now()-(report.loaded||0)<60000)return;
      reportTask?.abort();const task=new AbortController();reportTask=task;
      const access=sync.pullAccess;report={kind:'loading',access,loaded:Date.now()};paintReport();
      try{
        const v=await read('cashier_daily_sales_v1',{p_business:biz},{signal:AbortSignal.any([signal,task.signal,AbortSignal.timeout(10000)])});
        if(!sameUser()||task.signal.aborted||!myWork()||sync.pullAccess!==access)return;
        const n=Number(v?.posted_total);
        const checked=v&&/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')&&v.currency===currency&&Number.isSafeInteger(v.posted_count)&&v.posted_count>=0&&v.posted_total!==null&&Number.isFinite(n)&&n>=0;
        report=checked?{kind:'my-ok',values:{...v,posted_total:n},access,loaded:Date.now()}:{kind:'error',access,loaded:Date.now()};
      }catch{if(!sameUser()||task.signal.aborted||!myWork()||sync.pullAccess!==access)return;report={kind:'error',access,loaded:Date.now()};}
      paintReport();return;
    }
    let access = financialAccess();
    if (access !== 'allowed') {
      reportTask?.abort();
      if (report.kind !== access) { report = { kind: access }; paintReport();paintSupplements(); }
      return;
    }
    const range = selected||monthRange();
    if (!once && period.to === range.to&&period.from===range.from && ['loading', 'ok', 'error', 'restricted'].includes(report.kind) && report.access === sync.pullAccess) return;
    reportTask?.abort();
    const task = new AbortController(); reportTask = task;
    const requestSignal = AbortSignal.any([signal, task.signal, AbortSignal.timeout(10000)]);
    const dateChanged = range.to !== period.to||range.from!==period.from;
    period = range; const verified = sync.pullAccess; report = { kind: 'loading', access: verified };
    if (dateChanged) render(); else {paintReport();paintSupplements();}
    try {
      const data = await read('report_summary', { p_business: ctx.business, p_from: range.from, p_to: range.to }, { signal: requestSignal });
      if (!sameUser() || task.signal.aborted) return;
      access = financialAccess();
      if (access !== 'allowed') { report = { kind: access }; paintReport();paintSupplements(); return; }
      const values = reportValues(data, range);
      report = values ? { kind: 'ok', values, checkedAt: new Date(), access: verified } : { kind: 'error', access: verified };
    } catch (error) {
      if (!sameUser() || task.signal.aborted) return;
      report = { kind: !isOnline() ? 'offline' : error?.status === 403 || error?.code === '42501' ? 'restricted' : 'error', access: verified };
    }
    paintReport();paintSupplements();
  }

  function onSync() {
    if(!sameUser())return;
    if (layoutRoles !== roles().join('|')) {reportTask?.abort();report={kind:'idle'};render();}
    updateConnection(); loadQueue(); refreshHome();
  }
  render(focus ? '#mk-view-title' : null);
  window.addEventListener('syncstate', onSync, { signal });
  window.addEventListener('online', onSync, { signal });
  window.addEventListener('offline', onSync, { signal });
  loadQueue(); refreshHome();
  return { dispose() {
    lifecycle.abort();
    for(const d of [moreDialog,otherDialog,rangeDialog])if(d?.open)d.close();
    root.remove();
    document.documentElement.lang = initialDocument.lang; document.documentElement.dir = initialDocument.dir;
    document.title = initialDocument.title;
    if (live !== null) container.setAttribute('aria-live', live);
  } };
}
