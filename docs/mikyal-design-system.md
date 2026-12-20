# مكيال | Design implementation reference

This file tracks the design actually built in the local pilot. The approved Apple design books are the visual authority. A local review candidate is not user approval or a release. This file does not update Figma. It links each implemented pattern to its code so the file cannot silently become a second visual spec.

## Foundations

- Product name: `مكيال` in Arabic, `Mikyal` in English. Use the approved stacked layer icon, in its original geometry and order (`mikyalMark` in `js/mikyal-pilot-ui.js`); no alternate mark. The business name is secondary and comes from the selected business, not demo wording.
- Direction and language: Arabic layout is RTL; document IDs, barcodes, money and numerical quantities use isolated LTR spans. Keep values in their source currency and amounts at their supported precision. Arabic titles stay conversational; accounting states distinguish `إلنا` and `علينا`, local queue, server confirmed, conflict, unavailable and empty. Never substitute zero or a plausible label for unavailable data.
- Type: `Mikyal Arabic` is Noto Sans Arabic, `Mikyal Inter` is Inter. Both are bundled in `fonts/mikyal/` and declared in `css/mikyal-home.css`; RTL cascade falls back to Tajawal and system fonts. Approved content uses 14px base with 1.65 line height, page title 24–30px responsive, subsection title 18px, field/secondary 13px, small identity 11–12px. Metrics use tabular numbers, 19.2–24.8px size, bold; currency markers stay secondary but readable. See each component selector for exact weights.
- Spacing: `--s1` through `--s8`: 4 / 8 / 12 / 16 / 20 / 24 / 28 / 32px. Common body: 16px top, 20px horizontal, 18px bottom, and 20px section gap. Reduce horizontal body and header to 14px at 350px and below. Field columns use 8px gaps and 4px label gap; two columns stay minmax-safe. List rows are 61–62px minimum, with 8–9px inner padding and 1px separators. Controls have 10px radius (44px min height, 50px for primary field grids), cards 16px, bottom sheets 24px top corners. The solid brand button is for the consequential next action; do not make the selected tab compete with it.
- Responsive: common stock/purchase/account shell is bounded to 500px below 1000px and uses a safe-area dock. From 1000px, use a 1240px container with 11.75rem navigation rail, 1.375rem gap and flexible content; active nav changes its indicator from bottom to inline edge. Some dedicated Home/Sales surfaces retain their own exact limits; their source selectors are listed below. Use the native sheet close/cancel path and a visible 2px focus ring. Keep touch targets at least 44px wherever the component owns the control; small informational labels are not controls.

### Semantic colors

Values below resolve from `css/mikyal-approved.css`. Keep the separate older screen tokens in `css/tokens.css`; never reuse them as substitutes for the approved colors.

| Usage | Token | Light | Dark |
|---|---|---|---|
| Canvas | `--ground` | `#f6f6f3` | `#1c1f20` |
| Card, inputs, dock | `--paper` | `#fff` | `#232627` |
| Quiet icon tile | `--tint` | `#edeeeb` | `#303536` |
| Main text | `--ink` | `#171b1a` | `#f1f4f2` |
| Secondary text | `--dim` | `#515956` | `#b8c1bd` |
| Divider / input outline | `--rule` / `--field` | `#d9ddd9` / `#767e79` | `#3e4543` / `#858e8b` |
| Primary / primary text | `--brand` / `--on-brand` | `#006452` / `#fff` | `#96e6c6` / `#12251f` |
| Selected nav / accent | `--brand-quiet` / `--accent` | `#ddf2e9` / `#8ce7b0` | `#294839` / `#a2f0bc` |
| Confirmed text / fill | `--ok` / `--ok-bg` | `#08613a` / `#e3f4e9` | `#a5e6b1` / `#253d2d` |
| Warning text / fill | `--warn` / `--warn-bg` | `#795000` / `#fff1d6` | `#ffdda0` / `#433923` |
| Error text / fill | `--err` / `--err-bg` | `#a62835` / `#fcecef` | `#ffc1c8` / `#432c31` |
| Information text / fill | `--info` / `--info-bg` | `#244d84` / `#e7effd` | `#bad4ff` / `#293848` |
| Hero gradient | `--hero` / `--hero-deep` | `#0c352e` / `#102822` | `#19473b` / `#142f28` |
| Hero text / muted / rule | `--hero-ink` / `--hero-dim` / `--hero-rule` | `#fcfefa` / `#c7e6d9` / `#437263` | `#fcfefa` / `#d1e8dc` / `#528476` |
| Chart series 1–4 | `--chart-1`…`--chart-4` | `#086d55`, `#315185`, `#885905`, `#994354` | `#8ee0bd`, `#a7c9ff`, `#efc275`, `#f3a9b6` |

