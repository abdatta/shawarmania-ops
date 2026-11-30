# Bill GST Breakup

**Type**: Feature · **Status**: Anticipated, not scheduled · **Area**: Billing

## What #87 already answered

`the-receipt-is-a-tax-invoice` (#87, behind `tax-invoice`) settled most of the
original note. The LLP is a regular GST registrant (from 25 Sep 2026); restaurant
service is 5%, as 2.5% CGST + 2.5% SGST (the LLP's accountant, 30 Nov 2026);
menu prices **include** GST (owner, 30 Nov 2026); GST is registered **per
outlet**, effective-dated, in `outlet_gst_registrations`; and a registered
outlet's online receipt is a tax invoice stating the GST its stored total
includes. Bills stay `pricing_mode = 'no_tax'`, `tax_paise = 0`: nothing is
added on top of a price, so nothing is charged differently.

## What remains

- **Tax added on top of a price** (`tax_paise > 0`), if a franchise outlet ever
  prices exclusive of GST. That is a billing-command change, a counter change
  and a new `pricing_mode`, and the bill identity already carries the column.
- **Per-line or per-category rates**, if anything sold stops being restaurant
  service at one rate (packaged goods sold as goods, say).
- **A GST summary for filing**, if the accountant asks for one rather than
  working from the bills and the statement.
- **An outlet prefix on the invoice number**, before a second outlet trades
  under the same GSTIN: bill numbers are unique per outlet, and an invoice
  number must be unique per GSTIN for the financial year.
- **A form for the registration**, when a franchise outlet brings its own GSTIN.
  Until then the agent inserts the row.

## Trigger to promote

A franchise outlet registers separately or prices exclusive of GST, the
accountant asks for a GST summary, or a second outlet starts trading under the
LLP's GSTIN.

**Dependencies when seeded**: `the-receipt-is-a-tax-invoice` (#87).
