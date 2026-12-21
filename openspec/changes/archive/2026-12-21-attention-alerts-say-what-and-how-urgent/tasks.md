# Tasks: Attention alerts say what, and how urgent

No gate (proposal): nothing is stored and nothing reaches the counter or kitchen.
No table is added, so there is no isolation test to pair.

## 1. The alert shape

- [x] 1.1 `AttentionAlert` and `AttentionLevel` in `src/features/attention/attention.ts`; `alerts` on `Attention`; remove `summaryLabel` and `tone`. *(The types live in their own `alerts.ts`, beside `alertsOf`, and `attention.ts` imports them.)*
- [x] 1.2 `ALERT_TEXT_MAX` and the level-to-tint map beside the tones in `tone.ts`. *(`ALERT_TEXT_MAX` is in `alerts.ts`; the map, `LEVEL_LOOK`, is in `needs-attention.tsx`, its one reader, built from `tone.ts`'s tokens.)*
- [x] 1.3 Unit tests: the routine fallback for a source without alerts; level order is stable.

## 2. Overview draws it

- [x] 2.1 `NeedsAttention`: one row per page from its first alert by level; tint by level; **+N**; `truncate`; `data-level`.
- [x] 2.2 Rows ordered by level, then money first, then navigation order.
- [x] 2.3 Component tests: words, levels, +N, order, the fallback, and that the badge numbers are unchanged. *(Overview's existing tests, rewritten to the new words; the fallback is `alerts.test.ts`.)*

## 3. Delivery's reasons

- [x] 3.1 `integrationReason` in `src/domain/delivery-attention.ts`; `integrationNeedsAttention` derived from it; a test that they agree on every case.
- [x] 3.2 `reasons` on `countNeedsOwner` entries, in the Supabase and mock adapters, from what each already reads; no new request. *(The adapter test checks the reasons; no request was added, as the diff shows: `since` comes from the events the count already read for duplicates.)*
- [x] 3.3 `deliveryAlerts(...)`: the sentences and levels of design D4; per integration once, disputed and duplicates summed; Hyperpure from its health.
- [x] 3.4 `useDeliveryAttention` reports the alerts; Zomato's and Swiggy's sources unchanged for the badges.

## 4. Fixed costs and attendance

- [x] 4.1 `overdueAlert`: level from `overdueTone`, the shorter sentence, the count fallback.
- [x] 4.2 Attendance reports one routine alert.
- [x] 4.3 Measure the one-line limit in a production build at 375 pixels with the row's font, set `ALERT_TEXT_MAX`, and test every sentence each source can produce at its longest inputs against it. *(Measured in the Vite server at 375 pixels, same CSS and font as the build: 240 pixels of text, 38 characters; design D3.)*

## 5. Browser and docs

- [x] 5.1 Update the browser specs that read the old words or `data-tone`: `e2e/fixed-costs.spec.ts`, `e2e-auth/zomato-sign-in-due.spec.ts`.
- [x] 5.2 Look at Overview in the demo and against the local stack on a phone and a tablet, light and dark, with each level showing. *(Demo on a phone in light and dark and on a tablet: high and routine rows. The demo has no medium row on the 14th; medium is the amber the fixed-cost row already used, and the component and browser tests pin it.)*
- [x] 5.3 `docs/SCREENS.md` and `docs/OPERATIONS.md`.

## 6. PHASE GATE

- [x] 6.1 Before Promote: quick gates as `verify.yml` lists them, the unit suite, both browser suites both ways on Staging; screenshots of Overview with a high, a medium and a routine row for the owner.
- [x] 6.2 After Promote: Overview in production reads Zomato's real state (it is signed out on 14 December 2026, so *Zomato signed out · N days ago* in orange until Reconnect).
- [x] 6.3 Real use, then the owner calls the archive. (No gate, so no pull.)

  _(21 December: in production since 14 December (main 12f97886), a week of
  real use on Overview; archived on the owner's word. No gate, so no pull.)_
