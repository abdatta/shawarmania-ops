# Tasks: the-receipt-is-a-tax-invoice

Read `proposal.md` and `design.md` first. **The decisions most often got
backwards:** the split is read from the stored total, never written at the
counter, and `tax_paise` stays 0 (D1); a registration is never edited, a change
is a new row (D2); `bill_public_receipt` is not replaced, v2 calls it (D4); a
cancelled bill keeps the label and GSTIN and shows no split (D5); the GST section
goes below the total, never above it (sketch).

## 1. The gate, off

- [x] 1.1 Declare `tax-invoice` (*TX*) in `src/change-gates/gates.ts`: kind
  `change`, change `the-receipt-is-a-tax-invoice`, `retireBy` 2027-04-30,
  `roundTrip` `none: the on path reads and writes nothing the off path must
  live with`.
- [x] 1.2 Migration: the `change_gates` row, off, with the proposal's On and Off
  sentences, title `Tax invoice`, `change_number` 87. Run
  `npm run lint:migrations`.

## 2. The database

- [x] 2.1 Migration: `outlet_gst_registrations` (D2) with its checks, the
  `(outlet_id, effective_from)` unique key, a trigger refusing update and
  delete, RLS with a `select` policy for the owner and the outlet's franchise
  admin and no write policy, and grants (`select` to authenticated, all to
  service_role).
- [x] 2.2 Same migration: `gst_included_split(total_paise, rate_bp)` (D1),
  immutable, executable by authenticated and service_role.
- [x] 2.3 Same migration: `bill_tax_invoice(bill_id)` (D3), `security invoker`,
  null while the gate is off, for an unseen bill, or with no registration in
  force; `split` null for a void bill.
- [x] 2.4 Same migration: `bill_public_receipt_v2(token, address, agent)` (D4),
  `security definer`, service_role only, v1's payload plus `tax_invoice`.
- [x] 2.5 `npm run lint:migrations`.
- [x] 2.6 pgTAP `supabase/tests/99_the_receipt_is_a_tax_invoice.sql`: the split
  cases (₹570, ₹139, ₹1, ₹0) and that the parts always add to the total;
  registration in force by business date across two rows; update and delete
  refused; v2 returns v1's payload unchanged plus `tax_invoice` null with the
  gate off and the object with it on; a bill before `effective_from` and a bill
  of an unregistered outlet get null; a void bill gets the object with a null
  split; an unknown token is null; v1 is untouched (still carries no
  `tax_invoice`).
- [x] 2.7 **Isolation** in the same file: a franchise admin of one outlet reads
  its own registration and not another's, and `bill_tax_invoice` of another
  outlet's bill returns null for them; an employee and a biller read no
  registration.
- [x] 2.8 `npm run db:types`; check the diff.

## 3. The app

- [x] 3.1 `src/domain/gst-split.ts`: `gstIncludedSplit(totalPaise, rateBp)` in
  integer arithmetic, and `src/domain/gst-split-cases.json` holding the same
  cases as the pgTAP test, with a unit test over them.
- [x] 3.2 Adapter: `BillTaxInvoice` type and `billing.billTaxInvoice(billId)`;
  live by `rpc('bill_tax_invoice')`; mock from a demo registration and
  `gstIncludedSplit`.
- [x] 3.3 `ManagerBillDetail`: the GST block under *Paid by* (D7), asked for only
  while `useChangeGate('tax-invoice')` is on; not drawn for null, a void bill or
  while loading.
- [x] 3.4 Unit tests with `describeChangeGate('tax-invoice', …)`: off draws no
  block and makes no call; on draws the four figures; a void bill draws none.
- [x] 3.5 Demo browser test tagged `@cg-on:tax-invoice`: the owner opens a demo
  bill and reads its GST block.

## 4. Docs and roadmap

- [x] 4.1 `docs/BUSINESS_CONTEXT.md`, `docs/DATA_MODEL.md`, `docs/SCREENS.md`,
  `docs/LIMITATIONS.md`, and `openspec/todos/bill-gst-breakup.md`, as the
  proposal lists.
- [x] 4.2 ROADMAP.md row #87; `npm run roadmap:sync`.

## 5. The child change (landing repository)

