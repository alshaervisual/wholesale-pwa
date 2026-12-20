# Remaining visual and release work

The dashboard, sales entry, sales register and posted detail now have local review proof. Do not adopt a candidate before explicit review or release approval.

- Home (v24 review candidate): `dashboard` and `dashboard-sheet` are now available in the exact board hierarchy, pending side-by-side user review. The populated comparison uses synthetic isolated sources, not obligations or live data.
- Sale entry (v25 review candidate): `sales-new` and `sales-new-sheet` preserve fast barcode entry, payment modes, batch override, notes, discount, review, and unsaved guard. Running comparisons are ready in both themes. No purchase notes or expiry.
- Sale register and posted detail (v26 review candidate): `sales-list`, `sales-detail` and `desktop-invoice` have light/dark running comparisons. Exact verified posted metadata supplies record status, historical revision and currency. Search is over the loaded result period; the wider invoice finder and this-device sync stay separate. The exact invoice payment action opens a read-only preview; it must not save without the server guard proposed in `mikyal-exact-sale-receipt-guard.md`. Existing receipt and verified copy routes remain available.
- Sign-in, setup, settings and imports have local legacy parity proof, not accepted redesign boards. Run the hands-on plan in an agreed test environment. Date and participant approvals are still needed. No live effects or release approval yet.

Last approved freeze: v14. Later tags are local review candidates only. After repeating focused regressions sequentially, complete the visual pass before any adoption decision.

## v27 legacy parity and release exceptions

See [legacy parity evidence](mikyal-legacy-parity.md) for stable feature IDs, loopback coverage and staging gaps. The accepted manifest and both books do not contain dedicated sign-in, setup, settings or import boards. The exact-sale receipt preview remains unable to save until the distinct server-action design is approved and tested. Untagged older queue items are preserved and must not be attributed to whoever logs in next. Device upgrade and recovery for such items need a reviewed plan before release.

For the full 97-feature map see [release parity crosswalk](mikyal-release-parity-crosswalk.md). It separates local visual evidence, verified behavior and retained legacy paths still requiring proof.

## v28 retained finance and inventory proof

The legacy transaction forms are distinct from their approved report boards. Real accounting effects still need staging reconciliation, including landed-cost and unitemized-settlement ledger effects. Stock count review checks the saved server snapshot quantities and later stock movements before offering confirmation. The existing server approves the latest saved draft under a lock; it does not compare a pinned draft revision or movement fingerprint. Concurrent edits/movements between preview and approval remain a release risk, and no database changes were made. Prior business-only local count drafts are retained but not assigned to a different actor. An agreed recovery plan is required before replacing the current app for users with such drafts.

## v29 catalog and sales parity

Client-only evidence confirms the catalog permission gate, unchanged standard Sales picker, blocked sale status, returning to the same draft, legacy supplier price/default and barcode review paths. Derived standalone and sale-side Catalog controls are pending visual approval. Local four-unit proof checks one item, separate prices, generated/internal barcodes, and exact supplier rows. A constraint-aware local fixture checks that retiring level 3 leaves level 4 unchanged and creates the next unit at level 5. It is still the existing server's job to validate catalog ID, unit, product statuses and permissions. The product/unit/supplier updates still use separate queue operations, not an atomic catalog mutation. A conflict or revocation can leave some already submitted changes intact; do not present a draft or optimistic catalog row as confirmed. Barcode and product concurrency, actual devices, cost scope and legacy amount effects need staging proof. No sales-side estimate, new price rule, or schema change was added.
