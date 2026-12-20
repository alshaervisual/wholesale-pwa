# Mikyal hands-on test plan

Status: proposed. Nothing is booked, deployed, or enabled for users. Confirm the test business, people, devices and sessions before beginning. Use a separate test business with clearly named test records and no real cash or customer notifications. Use the agreed Light and Dark boards as the visual reference. Save a screenshot and evidence for every failed check. A visual approval is not permission to release.

| Session | Time | Walk through |
| --- | --- | --- |
| 1. Buying and accounts | 60 min | One supplier invoice with multiple units, supplier reference and line discounts, cash and split payments, supplier statement and allocation, unallocated balance, and the old print/export paths. No purchase notes or expiry fields. Confirm active base-currency payment accounts and rejection of non-base accounts before posting. |
| 2. Selling and collecting | 65 min | Fast barcode and item search, units, cash vs customer sale, partial receipt, two open allocations and unmatched balance, Arabic copy and the sales register. Verify paid and outstanding values against the ledger. |
| 3. Products and stock | 60 min | Two warehouses including equal names with distinct verified codes, low stock, unit conversion and barcode, posted stock value, opening/closing quantities, count draft vs posted count and separately recorded damage. Check restricted role sees no cost. |
| 4. Corrections and reports | 75 min | Successful sale and eligible purchase corrections, old snapshots, no duplicate posting, consumed stock, posted return, stale version, linked costs and supplier discounts, exact dates, twice-edited references, financial report roles, and calculations before/after. Reconcile summary and balances independently. |
| 5. Devices, outages and output | 85 min | iPhone and desktop, network flap during review vs submit, queued and rejected states, shared-device account switch, sign-in/setup/settings/import permissions, reconnect, keyboard, A4 and 80 mm printing and exports. Reset the test business after sign-off. |

Total: 5 hours 45 minutes, excluding breaks. Start the first session only after the agreed fixture and relevant board review. Schedule the rest around the user's availability; work may be split across days.

Release gates: visual proof approved for the exact board, settings/import and legacy workflow parity checked, permission and offline behavior checked in the test business, ledger/report totals reconciled, corrections and old snapshots verified, output reviewed on physical hardware, defects closed or explicitly accepted, and a separate release approval. The visual candidate patch is not a production backup. No live database, deployment or release action is part of this plan.
