# Living Specs

Each subdirectory here is one **capability** — a coherent slice of system behaviour — holding a `spec.md` that states what the system is contractually required to do **right now**, in the present tense.

```
openspec/specs/<capability>/spec.md
```

## How specs get here

You do not write these by hand. They are assembled from change deltas:

1. A change under `openspec/changes/<id>/` writes **spec deltas** in `specs/<capability>/spec.md`, using `## ADDED` / `## MODIFIED` / `## REMOVED` / `## RENAMED Requirements` sections.
2. When the change is archived with `/opsx:archive`, those deltas are merged into the living spec here.
3. The living spec then describes current required behaviour, with no history. History lives in `openspec/changes/archive/`.

## Format

Requirements are testable statements using SHALL/MUST, each with concrete scenarios:

```markdown
## Purpose

<one paragraph: what this capability guarantees>

## Requirements

### Requirement: Outlet-scoped bill access

The system SHALL restrict bill reads to the requesting session's outlet, and MUST
reject a request that names another outlet's identifier explicitly.

#### Scenario: Franchise Admin reads their own outlet

- **WHEN** a Franchise Admin scoped to Kalyani lists bills
- **THEN** only Kalyani's bills are returned

#### Scenario: Franchise Admin names another outlet

- **WHEN** the same session requests bills filtered to Kanchrapara's outlet id
- **THEN** the request returns no rows, because the database policy excludes them
```

Write behaviour, not implementation. A spec that names a React component or a file path has described *how*, and will be wrong the first time that code is refactored.

## Current capabilities

This alphabetical list maps every capability required now. For planned work, read the
[reconciled roadmap](../changes/ROADMAP.md).

