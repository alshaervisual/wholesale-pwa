import {mikyalMark} from './mikyal-pilot-ui.js';
import { h } from './util.js';
import { iconEl as icon } from './icons.js';
import { rpc } from './api.js';
import { outboxByStatus } from './idb.js';
import { state as sync } from './sync.js';
import { METRICS, QUEUE_STATES, monthRange, queueCounts, reportValues } from './mikyal-home-data.js';

const TEXT = {
  ar: {
    brand: 'مكيال', workspace: 'مساحة العمل', fallback: 'محل الجملة', home: 'الرئيسية', sales: 'المبيعات', purchases: 'المشتريات',
    invoices: 'الفواتير', inventory: 'المخزون', items: 'الأصناف والجهات', finance: 'المال والحسابات', reports: 'التقارير', sync: 'المزامنة', settings: 'الإعدادات',
    skip: 'انتقل إلى المحتوى', nav: 'أقسام مكيال', more: 'المزيد', close: 'إغلاق', en: 'English', theme: 'الوضع الداكن', lightTheme: 'الوضع الفاتح',
    title: 'نظرة عامة', intro: 'تابع أداء المحل وابدأ أعمالك اليومية من مكان واحد.', saleAction: 'فاتورة بيع جديدة', invoiceAction: 'عرض الفواتير',
    summary: 'ملخّص الشهر', confirmed: 'مؤكّد من الخادم', posted: 'مبالغ مسجّلة في الدفتر. العمليات المعلّقة لا تدخل في هذه المبالغ.',
    net_sales: 'صافي المبيعات', gross_profit: 'مجمل الربح', net_profit: 'صافي الربح', missing: 'غير متاح', loading: 'جارٍ جلب الملخّص…',
    restricted: 'الملخّص المالي يحتاج صلاحية عرض التكلفة.', offlineSummary: 'اتصل بالإنترنت لعرض آخر أرقام الخادم. لا نعرض أرقامًا قديمة أو أصفارًا بدلها.',
    verify: 'تعذّر التحقق من صلاحية الملخّص. راجع حالة المزامنة.', error: 'تعذّر جلب ملخّص الشهر. حاول مرة أخرى.', retry: 'إعادة المحاولة',
    checkedAt: 'وقت القراءة', refresh: 'تحديث الملخّص', openReport: 'عرض التقارير', local: 'محلي على هذا الجهاز', queue: 'حالة المزامنة',
    waiting: 'بانتظار المزامنة', failed: 'تحتاج مراجعة', noQueue: 'لا توجد عمليات معلّقة أو تحتاج مراجعة هنا.', queueLoad: 'جارٍ التحقق من حالة المزامنة…',
    queueError: 'تعذّر قراءة حالة المزامنة على هذا الجهاز.', queueNote: 'هذه العمليات منفصلة عن مؤشرات الدفتر في الأعلى.', openQueue: 'فتح سجل المزامنة',
    shortcuts: 'وصول سريع', shortcutsIntro: 'انتقل مباشرة إلى الأدوات اليومية.', inventoryDesc: 'راجع كميات الأصناف والجرد', invoicesDesc: 'ابحث عن فاتورة أو اعرض تفاصيلها', purchasesDesc: 'افتح شاشة فواتير الشراء', itemsDesc: 'اعرض الأصناف والزبائن والموردين',
    offline: 'غير متصل', online: 'متصل', syncing: 'جارٍ المزامنة', sample: 'بيانات تجريبية', dateRange: 'من {from} إلى {to}',
  },
  en: {
    brand: 'Mikyal', workspace: 'Workspace', fallback: 'Wholesale store', home: 'Home', sales: 'Sales', purchases: 'Purchases',
    invoices: 'Invoices', inventory: 'Inventory', items: 'Products & contacts', finance: 'Finance', reports: 'Reports', sync: 'Sync', settings: 'Settings',
    skip: 'Skip to content', nav: 'Mikyal sections', more: 'More', close: 'Close', en: 'العربية', theme: 'Dark mode', lightTheme: 'Light mode',
    title: 'Overview', intro: 'Track store performance and start your daily work in one place.', saleAction: 'New sales invoice', invoiceAction: 'View invoices',
    summary: 'Month to date', confirmed: 'Confirmed by server', posted: 'Amounts posted to the ledger. Pending activity is not included.',
    net_sales: 'Net sales', gross_profit: 'Gross profit', net_profit: 'Net profit', missing: 'Unavailable', loading: 'Loading your summary…',
    restricted: 'The financial summary requires permission to view costs.', offlineSummary: 'Connect to see the latest server figures. Old totals and placeholder zeros are not shown.',
    verify: 'Summary access could not be verified. Check sync status.', error: 'The month-to-date summary did not load. Try again.', retry: 'Try again',
    checkedAt: 'Read at', refresh: 'Refresh summary', openReport: 'View reports', local: 'On this device', queue: 'Sync status',
    waiting: 'Waiting to sync', failed: 'Needs review', noQueue: 'No queued operations or operations needing review on this device.', queueLoad: 'Checking sync status…',
    queueError: 'Could not read sync status on this device.', queueNote: 'These operations are separate from the posted figures above.', openQueue: 'Open sync log',
    shortcuts: 'Quick access', shortcutsIntro: 'Go straight to your everyday tools.', inventoryDesc: 'Review stock and stock counts', invoicesDesc: 'Find an invoice or view its details', purchasesDesc: 'Open the purchase invoice screen', itemsDesc: 'View products, customers and suppliers',
    offline: 'Offline', online: 'Online', syncing: 'Syncing', sample: 'Sample data', dateRange: '{from} to {to}',
  },
};