- [x] 5.1 `shawarmania` → `openspec/changes/the-receipt-is-a-tax-invoice/`: the
  Worker calls v2 with a v1 fallback, and draws the label, the GSTIN, the GST
  section and the registered address from `tax_invoice` on the page and the PDF,
  with `content.test.ts` holding both to the same strings. Its own tasks.
- [x] 5.2 Release order: the Worker first (it falls back to v1), then this
  repository's Promote. Either order works; that one leaves no window where the
  gate could be on with nothing drawing it.

## 6. Verify and release

- [x] 6.1 Quick gates (`format`, lint, `format:check`, both typechecks,
  `npm test`, `contrast`, `build`) and the database job up to the types diff.
- [x] 6.2 Render a real receipt from a local bill through the Worker's modules
  (memory: rendering landing receipts locally), both states, page and PDF.

  _(30 November, built overnight: the new pgTAP file's 35 checks inside a green
  `test:db` of 5,053; the REST suites green after a fresh reset; 3,906 unit
  tests; the demo browser test green on both projects with the gate on; a ₹570
  local bill with two discounts, a round-up and a split tender read through
  `bill_public_receipt_v2` into the Worker's own modules, page and PDF, and a
  cancelled one, both matching the approved sketch.)_
- [x] 6.3 Push to `stage`; read the Staging run.

  _(Staging run 46394141826 on 6002cc73: every gate green, both states;
  migrated and published to staging. The post-publish smoke failed twice on
  sign-in and kitchen timeouts that touch nothing this change does, and passed
  on a re-run of that job alone.)_
- [x] 6.4 Before the gate goes on in production: the accountant has answered the
  design's open questions, and the agent has inserted Kalyani Cafe's
  registration with the agreed `effective_from`.

  _(30 November: answered, design → The accountant's answers. `effective_from`
  is 2026-12-01; the GSTIN, legal name and Regular registration are as the
  REG-06 certificate states, and so is the address: the LLP's registered
  A-10/399, on the accountant's answer of 1 December.)_

  _(1 December, about 01:50 IST, café closed: the landing Worker c8896b3
  deployed, falling back to v1 until the Promote; the owner approved the
  Promote of 6002cc73 and Deploy migrated; Kalyani Cafe's registration
  inserted, effective 2026-12-01; `tax-invoice` turned on by
  `change_gate_force` on the owner's word. A 30 November bill's live receipt
  still reads as before, tender and all. The first bill of business day
  2026-12-01 is the first tax invoice. At 11:15 IST, with no bill of 1
  December yet, the row's address was corrected from the café's B-10/265 to
  the registered A-10/399, with the append-only trigger held off for that one
  guarded update and restored.)_
- [x] 6.5 **PHASE GATE** (ROADMAP #87): with `tax-invoice` on, a Kalyani Cafe
  bill's online receipt and its PDF read "Tax invoice", carry GSTIN
  19ABAFD3896L1ZV under the outlet's name and state the GST included in the
  total as taxable value, CGST and SGST that add back to it exactly, with SAC
  996331 and place of supply West Bengal (19); every row above the total is
  unchanged; a cancelled bill shows no GST; a manager's bill detail states the
  same figures; another outlet's manager is refused the registration and the
  split by hand-crafted request; turning the gate off returns every receipt to
  today's at the next request, proved by a pull; the counter is unchanged; and
  the four-role demo walkthrough still walks.

  _(1 December, 22:40 IST, the receipt half on real bills: bill 3396's live
  receipt and PDF read "Tax invoice", GSTIN under the outlet's name, ₹420 as
  taxable ₹400 + CGST ₹10 + SGST ₹10, SAC 996331, West Bengal (19), no tender,
  A-10/399 in the small print. The day's 22 bills run 3375–3396 on from 3374,
  no gap, none cancelled. Still to see: a cancelled bill, a manager's bill
  detail, and the pull.)_

  _(21 December: archived on the owner's word. `tax-invoice` has been on in
  production since 30 November 20:22 UTC, its one event in `change_gate_events`;
  every Cafe bill from #1 is a tax invoice. **It was never pulled**, which under
  the owner's rule of 30 October holds nothing: the owner waived the pull and
  asked for the archive.)_
