# Tasks: retire-tax-invoice

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half.

## 0. Preconditions

- [x] 0.1 The change is archived: `the-receipt-is-a-tax-invoice` (#87), on 21
  December, the pull waived under the owner's rule of 30 October.
- [x] 0.2 The gate is on in production and has stayed on.
  _(`change_gate_events`: on at 20:22 UTC on 30 November, nothing since; read on
  21 December.)_
- [x] 0.3 Nothing depends on it (`change_gate_dependencies`, 21 December).
- [x] 0.4 The owner's "happy to retire it": 21 December, "Retire both now".

## 1. The retirement change — code

- [x] 1.1 The toggle point in `bill-gst.tsx` keeps its on branch: a bill's
  detail always asks for its tax invoice and draws the GST block.
- [x] 1.2 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.3 Tests: `bill-gst.test.tsx`'s `describeChangeGate` block becomes a
  plain test of the on behaviour, its off case deleted; the `@cg-on` tag drops
  from `e2e/tax-invoice.spec.ts`. The pgTAP file still turns the row, which the
  database reads until the contract migration.
- [x] 1.4 `docs/SCREENS.md` no longer calls the bill detail's GST gated.
  `DATA_MODEL`, `LIMITATIONS` and `BUSINESS_CONTEXT` describe the receipt the
  database builds, which still reads the gate; they change with the contract.
- [x] 1.5 The local gates; the database and browser suites on Staging.
  _(21 December, locally: typecheck, format, eslint, every `lint:*`, build, and
  the unit suite but one real-clock test, `running-sync-check`, that passes on
  its own and waits 3.6 s of wall time under a full run's load. The bill detail
  and paper bill tests stub `BillGst`, which now always reads its invoice.
  Staging still to run.)_
- [ ] 1.6 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on.

## 2. Wait for every tablet

- [ ] 2.1 The readiness check (`retire-gate` §2): every registered device on the
  retirement build or later, and three services on it. Billing history is a
  manager's screen, so their phones reload the app before the contract Promote.

## 3. The contract migration

- [ ] 3.1 A migration headed `-- release: contract tax-invoice`.
  - Re-run the reader query in production and on a fresh reset first. On 21
    December the one reader in the repository is `bill_tax_invoice`
    (`20261201000001_the_receipt_is_a_tax_invoice.sql`).
  - Each reader keeps its on branch; then retire the row, and update the pgTAP
    file's gate-off cases.
  - The landing repository's Worker keeps its v1 fallback until its own
    follow-up; nothing here depends on that.
- [ ] 3.2 A `## MODIFIED Requirements` delta for `public-bill-receipt` drops the
  gate sentences and the gate-off scenarios; `DATA_MODEL`, `LIMITATIONS` and
  `BUSINESS_CONTEXT` stop naming the gate.
- [ ] 3.3 Every database gate on a fresh reset; release it through the normal
  path.