const LINKS = [
  ['home', 'dashboard', 'home'], ['sales', 'sales', 'shopping-cart', 'sales.create'], ['purchases', 'purchases', 'arrow-down-left', 'purchases.create'],
  ['invoices', 'sales/list', 'receipt'], ['items', 'items', 'package'], ['inventory', 'inventory', 'clipboard-list'],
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
export function mountHome(container, ctx, { applyTheme, focus = false, read = rpc, readQueue = outboxByStatus, sample = false } = {}) {
  let locale = initialLocale();
  const business = ctx.businesses?.find(entry => entry.id === ctx.business);
  const currency = /^[A-Z]{3}$/.test(business?.currency || '') ? business.currency : null;
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const mode = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const isOnline = () => navigator.onLine;
  const roles = () => sync.pullAccess?.business === ctx.business ? sync.pullAccess.permissions : (isOnline() ? [] : ctx.perms || []);
  const financialAccess = () => !isOnline() ? 'offline' : sync.pullAccess?.business !== ctx.business ? 'unknown' : roles().includes('reports.view_cost') ? 'allowed' : 'restricted';
  const allowed = ([key, , , perm]) => !perm || roles().includes(perm) || (key === 'reports' && roles().includes('reports.view_cost'));
  const root = h('div', { class: 'mk-home' });
  const initialDocument = { lang: document.documentElement.lang, dir: document.documentElement.dir, title: document.title };
  const live = container.getAttribute('aria-live');
  container.removeAttribute('aria-live');
  container.replaceChildren(root);
  let report = { kind: 'idle' }, queue = { kind: 'loading' }, period = monthRange();
  let reportTask, queueEpoch = 0;
  let heading, summaryBody, summaryPeriod, summaryControls, queueBody, connection, layoutRoles, moreDialog;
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
    return linkTo(route, { class: `mk-nav-link ${variant}`.trim(), 'aria-current': key === 'home' ? 'page' : null }, icon(glyph), h('span', {}, t(key)));
  }
  function render(focusTarget) {
    if (moreDialog?.open) moreDialog.close();
    root.lang = locale; root.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = root.lang; document.documentElement.dir = root.dir;
    document.title = `${t('home')} | ${t('brand')}`;
    const entries = LINKS.filter(allowed);
    layoutRoles = roles().join('|');
    const name = business?.name || t('fallback');
    const lead = entries.some(([key]) => key === 'sales');
    const primary = linkTo(lead ? 'sales' : 'sales/list', { class: 'mk-primary' }, icon(lead ? 'plus' : 'receipt'), t(lead ? 'saleAction' : 'invoiceAction'));
    heading = h('h1', { tabindex: '-1', id: 'mk-view-title' }, t('title'));
    summaryBody = n('summary-body'); summaryBody.setAttribute('aria-live', 'polite');
    summaryPeriod = n('period');
    summaryControls = n('summary-controls');
    queueBody = n('queue-body'); queueBody.setAttribute('aria-live', 'polite');
    connection = n('connection'); connection.setAttribute('role', 'status');
    const counters = n('section-head', bodyHeading('mk-summary-title', t('summary')), summaryControls);
    const summary = h('section', { class: 'mk-summary', 'aria-labelledby': 'mk-summary-title' }, counters, summaryPeriod, summaryBody);
    const quickKeys = entries.some(([key]) => key === 'purchases') ? ['invoices', 'inventory', 'purchases'] : ['invoices', 'inventory', 'items'];
    const quick = h('section', { class: 'mk-panel mk-quick', 'aria-labelledby': 'mk-quick-title' },
      bodyHeading('mk-quick-title', t('shortcuts'), t('shortcutsIntro')),
      h('ul', { class: 'mk-quick-list' }, quickKeys.map(key => {
        const [, route, glyph] = navLink(key);
        return h('li', {}, linkTo(route, { class: 'mk-quick-link' }, n('tile', icon(glyph)), n('quick-text', h('b', {}, t(key)), h('span', {}, t(`${key}Desc`))), arrow()));
      })));
    const syncPanel = h('section', { class: 'mk-panel mk-queue', 'aria-labelledby': 'mk-queue-title' },
      n('section-head', bodyHeading('mk-queue-title', t('queue')), chip(t('local'), 'neutral', null)), queueBody,
      linkTo('sync', { class: 'mk-text-link' }, t('openQueue'), arrow()));
    const brand = n('brand', n('brand-icon', mikyalMark()), n('brand-text', h('strong', {}, t('brand')), h('span', {}, t('workspace'))));
    const mobileKeys = ['home', 'invoices', 'inventory'];
    const navPrimary = entries.filter(([key]) => mobileKeys.includes(key));
    const rail = h('aside', { class: 'mk-rail' }, brand,
      h('nav', { class: 'mk-rail-nav', 'aria-label': t('nav') }, n('nav-main', navPrimary.map(entry => goto(entry)), control(t('more'), 'ellipsis', () => moreDialog.showModal(), {'aria-haspopup':'dialog'}))));
    moreDialog = h('dialog', { class: 'mk-dialog', id: 'mk-more', 'aria-labelledby': 'mk-more-title' });
    const moreButton = h('button', { type: 'button', class: 'mk-nav-link mk-more', 'aria-haspopup': 'dialog', 'aria-controls': 'mk-more',
      onclick: () => moreDialog.showModal() }, icon('ellipsis'), h('span', {}, t('more')));
    moreDialog.append(n('section-head', h('h2', { id: 'mk-more-title' }, t('more')), control(t('close'), 'x', () => moreDialog.close())),
      n('dialog-links', entries.filter(([key]) => !mobileKeys.includes(key)).map(entry => goto(entry)),linkTo('invoices',{class:'mk-nav-link'},icon('search'),locale==='ar'?'كاشف كل الفواتير':'Full invoice finder')));
    moreDialog.addEventListener('click', e => { if (e.target === moreDialog) {
      const rect = moreDialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) moreDialog.close();
    } });
    moreDialog.addEventListener('close', () => { if (root.isConnected && moreButton.isConnected) (root.querySelector('.mk-rail-nav button')?.getClientRects().length ? root.querySelector('.mk-rail-nav button') : moreButton).focus(); });
    const bottom = h('nav', { class: 'mk-bottom', 'aria-label': t('nav') }, mobileKeys.map(key => goto(navLink(key))), moreButton);
    const languageButton = h('button', { type: 'button', class: 'mk-language mk-icon-btn', lang: locale === 'ar' ? 'en' : 'ar', onclick: () => {
      locale = locale === 'ar' ? 'en' : 'ar'; storePref('mikyal.home.language', locale); render('.mk-language');
    } }, t('en'));
    function themeLabel() { return mode() === 'dark' ? t('lightTheme') : t('theme'); }
    const themeButton = control(themeLabel(), mode() === 'dark' ? 'sun' : 'moon', () => {
      const next = mode() === 'dark' ? 'light' : 'dark';
      applyTheme?.(next); storePref('theme', next);
      themeButton.title = themeLabel(); themeButton.setAttribute('aria-label', themeLabel());
      themeButton.replaceChildren(icon(next === 'dark' ? 'sun' : 'moon'));
    });
    const header = h('header', { class: 'mk-header' },
      n('business', n('business-icon', mikyalMark()), n('business-text', h('span', {}, t('brand')), h('bdi', { dir: 'auto' }, name))),
      n('header-tools', connection, languageButton, themeButton));
    const today = h('time', { datetime: period.to }, date(dateFrom(period.to), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    const main = h('main', { class: 'mk-content', id: 'mk-main', 'aria-labelledby': 'mk-view-title' },
      n('intro', n('intro-copy', n('intro-meta', n('eyebrow', icon('calendar'), today), sample ? n('sample', icon('info'), t('sample')) : null), heading, h('p', {}, t('intro'))), primary),
      summary, n('work-grid', syncPanel, quick));
    const skip = linkTo('', { class: 'mk-skip', href: '#mk-main', onclick: event => { event.preventDefault(); heading.focus(); heading.scrollIntoView({ block: 'start' }); } }, t('skip'));
    root.replaceChildren(skip, rail, header, main, bottom, moreDialog);
    updateConnection(); paintReport(); paintQueue();
    if (focusTarget) root.querySelector(focusTarget)?.focus({ preventScroll: true });
  }

  function updateConnection() {
    const kind = !isOnline() ? 'offline' : sync.flushing ? 'syncing' : 'online';
    if (connection.dataset.state === kind) return;
    connection.dataset.state = kind;
    connection.replaceChildren(chip(t(kind), kind === 'offline' ? 'offline' : kind === 'syncing' ? 'pending' : 'connected'));
  }

  function paintReport() {
    const { kind, values, checkedAt } = report;
    summaryBody.dataset.state = kind;
    const from = date(dateFrom(period.from), { day: 'numeric', month: 'short' });
    const to = date(dateFrom(period.to), { day: 'numeric', month: 'short', year: 'numeric' });
    summaryPeriod.replaceChildren(icon('calendar'), h('span', {}, translateRange(t('dateRange'), from, to)), currency && h('bdi', { class: 'mk-currency', dir: 'ltr' }, currency));
    const refresh = summaryControls.querySelector('button');
    if (kind === 'ok') {
      if (refresh) refresh.removeAttribute('aria-disabled');
      else summaryControls.append(control(t('refresh'), 'refresh-cw', () => { if (report.kind !== 'loading') loadReport(true); }, { 'data-refresh-summary': '1' }));
    } else if (refresh && kind === 'loading') refresh.setAttribute('aria-disabled', 'true');
    else if (refresh) {
      if (refresh === document.activeElement) heading.focus({ preventScroll: true });
      refresh.remove();
    }
    if (kind === 'ok') {
      const hero = Object.hasOwn(values,'net_profit') ? h('dl',{class:'mk-hero'},h('dt',{},t('net_profit')),h('dd',{},h('bdi',{dir:'ltr',class:Number(values.net_profit)<0?'mk-loss':null},fmt(values.net_profit)),currency?h('span',{class:'mk-hero-currency'},currency):null)) : null;
      const balances = [['cash_total','رصيد الصناديق','Cash balances'],['receivables','فلوس إلنا','Receivables'],['payables','فلوس علينا','Payables'],['stock_value_now','قيمة المخزون بالتكلفة','Inventory at cost']].filter(([key])=>Object.hasOwn(values,key));
      const current = balances.length?h('section',{class:'mk-current'},h('h3',{},locale==='ar'?'الأرصدة الحالية':'Current balances'),h('p',{},locale==='ar'?'أرصدة اليوم، منفصلة عن ملخّص الفترة.':'Current balances are separate from the period summary.'),h('dl',{},balances.map(([key,arText,enText])=>h('div',{},h('dt',{},locale==='ar'?arText:enText),h('dd',{dir:'ltr'},fmt(values[key])))))):null;
      summaryBody.replaceChildren(...(hero?[hero]:[]),h('dl', { class: 'mk-metrics' }, METRICS.filter(x=>!hero || x.key!=='net_profit').map(({ key, icon: glyph }) => {
        const hasValue = Object.hasOwn(values, key);
        return n('metric', h('dt', { class: 'mk-metric-caption' }, n('tile', icon(glyph)), t(key)),
          h('dd', {}, hasValue ? h('bdi', { class: Number(values[key]) < 0 ? 'mk-loss' : null, dir: 'ltr' }, fmt(values[key])) : h('span', { class: 'mk-missing' }, t('missing'))));
      })), n('report-footer', chip(t('confirmed'), 'confirmed', 'circle-check'),
        n('report-note', h('p', {}, t('posted')), h('span', {}, `${t('checkedAt')}: `, h('time', { datetime: checkedAt.toISOString() }, labelTime(checkedAt)))),
        linkTo('reports', { class: 'mk-text-link' }, t('openReport'), arrow())),...(current?[current]:[]));
      return;
    }
    const fallback = {
      idle: ['loading', 'refresh-cw'], loading: ['loading', 'refresh-cw'], offline: ['offlineSummary', 'info'], restricted: ['restricted', 'lock'],
      unknown: ['verify', 'info'], error: ['error', 'triangle-alert'],
    }[kind];
    summaryBody.replaceChildren(n('state-panel', bodyStatus(t(fallback[0]), fallback[1]),
      kind === 'error' ? h('button', { type: 'button', class: 'mk-secondary', onclick: () => { heading.focus({ preventScroll: true }); loadReport(true); } }, t('retry')) : null,
      kind === 'unknown' ? linkTo('sync', { class: 'mk-text-link' }, t('openQueue'), arrow()) : null));
  }

  function paintQueue() {
    const { kind, values } = queue;
    queueBody.dataset.state = kind;
    if (kind !== 'ok') {
      queueBody.replaceChildren(bodyStatus(t(kind === 'error' ? 'queueError' : 'queueLoad'), kind === 'error' ? 'triangle-alert' : 'refresh-cw'));
      return;
    }
    const row = (key, style, count, glyph) => n('queue-row', h('dt', {}, n(`tile mk-${style}`, icon(glyph)), t(key)), h('dd', { dir: 'ltr' }, fmt(count, true)));
    queueBody.replaceChildren(h('dl', { class: 'mk-queue-list' }, row('waiting', 'pending', values.pending, 'refresh-cw'), row('failed', 'failed', values.failed, 'triangle-alert')),
      h('p', { class: 'mk-queue-note' }, t(values.pending || values.failed ? 'queueNote' : 'noQueue')));
  }

  async function loadQueue() {
    const epoch = ++queueEpoch;
    try {
      const records = await readQueue(QUEUE_STATES);
      if (signal.aborted || epoch !== queueEpoch) return;
      const values = queueCounts(records, ctx.business);
      if (queue.kind === 'ok' && values.pending === queue.values.pending && values.failed === queue.values.failed) return;
      queue = { kind: 'ok', values };
    } catch {
      if (signal.aborted || epoch !== queueEpoch || queue.kind === 'error') return;
      queue = { kind: 'error' };
    }
    paintQueue();
  }

  async function loadReport(once = false) {
    let access = financialAccess();
    if (access !== 'allowed') {
      reportTask?.abort();
      if (report.kind !== access) { report = { kind: access }; paintReport(); }
      return;
    }
    const range = monthRange();
    if (!once && period.to === range.to && ['loading', 'ok', 'error', 'restricted'].includes(report.kind) && report.access === sync.pullAccess) return;
    reportTask?.abort();
    const task = new AbortController(); reportTask = task;
    const requestSignal = AbortSignal.any([signal, task.signal, AbortSignal.timeout(10000)]);
    const dateChanged = range.to !== period.to;
    period = range; const verified = sync.pullAccess; report = { kind: 'loading', access: verified };
    if (dateChanged) render(); else paintReport();
    try {
      const data = await read('report_summary', { p_business: ctx.business, p_from: range.from, p_to: range.to }, { signal: requestSignal });
      if (signal.aborted || task.signal.aborted) return;
      access = financialAccess();
      if (access !== 'allowed') { report = { kind: access }; paintReport(); return; }
      const values = reportValues(data, range);
      report = values ? { kind: 'ok', values, checkedAt: new Date(), access: verified } : { kind: 'error', access: verified };
    } catch (error) {
      if (signal.aborted || task.signal.aborted) return;
      report = { kind: !isOnline() ? 'offline' : error?.status === 403 || error?.code === '42501' ? 'restricted' : 'error', access: verified };
    }
    paintReport();
  }

  function onSync() {
    if (layoutRoles !== roles().join('|')) render();
    updateConnection(); loadQueue(); loadReport();
  }
  render(focus ? '#mk-view-title' : null);
  window.addEventListener('syncstate', onSync, { signal });
  window.addEventListener('online', onSync, { signal });
  window.addEventListener('offline', onSync, { signal });
  loadQueue(); loadReport();
  return { dispose() {
    lifecycle.abort();
    if (moreDialog.open) moreDialog.close();
    root.remove();
    document.documentElement.lang = initialDocument.lang; document.documentElement.dir = initialDocument.dir;
    document.title = initialDocument.title;
    if (live !== null) container.setAttribute('aria-live', live);
  } };
}
