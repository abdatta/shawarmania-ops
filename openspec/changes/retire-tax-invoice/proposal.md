# Proposal: retire-tax-invoice

> **Kind**: gate retirement, no roadmap row. Written 2026-12-21 when
> `the-receipt-is-a-tax-invoice` (#87) was archived.

## Why

The `tax-invoice` gate (code `TX`, `retireBy` 2027-04-30) has done its job. It
was turned on in production at 20:22 UTC on 30 November 2026 and has stayed on:
`change_gate_events` holds that one turn and nothing since. **It was never
pulled**, which under the owner's rule of 30 October holds nothing. Every
Kalyani Cafe bill from #1 has been a tax invoice since 13 December, and the
owner asked for the change to be archived on 21 December.

Its off path is now dead code with a switch on it: an online receipt with no
GSTIN and no GST, and a manager's bill detail with no split.

Nothing depends on it.

## What changes

This follows the `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`),
in two halves.

- **Code.** The one toggle point, `useChangeGate('tax-invoice')` in
  `src/features/billing/bill-gst.tsx`, keeps its on branch: the bill detail
  always states the GST split. The key moves to `RETIRED_CHANGE_GATES` and out
  of the demo's gate words (`src/data-access/mock/change-gates.ts`). Its round
  trip is `none:`, so the `@cg-on` tags drop and any `describeChangeGate` block
  becomes plain tests. `docs/` stops calling the behaviour gated.
- **Database later.** The database reads the key in `bill_tax_invoice`
  (`20261201000001_the_receipt_is_a_tax_invoice.sql`), which the receipt
  Worker in the landing repository reaches through the public receipt read;
  the Worker never reads the gate itself, and its v1 fallback can go in the
  landing repository's own follow-up. After every registered device runs the
  retirement build and the counter has traded three services on it, a contract
  migration (`-- release: contract tax-invoice`) rewrites the reader to its on
  branch and retires the row. Re-run the reader query first.

## Change gate

No gate: a retirement keeps the behaviour already on.
