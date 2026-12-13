# Tasks: zomato-sign-in-is-renewed-before-it-ends

Read `proposal.md` and `design.md` first. The rejected alternatives are in the design (D1 to D5). Do not reopen them without a reason it did not consider.

**The off path is today's code, untouched.** `integrationNeedsAttention`, `decideRung`, `aggregator_credential_health_v2` and the three lapsed cases of `reconnectCopy` are not edited. Every new behaviour is a branch taken only when `useChangeGate('zomato-sign-in-due')` reads on, or, in the Edge Function, when `app_change_gate('zomato-sign-in-due')` does.

**No tables are added**, so there is no new outlet-scoped isolation case. The one new function gets its own refusal tests (§2.3).

## 1. The switch, off

- [x] 1.1 Declare `zomato-sign-in-due` (`SD`) in `src/change-gates/gates.ts`:
  - `change: 'zomato-sign-in-is-renewed-before-it-ends'`;
  - `retireBy: '2027-03-31'`;
  - `roundTrip: 'none: the on path persists only a real sign-in, stored exactly as the off path's Reconnect stores one'`.
- [x] 1.2 Create the migration, taking the next free slot after the latest migration on `origin/stage`, with the `change_gates` row off. Use the title `Zomato sign-in due` and the proposal's On and Off sentences verbatim. Run `npm run lint:migrations`.
- [x] 1.3 Gate tests: the declaration and the row agree (the existing gate-registry checks pass), and the key reads off on a fresh database.

## 2. The date, in the database

- [x] 2.1 In the same migration, add `public.aggregator_credential_health_v3(p_channel text)` (design D3): every v2 column, plus `last_signed_in_at timestamptz`, which is `max(closed_at)` over `aggregator_auth_requests` for the channel where `outcome = 'signed_in'`. Use `security definer`, `set search_path = ''` and v2's owner check, then `revoke execute ... from public` and `grant execute ... to authenticated`. Do not touch v2. Run `npm run lint:migrations`.
- [x] 2.2 pgTAP: `supabase/tests/99_zomato_sign_in_comes_due.sql`:
  - v3 returns the latest `signed_in` close, ignoring later `expired` and `abandoned` rows;
  - it returns null when there is none;
  - a renewal that rewrites `session_saved_at` does not move it;
  - it returns no column v2 does not, except the date (column by column, as test 34 does for v2).
- [x] 2.3 pgTAP, refusals: a manager, a biller, an employee and an inactive owner calling v3 are each refused.
- [x] 2.4 `npm run db:types`. Check the diff for telemetry noise before committing.

## 3. The rule, as a pure function

- [x] 3.1 `src/domain/zomato-sign-in.ts` (design D2): `ZOMATO_SIGN_IN_LIFE_DAYS = 30`, `SIGN_IN_DUE_WITHIN_DAYS = 5`, and `signInDue(...)` returning `{ endsAt, daysLeft }` or null. Unit tests:
  - 10 days in → null;
  - 24.9 days → null;
  - 25 days → 5 days left;
  - the "tomorrow" and "today" boundaries in Asia/Kolkata across UTC midnight;
  - past `endsAt` with a working read → today;
  - lapsed last read → null;
  - no session → null;
  - a live sign-in → null;
  - a finished (`done`) sign-in with a fresh date → null;
  - Swiggy and Hyperpure → null;
  - unknown `signedInAt` → null.
- [x] 3.2 Add the reasoning in a comment in the file, so the count's chain is clear to the next reader: why the "last read worked" rule keeps this card from replacing the lapsed one (design D6).

## 4. The read and the count, behind the gate

- [x] 4.1 `AggregatorSyncHealth` gains `signedInAt: string | null`. In the Supabase adapter, `health()` calls v3 when the gate is on and v2 otherwise (one call either way). With the gate off `signedInAt` is null. The mock adapter returns null.
- [x] 4.2 Zomato's `countNeedsOwner` ORs `signInDue(state) !== null` into the integration issue when the gate is on (design D4). Swiggy's adapter instance is unchanged.
- [x] 4.3 Unit tests with `describeChangeGate('zomato-sign-in-due', …)`:
  - due alone → Delivery 1, Zomato segment 1, Swiggy 0;
  - due plus a disputed week → 2;
  - due and lapsed → 1;
  - off → 0 for the same data;
  - the request count per health read is the same in both states.

## 5. The card and the button, behind the gate