## Components and sections

| Component or pattern | Active code and specification |
|---|---|
| Shell, brand identity, mode switch, More, dock / rail | `js/mikyal-pilot-ui.js`; `css/mikyal-approved.css` and `.mp-brandbar`, `.mp-theme`, `.mp-dock` in `css/mikyal-purchase.css`. Four labeled nav destinations and selected fill; no alternate product mark. |
| Breadcrumb / page heading / section heading | `.mp-head`, `.mp-sp-back`, `.mp-section-name`; eyebrow link is quiet brand, title is dark ink. No underline on default card rows; visible focus and hover instead. |
| Card, metric grid, typographic rows, status chip, search bar | `.mp-metrics`, `.mp-archive-list`, `.mp-archive-row`, `.mp-bill-mark`, `.mp-bill-state`, `.mp-register-search`, `.mp-detail-rows`. Use separators within a shared card. Display direction/status as text and icon, not color alone. |
| Form field/row, optional sections, validations | `.mp-fields`, `.mp-board-line-grid`, `.mp-extra-options`, `.mp-pay-options`, `.mp-validation`; label every field. Use collapsed extras rather than removing legacy features. Never prefill a consequential amount merely to match demo art. |
| Sheets and review states | `.mp-picker-sheet`, `.mp-register-period`, `.mp-review`, `.mp-review-actions`; use modal focus, close/cancel and button for a new step. Review makes no finance mutation; only explicit confirmation can enqueue. Color and copy distinguish loading, empty, unavailable, pending and posted. |
| Home and Sales pilot, earlier visual proof | `css/mikyal-home.css`, `css/mikyal-sale.css`, `css/mikyal-register.css`; `js/mikyal-home.js`, `js/mikyal-sale.js`, `js/mikyal-register.js`. KPI tiles, hero, fast item selection, invoice lines, payment drawer, invoice register and official copy actions. See `docs/mikyal-home.md` and `docs/mikyal-sales-invoice.md` for those pilot limits; final board-by-board closeout is separate. |
| Printed sales copy (separate workstream) | `css/mikyal-copy.css`, `js/mikyal-copy*.js`; pure paper white/ink output, A4 and thermal layouts, business mark, signed/unsigned approval stamp, verified status. A local queued document is not an official copy. |
| Purchases, approved local v12 | `docs/mikyal-purchase-pilot.md` and `css/mikyal-purchase.css`; entry with optional payment split, purchase register and genuine superseded badge, purchase detail rows, action sheet; supplier payment with manual allocation and unallocated amount. No expiry or invoice notes. |
| Accounts directory and statements, approved local v13/v14 | `js/mikyal-party-accounts.js`, `js/mikyal-party-statement.js`; tabs, status/filter sheet, paired signed metrics, movements, verified cashbox/display number, date sheet, existing detail/export route. A dual-role party has one net balance; filtered debit/credit status is not invoice outstanding. |
| Customer receipt and review, v15 candidate | `js/mikyal-supplier-payment.js` shared allocation form; `.mp-receipt-options`, `.mp-receipt-review`. Board is manual first and oldest-first remains optional. Review adds exact payer, cashbox, date and explicit final confirmation. Unavailable invoices are explicit; no allocation is assumed. |
| Inventory list, quick look and filters, v16 candidate | `js/mikyal-stock.js`, `.mk-stock-board`, `.mp-stock-row`, `.mp-stock-window`, `.mp-stock-filter`, `.mp-stock-quick`. Confirmed business/warehouse quantity, base unit and reorder status; cost totals and unit average only with `reports.view_cost`. The quick-card links to full product; preserve classic stock table, inventory count drafts and damage. |

