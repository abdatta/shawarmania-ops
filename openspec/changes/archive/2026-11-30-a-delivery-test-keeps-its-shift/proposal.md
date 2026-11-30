# Proposal: a-delivery-test-keeps-its-shift

> **Model**: Opus · **Kind**: test fix, not a roadmap change · corrects `supabase/tests/99_delivery_orders_are_made_not_billed.sql` only; no function, migration or app code changes · **Gate**: none, a test file that a revert cleanly undoes; the file passes with the clock pinned five minutes after the cutover and ten hours after it, and the five-minute case fails with the fix reverted.

## Why

Staging run 46320049505 failed at 22:53 UTC on 29 November (04:23 IST on 30 November) on tests 66 to 69 (*an older delivery order* through *and stays handed over*, each `authorization_refused`) and 115 (*Billing history lists the handed-over and cancelled delivery orders*). The same code passes at other hours.

Section 7 creates an order ten minutes ago and hands it over six minutes ago, to prove a handover past the five-minute window cannot be taken back. Both commands run on the seeded counter shift, and `billing_device_context` refuses a command dated before the shift opened. The seed compresses today's timeline into however much of the day has passed, opening that shift a third of the way back to the cutover, so for roughly the first half hour after 04:00 IST the shift opened less than ten minutes ago. The refusal is correct; the test asked for a moment the fixture did not cover. Test 115 counts that order, so it fails with it.

## What Changes

- A new section 0 in the file pins its clock. When less than an hour of Kalyani's business day has passed, the cutover moves back to an hour ago, which keeps the business date, so the seed's bills for today stay today. The seeded counter shift opens at least half an hour back. The rest of the day nothing moves.
- Two assertions state what the file relies on: the business date is the one the seed wrote, and the seeded shift is open across the last ten minutes of today. A local stack left open across the cutover now fails on the second, by name, instead of on sixty unrelated commands.

## Change gate

No gate: a test file away from the counter, reaching no device, that a revert cleanly undoes.

## Non-goals

- No spec delta and no function change: refusing a command dated before its shift opened is the contract, and it stays.
- Not the 12-hours-back pin `43_the_drawer_explains_its_figures` uses. This file never rings a bill of its own; it reads the seed's bills for today, so it must keep the business date.
- `93_revenue_reads_the_same_everywhere.sql` test 12 failed in the same run. It is not about this window. On the last day of a 30-day month after a 31-day month, `revenue_compared_windows` treats the month so far as a whole month and compares it, uncut, with the whole previous month, while the test expects a cut. Which one is right is a figures rule, so it is reported, not changed here.
