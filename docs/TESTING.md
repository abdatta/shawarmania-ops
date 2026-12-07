# Testing

Overview verification covers independently delayed metric reads, scoped source links and Ledger month reloads, tablet presence states, and equality between navigation and attention rows. `supabase/tests/53_overview_reads_the_business.sql` checks the aggregate readers and forged cross-outlet requests. `e2e/owner-console.spec.ts` checks the source-page walk, demo network isolation and phone/tablet layouts in both themes. The heartbeat remains one minute; presence and unresolved-work freshness have separate contracts.

`e2e-auth/one-revenue.spec.ts` checks the same live layout against the local backend, including a month arriving independently of today and manager outlet isolation (see *One revenue* below). The Ledger timing REST suite (`npm run test:rls`, its own phase) delays every request by 250 ms and asserts that a Ledger day settles within one round trip (two round trips' time, with headroom) and a month within two, with a month's request count independent of its dates. A local stack otherwise hides the cost entirely: a month measured 300 ms locally and 16 s in production. It records an anchor and a count per outlet through `record_drawer_observation` so the measured day reads its balances, and removes them with the service-role key afterwards. It holds `ledger_month_inputs` equal to `toMonthDayInput(getDay(date))` for every date of the month; `revenue-parity.test.ts` compares Overview's month with the Ledger's. `supabase/tests/58_the_ledger_reads_in_two_round_trips.sql` pins both ledger read functions on the spec's worked example and asserts that every reader the drawer does not admit is refused, not answered empty.

Overview boundary coverage also pins a re-read at the day change while the page remains open, one-minute visible tablet polling, stale response suppression, neutral break-even icons, and zero-to-three shared delivery alerts. Six-digit positive and negative amounts at 360px and 390px in both themes are `e2e-auth/one-revenue.spec.ts`'s: paise-free bold headlines must clear their icons, bold headings must remain, and subtexts must fit. Its fixtures never write financial data.

> The harness landed with `project-foundations`; the database-policy suites landed with `data-model-and-tenancy`.

Testing effort follows risk, and in this app risk is concentrated in three places: **money arithmetic**, **tenancy isolation**, and **the offline path**. Those get disproportionate coverage. A settings form does not.

**Menu presentation (#68).** `70_menu_orders_and_highlights.sql` checks atomic reordering, ties, stale membership, highlight validation, unchanged menu/bill facts, same-outlet references, RLS and command refusal. `71_public_menu_highlights.sql` pins highlights-first ordering, the exact public projection, current availability/prices, removed/inactive/empty omission and the service-only boundary. `rest/menu-presentation.test.ts` uses real signed-in roles, proves foreign rows exist before testing concealment, restores its fixture, scopes sign-out to its own sessions (with a regression proving another owner session survives), and holds a PostgreSQL removal transaction open while an HTTP reorder waits; after commit, the stale order must fail with no partial positions. `e2e-auth/menu-presentation.spec.ts` saves, moves and reloads the approved screen over the live adapter on phone/tablet in both themes. Demo browser tests continue to assert no external requests, compact geometry, status symbols and independent shortcut saves. Brand Worker compatibility is checked against its actual unchanged renderer/handler and local reader output; simulated cache expiry is reported separately from hosted propagation.

**Dish photos (#84).** `99_a_dish_can_show_its_photo.sql` holds the table's checks, the same-outlet key, the bucket's four policies (another outlet's manager, a biller, a malformed path, the gate off; a direct SQL delete is refused by Storage itself, so the delete policy's predicate is checked and the delete is proved through the Storage API by the auth suite), both functions' refusals and returned previous keys, and the Worker's reads: the exact `photo` field, no original key or framing, null with the gate off, `public_menu` unchanged, and service-role only. `src/features/menu/photo/` unit-tests the crop geometry, the image module against a pretend canvas (sizes, quality, WebP-to-JPEG fallback, stepped downscaling, keys) and the cropper (what each frame shows is what is handed back). `menu-photos.test.tsx` runs the editor and row viewer. `e2e/dish-photos.spec.ts` frames each shape, adjusts, changes, removes, cancels, fails offline, and pinches by touch in demo; `e2e-auth/dish-photos.spec.ts` does it against a real backend and checks the files and another outlet's refusals.

## Commands

```bash
npm test          # Vitest: unit, component, and build-tooling suites
npm run test:e2e  # Playwright: shell, demo and the offline path, against a real build
npm run test:e2e:on # the same, with every change gate on
npm run test:e2e:auth # Playwright: sign-in, provisioning, deactivation (needs the local stack)
npm run test:e2e:auth:on # the same, with every change gate on in the local database
npm run test:db   # pgTAP: isolation + write-contract suites (needs the local stack)
npm run test:rls  # REST probes: real sign-ins, hand-crafted cross-outlet requests
npm run lint      # ESLint + no-hex + backlog/spec indexes + Edge Function config + agent instructions + migrations only add + change gates
npm run typecheck # tsc --noEmit, strict
npm run functions:typecheck # Deno: generated-schema check for the Edge mapping contract
npm run contrast  # WCAG validator over the token file, both themes

npm run db:start  # bring up the local Supabase stack (Docker)
npm run db:reset  # apply every migration and the seed to a fresh database
npm run db:types  # regenerate src/data-access/database.types.ts (CI fails on drift)
npm run auth:usernames:rehearse # local-only migration, interruption, rollback, forward repair
npm run auth:readiness # hosted read-only pre-publication identity readiness probe
```

`test:db`, `test:rls` and `test:e2e:auth` need the local stack running with the seed applied (`db:start`, then `db:reset`). They are excluded from plain `npm test` so unit feedback stays instant; CI runs them in their own jobs against fresh stacks: `test:db` and `test:rls` on one, the auth suite split by file across four more (`e2e-auth/shards.ts`).

Before repeating the full authenticated browser suite locally, reset its database fixture. The two-tablet billing test uses fixed customer names and settled bills are immutable; retained bills from an earlier run otherwise inflate its exact-two assertion.

To rehearse `.github/workflows/verify.yml`, use a clean checkout, Node 22 and `CI=true`, and preserve each job's command order. Establish the fresh seeded database **once before pgTAP**, then carry that state through all eight `test:rls` phases and generated-type verification without another reset; the suites' own cleanup still runs. The auth suite runs on a fresh stack of its own in CI, so reset before it to rehearse that. The split across runners is for speed only: running a suite whole locally runs every shard of it. Give the demo and auth browser jobs separate checkouts, or run them sequentially: both build into `dist/` with different backend configuration, which is why a prebuilt run (`node scripts/build-for-e2e.mjs demo|auth`, then `E2E_PREBUILT=1`) refuses to serve a `dist/` its own suite did not build. Install dependencies with `npm ci` and browsers with the workflow's `npx playwright install --with-deps chromium`; do not replace the configured workers, retries or timeouts for a rehearsal.

`test:e2e:auth` has its own Playwright config and its own port, because it is the one browser suite that needs a **real backend** — everything in `e2e/` runs against a build wired to a deliberately unreachable Supabase, which is what lets `npm run test:e2e` work on a laptop with no Docker. That unreachable build also proves sign-in shows connection guidance without implying whether an identifier or password is valid. The real-backend suite separately proves unknown usernames and wrong passwords keep identical refusal copy. Keeping the ports apart means a preview server left running by one suite can never be reused by the other.

**Running `test:rls` twice in a row will fail, and the failure lies about why.**
The suite signs real users in through GoTrue, which rate-limits the token
endpoint over a rolling window and answers with an empty error body — so a
sign-in that trips it surfaces as `sign-in failed for owner@…: {}` and the
suite reports twenty assertions failing on their content rather than one on its
credentials. CI never meets this because it starts a fresh stack per run. Locally,
run it once and read the result; if you must run it again, take the whole stack
down and up (`npx supabase stop && npm run db:start`) rather than restarting the
auth container on its own — Kong resolves its upstreams at startup, so a
restarted GoTrue behind a running Kong answers `502` on every request and looks
exactly like a broken suite.

**A new function needs the stack restarted, not just the runtime.** Adding a
directory under `supabase/functions/` gets a `404` until Kong has seen it, which
means a full `db:stop`/`db:start`.

**Editing an Edge Function? Restart the runtime.** The bundled edge-runtime container caches function modules, so a change to anything under `supabase/functions/` is invisible until `docker restart supabase_edge_runtime_shawarmania-ops` (or a full `db:stop`/`db:start`). A test that keeps failing against code you have already fixed is almost always this.

`npm test` runs `.test.ts` / `.test.tsx` under `src/` in a jsdom environment and `.test.mjs` under `scripts/` in a node environment. The shared setup file guards its DOM work, so the build-tooling suites do not need a second Vitest project to live alongside the app suites.

**`import.meta.url` is not a file URL under the runner.** Vitest rewrites it, so `fileURLToPath(new URL('../x', import.meta.url))` resolves against the drive root and throws or reads the wrong path. Two escapes, depending on which side of the seam the code is on: a **check script** resolves its paths inside its CLI entry rather than at module load, keeping the exported rule importable and the filesystem the entry point's business; a **test** reading repo files resolves from `process.cwd()`, which the runner sets to the repo root. Both shapes are in `scripts/` if you need an example.

**`npm run lint` gates the behaviour backlog's index.** `openspec/todos/README.md` carries each item's trigger to promote, so a note the index does not mention is not deferred work but lost work — nothing looks broken while it goes unread, which is how one sat unlisted for two days. The check fails in both directions: a note no link mentions, and a row pointing at a note that is gone. The index stays authored, since no tool can derive a trigger.

**`npm run lint` gates the agent instruction files against a toolchain that is not here.** This repo drives OpenSpec through plain files — fixed folders under `openspec/`, a `spec-driven` `config.yaml`, and `npm run roadmap:sync`. There is no `openspec` CLI. The workflow files were vendored from upstream, where that binary exists, so for months every `/opsx:*` run spent a few failed calls discovering its absence and then improvised a fallback, differently each time; the wasted tokens were the visible symptom and the shape-drift in the change folders was the real cost. The check fails, naming file and line, on any `openspec <subcommand>` invocation under `.claude/` or `.agents/` — describing the CLI stays permitted, and the stripped files do exactly that in a table mapping what it would have returned to the constant it is here. It fails equally on the second drift: Claude reads `.claude/commands/opsx/` and Codex reads `.agents/skills/openspec-*`, nothing syncs them, so a workflow present in one tree and absent from the other is named. Contents are deliberately not compared — the trees are written for different hosts and their prose legitimately differs. **This runs in the `Prose` tier as well as in full lint**, for the same reason the backlog check does: editing an instruction file is itself a prose-only commit, so gating it only in the full suite would disarm it for exactly the commits that can reintroduce the calls.

**`npm run lint` also gates the living-spec capability index.**
`openspec/specs/README.md` must link every direct capability directory containing
`spec.md`, and every capability link must still resolve to such a file. The
checker names missing and dangling capabilities but never generates or rewrites
their hand-authored summaries. The prose workflow runs both index checks because
an archive can add or remove a living capability without changing executable
code.

**A new database command family proves what survives JSON.** A test must inspect
the payload after `JSON.stringify` round-tripping whenever a required fact can be
empty or unknown, asserting that the key remains with an explicit null. The same
variant must then succeed over the real HTTP transport and assert its intended
row or result. Mock-adapter coverage or a direct SQL call cannot prove this:
JavaScript silently removes `undefined`, while PostgREST resolves an RPC from the
function name and the JSON keys it actually receives. Omission is valid only for
a parameter whose final database signature declares a default.

**A historical attendance command proves both clocks and both assignment questions.** Its database contract covers an accepted earlier business date, future date and instant refusals, a cutover-mismatched instant, pre-join and departed-only subjects, cross-outlet and non-manager callers, exact replay, changed-id reuse, server-stamped enterer identity, and the absence of location evidence. The REST adapter test then proves the historical payload is accepted over PostgREST rather than only by a direct SQL call.

**`npm run lint` also gates Edge Function configuration.** Every directory under `supabase/functions/` except `_shared` must carry a `[functions.<name>]` block in `supabase/config.toml`. A function with no block does not fail — it silently receives `verify_jwt = true`, and the gateway then refuses every unauthenticated request before the function's own code runs. That is correct for three of the five functions and fatal for the two that exist to answer a caller holding no token, where it surfaces as a rejected invite code or a rejected tablet setup code, blaming the one thing that was not at fault. The check asserts the judgement was made, never which way it went; whether the platform honoured it needs a live probe, which `docs/OPERATIONS.md` carries in the first-deploy runbook.

**`npm run functions:typecheck` gates the typed restaurant-mapping contract.**
The app's `tsc` project deliberately excludes Edge Functions, so it cannot see a
wrong database column in one. Deno compiles
`supabase/functions/_shared/restaurant-mappings.ts` against generated database
types instead. Every automated mapping lookup uses that helper: `state` is the
stored enum field and `enabled` is one of its values; there is no `enabled`
boolean. Install Deno 2.x locally before running it; CI installs the same major
version.

**`scripts/check-release-order.test.mjs` gates the shape of a release.** A release is the schema, then the Edge Functions that call it, then the bundle that calls those — an order held entirely in `needs:` edges that GitHub evaluates silently. Reverse or drop one and nothing errors; the workflow goes green and publishes a bundle before the thing it calls exists. That is not hypothetical: Edge Functions had no edge at all until 2026-08-11, and two of them sat undeployed for two days behind a live bundle that called them.

`npm run test:e2e` builds the app and serves the build — never the dev server. The service worker only exists in a real build, and the offline gate is the whole point of that suite. Browsers install once with `npx playwright install chromium`. The install-affordance browser cases dispatch a controlled `beforeinstallprompt` capability because Playwright does not own Chromium's native install UI; they prove capture, route persistence, single consumption, installed-mode suppression, and demo omission. `test:e2e:auth` carries that same capability through sign-in into both the phone and counter shells against a real session.

## The layers

| Layer | Tool | Covers |
|---|---|---|
| Domain unit tests | Vitest | Money maths, expected cash, business-date resolution, geofence distance |
| Database policy tests | pgTAP (`supabase/tests/`) + REST probes | RLS isolation and the write contract, on every outlet-scoped table |
| Two tablets at one outlet | `supabase/tests/46_multiple_billing_devices.sql`, and the two-till cases in `supabase/tests/rest/zz-billing-command-races.test.ts`; in the browser, `e2e-auth/dish-ticks.spec.ts` and `e2e-auth/instant-saves.spec.ts` drive two tablets at one outlet (the two-browser billing spec for the counter before #74 retired with it) | Ownership under a neighbour, per-tablet removal, both-tablets readiness, simultaneous payment into one per-outlet number sequence, and two real browsers billing one outlet at once |

**The seed is one active tablet per outlet, and that is deliberate.** It is the
shape the business runs, the shape a third outlet would open with, and therefore
the shape roughly fifty pgTAP files, the REST probes and both e2e suites need to
keep seeing — `billing-offline.spec.ts` above all, whose entire subject is one
tablet surviving an outage and which would otherwise be running at a two-till
outlet without saying so.

A spare tablet is seeded **removed**, so it counts as no counter, holds no label
and appears nowhere. The four suites that need two tills bring it into service
themselves and say so in the file: two tablets at one outlet is a state a test
asks for, never one every test inherits. A test that activates it puts it back.
**A till hears of the other till's work by Realtime, on no schedule a test
controls**, and its pipeline cards slide when it does. Before pressing anything
on a till right after the other one acted, wait for that change to show there,
then for the rail to settle (`railSettled` in `e2e-auth/tills.ts`). A click on a
sliding card is retried until Playwright scrolls it to the top of the window,
where its upward menu opens off screen: that is what failed "across UTC
midnight", which had nothing to do with the hour.
| Identity migration/tooling | Vitest + local rehearsal + deployment probe | Canonical namespace, private approval seal, permanent dual sign-in, drift refusal, password/session/history preservation, rollback, fail-closed publication |
| Component tests | Vitest + Testing Library | Interactive components, especially the billing surface |
| End-to-end | Playwright | The critical paths, including username activation/reset and offline billing |
| Design-system checks | Node scripts | Contrast in both themes; no hex literal outside the brand layer |
| Architecture boundaries | ESLint | Only `data-access` imports Supabase; `domain` imports nothing |

The last two rows are worth stating explicitly. They enforce rules that would otherwise depend on reviewer memory, and rules enforced by memory decay. Both fail the build with a message naming the file and what to do instead.

### Playwright runs three projects, and the third exists for one screen

`tablet` and `desktop` run every spec. **`phone` runs one**, `e2e/phone-navigation.spec.ts`, and the other two skip it.

The reason is a gap #51 would otherwise have shipped with. Both existing projects run at widths where navigation is the left rail, whose sections are open by default — so every e2e spec in the repo exercises the rail and none had ever drawn the bottom bar. The two-level phone bar is the thing that change was actually asked for: a card anchored to the tab that opened it, a group that opens from the address and toggles from any tab, and a sum that becomes its parts when the group opens. Unit tests cover all of it in jsdom, where both rows are in the document at once and neither is laid out — which is precisely where a geometry bug lives.

**It is scoped to one spec rather than added as a third full run.** What is width-dependent here is the bar; multiplying every other spec by 1.5 to prove it would be a cost paid on every push for coverage the other two already have. If a second genuinely phone-shaped behaviour appears, it belongs in that spec or beside it, and the pattern extends by adding to `PHONE_ONLY`.

What that spec measures rather than counts: the bar's own `scrollWidth` against its `clientWidth`, so *"every entry is reachable without scrolling sideways"* is an assertion instead of a promise; and the tail's centre against the centre of the tab it points at, so the fraction that positions it cannot drift.

## The three suites that matter

### 1. Money arithmetic

Pure functions over integer paise, so they are trivially testable and there is no excuse for gaps.

- A fixed cost's month: what it costs, prorated by its start and stop, the latest settlement winning, and a part month closed at its agreed figure (what was already paid plus the final payment), which a settlement carries rather than a day count — against `src/domain/fixed-cost-cases.json`, which `monthCost()` and `fixed_cost_month_cost` are both held to. `npm run lint` fails when the copy in `supabase/tests/97_fixed_costs_are_spread_over_the_month.sql` drifts, because the pay function recomputes the answer the sheet offered and a drift refuses a payment the owner was offered.
- Bill totals: `total = subtotal − discount + tax + rounding`, across quantities and rounding edges — and against the shared case table, which every implementation of the identity is held to. `npm run lint` fails when the copy in the pgTAP suite drifts from `src/domain/billing-totals-cases.json`, because an identity changed in one place and left alone in the other refuses live bills at a counter rather than turning a test red.
- **The drawer's interval arithmetic** (#11), in `src/domain/drawer.test.ts`:
  `expected = opening + receipts − expenses − cash out`, `difference = counted −
  expected`, and `next opening = counted − own cash out`. Including the cases that
  produce a negative expected balance, and the signed cash-out term where a
  negative *raises* the expected total with no branch.
- **The carry-forward, proved as a non-propagation.** Two three-observation runs
  identical but for a ₹500 shortfall in the middle one land on the same third
  opening. That is decision 3, and it is the property the whole design rests on.
- **The refusal**, in `src/features/cash/drawer-arithmetic.test.ts`. An exact
  bill-run coincidence is reported; a nearby instant is never suggested. Asserted
  by sweeping 4,000 differences and checking the advice carries no instant at all,
  and again in the rendered output — because the helper can be right while the
  component quietly renders something else.
- The legacy day-close arithmetic in `src/domain/cash.test.ts` is left in place
  and still passes, although `daily_cash_records` and `cash_withdrawals` are gone:
  the functions are pure and cost nothing to keep, and the drawer's own arithmetic
  is asserted separately in `src/domain/drawer.test.ts`.
- Cash difference sign convention — short is negative, over is positive. Assert it explicitly; it is exactly the kind of thing that silently inverts.
- P&L in both modes, with an explicit test that the two do **not** double-count raw materials.
- Formatting: paise → Indian-grouped rupees (`₹1,23,456`), including zero and negative values.
- Aggregator commission:
  `(stated × bp + 5000) / 10000` with integer division, asserted to round half up
  **and to round symmetrically about zero** — truncation toward zero on a refunded
  day would leave a month a paisa out. Applied **per day** and summed, with an
  explicit test that one rate applied to a month's total gives a *different*
  answer, so the bug the per-day design forecloses cannot be reintroduced by
  moving the commission out of the loop.
- The derived month reconciling exactly against its own expenses by category —
  the guarantee that no category or marker is quietly excluded from the profit
  estimate.
- Swiggy daily gross: a timestamped Finance detail must derive pre-tax gross as
  `Total Customer Paid - GST Collected`, or as zero for the explicit
  cancelled/no-GST shape; missing/duplicate/malformed
  fields fail closed. A no-write rehearsal compares that result with payout
  annexure Net Bill Value at paisa precision, while tests assert that the reader
  never requests customer-paid list values or payout UTRs.

**No floating point anywhere.** A test that asserts a money value equals a float is itself a bug.

### 2. Tenancy isolation

The most important suite in the repo, because tenancy bugs are silent — nothing errors, a query just quietly returns more than it should.

Two layers, because they prove different halves: pgTAP impersonates each
database role/user and sweeps every table exhaustively; REST probes sign seeded
personas in through the real Auth service and hand-craft cross-outlet requests
over HTTP. Both prove that scope is resolved from live assignments rather than
token claims, and both include positive controls — a suite that passes because
a role can read *nothing at all* is a bug the controls catch.

For **every** outlet-scoped table, with sessions for each role:

- A Franchise Admin, Biller, or Employee scoped to outlet A **cannot read** outlet B's rows.
- The same session **cannot write** outlet B's rows, including by supplying B's `outlet_id` directly.
- A Super Admin **can** read across outlets.
- A removed counter tablet **cannot** read or write anything, and neither can a set-up one holding no live shift.
- The counter-operations snapshot admits only an active Super Admin or the
  requested outlet's Franchise Admin. Biller, Employee, tablet and cross-outlet
  hand-crafted calls are refused; corrected tender contributes once through the
  effective-allocation boundary, and every returned row shares one server
  reading time.
- A deactivated account **cannot** read or write anything, without waiting for token expiry.
- An Employee can read **only their own** attendance rows.

**A new outlet-scoped table without a case in this suite is an incomplete change.** The suite enforces this itself: it enumerates the tables from the database catalog and fails, naming the table, on any it cannot classify as outlet-scoped, child-scoped, or tenancy-root, or that lacks Row-Level Security — nobody has to remember.

**A table nobody may reach needs a case the sweep cannot express.** The retired
notebook's day rows survive as `archived_manual_ledger_days`, which carries
`outlet_id` and would otherwise be classified as an ordinary outlet-scoped table.
The claim about it is stronger and different: it has **no policy and no runtime
grant at all**, so every role is refused at every verb, and an insert is refused
behind the grant by a trigger. `supabase/tests/21_manual_ledger.sql` asserts that
directly, together with the estate the retirement removed — the two dead cash
tables, `close_business_day()`, `billing_assert_day_ready()`, the closed-day shift
guard and `outlets.billing_live_from` — so a later migration that quietly brings
one back fails by name rather than in whichever test somebody remembered to
write.

### 3. The offline path

End-to-end, with the network genuinely disabled rather than mocked away.

- Go offline, ring up several bills, come back online → **exactly** that many bills land, with no duplicates.
- After one online approval and complete read, close the app, cut the backend,
  reopen the same counter, capture mixed order/payment/preparation/unwind/cancel
  work and one expense, close and reopen again, then reconnect → every effect
  lands exactly once and the remembered base is replaced only after drain.
- An incomplete, unsupported or foreign-installation resume row opens no
  counter, remains stored, and changes no envelope, dependency, result or
  tombstone.
- Expiry and cutover are tested independently; whichever is earlier stops new
  work while retained work and its needs-attention ancestry stay visible.
- Finish Day offline names local categories and offers only Keep billing; no
  confirmation row is created or implied, and readiness names the tablet until
  it drains and confirms online.
- Reload the page mid-queue → the outbox survives and still drains.
- Drop the backend before local commit → the composer stays; drop it after local
  commit → the composer clears and the command remains not sent yet.
- Let the server commit and lose only the response → replay returns the same
  result and consumes no second bill or order number. The create-order case
  must retry after its original line rows exist, return the original order id
  and number, leave one order and line set, and never become
  `arithmetic_invalid` or needs attention.
- Direct Mark Paid cannot drain during its six-second Undo window, and Undo
  restores lines, customer and exact tender allocation.
- Create → revise → pay/cancel remains dependency ordered while an unrelated
  order chain continues.
- Leave from the operator's phone while the tablet is offline → work created
  before leave lands normally; work created afterward lands once under the old
  shift with its post-departure flag; a later shift and cutoff each refuse stale
  new work, and the incoming operator receives no alert.
- End the shift, cross cutover and restart with queued work → old work remains
  deliverable, but no new work opens without the backend and a fresh shift.
- Remove a tablet with pending work → draining stops and the envelopes remain.
- Finish day names and refuses unsent, needs-attention, server-open and
  unreachable-server states; a still-editable payment and an order paid but not
  prepared are advisory, and after a clean drain either Finish day choice writes
  exactly one confirmation.
- Force a duplicate submission of the same client UUID → one row.
- Bill numbers are assigned by the server, are sequential per outlet, and never collide across two devices.
- A bill settled at 00:20, synced at 09:00, carries the **previous** business date.
- A malformed bill is quarantined and surfaced, not silently dropped.

The app-shell half of this already runs (`e2e/offline.spec.ts`): load, install the worker, cut the network, reload, and assert the shell and its self-hosted fonts still render. Two details there are worth knowing before writing more offline tests.

**A worker must control the page before it intercepts anything.** `clientsClaim` is deliberately off, so the worker installed on the first load does not take over that page — it serves from the next load onward. Offline tests therefore prime with an online load, a reload, and only then go offline.

That is all `clientsClaim` governs, and it is worth being exact because this page and `docs/OPERATIONS.md` both used to claim it also protected an open page from an update. It does not. An updated worker that skips waiting takes control of open pages by definition, which is what makes `controllerchange` fire. What protects an open page is `src/pwa/register-sw.ts` supplying `onNeedReload` so the app owns the reload; `e2e/update-adoption.spec.ts` proves it by publishing a real new build and asserting the page survives.

**`page.waitForFunction` does not await a returned Promise** — it sees a truthy Promise object and resolves immediately. Waiting on service-worker readiness that way silently races, and the test fails later and somewhere else. Use `page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))`, which does await.

## Verification before calling a change done

- `npm test` green, `npm run lint` clean, `npm run typecheck` clean. CI runs all of these, plus `npm run format:check`, `npm run contrast`, the production build, and the Playwright suite, on every push and pull request **that can change what is built, served or migrated**.
- **CI has two tiers, split by path.** A commit touching anything that can change the bundle, the schema or the policies runs the whole suite and gates the publish, exactly as it always has. A commit confined to prose — `docs/`, `openspec/changes|specs|todos/`, `.claude/`, `.agents/`, root markdown — runs the `Prose` workflow instead: `format:check`, `lint:todos`, `lint:specs`, and `lint:agents`, the four gates that genuinely apply, and no database. It publishes nothing, because there is nothing in it to publish. `openspec/tools/` is **not** prose: it is linted JavaScript and takes the full suite. The two path lists are exact complements, so every commit matches at least one tier and none goes unchecked; `scripts/check-workflow-path-tiers.test.mjs` fails if they ever drift apart.
- **Dependency-advisory refreshes** record the vulnerable version and dependency path, whether it is browser-runtime reachable, and the compatible patched resolution. Verify the committed result with a clean `npm ci`, `npm ls` for every affected package, `npm audit`, the focused build/PWA tests, the production build, and the offline-shell/update-adoption browser cases. If no compatible fix exists, document the temporary safety case and a time-bounded review trigger rather than hiding the advisory.
- **Tenancy-touching changes**: the isolation suite passes, including new cases for any new table.
- **Changes behind a change gate** (see [Releases](RELEASES.md#tests-in-both-states)): both states. Unit tests run every gate off; `describeChangeGate('<key>', (on) => …)` runs a block once per state. The browser suites run with every gate off (`test:e2e`, `test:e2e:auth`) and with every gate on (`test:e2e:on`, `test:e2e:auth:on`), as separate CI jobs. A test tagged `@cg-on:<key>` runs only with gates on, `@cg-off:<key>` only with gates off — and that tag is the only edit an existing test may receive when a gate changes what it asserts — and `@cg-round-trip:<key>` runs with gates on, turns its own gate alone off mid-test and finishes the work on the old path, then turns every gate back on: the database turns a gate's dependents off with it and leaves them off when it comes back, so restoring only the gate it turned would leave the next spec's tablets reloading mid-test. Each spec takes `test` from its suite's `./test`, which seeds the run's answers into every browser context before its first page; the auth suite's global setup turns the local database's gates to match and back off afterwards, and its `./test` checks before every test that the database still has every declared gate at the run's state, failing at once with the gates that differ and that a previous spec left them turned — rather than letting the next tablet reload into the database's answer mid-test and fail wherever the reload lands.
- **Migration changes, again**: `npm run lint:migrations` — every migration after the baseline must leave every published build working. It replays as a must-fail against #74's migration, which replaced the function the published counter called.
- **Counter or kitchen runtime changes**: the request budget, `e2e-auth/request-budget.spec.ts`, which counts an idle counter's and kitchen's requests over a measured minute and an ACK's and a payment's, in both states — and, since #74, a dish tick's, which runs only on the on path. A change that needs more raises the budget in its own diff. A change that needs fewer proves it with a lower budget of its own, tagged `@cg-on:<key>` — `e2e-auth/fewer-requests.spec.ts` holds the-app-asks-the-server-less to an idle counter's and kitchen's minute and a payment, measured with every gate on. Its gate has retired, as has `tablet-health`, the gate its by-path assertions needed; it runs with gates off and on.
- **Migration changes**: after `db:reset`, run `npm run db:types` and include any generated schema change. Once it is staged, `git diff --exit-code src/data-access/database.types.ts` must be clean; ordinary TypeScript checking cannot detect a stale but internally valid generated snapshot.
- **Billing or offline changes**: the offline E2E path passes.
- **UI changes**: run the app and look at it — phone viewport and tablet viewport, light and dark themes.
- **PWA install changes**: check an eligible Chromium browser, iOS Safari's manual instructions, installed display mode, and an ineligible browser. The app-owned action must survive public-to-real navigation, disappear after use, and remain absent in demo mode.

- **PWA update changes**: `e2e/update-adoption.spec.ts` publishes a real new build by giving the built worker script one more byte, which is the whole of what a new version means to a browser, and asserts both halves — an occupied page is offered the action and is *not* reloaded, an unoccupied one reloads itself. Route interception cannot stand in for this: Playwright can observe the worker-script request but not fulfil it, because the browser rather than the page makes it. Mutating the artefact is safe because each test gets its own browser context and the original bytes are restored afterwards. **A unit test of the registration callbacks is not sufficient coverage here** — the bug this suite exists to catch was in the library's behaviour around callbacks that were themselves correct.
- **Theme changes**: the contrast validator passes. AA is the floor.
- **Schema changes**: migrations apply cleanly to a fresh database *and* to a copy with existing data. A narrowing migration needs an explicit dirty-history fixture proving it aborts rather than silently rewriting rows.
- **Production deployment changes**: Pages depends on the `production-database` migration job; a failed or missing migration credential blocks publication, an up-to-date schema is a no-op, and manual frontend rollback leaves forward migration history untouched.
- **Authentication/identity changes**: run username and associated-email sign-in, first
  activation, established-account reset, verified replacement-session handoff,
  purpose/expiry lifecycle states, atomic promotion/transfer/multi-outlet edit,
  guarded owner change, Mark as left, alias-rename/session-survival,
  hand-crafted email-change and authority refusals, invalid-session redirect,
  offline-session preservation, uniform email-sign-in failure, and all-role
  browser paths. Database and real-HTTP coverage must prove complete rollback,
  stale-edit refusal, final-owner safety, activation replacement, reset
  preservation, and the distinction between `session_invalid`, `forbidden`,
  and no-response transport failure. Transport tests use provider error types
  and response status rather than matching provider message text; they prove a
  received refusal is not mislabeled as unreachable. A migration release additionally runs the local
  `auth:usernames:rehearse` sequence, proves the readiness invariant refuses
  legacy/misaligned identity states and missing owner email, records the
  production postflight, and requires `auth:readiness` before static upload.
- **Counter-device edit/transfer changes**: `supabase/tests/48_safe_counter_device_transfer.sql`
  proves the role split, atomic name/outlet update, active-outlet and unique-label
  checks, live-shift/pending-request/fresh-zero telemetry refusals, preserved
  machine/session facts, historical-row retention and post-transfer RLS. The
  real-HTTP `supabase/tests/rest/counter-handshake.test.ts` additionally proves
  that the Edge endpoint ignores actor/role fields in the body, a Franchise
  Admin can rename only at their outlet, a Super Admin transfer keeps the same
  device session, the idle device reaches neither outlet, and its next shift
  receives only the destination menu. `src/features/counter/devices-surface.test.tsx`
  covers the prefilled Name/Outlet sheet, confirmation, grouped-card refresh and
  actionable refusal. A transfer must also be walked at phone and tablet widths
  in both themes; no test or walkthrough may use the Edit flow to rewrite
  historical bills.
- **Production historical-repair changes**: restore the full logical snapshot
  into an isolated scratch project, compare the reviewed plan fingerprint, take
  and checksum the targeted before-image, rehearse apply/verify/rollback from a
  fresh process, and inject failures after each mutation group and before guard
  restoration. Independent postflights must agree on counts, money, identities,
  outlet isolation, number high-water marks and device state before the next
  shift opens; keep customer, employee, device and receipt identifiers out of
  committed evidence. When moved rows include Cash, recompute the containing
  observation interval and prove that physical counted cash and collection stay
  unchanged while expected/difference move by exactly receipts minus expenses.
  A tablet rename/transfer also proves effective-dated labels on both sides of
  the boundary, one batched history request per page, refusal of direct history
  reads, and an `EXPLAIN` using the `(device_id, valid_from)` lookup index.
- **Password-manager behavior**: inspect the real forms in a normal Chrome
  profile with password saving enabled. DOM names/autocomplete tokens,
  submission and navigation are acceptance evidence; Chrome's optional native
  save prompt is an observation, never a deterministic gate.

### The application root, and resolving the session once

The root is a resolver, so its tests are about which of four states leads where,
not about anything rendered. All four are covered, and the one that earns the
suite is `unavailable`: with a stored session and a failing profile read, the root
must show the retry card and **must not navigate to sign in**. Being sent to a
password field for a session you still hold is the failure mode, and it is
invisible to a happy-path test because both states look like "no session yet".

Two structural properties are pinned rather than assumed, because both are the
kind that a later edit breaks silently:

- **One resolution per visit.** Opening the root as a signed-in person reads
  profile and assignments exactly once, not once for the root and again for the
  shell it hands off to. Asserted as a call count, and confirmed to fail when the
  shell resolves its own session, which is what it used to do.
- **Demo mode resolves no real session.** Mounting any `/demo` path must never
  reach `currentUser`. If the session holder were mounted above the demo branch,
  `getSupabaseClient()` would throw inside the demo tree and `resolveSession`
  would catch it and return `indeterminate` — so the tripwire would fire and be
  swallowed. A silent failure is worth a test that a loud one would not need.

Sign in and activation additionally prove they render **immediately** while the
session is still resolving. They need no session, they sit under the same
provider, and a placeholder in front of a login form would be worse than the flash
this replaced.

### Attendance denial, retries and corrections

An attendance change is not covered by a happy-path component test alone. Run
the reset migration and prove each of these layers:

- migration/backfill preserves approved on-site, approved away, legacy present,
  manual, waiting, late, leave, half-day and rowless days without inventing GPS
  or changing person/date/outlet counts;
- command tests cover default-open and prevented denial, blank reasons,
  outside/unverifiable repeated retry, inside and approved-day locks,
  wrong-outlet recovery, cutover disagreement, stale versions, exact UUID replay
  and changed-payload reuse. `supabase/tests/21_attendance_batch_decisions.sql`
  covers what only a whole set can prove: atomic refusal when one row is stale,
  the hundred-row bound, one row named twice, the enrolled-device condition
  against an otherwise authorised manager, one reading partitioned across two
  outlets, a set spanning two business dates, a closed day inside the fence, an
  unsurveyed outlet, a shared denial reason and retry choice applied per row, a
  denial discarding coordinates it was handed, one command identity across
  several decisions, exact replay settling once, and a spent decision identity
  carried into a new command. Time-correction cases additionally cover historical
  settled rows, repeated old-to-new audit entries, future and cross-cutover
  refusal, immutable attempts, preserved approval/retry state and both directions
  across the stamped late deadline;
- `supabase/tests/26_attendance_server_time.sql` proves a forward- or
  backward-skewed phone timestamp cannot choose the stored time, business date
  or late classification; a positionless arrival has the same server authority;
  exact retries retain their original canonical day across a cutover; and manual
  entry still preserves a manager's chosen historical time. The accompanying
  RLS probe proves the current-context read returns only outlets already in
  scope, while the real PostgREST adapter test proves the existing eight-argument
  submit shape remains accepted and the database, not the browser, overwrites
  its legacy time/date values;
- concurrent approve/deny and retry/decision calls leave one outcome, one current
  attempt, one waiting outlet and complete append-only history;
- RLS and authenticated REST probes include forged actor, unassigned/cross-outlet
  requests, former-manager bounded history, unrelated employee refusal, subject
  full history and owner reach;
- component tests cover selection — no bar until somebody is in a set, the mode
  entered and left by the set itself, only waiting rows selectable, a waiting row
  that cannot be closed, opening a settled row changing no selection, no control
  that adds more than one person by any name, `Clear`, the confirmation naming
  everybody before the write including a set of one from the bar and nobody from
  a per-row button, the confirmation quoting the reason back and stating the
  position reading and the retry choice both ways, cancelling writing nothing,
  the partition summary across two outlets, and a refusal keeping the surviving selection while naming who moved.
  Two of them count calls to the mocked `readPosition`: one action reads exactly
  once however many rows it settles, a second action reads again, and a denial of
  any size reads not at all;
- `e2e/attendance.spec.ts` drives the same rules through Playwright's own
  geolocation emulation rather than any hook in the app — on site, away from
  every outlet, inside one fence and outside another, and with no position at
  all — asserting both what the sheet said beforehand and what each row stored
  afterwards;
- component tests cover the two-input denial sheet, unchecked default,
  editable prefills, no-location denial/absent/retry correction, present
  correction location, the conditional mandatory check-in-time input, employee
  visibility of attributed old-to-new history, compact discoverability, every material-change
  confirmation combination, cancel-without-write and stale reload;
- waiting/notification tests prove retry transfers a count between outlets,
  zero badges stay absent, foreground refresh is fresh and a switched outlet
  never renders the previous outlet's rows under a new label. Employee check-in
  tests additionally pin distinct outlet cutovers, a wildly skewed GPS timestamp
  and foreground refresh: the submitted initial day comes from returned server
  context, and refreshing it does not read location merely because the app was
  brought forward.

Finally walk live and demo at phone and tablet widths in both light and dark:
ordinary row density, approve/deny, denial sheet, retry confirmation,
absent-plus-waiting wording, full history, compact correction action, badges and
multi-outlet switching. Demo network capture must remain within the app origin.

For billing, that walk additionally covers the three-column counter at tablet
and narrow widths, Cash/UPI only, local reference before server numbering,
offline banner, freshness after foreground and a reported change, manager void
with manual re-ring wording, ledger **from counter** labels, and a personal
Biller landing on staff navigation rather than a till. It also covers the Leave
counter confirmation, every Finish day readiness state, immediate finish during
the edit advisory, the After operator left review in manager history, and the
incoming biller's deliberately silent experience.

Since `demo-counter-is-the-real-counter` the demo Biller **is** the enrolled
tablet's shell, so that walk exercises the production component rather than a
copy: it must cover the tablet landing with no navigation, `/demo/biller` being
a leaf with nothing resolving beneath it, Finish day naming its blockers, and
the shift column scrolling beneath pinned Cash and UPI totals with anything
needing attention above the bills. The mock counter suite pins the fact
underneath it — one shift, in the live `counter_shifts` shape, agreeing across
the counter, Tablets, every phone's live-shift card and billing attribution,
with `operator`, `day_finished` and `device_removed` kept distinguishable, and
with no demo row ever holding a retired-table id in a column that references the
live one.

Payment-correction coverage must include immediate and on-handover payments;
neutral Cash/UPI empty state and unchanged dialog geometry; exact prefilled
splits; the `5 min`, `1 min`, `59 sec` and zero boundaries; unchanged bill
identity; repeated revisions without a deadline reset; stale, late,
wrong-tablet, unsupported-method and bad-arithmetic refusals; effective shift,
drawer, manager-history and ledger totals; Finish day refusal; parent/correction
dependency order; restart with the chain unsent; response loss after each server
commit; and eventual exactly-once settlement. Database tests also prove original
and correction rows reject update/delete and remain outlet-isolated.

Counter telemetry coverage must include every retained outbox state, a lost
final zero repaired by the minute heartbeat, foreground and IndexedDB-change
triggers, cleanup on stop, and the commit/response-loss/restart/replay path.
Database and real-REST probes cover both heartbeat signatures, rich positive and
zero reports, human/anonymous/removed refusal, self-only tablet writes, and the
versioned management snapshot. The drawer truth table is fresh-zero clear,
fresh-positive unresolved, and stale-or-absent out of touch regardless of its
last integer.

## What only the real transport can prove

`supabase/tests/rest/attendance-adapter.test.ts` runs the real adapters against the real stack, and it exists because of a class of bug no other layer can see. A command's payload is an object here and JSON on the wire, so **the mock adapter and the component suites are handed something the database never receives.** A key whose value is `undefined` survives the mock and vanishes over HTTP.

That is not hypothetical. Every attendance check-in and approval taken **without a position** failed in production for as long as those paths existed: with no reading, three coordinate arguments evaluated to `undefined`, JSON dropped them, and PostgREST could not resolve a function that declares no default for them. The screen said "try again in a moment" and nothing was written. Four suites were green throughout — the component tests drove the mock, pgTAP called the functions from SQL where a missing argument is unwritable, Playwright drove demo mode, and the one REST case that passed `reading: null` asserted only that it rejected, which it did, for the wrong reason.

Three habits follow, and they generalise past attendance:

- **Cover the empty and unknown variant of every command over the real transport**, not only the happy one with every field populated.
- **Assert refusals by error code, never by "it rejected".** A bare rejection cannot tell a policy refusing from an app incapable of asking.
- **A command test that never leaves the process proves the object, not the request.**
- **A server that reads an unknown action as a known one hides a dead button.** **Accept the difference** sent `mode: 'accept'` to `request-aggregator-sync`, which read anything but `reconnect` as a sync; the demo adapter accepted correctly, the component tests drove the demo, and the write contract's own pgTAP fed it `accepted_by` directly, so every suite was green while the button never accepted a week, from August to 2026-10-10. An Edge Function refuses a mode it does not offer, and an action's adapter test asserts the exact call the live adapter makes (an-accepted-week-is-written; `85_an_accepted_week_is_written.sql`).

## Fixtures

- **Never use real customer or employee data.** Seed data is synthetic: invented names, obviously fake phone numbers.
- The seed set covers the real menu and both real outlets, because those are business facts rather than personal data.
- Seeds must produce at least two outlets. A single-outlet fixture set cannot catch isolation bugs, which is the whole point of having them.
- **A test that reads the demo store reads its dates from the store.** `createDemoStore` resolves today from the wall clock and materialises every seed as a `daysAgo` offset from it, so a date written down in a test is today on the day somebody types it and a seeded day the morning after. Ask for `store.today` and `store.businessDate(n)`; bind the input builders to the store so a date cannot be got wrong by omission. Where a test needs a date that is deliberately in the past, derive it backwards from the day under test rather than forwards — the day after yesterday is today, which is only in the past for part of the day. Pinning the clock with `vi.setSystemTime` is for a test whose subject *is* a particular moment, not a way to stop a suite rotting. A test that lets demo time run for an hour or more is one of those: the 04:00 cutover finishes paid orders and ends shifts, so a span started from the wall clock crosses it for part of every night. Pin a start that keeps the span inside one business day.
- **Give a dated row one clock.** `current_date` is the database's UTC calendar date; a business date is an IST day that opens at the outlet's 04:00 cutover. For the ninety minutes between 04:00 and 05:30 IST the two are a day apart, so a row that takes its `business_date` from `app_business_date(now(), …)` and its timestamp from `now() - interval 'N days'` is describing two different days for that hour and a half every night. `validate_business_date` refuses the mismatch, or the row lands on a date the seed already holds and one row per person per day refuses it instead. State the business date the row belongs to and build its timestamp from that date, or take both from the same call. A suite that is green at 17:00 and red at 04:30 is a suite that fails whenever somebody pushes late.
- **"Today" in a pgTAP file is the outlet's business date, never `current_date`.** A file that dates rows relative to today defines `pg_temp.business_today()` and builds every timestamp from it (`(pg_temp.business_today() - 1) + time '12:00'`), which makes each row agree with the guard by construction and keeps a shift that expires at the next cutover open whenever the test runs. The helper reads the outlet's cutover **once, while the session is still privileged**, and bakes it in: looked up per call, it returns null the moment the test impersonates another outlet's tablet, and a null timestamp reads as `malformed_payload` rather than as the refusal under test. See `39_preparing_order_pipeline.sql` for the pattern.
- **A command-written bill is dated by `ordered_at`, not `created_at`.** With `app.billing_command` set, the guard reads `ordered_at`, which defaults to `now()`. A fixture that stamps a careful `created_at` and leaves `ordered_at` to its default has two clocks on one row; stamp `ordered_at`, `paid_at` and `payment_business_date` from the same instant.
- **The seed's "today" fits inside today.** Its intraday rows ("forty-five minutes ago", "five hours ago") are compressed into however much of the trading day has passed, keeping their order and proportions, and are left exactly as written once six hours of the day have gone. Without that, a reset in the first hour after the cutover put the open shift's bills on yesterday and failed until the next reset. A test that counts rows in a short interval near `now()` counts against what the interval already held, because shortly after the cutover a seeded row may be inside it (`43_the_drawer_explains_its_figures.sql`, section 5).
- **The guard itself is proved without a clock.** `65_the_guard_holds_either_side_of_the_cutover.sql` inserts fixed instants at 03:30 and 04:30 IST with matching and mismatched dates, under UTC and under Asia/Kolkata. It is the one place that shows the fixtures' discipline did not come from weakening the rule they satisfy.

## Honesty

If a gate was not run, say so. A change reported as verified when the offline path was never exercised is worse than one reported as unverified — it spends trust that has to be repaid later, usually at a counter with a customer waiting.

## The August rehearsal (#11)

A one-off rehearsal replayed a real month of August 2026 production data through
the **real** `src/domain/drawer.ts`, offline, against a JSON snapshot kept
outside the repo. The operator was retired once the interval arithmetic it
justified had shipped and been in production use; it lives in the history of
this repo rather than in `scripts/`, and the snapshot it read was never
committed.

Its findings are kept here because they are the measured justification for
decisions the drawer model still rests on. Each figure was measured rather than
estimated:

- **The mid-day boundary is worth ₹4,640 of fiction in one month.** Placing a
  22:00 count on every real trading date, ₹740 at Kalyani (4 bills, 3 dates) and
  ₹3,900 at Kanchrapara (21 bills, 8 dates) was rung *after* the count.
  The day-close model would have called all of it a shortfall on drawers that
  were never short, which is why it was removed rather than made real.
- **The notebook and the counter already disagreed** on the dates both cover, by
  ₹10,150 at Kalyani, and the notebook had no row at all for ten dates the tablet
  billed. #12's carry-over did not reconcile them: a carried day's expected figure
  uses the notebook's own receipts, because the counter was not billing for the
  first half of the month, and the day's bills are listed beside it so the
  disagreement stays visible.
- **A negative cash-out already occurs in production**, once at each outlet — so
  decision 5's claim that it needs no concept of its own is replayed against real
  rows rather than invented ones.

Treat these as fixed measurements of a month that has passed, not as a gate.
A change to the interval arithmetic is now covered by the drawer's own unit and
database tests; if a future change needs a fresh replay, take a new snapshot and
write the rehearsal against the month in question rather than restoring this
one, whose findings are already spent.


## Dish ticks and kitchen Ready *(#74)*

The first change gated end to end. Its gates, `dish-ticks` and `kitchen-ready`, retired on 17 October 2026 (`retire-dish-ticks`), and the off-state and round-trip tests went with them; the database keeps reading both gates on until the retirement's contract migrations, so the pgTAP files below still prove both states.

- **pgTAP — `supabase/tests/88_each_dish_relaunches_behind_its_gates.sql`.** The label's lifecycle on every path that finishes an order (a counter tick, a payment of a prepared order, the day change, a cancellation), with the gate off and on, and its absence from bills; notes and their refusals, a locked line keeping its note; ticks deriving and clearing the order's preparation; a whole-order command and the day change reading as every dish ticked, and an untick after one; Ready, a stale Ready capping and leaving the extra owed, Undo; Ready answering for ACK on the old board; a ticket after Ready; silence after a removal or a cancellation following Ready; two kitchens; the board returning no label or customer; a full acknowledgement snapshot read the same by both boards; and the label trigger doing nothing while `dish-ticks` is off.
- **pgTAP — `supabase/tests/89_the_owner_reads_each_dish.sql`.** The owner's and the outlet's franchise admin's read of its kitchens equals the counter's, plus the acknowledged dishes, and another outlet's admin, a biller, the counter, a kitchen and anon are refused.
- **pgTAP — `supabase/tests/90_an_edit_marks_what_it_adds.sql`.** A create marks nothing, an edit marks only the line it adds, nothing is marked with the gate off, and only the outlet's people read the marks.
- **Isolation — `supabase/tests/rest/dish-ticks-isolation.test.ts`, its own `test:rls` phase (`vitest.dish-ticks.config.ts`).** The fixture is written through the on path's own `_v2` functions so the rows exist and an empty answer is isolation, not an empty table. For each of `order_labels`, `order_line_preparations` and `kitchen_readies`, a counter shift, a kitchen shift and a Franchise Admin of one outlet hand-craft a read of the other outlet's rows and receive nothing; every client role's direct insert, update and delete is refused; and a kitchen's Ready naming another outlet's order is refused. The phase runs last, after the seed-sensitive files.
- **Unit and component tests** test the counter and kitchen as the only ones there are; the domain (line key, locks, *Only 1*, owed food, ticket numbers, Prepared following the dishes, the name suggestion, the note ranking, the ringer's burst queue and its silence on a first read, and that a tick or an unticking never rings) lives in `src/domain/dish-workflow.ts`, never in a shared helper. A command's `variant` has tests that route a type and variant to the right function, that an envelope without one — queued by an older build — still goes where it always went, and that nothing under `src/outbox/` imports a gate. A test proves the counter starts no timer that reads the network.
- **Browser tests.** The walkthrough of label, note, tick, Done, the Ready fill, *#N · 2* and the records panels runs in two demo tabs and against the local stack with a real counter and kitchen. The auth tests prove a labelled order with a noted dish reaches the kitchen without its label, Done fills the counter's dish, ticking clears the fill and finishes a paid order, food added after Ready arrives as *#N · 2*, food removed after Ready rings nothing, Undo restores the card, and offline ticks settle exactly once.
- **The request budget** (`e2e-auth/request-budget.spec.ts`) gains one dish tick among its readings and holds; the readings and their date are recorded in the test.

## The counter shows what it saved *(the-counter-shows-what-it-saved)*

What it proves is timing, so every layer holds the server back rather than taking it away: a read that fails is the offline path, already covered, and a slow one is the case this change is about.

- **Adapter — `src/data-access/supabase-adapters/billing.test.ts`, *a peek draws what the tablet holds*.** With the next read held unanswered, `peekOpenOrders` returns an order just saved and just revised, beside the server's; it is `null` before any read; it equals what the read returns when the server fails. `peekShiftHistory` carries a Pay now bill (and keeps it after its envelope is delivered and gone), a corrected tender with its totals, and drops a taken-back payment. The demo's peeks equal its lists (`src/data-access/mock/billing.test.ts`).
- **Screens — `src/features/billing/instant-saves.test.tsx`.** The till and Bills are wired as the shell wires them, and `listOpenOrders` and `listShiftHistory` take their answer when called and hand it over only when released. Order, Save, Pay now and the table picker each show before the release; a read begun before a save never takes the saved card off the rail; a take-back from Bills puts the order back on the rail at once; a re-read failing after a take-back keeps its confirmation; Bills keeps its list when a read fails.
- **Browser — `e2e-auth/instant-saves.spec.ts`, on the local stack.** Every read of `orders` and `bills` is held five seconds by `page.route`, and every call to a database function (the commands, and the till labels a re-read asks for) is held until the end; an order, its edit, its payment and its take-back must each be on screen within one second, and the order number arrives once the server answers. The outbox sends a command about two seconds after the save, and the steps take less, so the spec waits for the order's `create_billing_order_v2` to be out and held before it edits, and checks it is still unanswered after the take-back: without that wait no command is in flight during any save. A tablet booted with a gate on that read it off would reload into the database's answer at its first free moment, which is how gate round trips that left a gate off once failed this spec on Staging at whichever step the reload landed; the suite's per-test gate check now stops that before the test starts. With the own-save drawing taken out it fails at the order; with only the Save fix taken out it fails at the edit, and with only the rail's Paid hand-off to Bills taken out it fails at the payment.
- **The request budget** holds unchanged: the peeks ask nothing, and each save still asks the server once.

## One revenue *(#76; gate `one-revenue` retired)*

- **pgTAP — `supabase/tests/93_revenue_reads_the_same_everywhere.sql`.** Over the seed's bills plus a stated, a charge-only and a waiting delivery day: revenue is the counter plus delivery before commission, commission is each stated day's sales less what arrived (the charge in full), a day not stated waits; the month runs from the 1st through today and compares with the previous month's same dates, cut; windows clamp February, compare whole months whole and keep equal windows adjacent; `revenue_month_window` is pinned at month ends (30 November against 1–30 October, cut; 31 October and 31 March clamped and uncut; 31 January and 28 February cut; a finished November against all of October), whatever date the suite runs on; yesterday is cut at the same time of day; `sales_analytics_v2`'s cut total stops at the cut, and its Month totals equal `overview_month` to the paisa; the series' current total is every dish's units. The first-generation reads are gone and `one-revenue` is retired. A manager's crafted request for another outlet is refused by every new read, as are a biller, an employee and anonymous; the three internal functions are not executable.
- **HTTP — `supabase/tests/rest/revenue-parity.test.ts`.** Signed in as the owner, through the screens' own adapters: Overview's month, the Ledger month folded by `readMonthFigures`, and Analytics' Month totals agree on revenue, commission, expenses, profit and waiting days at both outlets.
- **Domain — `src/domain/revenue-figures.test.ts`.** Month to date, comparison windows (clamped, whole-month, across a year), the cut instant across midnight, commission per day with a charge-only day, and profit unchanged from `readMonth`'s.
- **Screens — `src/features/overview/one-revenue.test.tsx` and `src/features/analytics/one-revenue.test.tsx`.** Overview reads *Month to date*, the today tenders, an always-on comparison or *No sales*, and no delivery qualifier; the Ledger month reads *Revenue* with the reference note; Sales offers Month and reads it month-aligned and cut, and Items asks for its dish figures cut. The `vs` line's wording is pinned.
- **Browser — `e2e/one-revenue.spec.ts`.** In the demo, Overview's month, the Ledger month and Analytics' Month show one revenue; Month steps a calendar month.
- **Browser, signed in — `e2e-auth/one-revenue.spec.ts`.** Over the local stack: Analytics reads `sales_analytics_v2` and the series v2, a past range is never cut, Month asks for `p_align: month` and `p_cut: now`; Overview reads `overview_month` and `overview_today` sending only the outlet; a failed v2 read stays retryable. Six-digit amounts stay bold and inside their cells at 360px and 390px in both themes (today's tenders may take a second line only where even the icons do not fit), the month arrives independently of today, and a manager's Overview holds only their outlet and opens its Ledger month.

## Delivery orders *(#83)*

- **pgTAP — `supabase/tests/99_delivery_orders_are_made_not_billed.sql`.** The gate row, `handed_over`, `delivery_offered` and its writer's roles; `_v3` create and revise equal to their `_v2`s without `delivery`, and with it refusing a service, table, packaging, bill discount or customer; Delivery moving while the order is open; payment refused while the gate is on and allowed off; the replaced guard refusing `handed_over` from anywhere but the two delivery commands and every write to a handed-over order but its take-back; a handover ticking only what is owed and a take-back putting back only that, refused past the window; labels kept on every path off the rail with the gate on and not with it off; every read's delivery figures, the bills' labels, the delivered list and the analytics scopes; and a manager of the other outlet, a biller, an employee, a kitchen and anonymous refused by each.
- **Adapter — `src/data-access/supabase-adapters/delivery-orders.test.ts`.** The kitchen board, analytics and Overview call the functions that know a delivery order, and a delivery command routes to `_v3`.
- **Mocks — `src/data-access/mock/billing.test.ts`, `kitchen.test.ts`.** The demo's handover, take-back, payment refusal, shift history and day numbers.
- **Browser — `e2e/delivery-orders.spec.ts`.** In the demo: a delivery order is composed with no money, Hand over waits for the tick and the order lands in My shift without an amount; the kitchen's DELIVERY tag; the Delivered tab.
- **Contrast** — the blue delivery tokens in both themes, against every surface they sit on.

## By staff follows the month *(by-staff-follows-the-month)*

- **pgTAP — `supabase/tests/99_by_staff_follows_the_month.sql`.** The gate row; `account_set_active_v2` recording a break on reactivation and none on a deactivation, a repeat deactivation, reactivating an active account or one with no recorded moment, and leaving `profiles` as `account_set_active` would; v1 writing no history; neither browser role able to call it; `account_breaks` read by the person, the owner and the person's own manager and by nobody else, refused to `anon`, written by no client, and no break ending before it began. `01_schema_coverage.sql` classifies the table person-scoped.
- **Unit — `src/features/attendance/staff-months.test.ts`.** `switchedOnAt`, `insideClosedBreak`, the month offer, the arrows' search, the month list and the calendar's window splitting, either side of the deadline.
- **Fixture — `src/data-access/mock/fixtures/staff-months.test.ts`.** The walkthrough's shapes on the 1st, the 2nd, mid-month and the last day, and the mock Reactivate keeping the break it closes.
- **Screens — `src/features/attendance/staff-months-screen.test.tsx`.** Both gate states through `describeChangeGate`, and cases 1, 2, 4, 5, 8 and 9 on the walkthrough people.
- **Adapter — `src/data-access/supabase-adapters/accounts.test.ts`.** Breaks ride on the roster read; the own-breaks read asks for the reader alone.
- **Browser — `e2e/attendance.spec.ts`, `@cg-on:staff-months`.** At a fixed 20 July 2026: a person deactivated in June offered in June and not July, a returner's arrow skipping her month away and her picker greying it out, and the earliest month reached through the year picker.

## Sales and menu analytics

Interval-state tests cover completed zeros, nonzero hollow ongoing points, empty ongoing/future points, null AOV, empty history, midnight, exact and fractional cutovers, partial Day/Week boundaries, comparison periods and unchanged multi-day hourly patterns. Chart tests prove dots are visible without hover, have equal outer size before/after inspection, and preserve exact table/CSV values and totals. Clock tests cover minute/cutover ticks and foreground return without extra reads. Demo tests reconcile bill, line, category, daily and hourly totals at both outlets; browser flows show a nonzero ongoing hour becoming a completed filled point beside a zero ongoing hour, on phone/tablet in both themes, without backend requests.

Date-control tests pin today-inclusive 1/7/30-day windows, navigation ending today, invalid-link recovery, leap-boundary/custom spans, repeated first-endpoint edits, opposite-endpoint unlocking in either direction, cancellation/reopening, and rejection of future/overlong drafts. Surface tests resolve default dates immediately before and at the outlet cutover and preserve explicit links. Item-panel tests distinguish quantity share from order penetration and dish-revenue share from bill/delivery revenue, retain unfiltered denominators when searching/filtering/charting a subject, include retired captured sales, and cover zero totals/sellers and Items terminology in tables/exports. Phone/tablet browser flows exercise inclusive ranges, both date-edit directions and metric-dependent dish/category shares in both themes.

Analytics tests reconcile settled counter revenue and captured item lines, exclude void/packaging rows, preserve historical prices, verify weighted AOV and aligned periods, and reject invalid/unbounded, foreign-outlet, staff, anonymous and deactivated-account reads. pgTAP and real HTTP probes exercise both RPCs: one to four windows, Items summaries, omitted unused arrays, at most 24 hourly rows per window, and dish, category and all-dish series that reconcile to captured lines and to the category totals, with 24 order hours per window that add up to the window's days. Unit tests pin the trend arithmetic (a steady climb, a decline, a flat line, one odd period among four reading flat, the usual range and its 5% floor) and the four-period headline and table; pgTAP and the mock prove `periodUnits` match the current and previous units and reconcile to an earlier window's lines. Unit tests prove the mock series reconciles to the mock snapshot for every category and several dishes, that a malformed series fails closed, and that the trend builder aligns earlier windows by elapsed day with partial boundary weeks.

Live browser tests count RPCs: measure, grouping and Chart/Table switches reuse the snapshot, Items reads one series for the default chart, and adding periods reads once more. Demo browser tests, on phone and tablet in both themes with no backend requests, cover the fixed internally scrolling Dishes list and its orderings, charting a dish and a category by tap and through the picker, a one-day range opening by hour on the trading hours only and a week returning to days, dish and category lists following Revenue, four-period rows whose bars rise for Rising and fall for Slow with the two-period fallback, no focus box after a tap but a focus ring by keyboard, the Chart/Cumulative/Table switch and its reload, running lines that never fall and end at the table's column total on Items and Sales, each page reopening on its own last date shortcut, four-period series, every Sales measure, week and hour tables matching the chart, CSV export, hourly columns by pointer, touch and keyboard, and empty ranges.

Hourly comparison checks cover four solid series, focused hours across earlier periods, retained internal zero gaps and complete 24-hour empty axes. The contrast gate covers the four numbered series badges in both themes.
