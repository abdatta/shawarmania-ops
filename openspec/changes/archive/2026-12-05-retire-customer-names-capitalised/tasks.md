# Tasks: retire-customer-names-capitalised

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half. Counter runtime.

## 0. Preconditions

- [x] 0.1 The change is archived: `a-customer-name-is-capitalised`, on 30
  November, the pull waived under the owner's rule of 30 October.
- [x] 0.2 The gate is on in production and has stayed on.
  _(`change_gate_events`: on at 12:34 IST on 24 November, nothing since; read on
  30 November.)_
- [x] 0.3 Nothing depends on it.
- [x] 0.4 The owner's "happy to retire it": 30 November, "Yes, retire NC".

## 1. The retirement change — code

- [x] 1.1 The toggle point in `customer-dialog.tsx` keeps its on branch: a new
  customer's name field always runs through `useCapitalisingName`, and confirm
  saves its `savedName()`.
- [x] 1.2 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.3 Tests: `customer-dialog.test.tsx`'s `describeChangeGate` block becomes
  plain tests of the on behaviour; the `@cg-on` tag drops from
  `e2e/customer-names-capitalised.spec.ts`. The two `@cg-off` tests in
  `e2e-auth/billing-offline.spec.ts` and `e2e-auth/billing-served.spec.ts` are
  not about names, so they stay, untagged, typing names already capitalised.
- [x] 1.4 `docs/` (SCREENS, DATA_MODEL) and the code comments no longer call the
  behaviour gated; a `## MODIFIED Requirements` delta for `counter-billing`
  drops the gate sentences and the gate-off scenario.
- [x] 1.5 The local gates; the database and browser suites on Staging.
  _(Staging run 46372233216 green on `3d2e4fc1`.)_
- [x] 1.6 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on.
  _(Promoted 30 November, Deploy run 46381237065 green; `main` at `3d2e4fc1`.)_

## 2. Wait for every tablet

- [x] 2.1 The readiness check (`retire-gate` §2): every registered device on the
  retirement build or later, and three services on it. The name field is on the
  counter tablet only.
  _(3 December, 10:05 IST: Cafe Laptop, Conti Kitchen and Shawarma Kitchen all
  report `eb822665`, which contains `3d2e4fc1`; Kalyani Cafe traded 30 November,
  1 and 2 December since Deploy 46381237065.)_

## 3. The contract migration

- [x] 3.1 A migration headed `-- release: contract customer-names-capitalised`.
  Re-run the reader query in production and on a fresh reset first; on 30
  November production had none, so it is likely the row's retirement alone.
  _(`20261203000000_contract_customer_names_capitalised.sql`; none on 3
  December either, so it retires the row alone.)_
- [x] 3.2 Every database gate on a fresh reset; release it through the normal
  path.
  _(pgTAP and the REST probes green on a fresh reset; Staging green; promoted
  5 December, 03:27 IST, Promote run 47433264446, Deploy run 47433364048,
  `main` at `70ea62ff`. Production read back: the row retired, nothing reads
  the key.)_