| Product profile, movement, units, suppliers, invoice refs, period and wide board, v17 candidate | `js/mikyal-product-profile.js`, `.mp-profile-*`. Sticky wide columns use a global rail and product tab card; mobile uses a four-tab underline. Product performance is the exact period report and is not business net profit. Cost-valued sections require permission; a verified movement source plus a matching posted document gates invoice links. Show unavailable, confirmed empty and incomplete references separately. |

| Invoice finder and correction, v19 candidate | `js/mikyal-invoice-finder.js`, `js/mikyal-invoice-correction.js`, `js/mikyal-correction-data.js`. Finder reports remaining balance, not an inferred payment; the exact posted code can be scanned. Edit keeps date/line tools in collapsed options, previews current scoped payments and quantities, then confirms before sending. Receipts and revision links require exact server replacement identity. Old records and the classic tools stay available. No fabricated examples or editability badges in the working app. |

| Reports hub and reports, v20 candidate | `js/mikyal-reports-board.js`. Access checks match the exact RPC or table policy before reads. Period reports have date ranges; current balances and integrity do not. Current posted purchase invoices exclude superseded originals and are not net of independent returns. Cash totals never mix currencies. Confirmed empty, forbidden, offline and unavailable are separate from zero. Prior exports remain available. |

| Operation records and invoice revisions, v21 candidate | `js/mikyal-operation-logs.js`. Local records belong to the authenticated actor and its verified device ID; older rows without attribution are not assumed to belong to the active user. Server received/accepted is distinct from posted. Audit uses metadata and reason only, and correction event links require an exact invoice and a separate invoice-read permission. Revision comparisons do not change any transaction. Old synchronization actions remain separately accessible. |

### Dashboard and other actions (v24 review candidate)

The `dashboard` and `dashboard-sheet` boards use `.mk-home-board` in `css/mikyal-home.css`. The header and period control lead into the hero and metric grid, per-actor/device queue, current balances, stock with dated count/damage, latest exact posted sale/purchase and role-controlled dock. The date sheet only changes period data, not current balances, stock value or recent posted invoices. Refresh and the detailed reports route remain available below; More retains language, quick links and legacy destinations. `js/mikyal-home-data.js` documents input shapes; `js/mikyal-report-sources.js` shares the current posted purchase read with reports. `report_summary` requires verified cost access; never use its raw purchase total (old and replacement may both be posted). `report_debts` and count/damage require their report access. Recent invoices require read access and a scoped actual invoice, including any linked party. Local queue uses verified actor and device, with unlabeled older rows explicitly not included.

### Sales entry and item picker (v25 review candidate)

The `sales-new` and `sales-new-sheet` boards use `.mk-sale-board` in `css/mikyal-sale.css` and `js/mikyal-sale.js`. Product matches are actual scoped local catalog units; the sheet focuses search, returns focus to Add item, and only chooses an exact selectable product/unit. The persistent fast-entry control keeps the keyboard scanner workflow. Optional sale note stays in the two-column invoice fields. Line discount, remove, stock snapshot, manual batches and last price remain; date shortcuts are grouped in the section heading. Payment options retain full/partial/on-account and multiple explicit payments; remaining uses the current validated draft, not a ledger balance. The new review shows total, entered payment and remaining separately, without writing until explicit confirmation. An offline operation remains unposted until the server confirms it.

### Sales register and posted detail (v26 review candidate)

The `sales-list`, `sales-detail` and `desktop-invoice` boards use `.mk-sale-register-board` in `css/mikyal-register.css` and `js/mikyal-register.js`. Scoped `list_documents` supplies the period and amounts for up to 20 posted documents; search filters those rows only. Exact `sales_invoices` metadata supplies currency and revision identity. No current-copy or payment link is based on a suffix in the invoice number. `get_invoice` supplies exact line and summary data; unknown status and currency prevent unsafe actions and fabricated values. The open balance can decrease through a return, not only payment. The wide board keeps the current invoice selected in the sidebar and links back to the filtered list. The separate action drawer preserves verified copy, printing and invoice finder. For the new invoice-origin receipt, the exact current invoice and customer, `open_invoices`, a same-currency verified cash account and effective finance/sales/sync permissions gate a read-only preview. See `mikyal-exact-sale-receipt-guard.md` for the requirement to protect final submission on the server.

