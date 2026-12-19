# Remaining visual and release work

The dashboard, other-actions sheet, sales entry and item picker have local review proof. The Sales register and posted detail still have the visual gaps below. Do not adopt a candidate before explicit review or release approval.

- Home (v24 review candidate): `dashboard` and `dashboard-sheet` are now available in the exact board hierarchy, pending side-by-side user review. The populated comparison uses synthetic isolated sources, not obligations or live data.
- Sale entry (v25 review candidate): `sales-new` and `sales-new-sheet` preserve fast barcode entry, payment modes, batch override, notes, discount, review, and unsaved guard. Running comparisons are ready in both themes. No purchase notes or expiry.
- Sale register: match the two approved tabs, filter affordance and empty note; subroutes must retain the selected period and position. Keep scoped search and sync status separate.
- Mobile and desktop sale details: match the approved heading, section order, correctly gated record-payment shortcut, action drawer and wide file-list button. Never infer current version from the invoice number format alone; confirm posted status, supersession and exact customer/invoice identity before linking to collection. Preserve the existing print/share copy action and all earlier workflows.
- Sign-in, setup, settings and import are accessible legacy flows, not closed-out redesigned boards. Review against the acceptance tracker; then run the hands-on plan in an agreed test environment. Date and participant approvals are still needed. No live effects or release approval yet.

Last approved freeze: v14. Later tags are local review candidates only. After repeating focused regressions sequentially, complete the visual pass before any adoption decision.