- [`aggregator-figures`](aggregator-figures/spec.md) — outlet-and-day channel figures kept apart from drawer counts, written only by ingest, with nullable undetermined commission and retained superseded values.
- [`aggregator-channel-sessions`](aggregator-channel-sessions/spec.md) — one Vault session per restaurant channel, an independent mailbox per login, a probe that asks the portal itself, and reconnect dispatches that can only ever repair their own channel.
- [`aggregator-settlement-sync`](aggregator-settlement-sync/spec.md) — measured per-order aggregator revenue reconciled against the payout that actually arrives, with provisional, settled, revised and disputed cycles, deductions dated to the purchase, and a run record a person can act on.
- [`app-shell`](app-shell/spec.md) — four role-appropriate shells, gate-derived navigation, uniform real and demo sessions, reachable theme controls, stable role paths, and shared layout primitives.
- [`attention-badges`](attention-badges/spec.md) — a consistent, contextual count of work waiting for a reader, visible wherever that work can be reached.
- [`attendance-and-location`](attendance-and-location/spec.md) — reviewable attendance evidence: capture coordinates, accuracy, distance, source, verdict, and approval beside each business-day record.
- [`bill-discounts`](bill-discounts/spec.md) — a discount recorded beside the price it reduces rather than folded into it, from the menu, the biller, points used or a gold packaging waiver, combining additively against gross, capped at the subtotal, and every bill landing on a whole rupee no lower than ₹1.
- [`bill-receipt-delivery`](bill-receipt-delivery/spec.md) — one receipt SMS per settled bill with a valid number, never for history, a demonstration or a replay, never holding up settlement, its status reported truthfully to the outlet's managers alone, and customer collection an outlet may switch off.
- [`billing-command-contract`](billing-command-contract/spec.md) — an atomic, replay-safe database command boundary for billing writers, historical shift attribution, and day-close readiness.
- [`billing-delivery`](billing-delivery/spec.md) — durable local counter acceptance, single-leader dependency-aware draining, evidence-based retry classification, and resolved online day finish.
- [`business-figures`](business-figures/spec.md) — one definition of revenue (delivery before commission), commission as a derived expense, the month through today and a comparison cut at the same time, which Overview, the Ledger and Analytics all obey to the paisa.
- [`cash-drawer`](cash-drawer/spec.md) — an outlet's drawer as a continuous balance observed at instants, with database-computed interval figures, approximate count times that say so, and no figure the app may change on a person's behalf.
- [`change-gates`](change-gates/spec.md) — the owner's switches that put one change on or off while the app runs: declared once and never reused, turned only by the owner, reaching every device within a minute without stranding queued work, pulled once before they are trusted, and retired in two halves.
- [`counter-billing`](counter-billing/spec.md) — server-assigned bill numbers, append-only settlement history, snapshot line items, idempotent client UUIDs, and cutover-validated business dates.
- [`counter-device-sessions`](counter-device-sessions/spec.md) — secure one-outlet counter-tablet enrollment and named-person shift opening from the employee's own phone.
- [`cross-outlet-oversight`](cross-outlet-oversight/spec.md) — owner comparison of every permitted outlet from recorded rows and closed-day snapshots, without widening a switcher or exporting demo figures.
- [`customer-membership`](customer-membership/spec.md) — gold held at one outlet, recorded as grants and revocations that end on a stored date, granted by the owner and the outlet's managers or by a biller to a customer the outlet's spending rule made eligible, and changing a total only through that outlet's gold settings.
- [`customer-points`](customer-points/spec.md) — points earned at one outlet in proportion to what each bill cost before points, used there as a discount up to its cap from a balance just read, every change a stored entry naming its bill, reversed by a void, and off until the outlet turns it on.
- [`demo-mode`](demo-mode/spec.md) — a visibly fabricated, no-authentication four-role demo through typed adapters, structurally unable to write real data.
- [`design-system`](design-system/spec.md) — semantic token layering, AA-verified light and dark themes, and shared money and date formatters.
- [`expense-categories`](expense-categories/spec.md) — business-wide expense-category suggestions grown from use, with historical category text preserved and deliberate owner-led rewrites.
- [`fixed-costs`](fixed-costs/spec.md) — an outlet's recurring costs carried over every month from a start date until a stop date, paid through expenses only the pay action marks as fixed, each month's balance running until paid or dropped, and the unpaid share charged in P&L (Pro-rata).
- [`global-customer-identity`](global-customer-identity/spec.md) — one business-wide normalized-phone customer record with exact billing lookup, no enumeration, separate owner access, and no widened transaction access.
- [`identity-and-access`](identity-and-access/spec.md) — admin-provisioned four-role accounts, username or private-email sign-in, assignment-derived authority, and immediate deactivation.
- [`kitchen-display`](kitchen-display/spec.md) — the kitchen tablet's board of unprepared orders, its saved category filter, new, edited and cancelled alerts that ring until acknowledged, and an alert that cannot be missed when it may be out of date or silent.
- [`ledger-statement`](ledger-statement/spec.md) — a trading day derived on every read and never stored: revenue by channel, the drawer ordered by instant, no editable field, and an unconfirmed balance that says so.
- [`menu-management`](menu-management/spec.md) — outlet menus with role-bounded availability and deliberate non-retroactive price changes.
- [`multi-device-billing-coordination`](multi-device-billing-coordination/spec.md) — several counter tablets at one outlet coordinated only by the server, with per-tablet order ownership, acceptance-ordered bill numbers, and a date that needs every tablet to confirm it.
- [`offline-billing-resumption`](offline-billing-resumption/spec.md) — a counter tablet reopening its own approved shift from a complete resume record during an outage, granting no authority the server did not, labelling every remembered figure with the read it came from, and refusing to finish the day offline.
- [`order-lifecycle`](order-lifecycle/spec.md) — editable counter orders with daily customer-facing numbers, ownership, terminal states, attributed cancellation, and day-close participation.
- [`outlet-expenses`](outlet-expenses/spec.md) — explicit-business-date, integer-paise outlet expenses, where only a cash payment moves the drawer and does so by the instant it happened.
- [`outlets-overview`](outlets-overview/spec.md) — progressive, scoped outlet financial cards with source links, shared attention totals, and a browser-wide loading-shape hint.
- [`outlet-tenancy`](outlet-tenancy/spec.md) — database-enforced outlet isolation, immediate deactivation and device revocation, and schema-enumerated coverage that a new table cannot skip.
- [`paper-sales`](paper-sales/spec.md) — sales taken on paper recorded afterwards by an outlet's admins as bills that name who entered them and no tablet, shift or biller, checked before they are written, counted wherever a bill counts, and read as from paper.
- [`profit-estimates`](profit-estimates/spec.md) — a named cash-basis operating profit estimate on the Ledger's month, with delivery commission as an expense, days still waiting for their commission named rather than presented as a ceiling, and withheld entirely where nothing was billed.
- [`project-scaffold`](project-scaffold/spec.md) — a buildable, testable repository whose security and delivery boundaries are enforced by tooling and CI.
- [`public-menu`](public-menu/spec.md) — one public menu address per outlet, derived from its name and kept through a rename, read only through a service-role function that flags unavailable items, omits removed ones, and answers a closed outlet, an empty menu and an invented address alike.
- [`public-bill-receipt`](public-bill-receipt/spec.md) — one revocable public link per bill, exposing current stored receipt facts, the service and the points, naming no customer beyond the last four digits and a gold mark, with no adjacent access, stored documents or weakened tenancy.
- [`pwa-and-deployment`](pwa-and-deployment/spec.md) — installable, offline shell access, non-disruptive updates, identifiable builds, and safe static sub-path hosting.
- [`sales-analytics`](sales-analytics/spec.md) — an outlet's Items and Sales pages for owners and managers: settled sales in captured paise, dishes and categories against earlier equal periods, a trend as a chart, a running total or a table, each page reopening on its own last range and view, read through bounded aggregates that refuse a foreign outlet.
- [`service-and-packaging`](service-and-packaging/spec.md) — per-outlet switches for dine-in or takeaway, keyed table numbers and a packaging line, every one off for a new outlet, asked at the counter only where there is a choice, and serving offline the same way.
- [`statement-uploads`](statement-uploads/spec.md) — content-recognised operator files that restore figures without a live reader, discard customer data, preserve outlet isolation, and ask before restating closed periods.
- [`supply-statements`](supply-statements/spec.md) — supplier orders booked once by source identity and delivery date, separated from payout recoveries, with omitted delivered orders reported rather than ignored.
- [`whatsapp-campaigns`](whatsapp-campaigns/spec.md) — campaigns of WhatsApp messages the owner writes once and sends to chosen customers, begun from Campaigns or from customers picked on the Customers page, reached by an owner alone.