Cross-app visual defect gate: [Mikyal design defect checklist](mikyal-design-defect-checklist.md). Run it before sending any refreshed screen for review.

## How to update this reference with each section

1. Record the exact approved board ID and any explicit, additive functional difference. Use the same reusable component or document why it cannot be used.
2. Add the route, component and schema/permission source to the section row. Record unknown/empty and offline behavior, with links back to any old functions still required.
3. Save light/dark board-versus-running-app comparisons, visually inspect each at the same viewport, and test narrow/mobile/desktop, keyboard/focus and role gating. Record the local checkpoint as a candidate until explicitly approved.
4. Before release: keep synthetic proof separate from live testing. Plan hands-on sessions for entry and correction workflows, inventory/counts, money/reports, offline/reconnect/permissions and real printing/device behavior. No release before visual approval, feature parity and agreed test exit criteria.

### Inventory reports (v18 review candidate)

Stock value is a current authorized snapshot, never a period KPI. The warehouse control uses confirmed choices. Value and reorder KPIs cover the whole selected warehouse scope, including any rows beyond the visible viewport. Count rows and damage events have separate groups and empty states. Counts use the selected inclusive period; damage links come from the exact scoped event table with verified matching report coverage, never a guess from product name alone. Existing exports and operational forms remain reachable separately. Source disagreements, missing permission and offline data are never shown as zeros.

### Correction source gaps to review before adoption

The existing replacement RPC transfers posted payment allocations, but does not migrate independent supplier-discount or landed-cost links. The new purchase correction stops when those are present, or when the cost scope cannot prove they are absent. For sale edits without the separate permission on raw line records, do not infer old stock impact from today’s unit conversion. History shows verified stored before/after amounts and exact record links; the editor’s name is not exposed. No database change is included.

The correction leave sheet keeps edits in the form until the person explicitly leaves without saving. The guard is separate from the send review. A draft is not stored or sent by opening either sheet.

### Legacy access, settings and imports (v27 parity proof, not an accepted board)

No dedicated sign-in, setup, settings or import board exists in the accepted books' manifest or PDFs. The legacy routes remain in place. Sign-in/setup use the existing shell with the approved مكيال wordmark and layered icon. Settings keeps member actions, document settings, signature section and log links; member rows stack on mobile. Both import routes keep their separate file formats and workflows. Reviewing a file does not write. Changed source, mapping, rows or date must be checked again. A checked snapshot and a result confirmed by the server are different states.

### Derived v27 revision: entry and bottom navigation (pending visual review)

There is no accepted Apple board for login. The derived login uses the exact stacked mark, approved wordmark, Mikyal typography, and the approved hero, paper, control and focus tokens. The welcome panel is distinct from the input panel. It keeps sign-up, password recovery, show/hide, autofill and first-login connectivity unchanged. Setup and import functions are unchanged.

The mobile bottom bar preserves the accepted four destinations: Home, Invoices, Inventory, More. All items keep labels and at least 44px targets. The selected icon gets a soft pill and stronger text rather than an underline or a competing primary action. Existing purchase, sales, catalog, finance and other routes remain in the permission-scoped More menu on the legacy shell. Desktop rail layout is unaffected. The new look is derived and separately reviewable, not retroactive approval of an example board.

### Complete derived v27 review: setup, settings and imports

The user's visual rule applies to every surfaced route, even where the action is retained or the reference books do not contain an exact board. An old-looking screen is not eligible for the visual review. The derived setup joins login in the same entry frame; settings uses a compact member list and clear access states; both imports have native file controls, purpose-built check results and explicit confirmation before any write. Their permission gates, server checks, chosen file/rows/date, and paths remain the same. Review evidence is the running app, not a substitute board.
### Retained Finance and actual stock operations (v28 parity proof)

Expense, transfer, settlement, owner/worker, supplier discount and reversal remain transaction forms in the legacy Finance route, not substitutes for the approved report boards. Reverse and settle display explicit confirmation/required reason. Stock count keeps warehouse and scope, multi-unit quantity and classification; local drafts and server drafts are identified separately. Approval follows a confirmed server check, with changed/unverified counts blocked and movement warnings shown before commitment. Opening unit cost is supplied by the user, not filled from a retail or purchasing default. Damage is a separate operation with explicit quantity, unit and reason. The historical damage reason list is unchanged; no expiry dates or tracking were added.

