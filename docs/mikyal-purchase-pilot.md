# Mikyal purchase entry pilot (local review)

This changes the purchase entry page, not the posted invoice data model. The fixture test never uses an external database. The app still uses the original scoped outbox and `post_purchase`; no migration or deploy is packaged.

| Parity IDs | Entry page behavior and source |
| --- | --- |
| SAL02, SAL03 | Required supplier and warehouse, chosen date and date shortcuts. Supplier invoice number is optional and stored in `post_purchase.invoice_no`. The system number is shown only for a matching acknowledged document. |
| SAL04, SAL05 | Supplier search by name or phone from `sync_pull`. Net supplier ledger balance is fetched from `report_debts`, only with report permission; it is neither the draft amount due nor a posted invoice balance. |
| SAL06–SAL10, SAL14 | Existing line editor retains product search, barcode, unit selection, quantity, price, discounts, price memory and catalog management controls. Product changes remain gated by `catalog.manage`. Catalog edits use the existing separate write path; a rejected invoice does not roll those back. |
| SAL11 | A queued purchase does not add a provisional amount to shown stock; stock follows confirmed server sync. |
| SAL12, SAL15, SAL16 | Existing manual whole-invoice discount distribution, split payments, full payment, partial payment and on-account mode retained. The review sheet shows the requested payments by cash account. |
| SAL17 | The page distinguishes a queued operation, a matching confirmed system number, a rejection and an incomplete confirmation. Reconnect uses the existing operation ID and server idempotency path. |
| SAL18; DOC, FIN and REP entries | A 15-row `list_documents` recent purchase panel retains the existing invoice detail actions and permissions. Full register/filters, purchase exports and legacy corrections/returns remain separate. |

Held: `get_invoice('purchase')` does not return a canonical paid total. A redesigned posted purchase detail must leave that amount out or expose a rule-defined paid amount from the actual allocation rows. Outstanding is not a substitute. All-history search also needs a scoped paged query with filters, rather than filtering the 15 rows. Neither gap is substituted with test or inferred data in the new purchase entry page.

Run `node --experimental-default-type=module --test tests/mikyal-*.test.mjs` and `python tests/mikyal-purchase-browser.py /tmp/mikyal-purchase-qa` with Playwright Chromium. The latter checks 320 px and 390 px mobile, desktop, light/dark, calculation and review, the selected supplier and barcode unit, split payments, one ID through offline/reconnect, a server rejection, access denial, supplier zero from the report, manager unit controls and reachability of legacy return/print. Real camera, physical printers and live purchase side effects still need separate QA if a staging trial is approved.

## Purchase design feedback follow-up (v8)

- Dedicated «إضافة صنف جديد» in the purchase picker and redesigned product panel using the approved purchase and product tokens. The existing catalog permission still controls creation. A new barcode can prefill the unit barcode without becoming the product name.
- Product name/specifications use the `products` name/notes columns; unit conversions and sale/default purchase prices use `product_units`; barcodes remain linked to their own unit. Optional supplier price and unit use `product_suppliers.contract_price` and `preferred_unit_id`. Linking a supplier is explicit. The entered invoice-only price/quantity stay in the purchase draft and do not change catalog defaults unless the separate explicit unit-default control is picked.
- Chromium verifies create from the same draft with two unit barcodes, a genuinely different supplier/unit price, plus separate invoice-only values. The two existing payment rows and document reference are preserved. No staging or production changes.
