# Product-status checks (CAT03 / G11)

The schema checks `products.status` and the `is_active` projection separately from posted movements. The client distinctions below passed in light and dark against a loopback server. This is not a staging posting result.

| Status | New sale picker | New purchase picker | Active stock search / automatic count scope | Exact authorized product movement history |
| --- | --- | --- | --- | --- |
| `active` | Available | Available | Available | Kept |
| `no_sale` | Blocked | Available | Available | Kept |
| `no_purchase` | Available | Blocked | Available | Kept |
| `paused` | Blocked | Blocked | Not suggested | Kept, marked paused |
| `discontinued` | Blocked | Blocked | Not suggested | Kept, marked discontinued |

- New invoice lookup distinguishes a known blocked name/barcode from an unknown product. A blocked barcode in a new purchase no longer offers to create a duplicate. The purchase review rechecks the locally refreshed catalog before submitting or writing unit edits, preserves existing lines when blocked, and does not claim to replace the server decision. The fixture includes a selected item changing to `no_purchase` while the confirmation is open. Purchase scan, labeled search, existing create and blank-line commands remain separate.
- Exact historical views resolve the scoped product ID regardless of active status; they do not read neighboring businesses, restore an inactive listing or bypass report/source permissions. `sync_pull` plus `stock_levels` supplies recorded quantity. `report_stock` excludes inactive rows; the inactive profile names that exclusion and does not invent a stock valuation or show zero. Authorized movement and period figures remain separate from stock today. Existing Product 360 remains available.
- Preserve the old Count behavior: automatic scope and search use active products, but a worker with `inventory.adjust` can still intentionally count a physically present paused item via its exact barcode. The fixture verifies this adds that known row to a local draft without posting. This does not make that product saleable or purchasable. No new decision was made about applying inactive statuses to physical count/damage. A narrower policy, if wanted, needs its own review and source rules.
- The database checks new purchase/sale lines in `_product_status_guard`. It also makes a specific exception for an operation whose recorded client time precedes a product status change. No attempt was made to reinterpret or alter that rule. Confirm disconnected old/new queued posting, duplicate handling and audit effects on the agreed staging environment, not on live records.

Proof: `Mikyal-Product-Status-Proof/compare-{purchase-status,sale-status,inactive-history}-THEME.png` compares the actual accepted picker or movement reference to an explicitly different synthetic safety state. The full matrix is `tests/mikyal-product-status-browser.py`. Physical scanner/printing and actual transaction/revision effects remain open.