### Derived v28 operational review

Finance uses one workspace, one active operation, and a permission-scoped native sheet for choosing another. Actions retain their inputs and accounting checks. Reason-required finance operations use a modal bottom sheet with a direct warning, source amount and original-document retention where applicable. Inventory has separate balance, count and damage destinations. Count shows device versus server drafts, one compact row per product, all unit quantities, total in the base unit, and the variance. The final review spells out affected products and the effect of approving. These are new-system, derived routes; they do not change the reference boards or the server operations.
### Catalog tools inside a sale draft (v29 parity candidate)

The accepted normal Sales entry and picker keep their existing layout. Only an authorized catalog manager sees create/link for an unknown lookup or catalog edit inside the existing quick-entry disclosure. Standalone and sale-side Catalog use a derived native editor with item identity, a compact unit index, per-unit prices and barcodes, and a fixed save action. Standalone adds supplier contracts. These reuse the existing catalog paths and do not replace an accepted design board. Stopped products are never treated as unknown or added by scanning. Returning keeps draft quantities, agreed prices, party and payments. Conversion and removal are locked for units used by the draft; catalog default prices do not replace its entered prices. Generated codes are identified as internal. A supplier barcode names its existing unit and supplier; a conflict is tracked without adding or moving the attempted code. The sales-side editor does not display or write purchase prices, supplier contracts or purchase history. The save state distinguishes local catalog changes from confirmed service changes.

One item owns its stock in the base unit. Every larger unit converts directly to that same base and keeps its own barcode and allowed unit price fields. Keep each saved unit level, even when inactive, so removing a unit never renumbers a later unit or breaks invoice references. The current schema reserves up to twelve levels per item, including inactive units.

### Catalog administration and currency provenance (v30 parity candidate)

Parties, cash accounts, warehouses and classifications remain separate native panels. Their native edit sheets keep identity and status inputs above the fixed save action, with verified read-only currency where available. Stopping a party or account hides it from new drafts without deleting history. A saved warehouse code distinguishes equal names without changing labels when names are unique. Product category counts use the scoped catalog and don't substitute for current stock. Expenses use a clear yes/no toggle with boolean semantics for landed cost. Cash-account currency is verified against its exact record when online, otherwise explicitly unverified; renaming never sends a currency field. New accounts use the verified business base currency only. That does not establish cross-currency posting support.

### Returning items and reversing a sale (v31 parity candidate)

Retained invoice actions are separate from correction and collection. The native return and reversal sheets name the exact document and entered item/unit quantities without replacing or hiding access to the retained invoice workflow. The original quantities are labeled as quantities on the invoice, not quantities still available to return. Full reversal explains it affects only what was not already returned and requires a reason. Unauthorized viewers can read their allowed invoices but do not get these transaction controls. Canceling the inner sheet keeps the outer invoice and entered quantities in place. Exact current status is checked at confirmation; unverified or superseded records stop. Local, rejected, and confirmed outcomes are not interchangeable.

The approved Purchase Detail actions and old Finder keep their edit entries. Both open the same current, source-gated Purchase Correction editor, with a path back to the exact detail. Do not show a different legacy editor that bypasses the checks. No editable purchase notes; the reason is a separate audit fact. Linked credits and costs are a blocking state, not a zero or a warning that can be skipped.

### Route assets and Home

The Home shell does not require sale, register or purchase stylesheets. Keep their original cascade order when loading the non-Home bundle and keep the bundle in the offline asset list. Do not let an asynchronous style or supplemental data completion mount a stale route or business. Keep the core confirmed summary separate from the slower supplemental panels and measure cold-start shell and confirmed figures against the same baseline markers.

`mikyal-product-range.js` and `mikyal-report-validation.js` keep exact date, party and count/damage source checks shared without making Home import the report screens. See `mikyal-visual-review-index.md` to locate the existing running-app comparisons.

### Product status and historical views (v35 candidate)

Follow `mikyal-product-status-matrix.md`: an exact blocked item produces a status message rather than a new-catalog suggestion. Keep the scan control on its own row beneath purchase search. An inactive product can still have an exact authorized history and an existing recorded quantity; it stays out of active lists and the current cost report when the source excludes it.
