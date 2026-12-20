# Mikyal Apple visual review index

Use the exact 59-page light/dark Apple pair. The manifest has 52 entries across four previews, including their separate index entries. The reference archive has 64 named screenshot states in each theme, including overlays and desktop variants. Proof names below are relative to the review attachment directories; `THEME` means separate light and dark PNGs unless marked otherwise. The original layout source, an app fixture, an approval and a release are four different things. Use the recorded user decisions, not this index, as approval evidence. v14 is the last accepted checkpoint; the later related proof remains review-only.

| Source states | Existing proof or remaining review |
| --- | --- |
| `dashboard`, `dashboard-sheet` | `Mikyal-Home-Approval/compare-dashboard[-sheet]-THEME.png` (pending approval; 390 px Home and drawer still pixel-identical after v33 asset changes) |
| `inventory`, `stock-item`, `inventory-sheet` | `Mikyal-Stock-Proof/compare-{inventory,stock-item,inventory-sheet}-THEME.png` (pending) |
| `sales-new`, `sales-new-sheet` | `Mikyal-Sales-Entry-Approval/compare-sales-new[-sheet]-THEME.png` (pending) |
| `sales-list`, `sales-detail`, `desktop-invoice` | `Mikyal-Sale-Register-Approval/compare-{sales-list,sales-detail,desktop-invoice}-THEME.png` (pending) |
| `purchases-new` | `Mikyal-Board-Proof/01-purchase-THEME.png` (approved checkpoint; later linked correction and receipt behavior is separately gated) |
| `purchases-list` | `Mikyal-Register-Proof/compare-list-THEME.png` (approved checkpoint) |
| `purchases-detail` | `Mikyal-Purchase-Detail-Proof/compare-detail-top-THEME.png`; approved checkpoint, with action and bottom captures separated |
| `accounts`, `suppliers` | `Mikyal-Accounts-Proof/compare-accounts-{customers,suppliers}-THEME.png` (approved checkpoint) |
| `customer-statement`, `supplier-statement` | `Mikyal-Statement-Proof/compare-statement-{customer,supplier}-THEME.png` (approved checkpoint) |
| `supplier-pay` | `Mikyal-Supplier-Payment-Proof/compare-supplier-pay-THEME.png` (from the v14 line; see the recorded decision for what was approved) |
| `receive`, `receive-sheet` | `Mikyal-Receipt-Proof/compare-receive[-sheet]-THEME.png` (pending); the existing customer receipt retains its own controls, separate from the exact posted-sale preview restriction |
| `product`, `product-moves`, `product-units`, `product-suppliers`, `invoice-refs`, `product-sheet`, `desktop-product` | `Mikyal-Product-Proof/compare-STATE-THEME.png` (pending) |
| `reports`, `pnl`, `comparison`, `product-profit`, `document-report`, `balances`, `cash`, `expenses`, `workers`, `integrity`, `report-unavailable` | `Mikyal-Reports-Proof/compare-STATE-THEME.png` (pending) |
| `comparison-sheet` | `Mikyal-Reports-Proof/compare-comparison-period-THEME.png` (pending) |
| `stock-report`, `counts` | `Mikyal-Inventory-Report-Proof/compare-STATE-THEME.png` (pending) |
| `history`, `sync-local`, `sync-server`, `audit`, `revisions` | `Mikyal-Logs-Proof/compare-STATE-THEME.png` (pending); local activity is separate from server confirmation |
| `sync-local-sheet` | `Mikyal-Logs-Proof/compare-sync-local-reason-THEME.png` (pending) |
| `find-sale`, `find-buy`, `current`, `edit-sale`, `edit-buy`, `effect`, `trail`, `blocked-buy`, `blocked-return`, `blocked-stale`, `blocked-permission`, `unsaved` | `Mikyal-Correction-Proof/compare-STATE-THEME.png` (pending); two purchase entry points now also use the same guarded editor, with new proof below |
| `edit-buy-sheet`, `edit-sale-sheet`, `confirm` | `Mikyal-Correction-Entry-Approval/compare-purchase-correction-entry-THEME.png`; `Mikyal-Correction-Proof/compare-edit-{sale,buy}-confirm-THEME.png` (pending). Guarded app preview adds verified ID/outstanding information versus the board. |
| `find-sale-sheet` | The Finder date/range overlay: `Mikyal-Correction-Proof/compare-range-THEME.png` (pending) |
| `index` in Core/Advanced/Correction previews | Preview navigation, not three additional production features: Core links 14 sample screens, Advanced links groups of examples, Correction shows the design-only walkthrough. |

Additional v35 synthetic evidence compares the accepted Sale and Purchase pickers and product-movement board against known status blocks and exact inactive history in `Mikyal-Product-Status-Proof/compare-{purchase-status,sale-status,inactive-history}-THEME.png`. These are different data states, not a new visual approval.

Retained sign-in, setup, settings, both imports, finance workflows, counts/damage entry, and legacy access receive parity checks rather than invented accepted boards. Release restrictions and unverified effects remain in `mikyal-closeout-gaps.md` and `mikyal-release-parity-crosswalk.md`. This index never proves staging posting, authorization, peer approval or physical device readiness.
