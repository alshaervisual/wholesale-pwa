# Remaining visual and release work

The dashboard, sales entry, sales register and posted detail now have local review proof. Do not adopt a candidate before explicit review or release approval.

- Home (v24 review candidate): `dashboard` and `dashboard-sheet` are now available in the exact board hierarchy, pending side-by-side user review. The populated comparison uses synthetic isolated sources, not obligations or live data.
- Sale entry (v25 review candidate): `sales-new` and `sales-new-sheet` preserve fast barcode entry, payment modes, batch override, notes, discount, review, and unsaved guard. Running comparisons are ready in both themes. No purchase notes or expiry.
- Sale register and posted detail (v26 review candidate): `sales-list`, `sales-detail` and `desktop-invoice` have light/dark running comparisons. Exact verified posted metadata supplies record status, historical revision and currency. Search is over the loaded result period; the wider invoice finder and this-device sync stay separate. The exact invoice payment action opens a read-only preview; it must not save without the server guard proposed in `mikyal-exact-sale-receipt-guard.md`. Existing receipt and verified copy routes remain available.
- Sign-in, setup, settings and import are accessible legacy flows, not closed-out redesigned boards. Review against the acceptance tracker; then run the hands-on plan in an agreed test environment. Date and participant approvals are still needed. No live effects or release approval yet.

Last approved freeze: v14. Later tags are local review candidates only. After repeating focused regressions sequentially, complete the visual pass before any adoption decision.
