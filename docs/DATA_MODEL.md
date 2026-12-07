# Data Model

**Receipt delivery (#59).** `bill_receipt_deliveries` has one primary-keyed row per
bill, a composite bill/outlet foreign key, frozen integer earned/balance points,
timestamps, a safe state/failure code and optional provider request identifier.
It stores no additional phone, name or message. RLS allows the active owner and
the bill's outlet managers to read; only server operations write. The private
singleton `bill_receipt_delivery_settings` enables future-paid bills and carries
the activation instant. Service-only claim/report functions serialize workers
and callbacks; Vault holds the endpoint and worker credential. The table does
not change immutable bill totals or the customer points ledger.

Overview reads compact, independent aggregates through `overview_today_v2`, `overview_month` and `overview_drawer` (One revenue's reads, below). Each function rechecks owner or assigned-manager authority for the requested outlet before reading. No summary table stores a second financial truth. Drawer Last Left and expected-now use the existing count and cash interval readers. The first-generation reads One revenue replaced (`overview_sales`, `overview_revenue`, `overview_expenses`, `sales_analytics`, `sales_analytics_series`) were dropped by its contract migration, `20261105000000_contract_one_revenue.sql`.

> The authoritative version is the migration set in `supabase/migrations/` (landed with `data-model-and-tenancy`, 2026-07-26); this page explains intent and invariants. Where implementation settled an open question or diverged from the original sketch, the decision is recorded inline with its reason.

## Conventions

Applied everywhere, without exception:

- **Primary keys** are `uuid`. Records created at the counter use **client-generated** UUIDs so an offline device can reference its own rows before they reach the server.
- **Money** is `bigint`, in **paise**, suffixed `_paise`. Never `numeric`, never `float`.
- **Timestamps** are `timestamptz`, stored UTC, suffixed `_at`.
- **Business dates** are `date`, named `business_date`, written explicitly. Never derived from a timestamp at read time — see [Glossary](GLOSSARY.md#business-date).
- **Every outlet-scoped table** carries `outlet_id uuid not null references outlets(id)` and ships an RLS policy in the same migration.
- **Enums** are Postgres enum types, so an invalid value is a constraint violation rather than a bad row.
- **A required text column cannot be blank.** `not null` stops a column being *absent* and says nothing about it being *empty*, and an empty string satisfies it while satisfying nothing a person needs — which is how an outlet with no name reached production. Every `not null` text column a human types and a human later reads to identify something carries `check (length(btrim(<column>)) > 0)`, named `<table>_<column>_not_blank`. `btrim` is the point: whitespace-only is the case a naive `<> ''` guard still lets through. The forms refuse it too, but the forms are the convenience — this is the boundary. Nullable columns are deliberately exempt: a blank optional field is stored as `null`, which is the correct representation of *not known*.
- Rows are **soft-deleted** (`is_active`, or a status enum) wherever history matters. Menu items and people (`profiles`) are never hard-deleted — old bills and attendance records reference them. **One row can be hard-deleted, and only one: an `outlet` that nothing anywhere references** (see below). The rule protects history; an outlet with no staff, no accounts, no recorded days and no bills has none.
- **Client privileges are explicit grants**, not defaults: the final migration is the manifest of every verb a session may even attempt (current Supabase images grant clients nothing automatically). DELETE is granted to **exactly one** client capability — the Super Admin deleting an `outlet` nothing references, added by `20260728000001_outlet_deletion.sql` — and to no client role on any other table. `anon` holds nothing anywhere.

## Tenancy and identity

**`outlets`** — the isolation unit.
`id`, `code` (short slug, e.g. `kalyani`), `menu_slug` (public menu address, e.g. `kalyani-cafe` — see below), `name`, `location_label`, `address_line1`, `address_line2`, `city`, `district`, `pincode`, `phone`, `latitude`, `longitude`, `geofence_radius_m` (default 150), `business_day_cutover` (`time`, default `04:00`), `arrival_deadline` (`time`, default `13:00`), `is_active`, `created_at`.

Coordinates and radius exist for attendance verification. The cutover time is what makes cross-midnight trade reconcile correctly.

**How the outlet serves** *(#60)* — six more columns, every one off by default, so
a new outlet bills exactly as the counter always has: `dine_in_offered`,
`takeaway_offered`, `table_numbers` (dine-in orders take a keyed table, 1 to 999;
there is no count of tables), `packaging_mode` (`off` | `per_bag` | `per_order`),
`packaging_price_paise` (whole rupees, at least ₹1, no ceiling, null exactly when
packaging is off) and `packaging_free_for_gold`. Checks on the table refuse every
combination that makes no sense — table numbers without dine-in, packaging
without takeaway, a price without a charge or the reverse, a gold waiver with
nothing to waive — so a hand-crafted request meets them as surely as the form.
They are read wherever the row is read, a counter tablet included for its own
outlet, and travel to the tablet with its menu. The owner writes them for any
outlet and a Franchise Admin for the outlets they manage, and both only through
`set_outlet_service_settings(outlet, …six values)`, which re-derives the caller's
authority and writes these columns and no others: `outlets_update` stays the
owner's, because widening it would hand a manager the cutover and the fence.

**Attendance rules** *(#81)* — `attendance_needs_manager` (every check-in waits
for a manager, even one inside the fence) and `attendance_blocks_away` (a
check-in outside the fence, or with no position, is refused and nothing is
written), both non-null booleans defaulting to false. On the outlet row because
`outlets_select` already gives it to everybody who reads them; written only
through `set_outlet_attendance_rules(outlet, needs_manager, blocks_away)`, by the
owner or the outlet's own franchise admins, which writes these two and nothing
else.

**Customer collection** *(#59)* — `collect_customer_details`, a non-null boolean
defaulting to true for existing and new outlets. The service-settings RPC also
writes this choice for the owner or the outlet's assigned franchise admins;
older clients omitting it preserve the stored value. It travels with the cached
counter menu. Off removes entry prompts; it does not erase customer facts already
recorded on orders, bills or the customer ledger.

**Points and gold** *(#62)* — ten more columns, all off by default, written only
through `set_outlet_loyalty_settings(outlet, …ten values)` with the same authority
as the service settings: `points_enabled`; `points_earn_per_block` and
`points_earn_block_paise` (5 per ₹20000 paise is 5 points per ₹200; the block whole
rupees); `points_use_cap_bp` (the share of a bill after other discounts points may
pay, 1–10000); `gold_enabled`; `gold_earn_multiplier_x100` (100–1000, 100 is 1×);
`points_gold_use_cap_bp` (never below `points_use_cap_bp`); `gold_duration_months`
(1–60, default 6); `gold_counter_grant`; `gold_threshold_paise` (whole rupees). The
checks say the earn pair and cap are set exactly while points are on, the gold cap
exactly while points **and** gold are on, the counter grant only with gold, and the
threshold exactly while the counter grant is on. The thirty-day eligibility window
is a constant, not a column. The rules travel to the tablet with its menu.

**Google review ask** *(the-menu-asks-for-a-review)* — four more columns, off by
default, written only through `set_outlet_review_ask(outlet, enabled, url, percent, popup)`
with the same authority: `review_ask_enabled`; `review_ask_url` (`https://`, no
whitespace, quotes or angle brackets, at most 500 characters — it lands in an
`href` on the public menu); `review_ask_percent` (whole, 1–50, default 5); `review_ask_popup` (default true:
the menu opens with the popup, which docks into the bottom banner; false shows only
the banner). Asking
needs a link; the link and percentage are kept while the ask is off. The
percentage is the public menu's wording only: no bill applies it by itself.

There is no `billing_live_from`. It was the per-outlet handover after which the
temporary ledger read Cash and UPI from bills, and it went with the ledger in
`retire-the-manual-ledger` (#12): with one record of a trading day there is no
second one to hand over from, and a column nothing reads is a question a form
keeps asking.


**The one table a client may delete from.** `outlets_delete` lets the Super Admin remove an outlet, and sixteen foreign keys — not one of which cascades — mean the delete succeeds only while nothing anywhere references it. There is no bookkeeping column and no maintained list: the check *is* the live referential state, so an outlet whose staff and stock have been moved elsewhere becomes deletable on its own with nothing to re-mark. A deactivated account still counts as a reference. `public.outlet_reference_counts(uuid)` reads the foreign-key set from the catalog and reports what is still attached, so a table added later is covered without anyone editing it.

`is_active` remains the answer for an outlet that traded — its staff, attendance and bills are history the business keeps. Deletion is for an outlet that should never have existed, and the app offers it only once the outlet is already marked closed.

**`profiles`** — one row per person, `id` matching `auth.users.id`.
`id`, `full_name`, `phone`, `is_active`, `deactivated_at`, `role_title`, `created_at`.

`deactivated_at` *(#82)* is when the account was last deactivated, by the
database clock, null while it is active. The account function writes it with
`is_active` through `account_set_active_v2(profile, is_active)` (stamped going
inactive, cleared going active; before clearing it, v2 keeps the break it ends
in `account_breaks`; `account_set_active` is the same without the history and is
kept for version skew) and `account_stamp_deactivated(profile)` for the
original Mark as left; nothing else writes it. Attendance compares it
with each day's arrival deadline; its Kolkata date is the day Team shows. An
inactive account with none was switched off before it was recorded.
**A left account** is inactive, holds no live assignment (each ended on its
deactivation day by `mark_account_as_left_v2`, Team's Remove, never before its own start), has
no phone, and its Auth alias is `<profile-id>@left.shawarmania.invalid`, outside
the sign-in namespace, so it has no username and its old one is free.

Since `multi-outlet-people` (#22) the account carries **who somebody is and
whether they may sign in, and nothing about where they work.** Role, outlet and
the dates are on the assignment below, because a person may work at more than
one place and a column cannot say so.

**`staff_roles`** and **`staff_role_includes`** *(staff-roles-include-other-roles)*
— which staff role includes which. `staff_roles.role` lists the roles a person
holds to work at an outlet (never a manager role): Employee and Biller.
`staff_role_includes` (`role`, `includes`, a pair of staff roles, never the same
one) says one thing per row: *this role can do everything that one can*. Today
it holds *biller includes employee*. Rows are read transitively and may branch,
so a role may include several and be included by several; a trigger refuses a
row that would make a role include itself through others. No ranks or numbers.
Readable by every signed-in principal, written by no client: a role is added by a
migration. Three helpers ask them: `app_role_includes(held, required)`, false
rather than null when either is not a staff role; `app_acts_as(required,
outlet)` for the caller; and the set-returning `app_outlets_acting_as(required)`
for `outlet_id in (select …)` policies. A staff role is never compared by name.

**`assignments`** — who may do what, where. One row per person per role per
outlet.
`id`, `person_id`, `role` (`super_admin` | `franchise_admin` | `biller` | `employee`), `outlet_id` (null exactly for `super_admin`), `started_on`, `ended_on`, `created_at`.

A live row has `ended_on` null; **ending is a date, never a delete**, because
rows written under an assignment have to stay explicable. Two partial unique
indexes enforce one live assignment per person per outlet, and one live
`super_admin` row per person (two indexes rather than one, because null outlet
ids do not collide in a plain unique index). `person_id` cascades — one of
three identity-plumbing references permitted to cascade, alongside the invite
and private account-email row — because
an assignment is *placement* rather than history, and without it a
half-provisioned account could never be cleaned up. Every table that genuinely
is history still points at `profiles(id)` with NO ACTION, and any one of them
aborts the delete.

Assignment starts and endings use the **Asia/Kolkata calendar**. The atomic
edit and Mark as left database commands pin their own timezone, so an action
between midnight in Kolkata and midnight UTC cannot end a row on the previous
day or produce `ended_on < started_on`.

Every policy in the schema resolves scope from this table. Nothing about
authority is carried in an access token, so a grant or an ending bites at the
next request — see [Roles And Permissions](ROLES_AND_PERMISSIONS.md).

There is no access-token hook and no claim to mirror into: it was emptied by #22 and dropped once nothing registered it (2026-07-30), so no code path exists by which a token could be handed authority. `is_active` is likewise checked in policies directly, so deactivation takes effect immediately rather than at the next token refresh.

**The person is the account** (`staff-as-accounts`, #21): there is no separate
roster table and no link step. Every person receives one admin-chosen canonical
username, stored by Supabase Auth as
`<username>@login.shawarmania.invalid`. That reserved alias is the username's
provider encoding, not a real email and never a profile or contact field.
If a private email is associated with the account, either that email or the
username reaches the same Auth user and password.
A person who never opens the app still has a usable username and a pending
one-time code; there is no placeholder-address or *Needs an address* state.

`is_active` and an assignment's `ended_on` are **two independent facts**:
deactivation is the session lever and bites immediately; ending an assignment
is staff-list membership at *one* outlet — it removes the person from that
outlet's lists and new attendance days while every recorded day stays, and
leaves their other assignments and their account alone. Having left the
business is holding no live assignment anywhere, and is derived rather than
stored. No payroll column exists anywhere, by owner decision. **Deleting a
person with recorded history is refused by the foreign keys themselves**:
every FK onto `profiles(id)` is NO ACTION except three that are account
plumbing rather than history — invite, assignment, and account-email rows —
and a migration-time self-check aborts a deploy that ever introduces another.

**`account_invites`** — the single outstanding activation or admin-reset
credential for a person.
`id`, `profile_id`, `code_hash`, `issued_by`, `issued_at`, `expires_at`,
`consumed_at`, `superseded_at`.

The plaintext code is returned once and never stored. Preview parses the
person's current username from their Auth alias; redemption requires that
displayed username plus a matching new password. A username mismatch consumes
nothing. Unknown, expired, spent, superseded, and inactive-account codes remain
indistinguishable.

**`account_identifier_facts()`** — service-only, like `account_state_fingerprint`:
every account's Auth alias, last sign-in, account email, live invite, active
flag, live assignments and state fingerprint in one call, for Team's
identifier list. It decides nothing about who may see which row; the
`admin-accounts` function filters every row by the caller's authority. The
fingerprint column is `account_state_fingerprint` itself, so the list and an
edit's stale-state check share one definition.

**`account_breaks`** *(by-staff-follows-the-month)* — one row per deactivation
that a reactivation ended. `id`, `person_id` → `profiles`, `deactivated_at`,
`reactivated_at`, `created_at`, with `reactivated_at >= deactivated_at`.

Only closed breaks: the current deactivation stays in `profiles.deactivated_at`,
so nothing but Reactivate writes here, through `account_set_active_v2`, whatever
the `staff-months` gate says. Deactivate, both Remove paths and
`account_stamp_deactivated` are untouched, and nothing was backfilled. It is
person-scoped: one `select` policy for `authenticated` with `profiles_select`'s
own predicate on `person_id`, so the person, the owner and whoever may see the
person read it, and nobody else; no client writes it. Its key onto profiles
does not cascade, because a break is history. Attendance treats a day whose
arrival deadline falls inside one as not the person's. The roster reads it
embedded in its one profiles select; My attendance reads the reader's own with
one select.

**`account_emails`** — zero or one private associated email per account.
`profile_id`, `email`, `created_at`, `updated_at`.

The table has RLS enabled, no client policy, and no privileges for `anon` or
`authenticated`. A deferred invariant makes the Super Admin requirement exact:
every person with a live `super_admin` assignment has one row. Another role may
have zero or one, so a future Franchise Admin email needs no new identity
migration. Creating an ordinary account on Team does not collect one. The email is
a permanent alternate sign-in identifier; for a live Super Admin it is also
the foundation for later recovery or security features. Ending that role
retains the association until a separately authorized operation removes it.

**`invite_redemption_attempts`** and **`email_sign_in_attempts`** are
short-window abuse ledgers. They store hashes of caller IP and submitted
identifier, never raw addresses, and have no client-readable policy.

**`counter_devices`** — the tablets set up at each counter.
`id`, `outlet_id`, `label`, `set_up_by`, `set_up_at`, `removed_at`, `last_seen_at`, `last_reported_unsent`, `last_reported_oldest_unresolved_at`, `session_proven_at`, `proof_expires_at`.

`id` **is** the machine's `auth.users.id`. A tablet has no profile and no assignment: it is a machine principal, and what it may reach comes from the shift open on it rather than from anything it is.

An outlet may hold **several** active tablets, each with its own machine identity. A
tablet's `outlet_id` is its **current** assignment, not an origin stamped into
the machine forever: an authorised maintenance transfer may move a proven,
non-removed tablet between active outlets without replacing its Auth UUID,
proven session or browser credentials. A name-only edit may happen while a
shift is live; an outlet move is allowed only when the tablet has no live shift
or pending request, has reported a fresh zero unresolved queue, and the label is
unique at the destination. The database performs the name and outlet update as
one operation, so a refusal leaves both fields unchanged.

Historical records retain the `outlet_id` recorded when they were created. A
transfer changes current and future device context only: the old outlet's
managers may still read their historical rows, while the device's own reads are
intersected with its current outlet and existing live-shift rule. What is unique
is the **label**, among an outlet's live counters, by a partial unique index on
`(outlet_id, lower(btrim(label))) where removed_at is null and session_proven_at is not null` — so a manager choosing which counter to remove, and an operator reading which till took an order, are never guessing.

**`counter_device_history`** — effective-dated device identity: `id`,
`device_id`, `outlet_id`, `label`, `valid_from`, `valid_to`. Exactly one open
interval exists per device and intervals may not overlap. Setup opens the first;
an atomic name or outlet edit closes it and opens its successor at the same
instant. `counter_devices` remains the authority for the tablet's current
assignment and access. History answers presentation only: a bill or order names
the label effective at its own event time, so a later rename never rewrites what
a historical row says on screen. `billing_event_device_labels()` resolves a
bounded page of bill or order ids in one indexed call after rechecking access to
the events themselves. Clients receive event id and label only; no client role
may select the base history table directly.

A row is a counter only when `removed_at is null and session_proven_at is not null`, which is the canonical predicate every policy and helper asks. A redeemed setup code writes a row that is **not yet** a counter: it reaches nothing, appears nowhere, and lapses on its own when the code's own `proof_expires_at` passes, so a setup whose sign-in never lands costs a code and not a counter. Removal is permanent, taking the live shift and any pending request with it in the same transaction.

The tablet heartbeat writes `last_seen_at`, the number of locally unresolved
outbox envelopes and the creation time of the oldest one. The deployed
`last_reported_unsent` column keeps its name for rolling compatibility, but its
meaning includes pending, held, retrying and needs-attention envelopes. These
fields are always read as **what the tablet last said**, never as what is true
now. A positive legacy heartbeat has an unknown oldest instant; zero clears it.

`counter_operations_snapshot_v2(outlet_ids[])` is the current management read boundary over
this hardware. It returns one server-timestamped snapshot of the live shift,
operator name, heartbeat telemetry, bill count, effective Cash and UPI, waiting
orders and drawer Cash. The original snapshot remains callable during rolling
frontend deploys.
It is not stored state: Cash/UPI are derived through `effective_bill_payments`,
so a superseded allocation never contributes again. The database refuses every
caller except an active Super Admin or an assigned Franchise Admin of every
requested outlet; no customer identity, bill line or operator identifier leaves
the function.

**`counter_device_setup_codes`** — `id`, `outlet_id`, `label`, `code_hash`, `issued_by`, `issued_at`, `expires_at`, `attempts`, `consumed_at`, `consumed_device_id`, `superseded_at`.

Hash only, single-use, fifteen minutes, one live code per outlet. **No client role holds any privilege on this table at all** — not even select.

**`counter_shift_requests`** — `id`, `device_id`, `outlet_id`, `person_id` (nullable), `requested_username`, `code_hash`, `attempts`, `created_at`, `expires_at`, `resolution`, `resolved_at`, `shift_id`.

`person_id` is **nullable on purpose**: an unrecognised username produces a row exactly like a recognised one, so the tablet cannot be used to discover who works here. `resolution` is one of `confirmed`, `rejected`, `cancelled`, `superseded`, `exhausted`, `not_eligible`, and it is paired with `resolved_at` by constraint. One pending request per tablet, by partial unique index.

`code_hash` is **withheld by column grant from every client role**, including the person the request names, so `select *` is refused with 42501. The four digits exist on the tablet's screen and in the response that created it, and nowhere else.

Readable by the tablet and by the person named, and by nobody else — not the outlet's manager, not the owner. There is no fallback approver, so there is nobody else with a reason to look at a pending request.

**`counter_shifts`** — `id`, `device_id`, `outlet_id`, `person_id`, `opened_at`, `business_date`, `expires_at`, `ended_at`, `ended_reason`.

The approved counter session, and what a bill or a counter expense is attributed to. `expires_at` is the outlet's next cutover, stored rather than computed by a job, so "is this shift live?" is a `where` clause and there is nothing scheduled to fail. `ended_reason` distinguishes an operator's remote leave from day finish and device removal; only remote leave permits the bounded last-known-context rule for an offline command. One open shift per tablet. Readable by the tablet, the operator, the outlet's manager and the owner — unlike the request, a shift is an operational fact about the outlet.

## Menu

**`menu_categories`** — `id`, `outlet_id`, `name`, `sort_order`, `is_active`.

**`menu_items`** — `id`, `outlet_id`, `category_id`, `name`, `description`, `price_paise`, `is_veg`, `is_available`, `sort_order`, `created_at`, `updated_at`.

**Highlights (#68).** `menu_highlight_sections` holds one `outlet_id` and trimmed, nonblank `title` of at most sixty characters. `menu_highlight_items` holds `outlet_id`, `item_id` and a unique consecutive `sort_order`. Composite foreign keys enforce the referenced dish's outlet for its lifetime; selection identities cannot repeat. Both tables have RLS reads for the active owner and assigned outlet managers. Client table writes are revoked: `set_menu_highlights(outlet, title, item_ids)` re-derives authority, validates active dishes and saves the complete configuration atomically. `read_menu_highlights(outlet)` reads title and selection in one snapshot, retaining unavailable dishes and filtering removed dishes/inactive categories. Unconfigured outlets read Highlights with an empty selection.

**Dish photos (#84).** `menu_item_photos` holds one row per photographed dish: `item_id` (the key), `outlet_id`, `photo_key` and `source_key` (64 lowercase hex: SHA-256 of the large photo's bytes followed by the thumbnail's, and of the kept original's), `photo_format` and `source_format` (`webp` or `jpeg`), `aspect` (`4:3`, `1:1` or `4:5`, the large photo's shape), `large_crop` and `thumb_crop` (`{x, y, w, h}` as fractions of the original, kept so Adjust reopens at them), `updated_at` and `updated_by`. A composite foreign key to `menu_items(outlet_id, id)` holds the row to its dish's outlet; check constraints hold the key, format, shape and framing. It is apart from `menu_items` on purpose: a photo never changes the menu the counter reads or caches. Reads follow `menu_items`' own policy; there is no client write, only `set_menu_item_photo` and `clear_menu_item_photo`, which refuse anyone but the owner or that outlet's manager, for a removed dish, and (setting) unless all three files are uploaded under that outlet. Both return the previous keys so the client deletes the files it replaced. The files live in the private Storage bucket `menu-photos` (4 MB, WebP and JPEG) at `<outlet_id>/<photo_key>.<format>`, `<photo_key>-sm.<format>` and `<source_key>-src.<format>`; its four policies admit the owner and that outlet's manager, and nobody for a path that is not one outlet folder deep.

`reorder_menu_items(category, item_ids)` locks the category and its dishes, checks exact active membership and normalizes the complete order atomically, including tied positions. Stale membership is refused without partial writes. The live and demo menu break equal position/name ties by item identity. Neither command changes category membership, prices, availability, historical lines or offline settlement. The ordinary menu remains the counter's only set of selling tiles.

Menu is per-outlet from day one. Two outlets may share item names and differ on price, and a franchise will want its own availability. A shared master catalogue is a future convenience, not a foundation — see [Limitations](LIMITATIONS.md).

`is_available` is the biller-facing toggle (sold out today). `is_active` on the category and soft-deletion on items handle permanent removal.

**The public menu** *(the-menu-is-public)*. `outlets.menu_slug` is where a customer reads an outlet's menu: `shawarmania.in/menu/<menu_slug>/`, the address a table's QR code carries. It is derived from the name when the outlet is created (`menu_slug_from`: lowercase letters and digits, words joined by single hyphens), given `-2`, `-3` … by `free_menu_slug` when that is taken, and then **kept** — a rename does not move it, and a blank written on an update keeps the old value, because printed codes point at it. A unique key and a shape check refuse a collision or a non-URL-safe value from any request. It is deliberately not `code`, which is internal shorthand the owner edits freely and staff codes derive from.

`public_menu(slug)` is the only way the menu leaves the database for a customer. It is `security definer`, executable by `service_role` alone — the brand site's Worker, exactly as `bill_public_receipt` — and answers the outlet's name and address, optional nonempty highlights first, then ordinary active categories in counter order. Each item carries exactly `name`, `description`, `price_paise`, `is_veg` and `is_available`; no IDs, discounts or extra outlet fields leave this boundary. Highlighted dishes remain in their categories and use the same current facts. Removed dishes and inactive categories are absent, empty highlights are omitted and unavailable dishes are present and flagged. A closed outlet, an empty menu and an unknown address all answer null, alike. Beside the sections it carries `review` — `{url, percent}` while the outlet asks for a Google review, null while it does not — which the brand site's Worker turns into the menu's review popup. `public_menu_v2(slug)` is the same answer with one more item field, `photo` — `{key, format, aspect}` when the dish has a photo, null otherwise — and `public_menu_photo(slug, key)` names a photo's stored file (`{object, format}`) only while it is that trading outlet's current photo of an active dish; a replaced key, another outlet's and a kept original's are all null. Both are service-role only; `public_menu` itself is unchanged for the published Worker.

## Billing

**`orders`** — `id` (client UUID), `outlet_id`, daily `order_number`, owning
tablet, creator and counter shift, `ordered_at`, explicit `business_date`,
customer-form snapshot and `customer_tier`, integer-paise totals, `status`
(`open` | `paid` | `cancelled` | `handed_over`, the last only for a delivery
order — see [Delivery orders](#delivery-orders-83)), and separate revision,
cancellation and payment attribution. An order's label does not live here: it is a row in `order_labels`
(see [Dish ticks](#dish-ticks-74)), and the nullable `orders.label` column is
unused.

**How it was served** *(#60)*: `service_type` (`dine_in` | `takeaway`, null for
neither), `table_number` (1 to 999, only on dine-in), and `table_shared`. The
first two are snapshots like the lines — no later settings change rewrites them —
that move while the order is open and are fixed at payment. A table is what the
counter *calls* the order; the order number is still allocated and is still its
identity. `table_shared` is set by the trigger `orders_mark_shared_table`
whenever a write leaves two or more open orders at one outlet on one table, on
every one of them, and is never unset. The database never refuses the second
order (a table can be seated twice by two tablets that could not see each other,
or by a payment taken back); it records it, which is the only reliable record of
it — see [Operations](OPERATIONS.md) for the two queries.

An order is short-lived working state while food is prepared. Only `open` may
be revised. Payment or cancellation makes it immutable. The order number is
allocated per outlet and business date, restarts at 1 after cutover, and never
touches the permanent bill-number counter.

**`order_items`** — `id`, `order_id`, `menu_item_id`, captured `item_name` and
`unit_price_paise`, `quantity`, `line_total_paise`. Existing lines retain their
snapshot through later menu changes. `note` is a nullable instruction for the
kitchen, written by the counter's order commands (see [Dish ticks](#dish-ticks-74));
a bill line never copies it.

`kind` (`item` | `packaging`, default `item`) *(#60)*. A packaging line is named
*Packaging*, has no `menu_item_id` and no category — so no menu discount can reach
it — and carries the outlet's price per bag (its quantity is the bags) or flat
(quantity 1). At most one per order, by a partial unique index. Its discount is
nothing or its whole total at `discount_percent_bp = 10000`, and on a packaging
line a discount means exactly one thing: the gold waiver. *"Packaging given free
to gold members this month"* is one sum over these rows. `bill_items.kind` is the
same, copied at payment.

**`bills`**
`id` (client UUID), `outlet_id`, permanent `bill_number`, optional source
`order_id`, `ordered_at` and `business_date` (revenue), `paid_at` and
`payment_business_date` (drawer), operator/tablet/counter-shift attribution,
customer snapshot and `customer_tier`, integer-paise totals, optional
single-method summary, status and void attribution. `service_type` and
`table_number` *(#60)*, copied from the order it settles, or taken from a direct
sale's own payload.

**`customer_tier` is the membership the sale was rung under** — `gold` or null —
written by the server, never by a client. A trigger on each table reads the
customer's membership history at the moment of sale (an order's `ordered_at`, a
direct bill's): a sale rung offline and delivered hours later records what was
true while the customer stood at the counter. A bill settling an order copies the
order's, so the kitchen and the receipt agree. A revision keeps an order's tier
while it names the same customer and takes the new customer's when it names
somebody else. It is a fact about the sale, like the price charged, and never a
join to live membership — a revocation tonight leaves lunch's order marked, and a
year-old receipt never rewrites itself. Nothing is computed from it: no total,
discount or tender anywhere depends on membership.

`recorded_after_shift_end` and its paired `attribution_shift_ended_at` are
server-stamped immutable facts. They are true only when a command from an
offline tablet is accepted after the attributed operator remotely left, before
any later shift or cutoff. The bill remains in ordinary revenue and tender
totals and retains its original person and shift; the flag qualifies that
attribution rather than replacing it.

**How a bill was entered** *(a-sale-taken-on-paper-says-so, #77)* —
`entry_source` is `counter` for every bill a tablet rang and `paper` for a sale
written on paper and entered afterwards. A paper bill names **no tablet, no
biller and no shift** (`counter_device_id`, `biller_profile_id` and
`counter_shift_id` are null, which is why the first two are nullable), and names
instead who entered it and when (`entered_by`, `entered_at`), with
`entry_payload_hash`, the canonical hash of what was sent, so the same written
order sent again is recognised. `bills_entry_source_attribution` holds the
pairing for every writer: a counter bill has a tablet and a biller and no
enterer, a paper bill the reverse. Paper bills are written only by
`record_paper_bill(bill, outlet, payload)`, a definer function the owner may call
for any outlet and a Franchise Admin for an outlet they manage, never a tablet;
it takes each dish's name, price and category from the outlet's menu (a price
may be stated), works out the totals, and runs the counter's own validators over
the payload a till would have sent. Everything else about a paper bill is a
bill's: its number from the outlet's sequence, its line snapshots, its payments,
its void, its points when it carries a customer. It never sends a receipt: its
delivery row is written already `skipped`.

- `payment_method`: nullable compatibility summary. It is `cash` or `upi` for a single-tender bill and null for mixed tender. Aggregators, Card and Other are not accepted payment categories.
- `pricing_mode`: `no_tax` | `gst_inclusive` | `gst_exclusive`. **v1 always writes `no_tax` and `tax_paise = 0`.** It exists now so that when GST is enabled, historical bills stay unambiguous instead of being silently reinterpreted under new rules.
- `unique (outlet_id, bill_number)` — bill numbers are unique within an outlet, not globally.
- **`bill_number` is assigned by the database**: a `before insert` trigger allocates from a per-outlet counter row (`bill_number_counters`, invisible to clients) inside the insert transaction — race-safe, and gapless because a failed insert rolls the allocation back with it. A client-supplied value is overwritten, never trusted; the column's `default 0` exists only so generated client types treat it as server-supplied. *Divergence:* this replaced the "issue bill number" Edge Function sketched in the architecture — a trigger is atomic with the insert, an extra network hop cannot be.
- Both business clocks are explicit. Paying an order preserves its original
  order clock and resolves the drawer clock at payment, so a 03:55 order paid
  at 04:05 puts revenue and cash on their respective business dates.
- **Append-only once settled**, enforced by trigger: the only legal update is `settled → void` touching only the void columns, role-gated to the outlet's Franchise Admin and the Super Admin; deletes are refused even for privileged writers. A mistake is voided and re-rung; totals are never edited in place.
- `business_date` is **validated at write time**: a bill or shift whose stated
  date contradicts its timestamp under the outlet's cutover is rejected, not
  repaired. A phone attendance check-in instead derives both its timestamp and
  date at the database boundary; manager-entered and correction times remain
  explicit and receive the same cutover validation.

**`bill_items`**
`id`, `bill_id`, `menu_item_id` (nullable reference, for analytics only), `item_name` (**snapshot**), `unit_price_paise` (**snapshot**), `quantity`, `line_total_paise`.

The snapshot is the point. `menu_item_id` is nullable and advisory — if an item is later removed, the bill still reads correctly. Never compute a historical bill's value by joining to `menu_items`.

**`bill_payments`** — `id`, `bill_id`, `outlet_id`, `method`, `amount_paise`, `created_at`.

These append-only rows are the canonical tender truth. Each method appears at most once per bill, every amount is positive integer paise, and the deferred integrity guard requires their sum to equal the bill total. A mixed bill remains one fully paid bill, never a partially paid order. The drawer sums only rows whose method is `cash`, so ₹100 Cash + ₹39 UPI contributes ₹100 to the drawer and ₹139 to revenue.

**`bill_payment_corrections`** records one append-only revision for a settled
bill: bill/outlet, sequential revision, originating tablet and shift, command,
creator and creation time. **`bill_payment_correction_allocations`** carries that
revision's complete positive integer-paise Cash/UPI replacement. Update and
delete are refused on both tables. `effective_bill_payments` exposes the
original `bill_payments` at revision zero or only the latest replacement; it is
the sole allocation source for billing totals and revenue reads. The correction
RPC accepts the same bill identity only from its originating tablet and current
shift, under a bill lock, at the expected revision and inside **the ticket's
edit window**. Exact command replay returns its recorded revision without
appending again.

**That window is derived over two columns, never stored** *(#55)*. An order
answers two independent facts — `orders.prepared_at` and its payment — and the
ticket is finished when the second of them lands, whichever it was. So:

```
window closes = bills.order_id is null
                  ? bills.paid_at + 5 minutes
                  : orders.prepared_at is null
                      ? never — the food is still owed
                      : greatest(bills.paid_at, orders.prepared_at) + 5 minutes
```

`public.billing_edit_window_end(paid_at, prepared_at, settles_an_order)` is the
one definition; `correct_bill_payment`, `unpay_billing_order` and
`cancel_paid_billing_order` all read it from there rather than repeating the
expression, and `src/domain/billing.ts` computes the identical rule for the
screen. **`bills.order_id` is nullable and that null is the direct sale**, not an
unprepared order: read the other way it would hand every directly rung bill an
unbounded window, which is why the third argument exists rather than being
inferred from a null `prepared_at`.

Nothing is stored for any of this. A deadline written to a column would be a
fourth copy of the rule and the first one to go stale, since preparation can
land minutes after payment and move the answer.

**Who finished it, and the day change** *(#69)*. `orders.prepared_source` is
`counter` (a Prepared tick) or `day_change`, and is null exactly when
`prepared_at` is, by check constraint. A paid order is *eventually* served — not
necessarily when the day is closed, but by the time the shop has shut — so
`public.finish_paid_orders_at_day_change()`, scheduled by `pg_cron` every ten minutes,
marks every order that is `paid` with a null `prepared_at` as prepared **at the
cutover ending its payment's business day**:
`app_business_day_end(bills.payment_business_date, outlets.business_day_cutover)`,
the same definition a shift's `expires_at` is computed from. The value depends only
on stored facts, so a sweep that runs late writes what one on the minute would
have. It writes no `billing_commands` receipt and invalidates no end-of-day
confirmation. No client role may run it or write the column. A counter Prepared
command delivered after the stamp, with an earlier command time, replaces it with
the counter's time and source; a payment take-back clears it. Rows prepared before
#69 — including those the retired laptop repair stamped at `paid_at` — read
`counter`, because nothing tells them apart. A counter's `prepared_at` is
derived from the dishes rather than ticked as a whole (#74); see
[Dish ticks](#dish-ticks-74).

**`billing_commands`** — compact idempotency receipts containing envelope
identity, attribution, command type/version/hash, client and server clocks,
affected dates, result category, entity references and a server watermark. They
store no customer or line payload. Exact replay returns the original result;
changed reuse of the UUID is `identity_conflict`. A receipt accepted through
the bounded remote-leave exception freezes the same post-shift flag and shift
end time that the created bill receives.

**`billing_attribution_reviews`** — one append-only manager review per flagged
bill. It preserves the original operator and records one outcome:
`confirmed_original`, `assigned_other` with an outlet-eligible biller, or
`operator_unknown` with a required reason. It also stamps the reviewing account
and time. Only the outlet's Franchise Admin or the Super Admin may read and
create it; update and delete are refused. The review never mutates the bill.

**`billing_end_of_day_confirmations`** — one tablet/business-date confirmation
with its final shift and last acknowledged command watermark. A later shift or
accepted command for that tablet/date makes it stale. The tablet can confirm
only after participating and reporting zero unsent and zero needs-attention
operations. The confirmation command itself refuses open orders and atomically
ends that tablet's shift. Readiness requires no open orders, no live shifts,
and a current confirmation from every participating tablet. A settled bill's
still-open five-minute payment-correction window is reported to the tablet as an
advisory; it does not prevent confirmation, and confirmation deliberately ends
the tablet's opportunity to submit that correction.

All order and bill mutations use versioned command RPCs. Authenticated clients
have no direct insert, update or delete privilege on the money tables, so
parent, lines, state, number allocation and receipt commit together or not at all.

**`shifts`** — `id`, `outlet_id`, `counter_device_id`, `biller_profile_id`, `business_date`, `opened_at`, `closed_at`. A shift never spans two business dates.

**`customers`** — `id`, `phone` (canonical, unique, not null), `name` (nullable), `created_at`, `last_used_at`.

`name` is stored exactly as the client sends it, trimmed; the database never recases it. The counter sends a new customer's name capitalised word by word unless a word was typed in mixed case or as two capitals, or the biller went back over a word the field corrected (a-customer-name-is-capitalised; the rule is `capitalisedName` in `src/domain/customer-name.ts`). The owner's `customer_rename()` saves exactly what is typed, and is the way to set any spelling the rule gets wrong. A bill's and an order's `customer_name` are snapshots at the sale and never follow a later rename.

**The one table in this schema that belongs to no outlet.** One normalized phone is one customer for the whole business, so a returning customer is recognised at either counter. `phone` is stored as `+91` plus ten digits — `public.normalize_indian_phone()` canonicalises the ten-digit, `91…` and `+91…` forms and refuses everything else — and a check constraint means the column can hold nothing but its own canonical form.

It carries **identity only**. There is no `outlet_id`, no `bill_count` and no `total_spend_paise`, and their absence is the design: a cached total on a globally readable row would disclose one outlet's trade to the other through a customer they share. Anything about trading is read from `bills`, which are outlet-scoped and always were.

Access is correspondingly narrow, and none of it is a table grant:

| Who | May | Through |
|---|---|---|
| A tablet holding a live shift, or the person holding that shift | Retrieve one customer by their **complete** phone, with — **for its own outlet only** — whether they are gold, their points balance (net of their open orders there; null with points off) and a yes or no for gold eligibility; create one the first time a phone is seen | `customer_lookup_by_phone()`, `customer_create_or_get()` |
| The same | Upgrade an eligible customer to Gold at its own outlet, eligibility decided again by the server; never revoke | `customer_gold_grant_at_counter()` |
| The same | With four or more digits, the **one** customer their own outlet served most recently among those matching, and a count of the others | `customer_suggest_at_outlet()` |
| Super Admin | For **one named outlet** at a time *(#62)*: open a card with that outlet's figures, gold end date, balance and how gold was given; grant or revoke gold there for anybody that outlet has served; correct a name | `customer_directory_card()`, `customer_rename()`, `customer_membership_grant()`, `customer_membership_revoke()`, each taking the outlet |
| Franchise Admin | The same, for an outlet they manage and no other; a rename only for a customer served at **no other** outlet | The same four functions |
| Super Admin, and a Franchise Admin at an outlet they manage *(#86)* | The Customers list: everybody the outlet has served, narrowed and ordered by a query (date range for the figures, Last visit, Spent, Visits, Points, Members, a search) in pages of twenty with a total; for a row once opened, where they stand among the outlet's customers over the range, their three most-ordered dishes and every business day they were billed. Campaign history (a narrowing and `last_sent_at`) and **Select all** (`customer_directory_browse_ids`, at most 5,000) are the owner's | `customer_directory_browse()`, `customer_directory_browse_ids()`, `customer_directory_opened()`, over the revoked helpers `customer_directory_browse_set()` and `customer_directory_range()`. Every figure, order, rank and favourite is derived when read; nothing is stored on the customer. A tapped day's bills are a plain read of `bills` under `bills_select` |
| Everybody else, including a direct `select` from any role | Nothing | — |

No client session holds `select` on the table itself. The counter's partial-number
path reaches only customers its own outlet has served, and returns one of them or
none, so it discovers nobody — which is why it may exist when a prefix over the
directory may not. The management path is a browse path, and exists only for the
owner and a manager: every one of its functions takes the reader's scope from
their own assignments (`app_customer_directory_outlets()`), and the pieces
underneath that take a scope as an argument are revoked from every client role.
`customer_create_or_get()` never overwrites a saved profile: a differing name typed
at the counter goes onto that bill's own `customer_name` snapshot, which is
history, and the global identity is left alone. Counter lookups are rate-bounded per
caller through `customer_lookup_attempts`, which records who asked and when and
**nothing about what was asked**.

**Activity is read, never stored.** A card's thirty-day visits and spend, its last
seen and first visit, and the regulars ranking are summed from settled bills when
asked for — one bill a visit, a void counting for nothing, the window thirty
business days at each bill's outlet. `bills_customer_idx` serves them. Nothing
aggregate is written to `customers`.

The boundary is proved rather than asserted —
`supabase/tests/20_global_customer_identity.sql`,
`supabase/tests/59_a_gold_member_is_a_label.sql` and the customer probes in
`supabase/tests/rest/rls-probes.test.ts`, including that a customer id legitimately
held at one outlet opens none of that customer's bills at the other.

**`customer_memberships`** — `id`, `customer_id`, `granted_at`, `granted_by`,
`revoked_at`, `revoked_by`, `reason` (nullable, unused yet).

**Membership is records, not a flag.** A spell starts when gold is granted and
ends, perhaps, when it is revoked; a re-grant is a new spell; at most one is in
force per customer. A guard refuses a delete outright and accepts exactly one
update — the end of a spell in force — so the history cannot be rewritten, even by
the server. That history is what a later screen will show ("was this person ever
gold, and when"), what an automatic rule will read before handing gold back to
somebody a person took it from, and what the sale snapshot above is read from.
`reason` is where such a rule will record why.

**It belongs to one outlet** *(#62, reversing #57's business-wide gold)*:
`outlet_id`, `expires_at` (the grant time plus the outlet's `gold_duration_months`
**at the grant**, so a later change to the setting moves no spell),
`granted_via` (`management` | `counter`) and `counter_device_id` for a counter
grant. A spell is current while not revoked and `granted_at <= now < expires_at`; a
lapse writes nothing. One current spell per customer per outlet is kept by an
advisory lock in every grant function, since a unique index cannot read the clock.
`customer_tier_at(customer, outlet, instant)` answers gold only where the outlet has
gold on, and the sale snapshot reads the order's or bill's own outlet. The table is
outlet-scoped: a select policy for the owner and that outlet's Franchise Admins, no
write privilege, and it is in the isolation matrix.

**`customer_points_entries`** *(#62)* — `id`, `outlet_id`, `customer_id`, `bill_id`,
`kind` (`earned` | `used` | `earned_reversed` | `used_returned`), signed `points`,
`balance_after`, and on an `earned` row the rule it used: `earn_basis_paise`,
`earn_block_paise`, `earn_points_per_block`, `earn_multiplier_x100`; `created_at`.
Append-only, guarded as `bills` is. Written only by two triggers on `bills`: a
deferred one at acceptance that writes `used` (from the bill's `points` discount
row, whatever the outlet's switch) and then `earned` (only while the outlet has
points on, on the bill after every discount but points, rounded down); and one in
the voiding transaction that writes both reversals. Attribution — till, shift,
operator — comes from the bill, one join away. Outlet-scoped: the owner and that
outlet's Franchise Admins read it; a counter learns a balance only through the
lookup. Isolation-tested, and classified in `01_schema_coverage.sql`.

## The kitchen *(#70)*

**`counter_devices.kind`** is `counter` or `kitchen`, copied from **`counter_device_setup_codes.kind`** when the code is redeemed. **`counter_shift_requests.kind`** and **`counter_shifts.kind`** copy the device's kind; confirmation refuses a request whose tablet changed kind since. `counter_shifts.ended_reason` gains `device_kind_changed`. A kitchen's filter is on its own row: **`kitchen_filter_mode`** (`include` | `exclude`, default `exclude`) and **`kitchen_category_ids`** (default empty — everything), with who changed it and when, and **`kitchen_sort`** (`oldest_first` | `newest_first`, default `oldest_first`), saved through the same `set_kitchen_filter()`. An outlet transfer clears the list and keeps the sort.

**`kitchen_board_v2()`** is the only way a kitchen reads orders. It began as #70's `kitchen_board()`, which `retire-dish-ticks` dropped on 21 October 2026; #74's tickets, owed quantities and Done receipts are under *The reads* below, and the rest of #70's shape still holds. It returns, for its shift's outlet, every order not yet prepared (`status in ('open','paid') and prepared_at is null`) and every order cancelled during the shift's business day, that has a line visible under the filter or has an acknowledged line visible through that same filter — each with its number, service, table, times, status, visible lines (name, quantity, menu item), the count of its other lines, and this tablet's latest acknowledgement. No customer column and no amount. An order's **version** is its `changed_at`, or its `created_at` before any revision. The board also returns **`filterChangedAt`**, the server's `kitchen_filter_changed_at`, so the kitchen can distinguish a filter save from a later counter write. **`kitchen_filter_lines(jsonb, text, uuid[])`** narrows acknowledged snapshots through the filter in force now using each dish's current category, exactly as current order lines are judged; a line without a menu item has no category. The stored snapshot is unchanged. A current-version cancel ACK hides a card only while the order is cancelled or has no visible food here.

**`kitchen_acknowledgements`** — `id` (client UUID), `outlet_id`, `device_id`, `shift_id`, `person_id`, `order_id`, `kind` (`new` | `edit` | `cancel`), `order_version`, `lines` (the visible lines at that version, snapshotted by the server), `acked_at` (`clock_timestamp()`). Append-only by trigger; written only through `kitchen_acknowledge_v2()` (and by a Ready, `kitchen_ready_v2()`, for the food it answers), which refuses a version that is no longer current. Readable by the acknowledging tablet during its kitchen shift and by the outlet's managers.

**`kitchen_pulses`** — one row per outlet, `bumped_at`, bumped by a trigger on every `orders` insert or update and published to Realtime. It carries no order data: a kitchen holds no select on `orders`, so this is its nudge to re-read the board. Since #72 it is also bumped by a kitchen acknowledgement, a kitchen filter change and a kitchen shift starting or ending, and a live counter shift at the outlet may read it: the counter re-reads its kitchen marks on it.

**`counter_kitchen_marks_v2()`** is the counter's only view of its kitchens. It began as #72's `counter_kitchen_marks()`, which `retire-dish-ticks` dropped on 21 October 2026 with `kitchen_same_lines()`; what #74 adds is under *The reads* below. With a live counter shift it returns the outlet's kitchen tablets on a live kitchen shift (`id`, `label`, ordered by label, case-insensitively, then id) and, per rail order that one of them carries, each kitchen's answer in that order: `waiting`, `seen`, or `null` where its board does not carry the order. A kitchen carries an order exactly when `kitchen_board_v2()` would, and has answered it when its card would be quiet — or when the counter has ticked it Prepared. `kitchen_same_lines_v2(jsonb, jsonb)` is the kitchen's dish-by-dish comparison in SQL, the twin of `sameLines()`, comparing current lines with the acknowledgement narrowed by `kitchen_filter_lines()` through today’s filter. It also returns `kitchenTablets`, the outlet's kitchen tablets set up whether on shift or not, so the counter can say *Kitchen offline* only where a kitchen screen exists. No dish, time or person is returned.

## The customer's receipt link

**`bill_public_links`** — `bill_id` (primary key, references `bills`), `token`
(unique), `created_at`, `revoked_at`. One row per bill, written by an
after-insert trigger on `bills`, so **every bill is reachable at a public URL
from the moment the server has it** with no share step, no application code and
nothing new happening at the counter. A bill still in a tablet's outbox has no
link yet, which is correct: nobody can hand out a link to a bill the server has
not accepted.

The token is ten URL-safe characters — sixty bits — from
`left(translate(encode(gen_random_bytes(8), 'base64'), '+/', '-_'), 10)`.
Truncating base64 is sound: every character carries six independent bits of the
underlying random bytes.

**`token` deliberately carries no length check.** If the business reaches
franchise scale the generator starts minting twelve or fourteen characters for
new bills and every link already in a customer's phone keeps working. That is
what makes ten a reversible choice rather than a one-way door, and a
`check (length(token) = 10)` would quietly close it.

### The invariant: a bill's link is not its identity

`bills.id` is a CSPRNG UUID and genuinely unguessable, so enumeration was never
the reason it is not the public key. Three other things were:

1. **No revocation.** `bills` is append-only, so a link that leaked into a group
   chat could never be killed by any means.
2. **It would make a primary key sometimes-secret.** `bills.id` is safe today in
   a log line, an export, a support message, a future ops URL. Make it the
   credential and every one of those becomes a disclosure, forever, prevented
   only by somebody remembering. This schema puts invariants in the database
   precisely so nobody has to.
3. Every bill in the table becomes reachable the instant the endpoint ships —
   which was later chosen deliberately anyway, but should be a decision rather
   than a side effect of a key choice.

The token also lives in its own table rather than on `bills` for a reason worth
keeping: `bills_void_only()` refuses every update to a bill except
`settled → void` touching only the void columns, and that trigger is the
append-only guarantee over the money. Putting the token there would have meant
amending it so a column could be mutated for a link to be revoked — weakening a
financial invariant for a publishing concern. Here, revocation is an ordinary
update on a table that was never append-only, and **no operation on a link can
reach a bill at all**, asserted by reading the bill byte for byte across a
revoke, a reissue and an update.

Revocation is the off switch and it is permanent for that token: reissuing mints
a new one, so the revoked token thereafter names no row. There is no expiry —
[`data-retention-policy`](../openspec/todos/data-retention-policy.md) records
that nothing is deleted, ever, and bills are financial records — so revocation
had to be real, and it is strictly better for a leak because it acts now rather
than in a year and never breaks a receipt a customer legitimately kept. A link
row is never deleted; deletion would leave a bill silently unshareable with
nothing recording that anybody meant it.

**What the reader returns of the customer** (`bill_public_receipt`, #58): the last
four digits of the bill's snapshotted `customer_phone` as `phone_last4`, and
`gold_at_outlet` from its snapshotted `customer_tier`, **only when the bill has a
`customer_id`** — never the name, never the whole number, never the identifier.
The condition is the link rather than a date: every bill rung before #56 has a
null `customer_id` and often a typed name and phone, and returns neither. Both
facts are the bill's own snapshots, so a directory edit or a revoked membership
never rewrites a receipt. It also returns `service_type` as the bill stored it,
and never `table_number`: a table is a label for the length of a meal, like the
order number. It does not return `void_reason`: a cancelled bill reads as
cancelled, and why is the outlet's own note. None of these keys is one the
landing Worker's tripwire
refuses, so either side can release first.

### The tax invoice a receipt carries

**`outlet_gst_registrations`** (#87) — `outlet_id`, `gstin`, `legal_name`,
`address`, `state_name`, `sac`, `rate_bp`, `effective_from` (a business date),
`created_at`; unique on `(outlet_id, effective_from)`. An outlet's GST
registration from a date. **Append-only** (`reject_mutation`): a new rate,
address or GSTIN is a new row from a new date, so a receipt opened a year later
still states the terms it was issued under. A bill is governed by its outlet's
row with the latest `effective_from` on or before the bill's `business_date`,
and by none before the first. Readable by the owner and the outlet's franchise
admin (as `bills_select` admits them); written only by the service role. Per
outlet rather than per business because a franchise outlet is likely its own
registered entity; two outlets of one LLP carry the same GSTIN on two rows.

**`gst_included_split(total_paise, rate_bp)`** — the GST a GST-inclusive total
carries: taxable value `round(total × 10000 / (10000 + rate))`, the GST the
rest, CGST half of it rounded down and SGST the remainder. Immutable, integer
paise in and out, one division rounded once; the parts add back to the total by
construction. `src/domain/gst-split.ts` is its tested twin for the demo only,
held to the same cases (`src/domain/gst-split-cases.json`).

**The included GST is never stored on the bill.** `tax_paise` means tax added
on top of a price, which these bills do not have, and the bill identity
`total = subtotal − discount + tax + rounding` would break if included tax were
written there. The split is read from the stored total and an append-only
registration, which makes it as fixed as a stored figure.

**`bill_tax_invoice(bill_id)`** — `security invoker`, so from the app the bill
and the registration are read through their policies and another outlet's bill
answers null. Null while `tax-invoice` is off, for an unseen bill, or with no
registration in force; otherwise the registration's facts, the GSTIN's state
code, the half rates, and `split` (null for a void bill, which charged no tax).
**`bill_public_receipt_v2`** is `bill_public_receipt`'s payload with
`tax_invoice` added, calling v1 so the refusals and the view log stay in one
place; service role only. v1 is untouched and still carries no tax invoice.

**`bill_public_link_views`** — `id`, `token`, `viewed_at`,
`client_address_digest`, `user_agent`. Enough to make a harvesting attempt
visible after the fact and nothing more. It records the **token**, not the bill,
so a row does not even name the sale; and a digest salted from
`public_receipt_settings.viewer_salt`, never the address, because an unsalted
hash of an IPv4 address is walkable in seconds and would therefore *be* the
address. Its column list is asserted from the catalog, so a later migration
adding something that identifies a customer fails by name.

A row is written **only once a token resolves.** A flood of invalid tokens must
not be turnable into a flood of inserts; that amplification belongs to the edge
to absorb, and a write here would hand an attacker the lever.

**`public_receipt_settings`** — one row for the whole business: `enabled`, the
kill switch, and `viewer_salt`. Flipping `enabled` refuses every receipt at once,
at the database, for every caller, with no deploy. Both this and the view record
are `service-only`: no grant and no policy for any client role, because nothing
in the app shows who opened a receipt and nothing lets a session flip the switch.

## Inventory

**`inventory_items`** — `id`, `outlet_id`, `name`, `unit` (`kg` | `litre` | `packet` | `piece`), `current_quantity` (`numeric`), `purchase_cost_paise` (per unit), `low_stock_threshold`, `is_active`, `last_updated_at`.

**`inventory_movements`** — `id`, `outlet_id`, `inventory_item_id`, `movement_type` (`added` | `used` | `wasted` | `correction`), `quantity_delta` (`numeric`, signed), `unit_cost_paise` (nullable; set on `added`), `note`, `recorded_by`, `business_date`, `created_at`.

**The movements ledger is the truth; `current_quantity` is a derived cache** maintained by trigger. This is what makes stock auditable — "why does the system think we have 4kg?" is always answerable by reading the ledger. A correction is itself a movement with a note, not a silent overwrite.

Quantity is `numeric`, not integer paise — 1.5 kg is a real quantity. Money on these rows still follows the paise rule.

## Expenses

**`expenses`** — `id`, `outlet_id`, `business_date`, `category`, `description`, `amount_paise`, `payment_method`, `recorded_by`, `created_at`.

`category` is normalised free text: outer whitespace is trimmed, internal
whitespace collapses to one space, and case is preserved. It is a snapshot on
the expense row, not a foreign key. Renaming or retiring a suggestion therefore
cannot silently rewrite historical reporting; the owner must explicitly choose
a history rewrite or merge when that is the intended correction.

**`expense_categories`** — `id`, `name`, `created_by`, `created_at`. This is a
business-wide suggestion list alongside `customers`, because the same vocabulary
is useful at every outlet. Recording a new category mints its suggestion in the
same transaction. Names are unique without regard to case and must already be
normalised. There is deliberately no foreign key from either expense table:
retiring a suggestion must not invalidate the rows that used it.

**`expense_category_operations`** — `id`, `operation` (`rename` | `merge`),
`name_before`, `name_after`, `ledger_rows_moved`, `expense_rows_moved`,
`performed_by`, `performed_at`. One immutable row explains each owner rename or
merge and records how much history moved in each expense table.

**`expense_category_choices`** (#81) — `id`, `name`, `sort_order`, `asks_note`,
`managers_only`, `created_by`, `created_at`, `updated_by`, `updated_at`. The owners'
list an expense's category is picked from:
business-wide, names normalised and unique without regard to case, `sort_order`
unique and checked at commit. Every active account reads it, and so does a live,
proven counter or kitchen tablet, since a tablet's own
identity has no profile; nobody writes it directly. `save_expense_category_choice(id, name, asks_note, managers_only)` adds
(a null id; it goes last and mints the suggestion) or edits, and an edit that
renames moves the recorded expenses through `rename_expense_category` with history,
or `merge_expense_category` where the new name is already a suggestion;
`move_expense_category_choice(id, 'up' | 'down')` swaps two places;
`remove_expense_category_choice(id)` deletes the choice and nothing else. All three
are owner-only and refuse a reserved name. **Nothing refuses an expense whose
category is off the list**: expenses still store the name as text, because the
counter's outbox never reads a gate and a refusal would strand an expense queued on
an older build. Seeded with *Chicken, Raw Materials, Gas, Staff Food, Transport,
Wages & bonus* (managers only) and *Other* (asks what it was for).

**`effective_expenses`** — a view, and **the only relation a live surface should
read for expenses**. It is now the un-voided rows of `expenses` and nothing else.

It exists because there were once two expense tables. The original `expenses`
never held a row: expenses went live in #36 and #38 against the notebook's
`manual_ledger_expenses`, which is what every live Expenses surface wrote, while
the derived Ledger and the drawer read `expenses` directly. So the Ledger
reported *"Nothing recorded"* on days with real expenses and **the drawer's
expected balance was overstated by every cash expense since the last count**,
which would have surfaced as a shortfall at the next count. The view named the
live record wherever it lived until `retire-the-manual-ledger` (#12) made that
one place: the empty table was dropped and the notebook's was **renamed** to
`expenses`, carrying its policies, indexes, triggers and every row, with nothing
copied. The view survives the promotion because callers name it, and because
"un-voided" is still worth saying once rather than in every caller.

It is a `security_invoker` view, like `effective_bill_payments`. Without that it
would run as its owner, RLS on the base tables would be bypassed, and any
authenticated session could read every outlet's expenses through it.

Only cash expenses affect any drawer figure. A cash expense belongs to a drawer
interval by `coalesce(occurred_at, created_at)`, so a spend before a count and
one after it land on opposite sides of that count. `occurred_at` is nullable and
is never a required field: it defaults to nothing, and interval membership falls
back to when the row was written.

## Staff facts and attendance

Staff facts live on `profiles` — there is no employees table since #21, and no staff code since #22. What remains is `full_name` and `role_title`, updatable as an ordinary column-scoped RLS write (`profiles_update_staff`: the Super Admin for anyone, a Franchise Admin for people at outlets they manage). Access columns stay reachable only through the privileged function, and placement is an assignment with its own policy.

Staff codes were retired by `multi-outlet-people` (#22, owner decision
2026-07-29). #18 recorded that their only job was telling two same-named people
apart in lists, and explicitly kept them meaningless; role title and joining
date do that without a second identifier for anybody to maintain, read aloud,
or get wrong. Nothing ever keyed on one. If a real staff numbering scheme
arrives, re-adding it is one migration and #18's archived design is the recipe.
(One-time **activation codes** are unrelated and unaffected.)

**`attendance`** — `id`, `outlet_id`, `person_id` (→ `profiles(id)`, no cascade), `business_date`, `status` (`present` | `absent` | `half_day` | `leave`),
check-in: `check_in_at`, `check_in_lat`, `check_in_lng`, `check_in_accuracy_m`, `check_in_distance_m`, `check_in_source` (`phone` | `counter_tablet` | `manual`), `check_in_entered_by`, `check_in_entered_by_name`,
the deadline that applied: `arrival_deadline`,
approval: `approved_by`, `approved_by_name`, `approval_reason`, `approved_at`, `approver_lat`, `approver_lng`, `approver_accuracy_m`, `approver_distance_m`.

`attendance` is the **one canonical person/day outcome**. Its
`current_attempt_id`, `outcome_attempt_id`, `latest_decision_id`,
`retry_blocked` and monotonically increasing `state_version` point into the
immutable history and make competing manager/employee commands serialize on
one row. `outlet_id` follows the current attempt while one is waiting and the
settled attempt otherwise. A denial sets the outcome to absent; a later retry
changes the current attempt and waiting outlet but does not suspend that absent
outcome. Only approving or correcting the day changes it.

**`attendance_attempts`** stores every employee or manager-entered arrival:
client UUID, canonical attendance/person/date, outlet, time, source, coordinates,
accuracy, server-computed distance, stamped arrival deadline, superseded/settled
times and a server request fingerprint. **`attendance_decisions`** stores every
approval, denial, correction and retry-policy change with its client UUID,
actor snapshot, affected attempt, previous/new outcome, reason, retry policy
and manager evidence when the action is one that reads it. It also carries
`command_id`: the one manager action that wrote it, shared by every decision in a
selected set and null for a decision made on its own or recorded before sets
existed. It correlates decisions so history states that these people were settled
by one act rather than leaving it to be inferred from adjacent timestamps; it
never replaces them, and each person keeps their own complete decision. A `correct_time`
decision additionally holds `previous_check_in_at` and `new_check_in_at`: it
updates only the canonical effective `attendance.check_in_at`, while the
attempt's captured timestamp and GPS/manual evidence remain immutable. An
`auto_approved` decision *(#81)* is the one no person made: the check-in command
writes it when the database measures the attempt inside the outlet's fence, with
no actor (`actor_id` and `actor_name` null, which
`attendance_decision_actor_required` admits for this kind and `legacy_outcome`
only) and `fence_radius_m`, the radius that judged it, since the attempt stamps
its distance but not the radius and a radius edited later would otherwise leave
*it was inside* unanswerable. Its day is present with no approver. Both tables are
append-only: updates and deletes are refused, including after a later retry or
correction.

For a `phone` self-check-in, the stored attempt time is the database statement
receipt time, and the stored business date is calculated from that same instant
and the outlet cutover. The browser's GPS-reading timestamp may remain in the
legacy command shape so an already-loaded app can finish its request, but it is
not stored as attendance time and it cannot choose or backdate the day. The
canonical `check_in_at` initially equals that server time. A manual entry or a
manager's time correction is different: it records the manager's deliberately
chosen historical time, with the acting manager and cutover validation as its
attestation. `created_at` remains the row-insertion audit timestamp, not a
second asserted arrival time; it will normally be close to a phone attempt's
server-authored `attempted_at`, while manual and corrected event times may be
historical.

The old evidence and approval columns on `attendance` remain as a compatibility
projection for existing reads and service/seed setup; live browser mutations go
only through the guarded attendance commands. The migration materialises every
recognised legacy check-in, approval, manual entry and row-only outcome without
recomputing historical GPS, and aborts on an unrecognised or lossy shape.

**The command boundary owns attendance state.** Submit-attempt, decide-set,
correct and manual-entry commands derive the caller and authority from the
session, validate live assignments, active outlets, deadlines, evidence and
reasons, lock the canonical person/day, and advance its version. A phone
submit-attempt takes its current time and business date at the database, while
manager commands validate the explicitly attested date and time. The
`attendance_current_context` read exposes one server receipt time and the
current business date for each outlet the caller can already read; it never
widens outlet scope. Client UUIDs make an exact replay idempotent; reusing one
with different evidence is refused. An expected version and attempt id make a
stale sheet or racing decision fail instead of overwriting the winner. Time
correction is settled-only and may reach historical days; the database refuses
future timestamps and any timestamp whose outlet cutover maps it to a business
date other than the row's explicit date.

**There is no check-out.** Ten columns and four constraints were dropped by
`attendance-approved-on-site` (#26, owner decision 2026-07-31), with a full
production dump taken beforehand and held outside the repo. Nobody used it, and
unused monitoring data is the kind [Security And Privacy](SECURITY_AND_PRIVACY.md)
says not to keep. A day is one arrival event.

**The approval columns were `override_*` until #26.** An override was the
exception path for a check-in the fence refused; approval is now the only path
for every check-in, so the word described nothing. The rename is faithful to what
was already stored — every historic override carried an approver, a time and a
reason, which is exactly an off-site approval under the new rule — so no existing
row changed meaning and none was recomputed. `approval_reason` became nullable in
the same change: an approval taken inside the fence on the row's own business day
is not asked for one.

**`approver_*` is the manager's own evidence**, mirroring the check-in leg
exactly and for the same reason. `approver_distance_m` is recomputed by the
trigger from the stored coordinates, never accepted from the client. Whether the
approver was *on site* is derived from it against the outlet's radius rather than
stored, so it cannot disagree with the coordinates it comes from. A position may
exist only beside the approval it belongs to; without one it would be stray
location data about a manager.

**`arrival_deadline` is the rule that applied**, stamped by the guard from
`outlets.arrival_deadline` when the check-in first lands and frozen with the rest
of the captured evidence. Lateness is judged against it, in the outlet's local
reckoning of the business day — so editing an outlet's deadline next month never
relabels a day recorded under the old one. Null on a day with no arrival, and on
every day recorded before deadlines existed.

`unique (person_id, business_date)` — **a day belongs to the person, not to the
shop** (`attendance-one-day-per-person`, #29). #22 had briefly made it
`(person_id, outlet_id, business_date)` on the assumption that a split day across
two outlets was a real thing to record. It is not: somebody staffed at two
outlets works at one of them on any given day, and their month is a mix. Under
the per-outlet rule a person who worked at Kalyani was *derived absent* at
Kanchrapara on the same date, which is a false claim about a day they are paid
for.

A second row is therefore refused whatever outlet it names, and **recording a
genuine split day is impossible** — deliberately, and recorded in
[Limitations](LIMITATIONS.md). Production held no split day when the constraint
went on (7 rows, 5 people, 0 violations, read 2026-08-01), so it needed no
backfill.

Reversing it is two migration statements plus one module
(`src/features/attendance/attendance-record.ts`), and rows written under the
narrower rule already satisfy the wider one, so a rollback loses no data.

**`attendance_elsewhere(uuid[], date)`** is the one consequence of that rule
which the client could not compute for itself. Row-Level Security means a
Franchise Admin cannot see another outlet's rows at all, so they cannot tell
somebody who was absent from somebody who worked elsewhere. This `security
definer` function answers, for a set of outlets and a date, which people on
those outlets' own staff lists hold a row somewhere outside the set — person ids
and nothing more. See [Security And Privacy](SECURITY_AND_PRIVACY.md).

**A `manual` event is an admin recording attendance on someone's behalf** — the escape hatch for a phone that cannot check in, the kiosk having been rejected. The `entered_by` / `entered_by_name` pair is stamped by the command from the acting session, never accepted from the client; constraints tie the pair to the `manual` source and forbid coordinates on manual events, so the geofence never judges them. The named business date may be current or historical but never future, the attested instant must be in the past and resolve through that outlet's cutover to the named date, and the subject must be current Employee/Biller staff whose assignment window includes the date. This keeps a departed-only profile off the writable roll-call while preserving real historical rows. A Franchise Admin enters for their own outlet, the Super Admin for any; an Employee or Biller session is refused.

A `manual` arrival is also **settled by the act of recording it**: the guard
stamps `approved_by` as the entering session, because the admin has already
attested to the arrival by typing it in and making them approve their own entry
would be a second signature on the same sentence. No approver position is
recorded, because none was read.

Captured coordinates, GPS accuracy, **and** computed distance are all stored. Storing the inputs alongside the verdict is what makes a disputed check-in reviewable instead of a black box — "the app said no" is not an acceptable answer to an employee.

**Three readings are not outcome columns**: waiting for a manager, late, and absent
because nobody came. Each is derived from the stored rows and the outlet's clock
in one shared module (`src/features/attendance/attendance-record.ts`), so every
surface agrees by construction. Lateness uses the canonical effective check-in
time, so an audited correction can move the tag in either direction without
relabeling the original attempt. No scheduled process manufactures attendance
rows — a job writing an absence per assigned person per day would need a backfill
for every past day and would race the late arrival it was trying to describe.

Waiting now means exactly **the canonical current attempt is unsettled**. A
denied-absent day with a later attempt therefore belongs to both the absent
outcome tally and the manager's waiting work. The explicit person/date and
outlet/date links on attempts and decisions prevent a history row from being
attached to a different day, including across outlets with different cutovers.

## The cash drawer

**The drawer is a continuous balance, and a count is a point-in-time observation
of it.** The business day is not its container; it has none. Days remain real for
revenue, expenses and reporting, and are derived for the drawer.

That is a replacement rather than a refinement, and the reason is measurable. The
drawer is counted mid-shift, at a time the collector picks, sometimes after
skipping a day or two, and sometimes entered an hour later from somewhere else. A
count taken at 22:00 measured against a whole business date's cash sales produces
a difference that is fiction — **₹4,640 of it in one month across two outlets**,
measured on August 2026 production data by a one-off rehearsal that replayed the
month through this repository's own drawer domain. At Kanchrapara it is the
ordinary case rather than an edge: 8 of its 13 cash dates traded past 22:00.
`docs/TESTING.md` records what that rehearsal established.

**`drawer_observations`** — `id`, `outlet_id`, `counted_at`, `recorded_at`,
`is_anchor`, `opening_paise`, `expected_paise`, `difference_paise`,
`counted_total_paise`, `is_approximate`, `tolerance_minutes`, `recorded_by`,
`corrected_by`, `recorded_lat`, `recorded_lng`, `recorded_accuracy_m`,
`recorded_distance_m`, `recorded_on_site`, `away_reason`, `note`, `created_at`,
`updated_at`.

**`drawer_cash_out`** — `id`, `outlet_id`, `kind` in `('collection','spend')`,
`amount_paise` (**signed, non-zero**), `occurred_at`, `recorded_by`,
`observation_id`, `reason`, the same position columns, `created_at`.

**`drawer_observation_adjustments`** — `id`, `observation_id`, `outlet_id`,
`original_counted_total_paise`, `corrected_counted_total_paise`, `reason`,
`adjusted_by`, `adjusted_at`. Append-only.

**`ledger_day_verifications`** — `id`, `outlet_id`, `business_date`,
`verified_by`, `verified_at`, `note`.
`unique (outlet_id, business_date, verified_by)`.

**`drawer_reconciliation_acknowledgements`** — `id`, `outlet_id`,
`observation_id`, `source_kind` in `('bill','expense')`, `source_id`,
`acknowledged_by`, `acknowledged_at`, `note`.
`unique (observation_id, source_kind, source_id)`.

### The invariant

```
expected     = opening
             + cash receipts whose payment instant is in (previous counted_at, this counted_at]
             − cash expenses whose occurrence instant is in that interval
             − cash out in that interval not belonging to this observation

difference   = counted_total − expected
next opening = counted_total − this observation's own cash out
```

The three terms are read by `drawer_cash_receipts_paise()`,
`drawer_cash_expenses_paise()` and `drawer_cash_out_paise()`. All three are
`security definer`, because they are the database's half of this arithmetic and
must see rows a caller's own policies would filter — and all three therefore
carry `app_may_reach_drawer()` themselves. That is the same predicate every
drawer table's policy uses, so the two cannot drift; they shipped without it,
which let any authenticated session read any outlet's cash totals as an
aggregate. A caller with no reach gets nought rather than an exception, which is
the answer an RLS-filtered select would have given them.

Two **grouped** readers sit beside them and answer the same two questions one
`group by` apart: `drawer_cash_receipts_by_day()` returning
`(business_date, paise, bills)` and `drawer_cash_expenses_by_day()` returning
`(business_date, paise, rows)`, both over `(p_from, p_to]`, newest first, with
the same guard and the same `security definer` posture. They exist so the drawer
surface can explain a figure without a second opinion about it: same relation,
same predicate, same interval, so the groups sum to the scalar exactly. The
business date comes from `app_business_date(instant, outlets.business_day_cutover)`
read from the outlet's **own row** — the adapter used to carry
`const CUTOVER = '04:00'`, which is right at both outlets today and is exactly
the kind of constant that stays right until an outlet opens with a different one.

**The partition is of the interval, never of a calendar day.** The interval is
bounded by instants, so its oldest group is routinely a *fragment* of a business
date: the part after the count that bounds it. Nothing may fetch whole days and
trim them, which is the model `cash-is-counted-not-closed` replaced.

Intervals are bounded by **timestamps, not business dates** — half-open at the
start and closed at the end, so a payment at exactly the previous count's instant
belonged to that count and one at exactly this instant belongs to this one. A
date cannot express 22:00, which is precisely why the previous model was wrong.

Cash receipts are the **latest accepted effective Cash allocation** of settled
bills, read through `effective_bill_payments`. Production already holds a tender
correction in each direction — one that removed a cash allocation, one that
created one — so reading the raw allocations gets two real bills wrong today.

### Four properties that are load-bearing

**The carry-forward anchors to the COUNTED figure, never the expected one.** This
is what makes the whole design safe: every observation re-anchors the balance to
physical cash, so a mistake, or a correction posted three weeks late, can only
ever pollute the one interval it sits in. It cannot ripple through a month. A
₹500 shortfall is recorded as a variance on the observation that found it and is
not carried forward as phantom cash.

**The opening is stored per row and never recomputed on read**, exactly as the
retired notebook's own opening was and for the same stated reason:
correcting Tuesday must not silently move every row after it. Where a stored
opening disagrees with the previous observation's carry-forward, **the surface
reports the break and repairs nothing.** Note that this is the opposite of the
rule *inside* one row, where a third derivable column is refused because it could
disagree with the two it comes from. Within a row, derive. Across rows, store.
Both rules exist to stop a figure changing without anybody deciding it should.

One exceptional operator case remains: if an authorised historical repair
reattributes canonical cash bills or cash expenses across outlets, the one
already-recorded observation whose interval contains those rows has copied
`expected_paise` and `difference_paise`. The same locked repair must recompute
those two values from the corrected canonical interval while preserving the
physical `counted_total_paise`, collection row and every later opening. It must
not create a compensating cash movement: the cash existed physically already,
and doing so would count it twice.

**An outlet's first observation is a pure anchor**, carrying no opening, no
expected total and no difference — `is_anchor` is true and all three are null
together, tied by check constraints in both directions and by a partial unique
index. Not a fabricated opening and not a zero: Kalyani has traded since
2026-08-01 and its drawer is not empty, so a zero would record a variance of
roughly the whole float as an excess, permanently, on the first row anybody
reads. Business dates before the anchor read **`not tracked yet`**, which is a
different claim from `carried`.

**Cash into the drawer has no concept of its own.** `amount_paise` is signed:
positive leaves the drawer, negative is added to it. The arithmetic subtracts
this term whatever the sign, and subtracting a negative adds — so a ₹1,000 top-up
against a ₹450 count leaves ₹1,450 by the existing formula with no branch
anywhere. A `spend` must be positive, because drawer cash cannot un-buy a fridge.
A `spend` has never been recorded: measured on production 2026-08-29,
`drawer_cash_out` holds two rows, both collections, both attached to an
observation.

**The application no longer records a movement outside a count**, and the record
is unchanged by that. `the-drawer-explains-its-figures` deleted the two surface
controls that could create one, so every movement the app writes belongs to an
observation and reduces the following opening — which is what makes the balance
card's three figures a complete account of its headline. The table keeps both
kinds, the positive-spend constraint, its policies and its grants, and
`record_drawer_cash_out` keeps its grant, so a movement arriving by any other
path is still bound by them and a historical spend stays readable. Re-offering a
spend is a matter of adding a control, not of writing a migration.

### The write path

Structural, not conventional: **clients cannot write any of these five tables.**
There is no insert, update or delete grant and no write policy. Every write goes
through a `security definer` command that computes the derived figures inside the
transaction that writes the row — `record_drawer_observation`,
`record_drawer_cash_out`, `edit_drawer_observation`,
`adjust_drawer_observation`, `acknowledge_drawer_exception`,
`verify_ledger_day`. `record_drawer_observation` takes a per-outlet advisory lock
so two concurrent counts cannot each read the same predecessor and both insert.

An observation is **fully editable, with no reason and no trail, until the next
observation at that outlet is recorded** — that next one reads its
`opening_paise`, which is the moment the figure becomes load-bearing. From then a
correction is an append-only adjustment carrying a required reason, with both
figures readable and no later stored opening moved.

Fully editable means **the counted total, the note and the counted instant**.
`edit_drawer_observation(p_observation_id, p_counted_total_paise, p_note,
p_counted_at)`:

- **A moved instant recomputes the expected total and the difference**, by
  *calling* `drawer_cash_receipts_paise`, `drawer_cash_expenses_paise` and
  `drawer_cash_out_paise` over `(the previous observation's instant, the new
  instant]` — the same three, in the same order, as `record_drawer_observation`,
  excluding this observation's own movements. The instant IS the interval's upper
  bound, so an expected total that survived a moved instant unchanged would
  measure the count against bills that were never in the drawer. The stored
  opening does not move: it is the previous count's carry-forward.
- **The moved instant is bounded exactly as a recorded one is** — not in the
  future, strictly later than the preceding observation, not before the outlet's
  earliest drawer activity — and each refusal names what it collided with. The
  later-observation lock runs first.
- **A null `p_note` leaves the stored note alone**; an empty string clears it.
  The parameter defaulted to null and was assigned unconditionally, so every
  amount correction silently wiped a note the caller never mentioned.

A `spend` is **not** an expense. `docs/DATA_MODEL.md` records that there is
deliberately no capital marker and the month is a cash-basis **operating**
estimate, so a ₹40,000 fridge routed through expenses would move the drawer
correctly and wreck the month.

### The ledger day is derived and never stored

No table holds a per-outlet-per-day ledger row. The day is computed on read from
bills, expenses, `aggregator_channel_days`, drawer cash out and observations. Two
properties follow and both are worth the read cost: the row can never disagree
with itself, and a day nobody touched still renders in full.

Two server functions compute parts of that reading, because the cost of reading
is round trips rather than database work (see LIMITATIONS). **Neither stores
anything.** `ledger_drawer_balance_at(outlet, instant)` walks the drawer forward
from the last observation at or before the instant, and returns null before the
first. `ledger_month_inputs(outlet, month)` returns, for each date of the month,
exactly what the month reading folds: cash and UPI from settled bills' effective
allocations, discount, each channel day, the expense lines and the drawer's word
for the date. Both are security definer and begin by raising unless
`app_may_reach_drawer` admits the reader. Another outlet is therefore refused
rather than answered as a quiet month.

`ledger_day_takings(outlet, date)` is the day's cash and UPI takings and bill
counts, summed per bill exactly as the month sums them, so a Ledger day needs no
bill ids before it can ask; it is security definer behind the same assertion.

**`effective_bill_payments` looks corrections up per bill.** Its "latest
correction per bill" used to be a CTE referenced twice, which Postgres
materialised over every correction; the correction policy then checked every
bill the reader could see. It is now a per-row `NOT EXISTS` and a `DISTINCT ON`
subquery that a caller's `bill_id` filter reaches: the same columns, the same
`security_invoker`, the same rows (checked against the previous definition over
every production payment), and one day's read went from 131 ms to 4 ms.
`billing_commands_outlet_received_idx (outlet_id, received_at desc)` serves the
delivery log's "latest hundred at an outlet", which otherwise read every command
the outlet ever made.

Two security-invoker reads serve Billing history and the Drawer by outlet rather
than by id, so neither waits for one read's ids before asking the next:
`billing_history_day_extras(outlet, date)` returns the day's effective payments
and historical till labels, and `drawer_recent_cash_bills(outlet, late_after)`
returns the forty newest settled bills and the forty newest that synced late,
each with its effective cash. Being invoker, RLS decides what they return exactly
as it did for the reads they replace. Two partial indexes keep reads that return
almost nothing from touching everything: `orders_pipeline_idx` holds only open
and unprepared paid orders, and `bills_settled_recent_idx` orders settled bills
newest first per outlet.

A reconciliation exception is derived the same way — a payment or occurrence
instant inside an already-observed interval that arrived after the observation was
recorded. Only the human act of acknowledging one is stored.

### Superseded, and removed

`cash_withdrawals` and `daily_cash_records` were the day-close model: a signed-off
snapshot of a business date's cash, and the withdrawals that fed it. Neither ever
held a production row — verified by read-only query on 2026-08-26, again on
08-27, and asserted inside `retire-the-manual-ledger` (#12)'s own transaction
before it dropped them. `cash-is-counted-not-closed` (#11) deliberately dropped
and renamed nothing, which was its entire revert story: one edit to
`src/gates/registry.ts` and a deploy, with no data to recover. #12 spent that
revert on purpose, once the drawer had produced real counts at both outlets.

`close_business_day()` went with them, and so did
`billing_assert_day_ready()`, which had exactly one caller. The question it
answered — whether a business date's billing is complete — is real, but it
cannot gate counting cash at 22:00 with orders open and tablets live, and no
day-level seal was ever performed by anybody. It was **not re-homed**; it retired
with its caller. The closed-day guard on `counter_shifts` went too: a counted
drawer is an observation, not a lock on the business day, so a shift may be
opened on any date.

## Aggregator channel days

Commission is an **exact amount in paise, never a rate** [owner, 2026-08-17]. The
measured take moves between roughly 24% and 35% day to day, because the charge is
a base service fee plus a per-kilometre fulfilment fee less a capping discount
plus a payment fee plus tax on all of it: Zomato publishes 14% for an order whose
real take was 37.8%. A stored percentage was therefore an estimate in the shape of
an exact figure. A channel's **net is revenue less commission and is not stored**,
because a third column could disagree with the two it is derived from.

**`aggregator_channel_days`** — `id`, `outlet_id`, `channel`, `business_date`
(`unique (outlet_id, channel, business_date)`), `revenue_paise`,
`commission_paise` (**nullable — null is undetermined, not nought**),
`net_paise` (present with commission on a settled row), `settlement_state`
(`provisional | settled | disputed`), `origin` (`daily_reader | settlement |
supplied_by_hand | legacy_typed`), `source_ref`, `as_of_at`, the superseded pair
(`superseded_revenue_paise`, `superseded_commission_paise`, `superseded_at`) kept
when a figure is replaced and excluded from every total, the revision pre-image
(`provisional_revenue_paise`, `provisional_commission_paise`, `revised_at`)
present only where settling moved the figures, `created_at`, `updated_at`.

**No client role may write it.** The freeze is the absence of an
insert/update/delete grant, not a disabled control: only the ingest path writes,
so a hand-crafted request and a missing form field are refused by one rule. The
owner reads across outlets; an assigned Franchise Admin reads only their
outlet's daily aggregate, while Biller and Employee read none.

**`aggregator_cycle_reconciliations`** — one row per platform payout week per
outlet and channel (`unique (outlet_id, channel, operator_cycle_ref)`):
`cycle_start`, `cycle_end`, `computed_paise`, `stated_payout_paise`, `outcome`
(`reconciled | disputed`), `bank_status`, and, on a disputed week the owner has
accepted, `accepted_at`, `accepted_by` and the two figures accepted
(`accepted_computed_paise`, `accepted_stated_payout_paise`), present together or
not at all. **An acceptance holds only for those figures**: the next read at the
same figures settles the week and records the gap as an
`unexplained_settlement_difference` in `aggregator_cycle_deductions`, attributed
to the account that accepted; a read at different figures, or one that now
reconciles, clears the acceptance and withdraws that difference. Only
`accept_aggregator_week` (owner-only) records an acceptance; only the ingest
writes anything else. **A week that ended before the outlet's `synced_from` is
never recorded against that outlet** — it belongs to the outlet that traded it
(an-accepted-week-is-written). Read by the active owner only.

These figures were always on their own table rather than on the notebook's day
row, because that row could not exist without an opening balance and a drawer
count, yet a day nobody counted must still show what an aggregator stated. That
independence is why the notebook could retire without an aggregator figure
moving: nothing here was ever carried, converted or re-keyed.

**Commission is applied per day**, then summed — never a rate on a month's
total, because each day's commission is its own measured figure. A day whose
commission is still undetermined makes the month a **ceiling** and the surface
says so.

## Expenses

**`expenses`** — `id`, `outlet_id`, `business_date`, `category`
(a normalised free-text snapshot), `is_cash`, `amount_paise`, `description` (an
optional Note, refused blank when present), `occurred_at`, `recorded_by`,
`recorded_away`, `source_system`, `source_ref`, `shared_cost`, `updated_by`,
`voided_at`, `voided_by`, `voided_reason`, `created_at`, `updated_at`.

**This is the notebook's table under the canonical name.** There were two expense
tables until `retire-the-manual-ledger` (#12): an original `expenses` from #7 that
never held a row, and `manual_ledger_expenses`, which held all of them and had
outgrown the other — free text categories instead of an enum, void with its actor
and reason, a last corrector, a supply origin and the recorded-from-away marker.
Migrating rows from the richer table into the poorer one would have lost exactly
what had to survive, so #12 dropped the empty one and **renamed** the real one.
No row was copied, every identity was preserved, and the migration asserted row
for row that nothing changed across the rename.

Seven properties are load-bearing and easy to undo by accident:

- **Hyperpure is a reserved category** (#43). A person may not type it, nor any
  near-spelling of it — `reserved_expense_categories` names it and the folded,
  squashed, contained match refuses "hyper pure" and "Hyperpure Goods" alike, so
  a second spelling cannot recreate the duplicate reserving it prevents. It is
  written only by the supply origin, from a statement.
- **A supply purchase carries a source identity and a shared-cost marker.**
  `source_system`/`source_ref` key one supplier order to one row, so a re-read, a
  later statement and a hand upload cannot triplicate it. Hyperpure order
  numbers are account-global, so their partial unique index deliberately omits
  `outlet_id` and includes withdrawn rows; other sources retain outlet-local
  identity until their references prove global. If a stored Hyperpure order is
  at an outlet different from its dated route, ingest reports an attribution
  conflict and never duplicates or silently moves it. `shared_cost` marks a
  purchase booked once against its delivery outlet but drawn on by both kitchens
  from one inventory. A payout recovery of such a purchase is reconciliation
  only and writes no expense, because the supplier's own statement already
  recorded it. A machine-sourced row carries its source identity **instead of**
  a recorder, rather than falsely naming a human.
- **Supplier delivery routing is dated configuration.**
  `supplier_delivery_routes` carries `source_system`, `effective_from date` and
  `outlet_id`, keyed by source and start date. An invoice uses the greatest start
  not later than its invoice date. Hyperpure routes to Kanchrapara from
  `0001-01-01`, to Kalyani from `2026-09-16` and to Kalyani Cafe from
  `2026-09-28`; the historical default resolves old invoices before any
  books-opening fallback changes their ledger date. The Cafe row was a data
  correction applied directly on 2026-10-03, after Kalyani's last trading day
  (09-27), together with moving that period's four orders; it has no migration.
  Only the Super Admin may read this table and no client role may write it.
  `outlets.hyperpure_delivery` remains temporarily to populate the version-1
  payload during mixed deployment, but it is not routing authority.
- **There is no capital marker, deliberately.** Capital spending is not recorded
  here at all, so the monthly figure is a cash-basis *operating* estimate and the
  surface says so. Equipment paid for from the drawer is recorded as cash taken
  out with its reason, which keeps the day reconciling while leaving the month's
  expenses clean. A boolean that was always false would imply the opposite.
- **`is_cash` is a boolean and stays one.** A three-valued payment column with a
  `pending` state, and settlement built on top of it, was designed and cut in
  full (owner, 2026-08-09). Supplier credit is a real problem and not the one the
  owner described; carrying it here would have meant a new enum, settlement
  columns with cross-column checks, a `security definer` function that mutates a
  *different* day's row than the expense it settles, and the month ceasing to be
  a cash basis. Nothing regresses — a credit purchase is unrecorded today and
  stays unrecorded — but the month understates when goods arrive and overstates
  when they are paid for. Its own change if the owner starts buying on terms.
- **An expense is withdrawn, never deleted.** `DELETE` is revoked from `expenses`
  and a `reject_mutation()` trigger refuses it behind the grant, so a service-side
  mistake is refused too. A withdrawn row keeps `voided_at` and `voided_by`;
  `voided_reason` is **optional**, on the same reasoning as
  `attendance_approval_reason` — demanding one on the fastest correction path
  collects a column of "mistake". The three travel together under checks shaped
  like `attendance_approval_complete`: actor and time both present or both absent,
  a reason only beside a void, and never blank.
- **`recorded_away` is stamped at insert, never derived on read.** True when the
  recording account held no live assignment at that outlet at the moment it wrote
  the row. Deriving it from today's assignments would make a manager's old rows
  silently become "from away" the week they leave — a statement about now dressed
  up as a fact about then. It is frozen afterwards for the same reason
  `recorded_by` is, and the surface shows it only on a drawer expense, where it
  explains why expected cash moved without anybody at the outlet spending it.
- **Only cash expenses reach a drawer figure**, by
  `coalesce(occurred_at, created_at)`, so a spend before a count and one after it
  land on opposite sides of that count. `occurred_at` is nullable and never a
  required field.

A blank expense description and a future business date are refused, as is a
negative amount.

**RLS.** Owners and Franchise Admins reach an outlet's rows through
`app_outlets_for('franchise_admin')`; `app_has_role_at('biller', …)` and
`app_has_role_at('employee', …)` additionally read every row at their outlet and
correct only their own. **No select policy carries a date predicate**: the
surface's two-day window is a presentation default, and enforcing it would cost a
correlated subquery to protect a row that is not a revenue figure. The staff date
limits — record on the current business day, correct only while that day is still
running — live in the row guard instead, because both resolve the outlet's own
cutover through `app_business_date`. An owner and a manager are deliberately not
held to that window: they step or pick to any past business date and record
against the day on screen.

`expense_people()` is a `security definer` read returning display names, and only
display names, for accounts that wrote expenses the caller may already read. It
exists because `profiles` cannot answer that question for the readers this
capability added: its select policy needs a shared outlet assignment and a caller
whose role is `franchise_admin` or `biller`, so an Employee sees nobody and
nobody at an outlet sees an owner — whose assignment carries no outlet at all,
and who recorded most of the rows already stored. Its predicates mirror the row
policies deliberately, and `supabase/tests/21_manual_ledger.sql` asserts the two
agree rather than trusting that they do.

## Fixed costs *(#79)*

An outlet's recurring costs — a salary, rent, a utility, anything else paid
monthly — and the payments that pay them (`fixed-costs-are-spread-over-the-month`).
Four tables, and **no month is stored**: what a month costs is derived on read,
so *carried over* needs no job on the 1st.

| Table | One row is |
|---|---|
| **`fixed_costs`** | a fixed cost: `name` (typed, never an account), `category` (`salary` · `rent` · `utility` · `other`), `note`, `starts_on`, `stops_on` |
| **`fixed_cost_amounts`** | its monthly amount from a month (`from_month`, a 1st) on; voidable, and naming the payment that set it, if one did |
| **`fixed_cost_settlements`** | one month settled at a figure; voidable, and naming its payment, if one did |
| **`fixed_cost_payments`** | a payment's link to the expense it is, with the day it was paid (`paid_on`); insert-only |

**A month's cost** is its latest unvoided settlement, otherwise the monthly
amount in effect × the days it runs ÷ the days in the month, rounded down to the
paisa. The app never leaves a part month on that day share: the month a cost starts or stops in is settled at the figure agreed
for it, by the same call that sets the date, and the day share stays only as the
fallback every published build agrees on. `fixed_cost_month_cost` and `monthCost()` in
`src/domain/fixed-costs.ts` are held to one case table
(`src/domain/fixed-cost-cases.json`, `npm run lint:fixed-costs`).

**A payment is an expense.** The amount and the day it **counts in** are the
expense's (`business_date`); the link adds only the day it was paid, so last
month's salary paid on the 2nd counts in last month's P&L. Withdrawn, it pays
nothing; corrected, it pays the new amount. Cash always counts on the day it left
the drawer. **No payment names a month**: payments fill the oldest month's cost
first, in the order they count in, and an advance runs on into months not yet
owed. A month is **unpaid** once it has ended with part of its cost uncovered.

Every child carries `outlet_id` with a composite foreign key to its fixed cost,
so each policy is one membership test; a trigger refuses a link to another
outlet's expense. **The owner and the outlet's manager only**, on an active
account: no branch for a counter shift, a Biller or an Employee, and no delete
for anyone. Writes go through functions that take the outlet from the fixed cost
(`create_fixed_cost`, `update_fixed_cost`, `change_fixed_cost_amount`,
`stop_fixed_cost`, `settle_fixed_cost_month`, `undo_fixed_cost_payment`, and
the gate's `create_fixed_cost_v2` and `update_fixed_cost_v2`, which settle a
mid-month first month at the figure typed; `stop_fixed_cost_v3`, which closes
the cost, settling every month through the stop month and recording the final
payment, if any, on the last day, and refuses a cost already closed; and
`unstop_fixed_cost`, which voids what the stop wrote and undoes its final payment
in one transaction, keeping a first month agreed when the cost was added).
`fixed_cost_already_paid_in(id, month)` is the SQL copy of `alreadyPaidIn`: what
payments leave for a month once every earlier month is paid;
`record_fixed_cost_payment` writes the expense under the caller's own policy and
`expense_guard`, the link and what its answer records in one transaction,
recomputing the answer from what is owed and refusing one the pay sheet would not
offer. Reads: `fixed_costs_list` (everything the screens fold, one request; Overview
asks it beside `overview_month`) and
`fixed_costs_unpaid` (Needs attention).

## The archived notebook

**`archived_manual_ledger_days`** — the forty day rows the manual-ledger stopgap
(#36) accumulated while August 2026 was trading, under an explicit archive name.
`retire-the-manual-ledger` (#12) carried each counted row into a drawer
observation and each cash movement into drawer cash out, then renamed this table
rather than dropping it: a carry-over is a transformation, and a transformation
can be wrong in a way nobody notices for a month. Keeping the source costs
nothing and is the only thing that makes the carry-over checkable afterwards.

It stays in `public`, with RLS enabled, **no policy, no runtime grant** and a
`reject_mutation()` trigger, so no role can read or change it and no application
query names it. Moving forty rows into a second schema would have added a restore
path without adding protection.

## Operator restaurant mappings

**`outlet_channel_restaurants`** — `id`, `outlet_id`, `channel`, `external_ref`,
`state`, and audit timestamps. It maps an operator's restaurant reference to the
one Shawarmania outlet that owns it. `channel` identifies the operator and
`external_ref` is the operator-side restaurant identity; an enabled mapping is
the identity an automated statement reader, owner-triggered sync, or session
probe may act on.

`state` is an enum-like field with the values `enabled` and `dormant`.
**There is no boolean `enabled` column.** Dormant rows retain an old or
decommissioned identity for audit and must not trigger automated work. Edge
Functions obtain automated mappings through the generated-schema typed shared
helper, so the column/value distinction is checked before deployment.

## Alerts

**`alerts`** — `id`, `outlet_id`, `raised_by`, `subject`, `message`, `category` (`inventory` | `equipment` | `cash_mismatch` | `employee` | `supplier` | `other`), `priority` (`low` | `normal` | `high` | `urgent`), `status` (`open` | `acknowledged` | `resolved` | `closed`), `created_at`.

**`alert_responses`** — `id`, `alert_id`, `responder_profile_id`, `message`, `created_at`.

Alerts are the one place a Franchise Admin deliberately writes data the Super Admin reads, and the only cross-role write path in the system.

## Two modelling traps in this domain

### 1. Double-counting food cost in profit and loss

Raw materials appear **twice** in the natural reading of this schema: once as an `expenses` row when stock is bought, and again as inventory `used`/`wasted` movements valued at purchase cost. Summing "all expenses" *and* "food cost" double-counts.

**The consumption basis is withdrawn, and this section describes a mode that is going away.** It matched the exact word `raw_materials`, a value of the closed category list that `expense-categories-grow-from-use` replaced with free text, so nothing a person types has matched it since. Rather than fix a matcher for a basis nobody can compute, `retire-the-manual-ledger` (#12) withdraws the consumption basis entirely, because inventory is shelved (`openspec/todos/inventory-is-shelved.md`) and there are no movements to count. The double-count this section guards against cannot occur without them. Both return together or not at all.

The P&L therefore has two explicit modes, and the UI must always say which one it is showing:

| Mode | Formula | Answers |
|---|---|---|
| **Cash basis** | `sales − all expenses` | "Did more money come in than went out?" |
| **Consumption basis** | `sales − non-raw-material expenses − inventory consumed` | "Did we make money on what we actually sold?" |

Cash basis is simpler and matches the drawer. Consumption basis is more accurate month to month, because it does not punish a period for a bulk purchase. Neither is more correct in general — but silently mixing them is always wrong.

### 2. Late writes rewriting closed periods

Offline bills can arrive after their business date has been reconciled. Any figure a human has signed off — a closed cash record, most obviously — must be **snapshotted, not recomputed**, and late arrivals must surface as exceptions rather than quietly changing history. Reports over open periods may recompute freely; reports over closed periods must not.

## Integrity checks, tested

Every check below is enforced by the schema and covered by the suites in `supabase/tests/`: pgTAP with simulated claims (`npm run test:db`) plus REST-level probes that sign seeded personas in through the real auth service (`npm run test:rls`).

- Every outlet-scoped table has an RLS policy, and the isolation suite covers it — by enumerating tables from the catalog and failing on any it cannot classify, so a new table without a test fails by name.
- `total_paise = subtotal_paise − discount_paise + tax_paise + rounding_paise` on every bill **and every order**, with `total_paise` always a whole number of rupees and never below ₹1. The rounding term exists because a percentage of an odd subtotal produces paise nobody at a counter can be handed; it is always in the business's favour and always stored rather than derived on read. **This identity is written in three places** — the check constraints, `billTotals()` and `billing_validate_totals` — and `npm run lint` fails when the shared case table in `src/domain/billing-totals-cases.json` drifts from its copy in the pgTAP suite.
- `discount_paise` equals the sum of its lines' `discount_paise` plus its own `bill_discounts` / `order_discounts` rows, enforced by a deferred constraint trigger. A menu discount rides the line it reduced, carrying the percentage that produced it; a discount on the whole bill has no line and gets a row. Each such row carries a `source` *(#62)*: `biller`, or `points` — an amount in whole rupees, value equal to amount, at most one per order or bill by partial unique index.
- A customer's points balance at an outlet is the sum of their `customer_points_entries` there, never a stored column; each row's `balance_after` is that sum after it, written under an advisory lock on (outlet, customer), and `unique (bill_id, kind)` means a bill earns, uses and is reversed once however often its command is retried.
- `line_total_paise = unit_price_paise × quantity` on every bill item.
- Every bill has exactly one `bill_public_links` row with a unique, URL-safe token, including every bill rung before the capability existed — the migration backfills them and **asserts the row counts match**, so a partial backfill aborts it whole rather than leaving some bills silently unshareable. No link operation can modify a bill, asserted by reading the bill byte for byte across a revoke, a reissue and an update.
- A menu discount's rows on the customer's receipt are grouped by the database, and `npm run lint` fails when the shared case table in `src/domain/discount-row-cases.json` drifts from its copy in the pgTAP suite — the same treatment the bill identity gets, because the grouping is a sum performed both in TypeScript for the counter's draft and in SQL for the receipt, and a divergence would show a customer different rows from the ones the till showed them.
- `(outlet_id, bill_number)` is unique, and per-outlet sequences have no gaps attributable to the client.
- An inventory item's `current_quantity` equals the sum of its movements' `quantity_delta`.
- `expected_closing_paise` matches the invariant above from its own snapshotted inputs.
- No order or bill date disagrees with what the outlet cutover implies for its
  matching order or payment timestamp.


## Sales and menu analytics

`sales_analytics_v2(uuid, date, date, text, integer, text, text)` returns bounded aggregate JSON to the owner and assigned outlet managers with an active account. The client requests `items`/2 or `sales`/N (N = 1–4). Items returns one summary per window plus captured dish aggregates and captured category aggregates for the current and previous window, each with `periodUnits` and `periodRevenue` (its units and dish revenue in every window, current first, at most four each) and, for a dish, `previousRevenue`, without delivery or hours. The client asks Items for every compared period, at least two. Sales returns zero-inclusive days and imported delivery gross, no dish/category rows, and period/hour aggregates capped at 24 × N; it never reads `bill_items`. Ranges are 1–92 days per window. Revenue is grouped by `bills.business_date`, the order's day.

`sales_analytics_series_v2(uuid, date, date, integer, text, text, text)` is the Items chart: for every dish, one dish (its menu id, or `snapshot:<name>` for a line sold without one, exactly as `sales_analytics_v2` keys it) or one captured category, it returns `{from, units[], revenue[]}`, one value per day of every window, oldest first, at most 368 of each, and `hourUnits[]`, `hourRevenue[]`: 24 Kolkata order-hour totals per window, current window first, at most 96 of each. It is read only when that subject is charted.

**One revenue's reads (#76)** share three internal functions granted to no role. `revenue_compared_windows(outlet, from, to, periods, align, cut)` returns every compared window, current first: `equal` adjacent windows, or `month`'s same day-of-month span in earlier months, clamped to a shorter month and whole for a whole month once it is over (a month whose last date is today compares like any other day of it: on 30 November, with 1–30 October, cut); the month rule itself is `revenue_month_window(from, to, back, in_progress)`, immutable, the twin of `monthBack` in `src/domain/revenue-figures.ts`, so a test can pin any date; with `cut = 'now'` and a range ending on the outlet's today, each earlier window's last date carries `cut_at`, the same time of day it is now, unless its end was clamped. `revenue_figures(outlet, from, through, cut_at, count_last_delivery)` is the one definition: settled bills' cash and UPI (each bill's tender counted only when positive, as `ledger_month_inputs` counts it) plus every channel's `revenue_paise` before commission; commission as each stated channel-day's `revenue_paise − coalesce(net_paise, revenue_paise − commission_paise)`, summed per day; waiting days where `commission_paise` is null; recorded `effective_expenses`. `overview_today(outlet)` and `overview_month(outlet)` take no date: the server's clock and the outlet's cutover decide today, and the month carries its comparison window, its cut and revenue. `sales_analytics_v2`'s last two arguments are `align` and `cut`: a period taken from window membership, comparison figures cut (each dish's and category's previous and per-window figures, and a new `totals` per window: counter, delivery and orders) while days, hours and delivery stay whole, and `cutAt`. `sales_analytics_series_v2` adds each window's cut `totals` of items and dish revenue. Commission as an expense is never stored: the Ledger folds it from `ledger_month_inputs` with `readMonthFigures`, and nothing writes an expense row for it.

**The billing day at a glance (#78)** adds two reads and nothing else. `overview_today_v2(outlet)` is `overview_today` plus `openPaise`: the outlet's orders of its current business date with `status = 'open'`, `total_paise` summed. Paid orders still being prepared are already revenue and are not in it. `billing_day_stats(outlet, business_date)` returns one outlet-day's twelve Stats figures: the day's orders as placed, updated (distinct orders with an accepted `revise_order` command), cancelled and paid; seen (distinct orders with a `kitchen_acknowledgements` row) and ready (distinct orders with a live `kitchen_readies` row, neither an undo nor undone); the two averages in whole seconds, null when there is nothing to average; and the day's bills by `void_kind` and those with a `bill_payment_corrections` row. It answers the owner and the outlet's franchise admins, as `orders_select` does. Neither is called by a build published before #78.

**Billing history reads what it shows** adds two reads and nothing else. `billing_history_bills(outlet, business_date, filter, limit, after)` is one page of the outlet-day's bills, at most 100 (the page asks for 30), sorted and filtered by the server over the whole day with #78's sort and filter passed as `jsonb`, and `matching`, how many bills the filter keeps. Each row carries what the folded card prints — number, state, `void_kind`, paid and order times, total, tender (one method or `mixed`, from `effective_bill_payments`), the effective payments, the revision, the biller's name, the till label at payment and the entry source — and no customer name or phone. Pages follow a cursor of the row's sort key (microseconds or paise) and bill number rather than an offset, so a bill paid while the reader scrolls neither repeats nor hides a row. It is security invoker, so `bills_select` decides what is seen; till labels go through `billing_event_device_labels`. `billing_day_numbers(outlet, business_date)` returns the day's figures in one read: cash and UPI from `revenue_figures` (#76's definition), the settled and total bill counts, `billing_day_stats` as it is, the day's refused `billing_commands` (by the outlet business day their `received_at` falls in, through the cutover), the outlet's newest command time whatever its day, the day's open-order count and unpaid total, and the day's till labels. It answers the owner and the outlet's franchise admins with `billing_day_stats`'s guard. Both name their bills to `effective_bill_payments` as an array: given `bill_id in (select …)` the view does not push the predicate down and reads every bill under `bills_select`, 1.1 s against 50 ms on production's busiest day. Billing history no longer reads `billing_history_day_extras`, the full `bills` select, the newest hundred `billing_commands` or the open-order count; those stay published for the builds before it.

No raw tickets, line records, identities or engagement data are returned by either. Settled bill totals and explicit business dates are authoritative; dish lines exclude packaging and bill-level discounts. No tracking table or ingestion RPC is introduced.
## Change gates

One answer per gate for the whole business, turned by the owner (see [Releases](RELEASES.md)). None of these tables is outlet-scoped except `device_health`.

**`change_gates`** — `key` (kebab-case, primary key, never reused), `code` (two characters, capitals or digits, at least one a letter), `kind` (`change` | `ops`), `title`, `on_means`, `off_means`, `change_name`, `change_number` (null when the change has no roadmap row), `enabled` (default false), `changed_at`, `changed_by`, `created_at`, `retired_at`. One row per gate ever declared, inserted only by the migration that serves it, never deleted. The words the Change gates page shows live here rather than in the code, so a phone still on an older build lists a gate it has never heard of.

**`change_gate_dependencies`** — `gate_key`, `depends_on`, both gates; no gate depends on itself and no dependency closes a loop.

**`change_gate_events`** — `gate_key`, `enabled`, `at`, `changed_by`, `reason` (at most 200 characters), `source` (`app` | `operator`). One line per turn, including each gate turned off with a gate it depends on. Append-only, even for the database owner.

**`device_health`** — one row per tablet: `device_id`, `outlet_id`, `build`, `booted_gates`, `window_seconds`, `requests`, `failed`, `slowest_ms`, `reported_at`. Overwritten each minute by the tablet itself; it holds counts and durations only.

### The invariants

- **Only the owner turns a gate**, through `set_change_gate`, which takes the authority from the caller's own token. `change_gate_force` is the same turn for the dashboard and the service role, recorded as an operator turn.
- **A gate turns on only while every gate it depends on is on**, and **turning one off turns off every gate depending on it**, at any depth, each with its own event. Turning it back on brings none of them back.
- **A retired gate reads off** and refuses a turn; a code is unique among gates not retired, so a retired gate's code may be given out again.
- **`app_change_gate(key)`** is what a gated trigger, policy or function asks: true only while the gate and everything it depends on is on.
- **A tablet writes only its own health row**: `report_device_health_v2` records through `report_device_health`, which takes the device and outlet from the tablet's session, never from its arguments. No client calls `report_device_health` itself since `fewer-requests`' contract revoked it.

## Dish ticks *(#74)*

How the counter and the kitchen work since #74. Everything here only adds to the
model above, and the counter and kitchen call only the `_v2` functions below.
It shipped behind the `dish-ticks` change gate, and `kitchen-ready`, which
depended on it, for Ready; the app retired both on 17 October 2026
(`retire-dish-ticks`). Their rows stay on in `change_gates`, and the database
functions that still ask `app_change_gate('dish-ticks')` keep reading on, until
the retirement's contract migrations set `retired_at` and drop what only the
pre-#74 counter used.

**`order_labels`** — `order_id` (primary key, references `orders`), `outlet_id`,
`label` (trimmed, 1–24 characters). One row per labelled order, written by
`create_billing_order_v2` and `revise_billing_order_v2` — a blank label deletes
the row — and embedded in the counter's order read, so a label costs no request.
RLS: select for a live counter shift at its own outlet, the outlet's Franchise
Admins and the owner; **no kitchen select**; no client write. Never copied to a
bill. **It lives only while its order is on the rail**, and is first copied to
`kept_order_labels` (see [Delivery orders](#delivery-orders-83)).
`orders_label_leaves_the_rail`,
an `after update` trigger on `orders`, deletes the label once the order is
cancelled, or paid with `prepared_at` set — every path that finishes an order, the
counter's tick, a payment, the day change — and returns at once unless
`app_change_gate('dish-ticks')`, which reads on until the contract migration.
Each `create_billing_order_v2` at an outlet first deletes the labels of every
order already off the rail, which is the sweep.

**`orders.label`** — a nullable column and its shape check, unused. The order
guard every published build's writes run through refuses any change to it, so
labels moved to their own table rather than the guard being replaced. Dropped by
the retirement's contract migration.

**`order_items.note`** — nullable, trimmed to 1–60 characters, allowed only on
`kind = 'item'` lines by check constraint, carried as an optional `note` key on
each line of the counter's create and revise commands. Carries no amount, so bill
arithmetic is unchanged; copied to no bill line. A *locked* line — ticked, or with
Ready quantity — keeps its note: a revision that changes it is accepted with the
note unchanged, so a queued edit never becomes needs-attention work. The older
create and revise functions accept the key and drop it, and a build reading
`order_items(*)` ignores the extra field.

**`order_line_preparations`** — `order_item_id` (primary key, references
`order_items` on delete cascade), `outlet_id`, `order_id`, `quantity` (the line's
quantity when it was ticked), `prepared_at`, `shift_id`, `person_id`. A line is
**ticked** while that quantity is at least its current quantity, so a quantity
raised later shows the extra unticked. Written only by `prepare_order_lines_v2`,
the idempotent `prepare_order_lines` command; an untick deletes the row; a removed
line takes its row with it. RLS: select for a live counter shift at its outlet and
its managers; no kitchen select (a kitchen learns of ticks through the board); no
client write.

**Prepared is derived from the dishes.** After applying its lines,
`prepare_order_lines_v2` sets the order's `prepared_at` to its own time and
`prepared_source` to `counter` when every item line is ticked, and clears both
when one is not and the order is open. A finished order is never reprepared by an
untick, and a tick landing on an order the day change finished replaces the
cutover with its earlier time (#69). `revise_billing_order_v2` clears an open
order's counter-set `prepared_at` when the revision leaves an item line unticked.
**An order prepared the old way reads every dish ticked.** A whole-order
`set_order_preparation`, queued by a build from before #74 and delivered since, or
the day change, sets `prepared_at` and writes no tick rows; the counter reads
every item line of a prepared order as ticked, in the server and the client.
Before an untick, `prepare_order_lines_v2` writes tick rows for the order's
untouched item lines at the order's preparation time, so unticking one dish never
unticks the rest.

**`kitchen_readies`** — `id` (client UUID, idempotent), `outlet_id`, `device_id`,
`shift_id`, `person_id`, `order_id`, `lines` (jsonb, `[{ id, quantity }]` as the
kitchen saw them), `undoes` (null, or the Ready an Undo row reverses) and `at`.
Append-only by trigger; written only by `kitchen_ready_v2` and
`kitchen_ready_undo_v2`, which need a live kitchen shift and are online-only like
ACK. A Ready is not refused for a stale version: what the kitchen saw is what it
made. A dish's **ready quantity** is the sum of its quantities over Ready rows no
Undo reverses, capped at the line's current quantity, so a quantity lowered
meanwhile is capped and one raised leaves the extra owed. **Ready answers for
ACK:** `kitchen_ready_v2` also records an acknowledgement of the order's current
version when the kitchen has none, timed just before the Ready, so the old board
and bell read a Done order as seen. RLS: select for the writing kitchen shift's
outlet and the outlet's managers; no client write.

**The reads.** `kitchen_board_v2()` returns narrow tickets with *owed*
quantity (quantity less the greater of ready and ticked), notes and ticket numbers
(*#N · n*, n one more than the kitchen's unreversed Readies of the order), and
Done receipts for Ready food not yet ticked at the counter. It judges New, Edited
and Cancelled against acknowledgements made after the tablet's latest unreversed
Ready, through its current filter, with the current tick and Ready subtracted from
both sides so a tick after an ACK stays silent. It returns no label, customer
column, price or payment fact. `counter_kitchen_marks_v2()` adds, per open order,
each item line's ready quantity (line id to quantity) and, per kitchen, a
`dishStates` entry — sent, acknowledged, ready or handed over, null where that
kitchen does not carry the order — with no dish-to-kitchen mapping, person or
time. `manager_kitchen_marks_v2(outlet)` is the same read for the owner's Orders tab,
for a named outlet, answering only the owner and that outlet's franchise admins
(those `orders_select` lets read the orders), plus `ackedLines`: per order, the
item lines every kitchen still owing them has acknowledged.
`kitchen_acknowledge_v2()` records the kitchen's full visible lines, notes
included: **acknowledgements are full snapshots**.

**`order_line_additions`** — `order_item_id` (primary key, references
`order_items`), `order_id`, `outlet_id`, `added_at`: one row per item line an edit
added to an order that already existed, written only by a trigger on
`order_items` that asks `app_change_gate('dish-ticks')`, which reads on. The rail sets each edit's
lines below a divider. Read like the ticks; no client writes it.

**Isolation.** `order_labels`, `order_line_preparations` and `kitchen_readies`
is probed in `supabase/tests/rest/dish-ticks-isolation.test.ts`, run as its own
`test:rls` phase: a counter shift, a kitchen shift and a Franchise Admin of one outlet hand-craft a
read of the other outlet's rows and receive nothing, and every client role's
direct insert, update and delete is refused.

## Delivery orders *(#83)*

`delivery-orders-are-made-not-billed`, gate `delivery-orders` (DO), retired by
`20261117020000_contract_delivery_orders`. Everything
was added by one migration, except two statements the owner agreed to: the
closed list in `billing_commands_command_type_check` gained two kinds, and
`billing_order_guard` was replaced by its previous body plus two branches.

**`outlets.delivery_offered`** — boolean, default false. Whether the counter
offers the Delivery service. Written only by `set_outlet_service_settings_v2`
(the `_v1` arguments plus `p_delivery_offered`), with the owner and that
outlet's Franchise Admins allowed as for the other service choices.

**`order_status` gains `handed_over`.** It is not `open`, so the rail, the
kitchen board, readiness and every command requiring `open` leave a handed-over
order alone without being changed. The guard admits `open → handed_over` and
back only with `app.delivery_handover` set by the two functions below, only
for an order with a `delivery_orders` row, and with nothing but the status
changing; every other write to a handed-over order is refused, *handed-over
orders are immutable*.

**`delivery_orders`** — `order_id` (primary key), `outlet_id`, `marked_at`,
and the handover's `handed_over_at`, `handed_over_by`, `handed_over_shift_id`,
`handed_over_device_id`, `handover_command_id` and `handover_prior_ticks`
(the ticks the handover added, so a take-back restores the rest), all null or
all set. One row marks an order as a delivery order. Written by
`create_billing_order_v3` and `revise_billing_order_v3`, which wrap the `_v2`
functions: with `delivery: true` in the payload the content must pass
`delivery_order_content_ok` (no service, table, customer or discount; item
lines only). `orders_delivery_is_not_paid` refuses any payment of an order with
a row.

**`hand_over_delivery_order`** — a counter command (`hand_over_delivery`):
the owning tablet's live shift, an open delivery order. It ticks whatever is
still owed — the counter offers Hand over only once every dish is ticked, but a
handover queued offline may land first — keeping each tick it replaced in
`handover_prior_ticks`, then sets the handover columns and the status. **`take_back_delivery_handover`**
(`take_back_delivery_handover`) — a reason, within a payment take-back's
window from the handover (`billing_edit_window_end`, five minutes); writes a
**`delivery_handover_takebacks`** row (the handover's facts, who took it back,
when, on which shift and tablet, why), restores the prior ticks and clears the
columns. Both are idempotent counter commands like the others.

**`kept_order_labels`** — `order_id` (primary key), `outlet_id`, `label`,
`kept_at`. `orders_label_is_kept`, before the update that takes an order off
the rail (cancelled, handed over, or paid with `prepared_at` set), copies its
label here, so `orders_label_leaves_the_rail` deleting
the live row loses nothing.

All three tables: RLS select for a live counter shift at its outlet, the
outlet's Franchise Admins and the owner; no kitchen select; no client write.

**Reads.** `kitchen_board_v3()` is `_v2` plus a `delivery` flag per order.
`overview_today_v3`, `billing_day_numbers_v2` and `billing_day_stats_v2` leave
open delivery orders out of the open, unpaid total; `billing_day_stats_v2` and
`billing_day_numbers_v2` add `deliveryStats`, the Stats figures over the
day's delivery orders alone, with handed over in place of paid. `billing_history_bills_v2` adds each bill's order label;
`billing_history_delivery_orders(outlet, day)` lists the day's handed-over
orders without money. `sales_analytics_v3` and `sales_analytics_series_v3` take
`p_scope` (`counter` | `delivery`); in delivery scope money is null and only
orders and units are answered. The app calls the new functions; the earlier
ones stay for a build from before the retirement.