- [x] 5.1 `reconnectCopy` gains the due case after the three lapsed cases (design D5): title by `daysLeft`, body `Sign in now and the reads carry on.`, action `Sign in again`, `data-testid="sign-in-due-zomato"`, rendered by the existing `ReconnectCard`.
- [x] 5.2 `requestReconnect` accepts `{ early: true }` and sends it to `request-aggregator-sync`. Only the due card passes it.
- [x] 5.3 Component tests under `describeChangeGate`:
  - the card's four titles;
  - absent with the gate off;
  - absent when lapsed (the lapsed card shows);
  - absent while a sign-in is live (the stepper shows);
  - tapping it sends `early: true`.

  *Built in `sign-in-due.test.tsx`, plus a check that the badge's count call carries `{ signInDue: true }` only with the gate on and that Swiggy's never does. The adapter's own both-ways tests are `aggregator-sync-sign-in-due.test.ts`.*

## 6. The early rung in the Edge Function

- [x] 6.1 `supabase/functions/_shared/reconnect-ladder.ts`: add `decideRungEarly(zomato, hyperpure)` returning `probe_failed` or `full_login`. Unit tests beside `decideRung`'s, whose tests stay as they are.
- [x] 6.2 `request-aggregator-sync`: for `mode: 'reconnect'`, channel `zomato`, `early: true`:
  - read `app_change_gate('zomato-sign-in-due')` with the service role;
  - off → `400 early_not_enabled`, before any probe;
  - on → probe, then `decideRungEarly`.
  
  `early` on any other channel or mode answers `400`. Everything after the rung is unchanged. Contract tests in `sync-dispatch-contract.test.ts`, or a sibling, for each branch. *Built: the rung is `decideRungEarly`, pinned in `reconnect-ladder-early.test.ts`; the gate refusal and the shape refusal are inline in the function and covered by `functions:typecheck`, with the gate's off answer checked against the local database (`app_change_gate('zomato-sign-in-due')` is false and executable by `service_role`). No Deno harness exists for the function body.*
- [x] 6.3 Run `npm run functions:typecheck` with `~/.deno/bin` on PATH.

## 7. Browser tests

- [x] 7.1 `@cg-on:zomato-sign-in-due` auth e2e: seed a `signed_in` request 28 days ago and a working last run. Check that the Delivery nav shows 1, Overview's Needs attention shows "1 delivery issue", and the Zomato page shows the card with "in 4 days". Then seed a fresh `signed_in` row and reload: the card and the badges are gone. The dispatch itself is stubbed as the #46 tests stub it.
- [ ] 7.2 Run the existing Delivery and Overview e2e suites with every gate off and with every gate on. Tag `@cg-off:` only for a test the change contradicts, and edit it no further.
- [ ] 7.3 The request budget (`e2e-auth/request-budget.spec.ts`) is unchanged. The counter and kitchen read nothing new.

## 8. Docs

- [x] 8.1 Update the pages the proposal names (`OPERATIONS.md`, `SCREENS.md`, `LIMITATIONS.md`; the ladder lives in `OPERATIONS.md`, not `ARCHITECTURE.md`), describing the on path and saying it is behind `zomato-sign-in-due`.
- [x] 8.2 Add the ROADMAP.md row and run `npm run roadmap:sync`.

## 9. PHASE GATE

- [ ] 9.1 Before Promote:
  - quick gates (as `verify.yml` lists them), the new pgTAP file, and the aggregator-sync unit and component suites green locally, both ways;
  - push to `stage`, and Staging is green both ways;
  - turn the gate on in staging (`change_gate_force`) and screenshot the card, the Delivery badge and Overview's row for the owner, who approves them before Promote.
- [ ] 9.2 After Promote, with the owner:
  - the owner turns `zomato-sign-in-due` on at a quiet hour;
  - on the next Zomato sign-in's day 25 (about thirty days after the owner's next Reconnect), the Delivery badge, the Zomato segment and Overview show 1, and the Zomato page says "in 5 days";
  - the owner taps Sign in again, enters the OTP, and the stages run to Done;
  - the card and every count clear on the read that follows.
- [ ] 9.3 The open question (design, last section): confirm the next Zomato lapse, or the next due card, arrives about thirty days after the early sign-in and not thirty days after the one before. Record the dates in `docs/OPERATIONS.md`'s table.
- [ ] 9.4 Pull it once (off and on again) before archive. Then real use, and the owner calls the archive.
