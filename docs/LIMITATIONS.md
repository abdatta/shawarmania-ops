# Limitations

Overview monthly revenue and operating P&L stop at yesterday's business date; the first business day shows the previous full month. Delivery totals can still await sync or commission settlement and are labelled accordingly. Today’s counter sales and drawer are separate current readings. Open/Closed is tablet presence within three minutes, not opening hours or a guarantee that a person has opened a shift. Every activated non-removed tablet counts as expected, including a registered spare.

Known edges, deliberate non-features, and honest gaps. Everything here is a decision, not an oversight — and each one names what would change if it stopped being acceptable.

## A multi-outlet person with no position cannot check in

Somebody assigned to two outlets checks in from one action and the geofence
decides which shop they are at. When the phone can supply **no position at
all** — permission refused, no fix — there is nothing to decide it with, and
the app refuses rather than guessing: a day recorded at the wrong shop is worse
than a day recorded late. They are told to ask an admin, who records it as a
manual entry exactly as for any other phone that cannot check in.

Somebody assigned to **one** outlet is unaffected: their row is written with no
coordinates, the fence declines to judge it, and a manager clears it — which is
what has always happened.

## The owner reaches every drawer, and where they stood is recorded

**This section previously recorded the opposite bound, and
`cash-is-counted-not-closed` (#11) settled the question the other way.** The
history is kept because the reasoning is the point.

The old rule refused a Super Admin the cash path at an outlet they held no
assignment at, on the premise that a cash count is a claim by whoever counted the
cash. That premise is intact; **the inference was wrong.** The person who counts
the cash at these outlets *is* the owner, and requiring them to hold a Franchise
Admin assignment to record what they counted described paperwork rather than
accountability. Both Super Admins additionally had their Franchise Admin rows
*deleted* rather than ended on 2026-08-01, so the old rule left no account able to
count a drawer at either outlet — verified against production on 2026-08-26 and
again on 2026-08-27.

So a Super Admin now records a count, a collection, a spend and an adjustment at
**any** outlet, and a Franchise Admin at the outlets their live assignment names.
A Biller and an Employee are refused every drawer read and write at every outlet,
including their own, by the absence of a policy branch.

**What that costs, and it is a real cost:** every drawer record carries whether
the account was inside that outlet's geofence, evaluated by the same distance rule
attendance uses, with a reason required and stored where it was not. **Nothing is
refused for being elsewhere.** A collector who enters every count from home shows
up as a column of reasons, which is oversight a refusal would not have
produced — and which the refusal would have converted into a phone call nobody
records.

## The app records no cash movement outside a count, and the record still carries both

`the-drawer-explains-its-figures` deleted **Only Collect** and **Other Spend**
from the Cash drawer. The application therefore has no way to record a collection
on its own, and no way to record a **spend** at all.

**Neither had ever been used.** Measured on production 2026-08-29,
`drawer_cash_out` holds two rows at both outlets combined: both collections, both
attached to an observation, no standalone movement and no spend of either kind.

*Other Spend* existed for one case — drawer cash buying capital, the ₹40,000
fridge that has to reconcile the drawer without polluting a cash-basis operating
month. The owner has ruled that case out: major spending is always online, and
only small amounts are ever cash [owner, 2026-08-29]. With no case to serve it
was a control that widened the model for nobody.

**What removing them bought is not tidiness.** `In the drawer now` is four terms
— opening, plus receipts, less expenses, less cash out — and the strip beneath it
shows three. Cash out had no tile, so ₹5,000 taken between counts dropped the
headline by ₹5,000 with nothing on the card accounting for it. With no way to
create a movement outside a count, every movement belongs to one and is folded
into **Last Left** — so the three figures account for the headline *by
construction* rather than by adding a fourth tile for a term that is now always
nought.

**The record is untouched, and that is the limitation.** `drawer_cash_out` keeps
its `kind`, its positive-spend constraint, its reason requirement, its policies
and its grants; `record_drawer_cash_out` keeps its grant and its adapter method,
which nothing under `src/` calls. So a spend reaching the table by any other path
is still bound by every rule it always was, the two production rows keep reading,
and re-offering a spend when a real case turns up is a matter of adding a control
rather than writing a migration. The Ledger's month `spends` card is likewise
left in place, guarded by `spends.length > 0`: it will simply never fire, and a
card that renders nothing costs nothing while a historical spend must stay
readable.

**A collection cannot be amended, only re-counted.** `edit_drawer_observation`
corrects an observation — its counted total, its note and its counted instant.
The movement written beside it is a row on `drawer_cash_out` with no command to
amend it, so an amount collected that was typed wrong is corrected by recording
another count rather than by editing the movement. The Last Left reading says so
in words instead of offering a field that would do nothing.

## The manual ledger was a stopgap, and it is discharged

**Closed 2026-08-31 by `retire-the-manual-ledger` (#12).** The notebook (#36)
existed because billing, expenses and the drawer were not live while August 2026
was trading, and it said from the day it landed that it was designed to be
dropped. #12 dropped it: every counted day became a drawer observation carrying its date
and no time of day, every cash movement became drawer cash out, the
expense half was promoted by rename to the one `expenses` table, and the forty
source day rows survive read-only under an archive name no role may reach. The
per-outlet `billing_live_from` handover went with it — with one record of a
trading day there is nothing to hand over from.

While it stood it was no longer owner-only. `the-ledger-opens-to-the-outlet` gave
the **day record** to managers at the outlets they are assigned to, and the
**expense record** to everyone at the outlet, because the person who spends the
money was the one person who could not write it down. Staff now read only its
cash rows (`staff-see-only-what-leaves-the-drawer`; see below). What that opened, and what
it deliberately did not, is in
[Roles and permissions](ROLES_AND_PERMISSIONS.md).

Seven bounds are worth keeping, because each was a decision and most of them
outlived the notebook — the ones about expenses and the month now describe the
promoted `expenses` table, and the one about the stored opening now describes the
drawer:

- **The month's figure is a cash-basis _operating_ estimate.** Capital spending
  is not recorded here at all, by owner decision, so nothing in it accounts for
  equipment. It answers whether trading covered running costs, not where every
  rupee went. Where equipment was paid for out of the drawer it is recorded as
  cash taken out with its reason, which keeps that day's count reconciling
  without entering the month's expenses.
- **An opening is stored, never recomputed on read**, which the drawer inherited
  from the notebook. Correcting an old count therefore changes only that count.
  The price is that the chain can break — a stored opening may disagree with the
  previous count — and the surface reports that without repairing it, because a
  figure somebody counted is evidence and a recomputed one is not. The notebook's
  chain really did break in August, at both outlets, and the carry-over reported
  every break rather than tidying it away.
- **One profit basis, and only one.** The Ledger's month reports a cash-basis
  operating estimate and names the basis on screen (#52). There is no
  consumption-basis figure and there will not be one until inventory movements
  make it computable, because a named basis that returns nothing is worse than
  one basis honestly offered. No stock is valued here; raw materials are taken as
  zero on hand at the start of tracking, by owner decision.
- **The month does not say why a date recorded no sales, nor why a channel went
  quiet.** It reports how many such dates there were and names them exactly, and
  for a channel that produced no figure at all it says the channel recorded
  nothing and that no-orders and a sync that never ran cannot be told apart. Whether the
  outlet had not started billing, was closed, or could not bill is not
  distinguishable from the records the app holds, and an earlier draft of #52
  that asserted the first of those was rejected for claiming what it could not
  know. Revenue for such a date is not recoverable either: the notebook rows that
  would hold it survive only as `archived_manual_ledger_days`, deliberately with
  no policy and no runtime grant.
- **A profit figure is withheld, not zeroed, for a period with no sale on any date.**
  Profit needs both halves, and a month whose expenses are real but whose sales
  were never rung would otherwise render as a confident loss the business did not
  make.
- **No export, anywhere.** No surface produces a downloadable or shareable file
  of any figure.
- **It granted the owner no authority that survived it.** They could type cash
  figures into the notebook only because no real drawer record existed yet to
  corrupt. #11 decided its own boundary on its own merits and decided it the other
  way, so nothing there became precedent; the notebook's write path is now gone
  and no surface accepts a typed cash figure for a trading day.
- **A worked shift's own takings are not treated as confidential; history and
  aggregates are.** Owner decision, 2026-08-08, and it extends no further than
  that sentence. A staff member stands where the sales happen: the counter tablet
  is signed in and physically present, and anyone who wanted the evening's figure
  could tally the orders. So no test, wording or later feature may rest on the
  premise that the shift somebody worked is a secret this app keeps. **Any past
  day, any month's total, the other outlet and every figure net of commission
  remain confidential**, because none of them can be observed from behind a
  counter and a running total across weeks is not the same information as one
  evening's cash. The policy nevertheless refuses staff every day row, with no
  roster check: the concession is a limit on what the system may *claim*, not an
  instruction to open a hole. A later change showing staff their own shift's
  sales is therefore a product question; one showing them the month is not.
- **A fabricated cash expense is not caught by the drawer count.** An invented
  expense lowers expected cash, so the count still matches. The count catches a
  *missing* entry, never an invented one. That is inherent in granting cash
  expenses at all, so no further restriction on staff would buy anything: the
  controls are visible attribution and the withdrawal trace, and no screen should
  imply the nightly count is a check on it.
- **A credit purchase cannot be recorded at all.** Buying on terms has no
  representation here: `is_cash` is a boolean, there is no pending state and no
  settlement. This is today's behaviour rather than a regression — such a
  purchase is unrecorded now and stays unrecorded — but it means the month
  understates in the month goods arrive and overstates in the month they are paid
  for. Its own change if the owner starts buying on terms.
- **"Your own rows" means "this shift's rows" on a counter tablet, and that is
  now settled.** A staff member may correct or withdraw only expenses they
  recorded, which Row-Level Security enforces against `auth.uid()`. A tablet has
  no `auth.uid()` belonging to a person, so `counter-devices-and-offline`
  resolved the question the previous version of this entry left open: an expense
  recorded from a tablet is attributed to **the operator named on the live
  shift**, taken from the shift row and never from the request body, and the rule
  therefore means "expenses recorded while you held this counter". That is
  stronger than the arrangement this entry used to anticipate, because the shift
  names a person who confirmed it from their own phone rather than one whose name
  was picked off a grid at the counter.

**The exit was the carry-over, not the drop.** #12 had to move every recorded day
and expense row into the live records first, asserting inside its own transaction
that the carried data reproduced totals established before it ran — and that a
day's carried count, its cash out and the following opening reproduce the
notebook's own arithmetic. The rows were the value here; the surface was not.
Dropping the tables without the carry-over would not have satisfied the removal,
and the `manual-ledger` capability spec said so as a testable requirement.

## Staff see what left the drawer, including advances

A Biller, an Employee and the counter tablet read only cash expenses, so the
salaries, rent and supplier bills the owner enters by transfer are invisible to
them. Two things stay visible by decision (owner, 2026-10-01):

- **A cash salary advance from the drawer**, with its note. It is a cash
  expense like any other, and production holds a few: one of Rs 2,500 and two of
  Rs 100 by August 2026, the small ones recorded by staff themselves. Hiding them
  would take a per-category privacy setting that a freshly typed category would
  miss. Revisit if large advances start leaving the drawer.
- **Category names** in the suggestion list, such as *Salary* or *Rent*. A name
  carries no amount, row or person.

## Expense double-counting is warned about, not prevented

Typing an expense category that means aggregator commission, cash banked or an
owner drawing raises a dismissible warning. Commission already belongs in net
aggregator revenue; banking or drawing cash belongs in the day's cash movement.
The warning does not block the save because categories are deliberately free
text and a phrase cannot prove the accounting meaning of a real transaction.
Making this a guarantee would require structured transaction kinds and a single
ledger across expenses, settlements and cash movements; until those live
records exist, a hard refusal would reject legitimate entries as confidently as
it stops mistakes.

## A remembered outlet is per device and per browser profile

The outlet an outlet-scoped screen opens on is remembered for the signed-in
person, on that device, in that browser profile. It does not follow them to
another phone, does not survive clearing site data, and is deliberately not
stored server-side — it is a filter on a screen, not a setting. A browser that
refuses local storage simply defaults every time, which is what the app did
before it was remembered at all.

## A non-staff person's attendance row is reachable by day, not by person

An outlet's attendance day lists its staff, plus anybody who already carries a
record on the day shown — so a manager's own recorded arrival stays visible and
approvable where it happened. The by-person view offers **staff only**, so those
records cannot be read as a range. It is the honest trade: a pattern of days for
somebody whose days are not tracked is a pattern of nothing, and the day view is
where anybody settling one is already standing.

## Only a Super Admin may assign themselves

Self-assignment is refused for everyone except a Super Admin placing themselves
at an outlet — and nobody at all may grant themselves the owner role. The
carve-out is deliberate, on the owner's principle that **a Super Admin should
be able to do everything standalone** (2026-07-29): needing a second owner
present to perform an act is a dependency the business does not want, however
many owners exist.

It cannot widen anything — an outlet role confers less than the owner role
already does, and the last live Super Admin assignment stays unremovable — so
the worst it permits is an owner giving themselves a narrower hat than the one
they already wear.

## What a kitchen tablet still shows that it need not *(#70)*

Three cases the owner judged rare enough to accept rather than filter the kitchen to its business day (2026-10-08): an unpaid order left open overnight stays on the kitchen board until it is paid and prepared or cancelled; a counter that was offline overnight and delivers yesterday's unpaid orders in the morning puts them on the kitchen board as new; and an order taken on a till that is not in use today stays on every board until that till comes back, because only it can finish the order. Only an unacknowledged cancellation expires with its day.

## Change gates switch, they do not watch

A change gate is turned by the owner and nothing else (see [Releases](RELEASES.md)). Four things it deliberately does not do yet:

- **Nothing turns a gate off by itself.** Tablet health shows a tablet's requests climbing or failing on the gate's page, but the owner decides. An automatic switch needs thresholds learnt from real traffic first, and a wrong automatic turn mid-service is its own incident. Noted in `openspec/todos/` with the shape agreed.
- **A gate is one answer for the whole business**, never per outlet. Trying a change at one outlet first means turning it on at a quiet hour and watching that outlet's tablets. Per-outlet answers are noted for when there are outlets enough to want them.
- **There is no trying a change on one device.** A query parameter to switch a gate for one session was considered and dropped: it would be a second source of truth a tablet could carry around unnoticed. Noted for later.
- **A turn takes effect at the next free moment, not at once.** A tablet in the middle of a bill keeps the behaviour it started with; it reloads into the new answer when the page next frees up, usually within a minute or two. A tablet that is offline keeps its last answer until it reconnects.

The public site at `shawarmania.in` is a separate deployable and reads no change gate.

## A paper bill's time is what its enterer said (#77)

A sale written on paper carries the time the person entering it gave, usually
read off the sheet or the UPI app, sometimes a best guess. The database checks
that it falls inside the stated business day and no more. Analytics' by-hour
charts and the drawer's intervals place a paper bill at that time; only the
*from paper* in Billing history says it was not rung at a counter. A dish
given away is billed at ₹1, as the counter already does, because every bill
comes to at least ₹1. A paper bill earns points under the outlet's rules as
they stand when it is entered, not as they stood on the day of the sale.

## Deliberately deferred from v1

### Bills are record-only, except that a customer can now be shown one

**No receipt printing and no GST computation.** Digital receipts were the third
item here and are no longer deferred: every bill is reachable at a public URL and
the owner and a franchise admin can share it. What remains deferred is
**delivering** that link, which is [its own limitation](#a-receipt-is-sent-by-hand-54-63).

This keeps the billing screen minimal and ships the counter faster. All three extensions are anticipated in the schema so that adding them later does **not** require migrating historical bills:

- **`pricing_mode` is written on every bill** (`no_tax` in v1). When GST is enabled, old bills stay unambiguous instead of being silently reinterpreted under new rules.
- **`tax_paise` exists and is zero.** The column arrives before it is needed, not after.
- **Line items snapshot name and unit price**, so any later reprint or recomputation reflects what was actually charged.
- **Per-outlet sequential `bill_number` from day one.** A sequence cannot be retrofitted over existing rows — printing and GST both need it, and this is the one that would genuinely hurt to add late.
- **`customer_phone` is captured**, so digital receipts work later with no backfill.

**GST is stated, not charged** (#87, behind `tax-invoice`). Prices include GST,
so the counter still writes `no_tax` and adds nothing; a registered outlet's
online receipt states the GST its total includes, read from the stored total and
the outlet's registration. Its edges are deliberate: **one rate per
registration**, applied to the whole bill; **no B2B invoice** (no buyer GSTIN, no
e-invoice); **bill numbers are unique per outlet, not per GSTIN**, which is the
same thing while one outlet trades under the LLP and needs an outlet prefix on
the printed number before a second does; and **no GST report or export** — the
accountant works from the bills and the statement.

Tracked as two remaining backlog items, `bill-thermal-printing` and
`bill-gst-breakup` (now only tax added on top of a price, per-line rates and
reports), in [`openspec/todos/`](../openspec/todos/README.md).
`bill-digital-share` was promoted into #54 and deleted; what it did not answer
became `bill-receipt-delivery`.

### No partial payment in billing

Orders and bills must be paid in full, though that full total may be split across exact tender allocations such as Cash and UPI. There are no deposits, partially paid orders or manager-side payment shortcuts.

**Discounts are no longer among these limits.** A biller discounts the order in front of them, and the owner runs discounts across chosen menu categories; both are recorded beside the price rather than folded into it, and the bill rounds up to a whole rupee on its own stated line. There is no ceiling on what a biller may take off and no reason code attached to it — both were offered and declined [owner, 2026-09-03] — so what stands in place of a cap is attribution and the giveaway figure on the day and the month.

### A menu discount has no schedule

A discount is turned on and turned off; it carries no start or end date. When scheduling is wanted it must key on the outlet's **business date** rather than on `now()`, or a discount ending on the 31st misses a bill rung at 00:30 on the 1st that belongs to the 31st.

### Counter billing accepts Cash and UPI only

Billing and live expenses accept Cash or UPI. Card, Other, Swiggy and Zomato are
absent from the database payment enum. The enum was narrowed only after a
read-only production audit proved there was no aggregator history to reinterpret;
the guarded forward migration aborts rather than relabel an unexpected row. A
future payment category is added explicitly when the business adopts it.

### Paid-bill editing is tender-only for five minutes

The originating tablet may replace only a settled bill's Cash/UPI allocation,
under its still-live shift, for five minutes from the original `paid_at`. Each
change is an append-only revision under the same bill identity; editing never
restarts the deadline. Items, quantities, customer facts, totals, dates and
clocks cannot be edited. After expiry—or for any non-tender mistake—the V1 path
is an attributed manager void followed by a manual re-ring on the counter. There
is no personal-device payment command.

### Profit and loss is an estimate, not accounting

This is not a filing-grade financial report and must not be used as one. Specifically it does not model depreciation, opening and closing stock valuation properly, accruals, aggregator commission, or taxes. It answers "is this shop making money this month?" — a genuinely useful question, and a different one from what an accountant needs.

The cash-basis / consumption-basis distinction is real and the UI always states which is shown. See [Data Model](DATA_MODEL.md#two-modelling-traps-in-this-domain).

**Since One revenue (#76), three more edges of the estimate are deliberate.** A delivery day whose commission the platform has not stated yet adds no commission, so profit reads high by that amount for up to about a week; the Ledger says how many days are waiting, Overview does not. Weekly platform charges (Swiggy advertising) and tax deducted at source stay outside revenue, expenses and profit, as before. And a comparison is the same **dates**, not the same weekdays: a month to date with one more Saturday than last month's reads slightly up, less so as the month goes on. An outlet compares only with its own history, so a new outlet's first month says *No sales* for the month before.

### Bills are not complete revenue in v1

Swiggy and Zomato orders are **not rung as bills**. Zomato's revenue and
commission are read from its daily order history and weekly settlement; Swiggy's
provisional stated gross is read from timestamped Finance order detail and its
final figures from the payout annexure. Both are reconciled against operator
evidence and neither is typed. Any figure quoted from `bills` as "total sales"
understates the outlet: bills cover only Cash and UPI counter trade.

**Delivery orders carry no money (#83).** An aggregator order rung at the counter as a delivery order is handed over, never
billed, so it adds orders and units to the counter's figures in delivery scope
and nothing to revenue. Its prices are not checked against what the aggregator
charged, and a delivery order rung by mistake for a walk-in cannot be paid:
it has to be cancelled and rung again.

Hyperpure supply expenses are likewise read from Hyperpure's own statement, one
per order, and can no longer be typed. What remains not automated is a supply
purchase paid **directly** rather than through a Zomato payout — the supplier
alone knows of it, and it is entered by hand until a supplier-portal reader is
built (`openspec/todos/supply-bills-paid-outside-the-payout.md`).

**A Zomato deduction has two identities.** The robot keys a Zomato deduction on
the expense id its expenses tab shows; a payout workbook never shows that id,
only the invoice or campaign id, so an uploaded workbook keys the same deduction
differently. An upload for a week the robot has already settled writes nothing, so
the common order is safe; a week settled by upload *first* and then by the robot
could book an ad twice. Every Zomato deduction since go-live has been a Hyperpure
bill, which neither path books as an expense, so this has cost nothing yet
(`openspec/todos/one-identity-for-a-zomato-deduction.md`).

**Where Zomato's cycle-level TDS belongs is unproved.** A 27 Jul 2026 workbook
lists `TDS 194O` ₹311.24 among the week's deductions and the dashboard shows it as
a negative line; the robot assumes TDS already sits inside each order's payout.
No week since the robot went live has carried one. An uploaded workbook follows
Zomato's own formula; if the robot is wrong, the first TDS week fails its gate by
exactly that amount and says so.

#12 retired the remaining drawer/manual-day path. **There is no complete
reporting view and none is planned** — #13 `owner-console-live` would have built
one and was withdrawn (`openspec/todos/owner-console-was-withdrawn.md`). The
Ledger is where a trading day is read, and it does integrate aggregator trade;
bill history does not, so neither it nor an item-level bill report is a complete
revenue record.

### Payroll is out of scope

There is no payroll: no attendance-derived pay, no deductions, no statutory figures, no payslip. `staff-as-accounts` (#21) removed the roster's `salary_paise` by owner decision, and no account carries a salary. Attendance feeds whatever payroll process the business runs outside the app.

What a person costs a month **is** recorded, as a cost: since `fixed-costs-are-spread-over-the-month` (#79) a salary is a **fixed cost** like rent, a typed name with a monthly amount, read only by the owner and the outlet's manager, and paying it records an ordinary expense. It is deliberately not linked to the person's account or their attendance, which is the doorway to payroll. Its own limits:

- **One payment pays one fixed cost.** A day of ten salaries is ten payments, each from its own row's **Pay**.
- **No money is given back.** Paying more than is owed is an advance, a one-time extra or a new monthly amount; an advance left over when a fixed cost stops is cleared by **Stop**, never refunded.
- **P&L (Pro-rata) is a figure for now.** It exists for the current month only; a past month reads P&L, which holds every payment on the date it counts in.
- **A payment is not edited in place.** Its amount, its day and how it was paid change by **Undo** on the fixed cost's page and paying again; the Expenses page edits only its note.

### The counter does not show an item's description

Retiring the Biller's read-only Menu screen took the one thing the Counter's menu column does not carry: an item's description line — *Bestseller*, *Saaj / pita style*, *25.8g protein per 100g*. Names, prices, veg markers and availability are all on the tiles, so the question that screen existed to answer is still answered; a biller asked what is in something now asks the kitchen, as they did before the app.

This is a deliberate trade rather than an oversight: a description on a tile costs height on every tile, and with a menu long enough to need a search, that height is paid in scrolling. If it turns out to matter, the honest place for it is on the bill line or a tap on the tile, not a second page.

### Menu is per-outlet, with no shared catalogue

Each outlet owns its menu. Two outlets selling the same item means two rows. For two outlets this is fine and keeps isolation simple; at ten franchises, brand-wide menu consistency will want a master catalogue that outlets inherit from and override. Deferred until the franchise count makes it worth the complexity.

### One customer identity; points and gold belong to an outlet

Customers are business-wide since `global-customer-identity` (#32): one normalized phone is one person at either outlet. **Points and gold are a relationship between that person and one outlet** (`a-regular-earns-points-and-gold`, #62, reversing #57's business-wide gold). Each outlet chooses its own rules on its page, and every outlet starts with all of it off, billing exactly as before. Where points are on, a customer who gives their number earns on every bill they pay there, in proportion to what the bill came to before points, and may spend them on a later bill up to the outlet's cap. Gold is granted by the owner or the outlet's manager by hand, or by a biller at the counter for a customer who has paid at least the outlet's threshold there in the last thirty days, and it ends on the date its grant stored. The owner, and a manager over their own outlet's customers, read thirty days of visits and spend on a card; no counter sees any figure but the balance and a yes or no for eligibility. There is still no cross-outlet history, no marketing and no export. See [`openspec/todos/customer-loyalty-and-cross-outlet-insights.md`](../openspec/todos/customer-loyalty-and-cross-outlet-insights.md) for what waits.

What that leaves unsolved, each deliberately:

- **The phone is not verified.** Anybody who knows a customer's number can give it at the counter and earn on, or spend from, that customer's balance at that outlet. Verifying it needs an OTP to the customer's phone, which waits on DLT registration and #59; the biller reading the number back is the whole control until then. The ledger names every bill that touched a balance, so a complaint can be traced.
- **Settings are read when a bill reaches the server, not when it was rung.** An offline bill that arrives after the owner changed the earn rate earns at the new rate, because settings keep no history. It is rare — points need a phone, settings change rarely, and the counter is usually online — and the rule each bill actually earned by is stored on its ledger row, so what a bill earned is always explained.
- **A balance can go negative after a race.** Using points needs a balance the tablet has just read, but two tills (or one till that went offline after reading) can spend the same points before either lands. The server records what happened rather than refusing a paid sale; the balance goes below nought, and nothing more can be used until later bills earn it back. A points row beyond the cap is recorded the same way, beside its subtotal.
- **Deleting a customer's early ledger rows leaves later `balance_after` figures stale.** `balance_after` is a stored running figure, printed on the receipt. The balance itself is a sum and stays right; only the receipt's stored figure would disagree. This is why the Cafe's trial on 2026-09-30 uses numbers that will not be real customers (design D15).
- **Gold is honoured only where it was granted.** A gold member at one outlet is an ordinary customer at another, and pays full price for packaging there. Per outlet is what lets a franchisee fund only the benefits it granted; the cost is that *gold* means *a regular at this shop*, not a brand status.
- **What a biller's discount to a gold member cost is still unanswerable.** Points and the packaging waiver are attributable — each has its own discount source — but a discount a biller gives a member by hand is indistinguishable in the ledger from any other biller discount.
- **A tablet that has never seen a customer cannot show them as gold, or their balance, offline.** It learns both from the lookup; a customer it has identified before keeps their star and remembered balance for display, and the remembered balance cannot be spent. Upgrading to Gold at the counter is online only. The sale itself still records the membership as it stood at the moment of sale at that outlet, because the server reads that from the history when the sale lands.
- **The figures start at #56's release.** Bills were first linked to customers on 2026-09-22 and nothing earlier was backfilled, so every card and the regulars list read thin for the first month, and nobody holds points earned before an outlet switched them on.

Customer entry is optional when placing or editing an order. At outlets collecting details, payment asks for a missing number and offers one-tap Skip before tender; a number already attached is kept without asking again. Turning collection off removes entry and the payment prompt. Both customer snapshots remain nullable, with no migration or rewrite of historical data needed for this workflow.

It replaced a rule that accepted **either a name or a phone**, which measured badly: of 1840 production bills, 1754 carried a name of one or two characters and not one carried a phone. A field that accepts anything is a field that gets `Kk`.

Five consequences worth stating plainly:

- **A phone is the identity.** Somebody who gives a different number is a different customer, and a reassigned number carries the old identity with it. No merge, split or reassignment flow exists; the first real case is what should design one.
- **Several people sharing one phone are one customer.** A household ordering on one number is normal, and at launch it reads as a single identity.
- **A name can be corrected, and nothing else about a customer can be changed.** The owner corrects any name from the Customers card, and a manager one only their outlets have ever served (#57); a correction changes the profile and never a bill or order, which keep the name they snapshotted. A name cannot be erased, and no screen deletes, merges or re-numbers a customer. **The counter's one chance to give a name is the moment it first saves a number**, which is why the UI insists on one there.
- **The server links the sale, not the till.** A command carries the phone; the billing functions resolve the customer when they record it. So a tablet that was dark for a day settles into a correctly linked set of bills on drain, and two tills first using one number in the same second resolve to one row. The till never sends an id, because it cannot know one for a number it has never seen.
- **A partial number reaches this outlet's customers only.** Four digits or more suggests one person this counter has already served, with the others counted and never listed. The directory stays unbrowsable **from a counter**: there is no prefix, wildcard, list or count verb over `customers` for a till, and the business-wide lookup still takes a complete number. The owner and a manager do search and list it (#57) — the manager only over their own outlets' customers — through functions no counter role can call. The scope is what makes the shorter prefix safe — a prefix over the directory would read one franchise's customers from another's till.

**A shared directory is a franchise fact, not a technical detail.** Both outlets are owned today, so one directory is uncontroversial. Before `outlet-onboarding` (#14) puts a third-party franchisee on this schema, the franchise agreement must say that customer identity is shared brand-wide while every transaction stays the outlet's own.

## Real-world edges

### A continuously busy device defers a new build until its next launch

The app takes a new build by reloading itself, and only from a state where a
reload costs nothing. A counter tablet that is composing an order, holding
typed work, saving, or offline for the whole of a shift never reaches that
state, so it keeps the **Update** action and takes the build when it is next
launched.

This is not a regression — waiting for the next launch is exactly what every
device did before this behaviour existed — but it does mean **a fix cannot be
guaranteed to reach a busy counter within a shift**. Where that matters, the
tablet has to be reloaded deliberately, which the Update action is there to make
a one-tap job rather than a browser-menu one.

### A slow connection still holds four things

The counter shows its own saves without waiting for the server
(the-counter-shows-what-it-saved) (see [Offline And Sync](OFFLINE_AND_SYNC.md#rules-that-make-this-safe)).
Four waits on a slow connection remain, found while tracing it and each its own
change if wanted:

- **A reload waits on the server with no limit.** Opening the counter checks
  the tablet and its shift with three requests in a row, and the remembered
  shift is used only when they fail outright, never while they are merely slow.
  Every reload for a new build or a turned gate pays this.
- **A save reaches the server up to two seconds late.** The outbox sends on a
  two-second tick and is not woken by a save, so the kitchen sees an order a
  little later than it could. A send that hangs holds the queue, because
  requests carry no time limit.
- **The kitchen's ACK has no saving look.** Its ring stops at once, but the
  button stays until the server answers and the board is read again. Done
  already shows at once.
- **A returning customer waits for the lookup.** The customer dialog uses the
  customers this tablet remembers only when the lookup fails, not while it is
  slow.

### Connectivity is the browser's opinion, not a reachable backend

The decision to reload asks the browser whether it is online. That reliably
catches airplane mode and a dead adapter, which are the cases that matter for a
tablet on outlet wifi, but a captive portal or a reachable router with no route
onward reports as online. The cost of being wrong is bounded: a reload that
lands without a backend, which a biller recovers from by reconnecting, rather
than anything written or lost.

### Browser geolocation is spoofable

Attendance location can be faked with browser devtools or a mock-location app. This **raises the bar; it is not proof.** It is stated here rather than assumed away because the consequence matters: a location flag must never be treated as evidence in a dispute about someone's pay.

The planned counter-tablet check-in path would be substantially stronger — the
device is physically in the shop — but it is not built yet. Today the fallback
is a manager-entered arrival, which is explicitly an attestation and stores no
invented GPS evidence.

GPS accuracy indoors also drifts 20–100m routinely, which is why the fence is a forgiving 150 m. **Since #81 the fence decides**: a check-in measured inside it is approved with no manager, so it now proves exactly as much as a phone's reported position proves, and no more. A phone that reports a false position inside the fence is counted present; that is an accepted risk (the owner, 2026-10-25), because attendance is a convenience record rather than a control and a person not turning up is noticed by the people working beside them. An outlet that wants every day witnessed turns **Manager approves every check-in** on. Away from the fence nothing changes: the reading is evidence a manager reads, and the manager's approval is what counts the day. That approval carries the manager's own position for the same reason it carries the employee's, and it is subject to the same limitation — an approval recorded as on-site raises the bar that the manager was there, and does not prove it.

**Accuracy is recorded and displayed, and gates nothing.** A reading accurate to kilometres that happens to land inside a fence reads as on site, for a check-in and for an approval alike. Since a manager can settle a selected set in one action, one such reading now carries several approvals rather than one, which is a real amplification of an existing weakness and is accepted rather than hidden: the accuracy is stored on every decision the action wrote, so a reviewer can see it. A threshold would also change employee check-in — refusing arrivals from people standing at their own counter with a poor fix — so it belongs in its own change rather than arriving as a side effect of batching.

### One arrival deadline cannot describe two shifts

An outlet carries **one** arrival deadline, and lateness is judged against it for
everybody. A shop running a morning and an evening shift has two arrival times
and one rule to describe them, so whichever shift starts later reads as late — or
the deadline is set late enough for the evening and stops measuring the morning
at all, which is the same problem facing the other way.

This is visible in the local seed: Kanchrapara's deadline is 20:00 rather than
something tighter, so an evening arrival there does not read as late. That is a
workaround, not a design. (It now earns its keep twice over: a combined roll-call
puts two outlets' rows in one list, and a deadline that differs between them is
what proves each row is judged by its own outlet's clock.)

The fix is the same one as below — a roster knows which shift somebody was
expected on, and the deadline follows from that rather than from the outlet. Both
are recorded together in `openspec/todos/rostering-and-weekly-offs.md`.

### A day cannot be split across two outlets

A person holds **at most one attendance row per business date**, across every
outlet, enforced by a unique constraint (`attendance-one-day-per-person`, #29).
So somebody who genuinely worked a morning at Kalyani and an evening at
Kanchrapara on the same date cannot have both recorded — not from their phone,
and not by an admin typing it in either. The second write is refused by the
database, and the manual-entry sheet does not offer it.

This is deliberate rather than an oversight. The owner's account of the real case
is that a person staffed at two shops works at **one of them** on any given day
and the month is a mix; #22 had assumed otherwise, and the cost of that
assumption was a phantom absence at the other shop on every day somebody worked,
which made a month unusable for the one thing it is read for. Production had
never produced a split day.

If it is ever wanted, the way back is two migration statements (swap
`attendance_one_per_person_day` for `attendance_one_per_person_outlet_day`) plus
one module, `src/features/attendance/attendance-record.ts`, whose header records
what reversing costs. Rows written under the current rule already satisfy the old
one, so nothing needs repairing.

### A genuine day off reads as absent

Nothing in this app knows a roster. A person holding a live assignment at an outlet reads as **absent** on every surface once that outlet's arrival deadline passes with nothing recorded for them — and a weekly off is exactly that shape. The counts on the person view include it.

The answer today is for the manager to **mark the day as leave**, which a stored row always wins over the derived reading. That is a real cost: somebody has to remember, once a week, per person.

Fixing it properly is rostering — expected working days per person, which the absent reading would then be bounded by, the same way it is already bounded by the assignment window so that days before somebody joined are not painted at all. That is its own change and is deliberately not this one; adding a half-guess (assume Sundays off, assume six-day weeks) would be wrong for some outlet within a month and harder to remove than to add. Recorded in `openspec/todos/`.

### Attendance does not know the expected outlet

Assignments say where a person **may** work, not where they were scheduled today.
For multi-outlet staff the app therefore cannot recognise a wrong-outlet
check-in automatically or tell that outlet's manager it was wrong. The manager
may deny it with a reason, leave retry open (the default), or reopen a prevented
retry through an audited correction; the employee can then check in at another
live assigned outlet while that outlet still has the same business date open.

That recovery is intentionally not a scheduling system. If managers need the
app to know which outlet was expected, that belongs with the roster and shift
model, not as a second outlet flag on attendance. Until then, a denial remains
absent while the newer attempt waits, and a manager may manually correct the day
to present even though no newer employee location exists.

### A check-in that cannot be sent is reported, never queued

Attendance has no outbox. The counter has one because a biller cannot wait for
the network with a customer in front of them; an arrival is one tap on the way
in, and a queue behind it would mean a screen saying "recorded" over a row that
may never exist. So a command either reaches the database or it does not, and
when it does not the person is told which: a refusal states the rule, a lost
connection says so, and a request this app could not send at all asks them to
report it, because that last one is a defect rather than a condition of the day.

The cost is real. Where there is no signal at all, the arrival waits on the
person retrying, or on their manager recording it for them — and a manual entry
carries the manager's name rather than the employee's evidence. Whether that is
worth an offline attendance queue is its own decision, and it has not been made.

### A self check-in records database receipt, not the physical tap

For a phone self-check-in, the recorded arrival is when the database receives
the command, not the time shown by the handset or emitted by its GPS reading.
That removes a bad phone clock as a reason to refuse, future-date or backdate an
arrival, but it cannot prove when somebody physically tapped the button: a slow
location lookup or network path can make receipt later than the gesture. The
manager manual-entry and correction paths remain the deliberate attestation
escape hatch when that distinction matters.

### A brand-new order can be missing from one refresh

The counter builds each pipeline read from two sources taken a moment apart: the
tablet's outbox, then the server. That ordering is deliberate and it is what
stops a just-accepted payment falling between them, but it leaves a smaller gap
the other way. A command created *after* the outbox is read and *before* the
server answers is in neither, so a brand-new order can be absent from that one
render.

Three things keep this tolerable. The operator's own action is never in the gap,
because a command is written to the outbox before the refresh that follows it is
started; only a second tab on the same tablet can produce one. It heals on the
next read, and every mutation triggers one. And the two failures are not
equivalent: missing a new order for one frame shows less than the truth, while
the ordering it replaced showed a paid order as unpaid, which is false, and
actionable, and cost a customer a second payment on 2026-08-25.

Closing it properly means not deleting an accepted envelope until the server
read is known to carry it, which is an outbox schema change with a pruning
policy attached rather than a correction.

### A diagnostics row cannot be cleared, only outgrown

A refused command is a permanent row in the manager's Status view. Resolving it
on the originating tablet — correcting it, or discarding it with a reason —
writes a tombstone in that tablet's own storage and sends nothing, so the
manager's view has no way to learn it was handled. The row leaves only by
falling out of the hundred most recent commands for that outlet, which at
current volume is about one trading day.

The consequence is that the count is a record of what happened rather than a
list of what is outstanding, and it cannot be acknowledged. Giving refusals a
resolution the manager can see means an acknowledgement the server records,
which is a migration and a policy, not a display change.

### A badge is not a notification, and its count can be stale

The count on the Attendance tab reaches only somebody already holding the app. Nothing pushes: a manager who does not open it does not find out, and the person whose day it is finds out when they query their pay. Reaching somebody who is not looking needs a service-worker subscription, a server to hold it and a key pair to sign with, none of which exists; it is tracked in `openspec/todos/pending-approval-notification.md`.

The count is also **read on arrival rather than kept live**. It is correct when a screen is opened and again when the app is brought back to the foreground, and it may lag work that arrives while a screen sits open. That is a deliberate trade against battery on a phone that spends its day in an apron: a timer waking the radio for a number nobody is looking at is a cost paid continuously for a benefit taken occasionally. A read that fails leaves the last known number on screen rather than blanking it, because a badge that vanishes says the work is done.

The billing counter is the deliberate exception. It is a mains-powered tablet
fixed on one screen, and stale price, availability, void or cancellation state is
charged to a customer. It re-reads on foreground and also listens for Realtime
nudges, with neither path trusted as the only one and no timer polling the radio.

The manager's **Tablets** view is not another exception. It reads the counter
once on open and when **Re-read** is pressed, states that server reading time,
and then stays still. The owner may therefore be looking at a counter that has
moved since the displayed moment. That is deliberate: this is an occasional
oversight screen on a phone, not the fixed mains-powered counter where staleness
changes what a customer is charged.

### Recorded check-out history is gone

Check-out was removed in #26 (owner decision, 2026-07-31) with the cost stated: the check-out times and locations already recorded in production were dropped by the migration. A full production dump was taken and verified beforehand and lives outside the repo under the snapshot procedure, so the data exists — but no screen can show it again, and there is no down migration. Nobody had used the feature, and unused monitoring data is the kind [Security And Privacy](SECURITY_AND_PRIVACY.md) says not to keep; that is the trade, not an accident.

### An unsent billing command exists only on its tablet

The live counter stores immutable command envelopes in IndexedDB and drains them
in dependency order with one leader tab. An unacknowledged command nevertheless
exists only on its tablet. There is no
order transfer and no privileged recovery upload. A manager cancels a stranded
open order with a reason and the counter re-rings it; a destroyed tablet's
unsent pay-now sale has no recovery path.

Remote **Leave counter** has one deliberately bounded exception to the ordinary
live-shift rule: an offline tablet that has not learned of the leave can still
deliver work created afterward until another shift opens or the business day
cuts over. The bill is not guessed onto the incoming operator; it remains under
the old shift with an immutable after-departure flag and needs human manager
review if the actual operator matters. That review can qualify attribution but
cannot rewrite the bill. The system cannot infer who physically touched an
offline shared tablet, and presents `operator unknown` as the honest outcome.

### A table can be seated twice (#60)

The counter refuses a table it can see is open. It cannot see what another
tablet has not yet sent, or what its own remembered pipeline missed while it
was offline, and a payment taken back reopens an order at a table somebody may
have seated since. So two open orders can hold one table. The database accepts
the second rather than refuse a sale the room has already served, marks both as
having shared the table, and each card says which of the two it is, *1 of 2* or
*2 of 2*, until one is paid or cancelled. Sorting it out is the biller's, in the
room, which is the only place it can be sorted out. How often it happens is one
query ([Operations](OPERATIONS.md)).

### A new sale rung offline at an old price is refused

The command boundary checks a **new** line against the menu as it stands when the
command arrives: its name, and its current price. A line already on the order is
compared by identity instead, and keeps the price it was captured at. The counter
sends every line it already holds back under its stored identity, whether the
order was read from the server, is still queued on the tablet, or was paid and
taken back, and mints one only for a line the biller adds. So editing an open
order after a price change is accepted, at the prices its lines were captured at.

What is still refused is a line with **no stored identity to compare**: work a
tablet rang offline, from its persisted menu, before it heard of the change. A
new order is refused as not adding up, and every edit queued behind it with it.
The refusal is terminal: it is reported in **Needs attention** on its tablet,
where it can be discarded, since resending the same lines would be refused the
same way.

The sharp case is a **direct sale rung offline** at the old price. Its money was
taken at the counter, and its refusal leaves that money with no bill: the
command stays on its tablet in Needs attention, and discarding it would drop the
record of a real sale. Until the server can tell an old price from a wrong one, a
price change is best made when no tablet is offline. A packaging line follows the
same rule against the outlet's packaging charge (#60). The owner changing a price
while a tablet is offline is rare, which is why this is recorded rather than
engineered away for now: see
[An Offline Sale Keeps Its Price](../openspec/todos/an-offline-sale-keeps-its-price.md).

### Late bills against a closed day

A bill accepted after its payment business date was closed leaves the signed
cash snapshot unchanged. Its explicit payment clock makes the mismatch
detectable, but the exception flag, reconciliation UI, and any reopen or recovery
workflow are not built. Deliberate: a number a human signed off must never change
by itself.

### Clock skew on the counter tablet

The resume record shows the last observed server time beside the device time
when they materially disagree, but corrects neither. A rolled-back clock can
keep local UI open too long; it cannot make the server accept work outside the
real shift. A wrong device clock can still stamp a wrong creation instant, so
the warning is evidence rather than repair.

### A resumed counter fills in over several seconds

Every remembered read runs its request first and falls back to the resume record
only once the browser has given up on it, so after a cold start the menu, the
pipeline and Bills this shift arrive around seven seconds in rather than at
once — measured against the local stack. Serving the record first would be
faster and less honest: the tablet would stop trying the server it is supposed
to prefer, and a shop whose wifi is up but whose line is dead reports itself
online, so it would show yesterday's menu while the connection was fine. The
cost is a slow open, not a wrong one, and Finish Day pays it twice because it
drains and probes before it answers.

Each waiting column says so while it waits, because the wordless shimmer this
app uses everywhere else is right for a read that takes a moment and wrong for
one that takes seven seconds: three columns of silent grey blocks read as a
frozen tablet, and the recovery an operator reaches for is another force-close,
which starts the seven seconds again.

### Offline resumption cannot learn removal

A complete resume record can keep the approved counter capturing until the
earlier of shift expiry and cutover. If an admin removes the tablet during that
outage, the tablet cannot know until reconnect; every later command is refused
then and remains on the device. There is deliberately no privileged recovery
upload. This is a longer exposure window than a tab that merely stayed open,
bounded by the same shift and cutover and disclosed persistently on the tablet.

### A bill number no longer implies the order of service

Bill numbers are allocated in successful server-acceptance order, per outlet,
and remain unique, sequential and never reused. With two tablets at one outlet
that can differ from the order customers were served in, and it certainly does
when one tablet has been offline and syncs late: the earlier sale takes the
later number.

`ordered_at`, `paid_at` and their explicit business dates are what carry the
economic chronology, and every surface shows them. No surface sorts accounting
history by bill number, and none may start: orders read in `ordered_at` order
and bills in `paid_at` order.

Forcing event-time numbering was rejected in `multiple-billing-devices` because
disconnected tablets cannot agree the next number without either colliding or
renumbering later, and a renumbered bill is a bill somebody has already been
handed.

## Operational gaps

### Zomato's thirty days are measured, not stated (#88)

The *Zomato signs you out in N days* card counts thirty days from the last
accepted Zomato OTP. Zomato publishes no such figure: thirty is what three
production sign-ins showed (`OPERATIONS.md`, *Expect a Zomato sign-in once a
month*). If Zomato shortens it, the card comes late or not at all, and the first
refused read still raises the lapsed card and Reconnect, so nothing is written
wrong and the issue is still counted. A full sign-in that never asked for an OTP
would leave the old date standing and the card would come early, never late; none
has been seen. That an early sign-in on a live session starts a new thirty days is
inferred from it being a fresh OAuth sign-in, and checked on the first one. Swiggy
has no countdown: its sign-in has no measured life.

### Sign-in and activation require a connection

There is no offline password validation or cached sign-in. Opening a new
session and activating a one-time code both require a reachable authentication
backend. When no backend response arrives, the app names the connection problem
and asks the person to check the device's internet connection; it does not
mislabel that failure as a wrong username or password. A backend refusal still
uses one indistinguishable credential message.

### Receipt SMS has one automatic submission, with manual fallback (#54, #59, #63)

Every bill is reachable at a public URL from the moment the server has it.
New settled bills with a valid customer number automatically send receipt and
points by SMS through MSG91. The owner or a franchise admin can also send it by
hand, from a bill they are already looking at:

- a bill carrying the customer's number offers **Send receipt**, which opens
  WhatsApp on that number with the message typed, and the person taps Send;
- a bill without one offers **Open receipt**, which opens the receipt page;
- at the counter, a biller can **show** a customer their bill with **View
  receipt**, which sends nothing.

Providing the number opts into one receipt SMS per bill. No number, demo bills
and bills paid before activation send nothing. SMS acceptance is **Submitted**;
only a final provider report is **Delivered**. An ambiguous response becomes
**Uncertain** and is never automatically submitted again: MSG91 documents no
deduplication guarantee, so exactly-once handset delivery cannot be guaranteed.
Failures and uncertainty appear in the manager's bill Customer details. Send
receipt remains the manual WhatsApp fallback. Phone numbers are not verified;
the biller reading the number back remains the control against mistyping.

Four edges of the by-hand path, each accepted (a-receipt-goes-out-on-whatsapp):

- **A bill with a number cannot open its receipt from the bill.** A bill offers
  one receipt action, never both. So when the number is not on WhatsApp, or was
  keyed wrong, there is no Open receipt to fall back on. The cheapest escape, if
  it is ever wanted, is a *Send to someone else* that opens WhatsApp with the
  message and no number (`wa.me/?text=…`). Not built.
- **Open receipt on an installed app on Android opens a Chrome Custom Tab**, not
  full Chrome. No web app can open full Chrome directly: Chrome keeps navigation
  leaving an installed app in a Custom Tab, and an `intent://` rewrite does not
  escape it. The Custom Tab's menu offers Open in Chrome, Share, Copy link and
  the PDF download.
- **The message carries no points and no name.** The history read does not carry
  points (the receipt page shows them), and bills rung before customer
  identification carry placeholder names.
- **The counter's View receipt trusts the browser about being online.** A frame of
  another site cannot report that its load failed, so the pop-up asks
  `navigator.onLine`. On a network that claims to be online but reaches nothing,
  such as a Wi-Fi captive portal, it shows its loading spinner or a blank frame
  rather than the offline sentence.

### A receipt link cannot be recalled, only revoked (#54)

Revocation is immediate and permanent for that token, and it kills no other
bill's link. But it acts on the **link**, not on what somebody already saw: a
person who opened a receipt before it was revoked has the contents, and nothing
in any design can take that back.

This is why the page names no customer. What a wrong reader keeps is one order,
the last four digits of a number and at most a gold label (#58), and nothing
that identifies a person, which is the control that makes a leak, a forward or a
misdelivery survivable rather than a disclosure.

There is also **no expiry**, deliberately. The mechanism first assumed for
killing old links — that they would die when stale data was cleared — does not
exist, because nothing is deleted here and bills are financial records. So the
choice was a real expiry or none, and revocation won because it acts now rather
than in a year and never breaks a receipt a customer legitimately kept.

### Forgotten-password recovery requires an administrator

Every role, including Super Admin, intentionally has no self-service email
recovery yet. An associated email is already an alternate sign-in, but an
authorized Franchise Admin or Super Admin still regenerates a one-time link and
hands it over. One Super Admin can help another. If all owners are locked out,
the operator break-glass runbook restores one existing account. Automated email
recovery is deferred to
[Super Admin Email Recovery](../openspec/todos/super-admin-email-recovery.md).

There is also **no screen for changing a password one still knows, requesting
a username change, or changing one's own Super Admin account email**. Those
belong to [Self-Service Account Settings](../openspec/todos/self-service-account-settings.md);
until then another authorized admin performs supported corrections.

### Opening a counter needs your own phone, and nobody can do it for you

A shift opens only when the person named on the request types the tablet's four
digits **on their own device**. There is no fallback approver: not the outlet's
manager holding the correct code, not the owner. So a phone with a flat battery,
a phone left at home, or a phone with no mobile data means **that person cannot
open the counter**, and somebody else has to.

This was chosen deliberately over an override, and the cost is real rather than
theoretical: at 8pm on a Saturday with a queue, "my phone is dead" is not a rare
sentence. It is stated here rather than softened because whoever operates this
shop should meet it in a document rather than at the counter.

**The approval is one factor, not two.** It proves possession of that person's
phone and nothing else — no password is entered anywhere in the handshake. That
is stronger than what it replaces, because an observer behind the counter can no
longer collect a password by watching somebody type it forty times an evening,
but it is not two-factor and is not written up as though it were. A stolen,
unlocked phone can approve a shift.

**The code can be read out over the phone, and that is the documented way out of
a flat battery.** Somebody at the counter types the owner's username, telephones
them, reads the four digits aloud, and the owner taps them in from wherever they
are. Nothing secret changes hands: the code lives on the tablet's screen, belongs
to that one request, and dies with it. What it costs is that **every bill that
evening is attributed to the owner**, which is visible in the records and
correct.

This is written down as a property rather than left to be discovered, because
staff will otherwise find it during a rush and assume it is a loophole. It is
not. The code was never meant to stop a person who deliberately decides to open a
counter in their own name after a conversation; it stops the thing that actually
goes wrong, which is a card appearing on a phone and being tapped through out of
habit.

**Recovery when a phone is genuinely lost** is the path that already exists: an
admin deactivates the account, which ends every session it holds, and issues a
fresh activation link.

### A stray setup code stays usable until it expires

An outlet may hold several live setup codes at once, one per tablet being set
up, and issuing a code no longer invalidates another. That is deliberate: while
issuing supersedes, two admins setting up two tablets is a race one of them
always loses, and the loser is told only that their code is invalid.

The cost is that a code left unredeemed in somebody's hand keeps working until
it expires. That window is bounded by the ceiling the code already carries -- at
most an hour, fifteen minutes by default -- the code is single-use, it is stored
only as a hash, and redeeming it now buys a row that is not a counter until a
browser proves a session. Nothing revokes a code early; the recovery for a
mistyped label is a second code, not a cancellation.

### No automated data retention

Nothing is deleted automatically. Customer PII has no defined retention period, and attendance location data accumulates indefinitely. Both should get a retention policy before headcount or customer volume grows meaningfully. Noted in [Security And Privacy](SECURITY_AND_PRIVACY.md).

### An outlet that was ever staffed cannot be deleted

An outlet is deletable only while nothing references it. Assignments are retained as dated history when somebody leaves, so even an ended assignment still holds its foreign-key reference to the outlet. Deactivation is independent and changes nothing about those rows.

The consequence is narrow but real: staffing an outlet once makes that outlet permanently ineligible for deletion. This is deliberate. Deleting the assignment would erase where the person worked, while teaching outlet deletion to ignore ended assignments would allow the outlet row those records name to disappear. An outlet created by mistake and never staffed deletes cleanly; one that was staffed should be marked closed instead.

### No audit log

Who changed a price, voided a bill, or approved an attendance day is recorded on the affected row (`voided_by`, `approved_by`, `recorded_by`), but there is no separate immutable audit trail. Sufficient for a small trusted team; insufficient if a franchise dispute ever turns adversarial.

### Single Supabase project, single region

All outlets share one project. Fine for West Bengal. A backup and restore procedure is documented in [Operations](OPERATIONS.md), but there is no tested disaster-recovery drill until the roadmap's operations work lands.

## Seven screens were deleted, and their tables were not (#51)

The owner reviewed the app against the business as it actually runs and
concluded that four demonstration screens answer questions nobody at
Shawarmania asks. `navigation-groups-and-surface-cull` deleted them, along with
the stock surfaces that had outlived their own shelving decision. All seven had
been `demo` since the day they landed, so **no real user ever saw a navigation
entry or a reachable route for any of them.**

### What they used to answer, and what answers it now

- **Compare** — two outlets over a period, side by side. Nothing answers it as a
  single screen. The owner console shows every outlet's today at once, and the
  Ledger reads one outlet's day or month; comparing two months is done by
  reading two.
- **Profit and loss** — an estimated operating profit for a period, on a named
  basis. **Nothing answers it, and that is the decision rather than a gap.** The
  Ledger says what a day took and what it cost from recorded rows; an estimate
  on top of that is a second number to reconcile. `#12` had already withdrawn
  the consumption basis for want of stock movements, leaving one basis and no
  screen honestly able to state it.
- **Reports** — a period summarised for one outlet. The Ledger's month view is
  the surviving reading. **There is still no export of any kind**, which is
  stricter than what Reports promised, not weaker.
- **Alerts** — a thread a manager raised to the owner, with a status machine and
  responses. **Nothing reimplements it.** What an outlet is raising is read on
  Outlets, derived from rows that already exist — no tablet at the counter, a
  tablet that has not reported, a tablet holding bills it has not sent — on the
  outlet's row in the list and on its tablets' cards on its page. An alert was a sentence somebody typed, which is why it
  needed a status machine; none of these does, because each resolves itself when
  the thing it describes stops being true. The thinking is kept in
  `openspec/todos/outlet-alerts-was-withdrawn.md`.
- **Stock**, and an item's movement ledger — current quantity, low-stock
  warnings, and an append-only history. Inventory was already shelved
  (`openspec/todos/inventory-is-shelved.md`); this removed the surface that
  decision left standing. Nothing tracks stock, and nothing is planned to.

### Three tables are left standing with no reader

`inventory_movements`, `outlet_alerts` and `alert_responses` keep their schema,
their policies, their grants and their place in the isolation suite. **This is a
decision, not an oversight.** Dropping a live table is irreversible in a way
removing a screen is not, and the owner asked for the screens to go rather than
for the data to be destroyed — so the withdrawal stays reversible in the way
that actually matters: the rows were never worth much, and the schema that would
hold them is exactly as it was.

`supabase/migrations/20260726000006_inventory.sql` and
`20260726000009_alerts.sql` are untouched, as are the isolation tests that prove
a manager cannot read the other outlet's rows in either table. A later change
may retire them once the rows have been confirmed worthless, and it will carry a
down-migration when it does.

The cost of leaving them is a reader finding tables nothing queries. That is
what this section is for.

## Not planned

- Customer-facing ordering or loyalty
- Table management or printed KOT — this is a counter format, not a dine-in restaurant. The kitchen reads orders on a kitchen tablet instead (#70); it takes no action on them beyond ACK — preparation stays the counter's tick — and there are no special requests or item notes.
- Supplier and purchase-order workflows
- Multi-currency or multi-language (₹ and English only; revisit if franchises want Bengali)
- Native mobile apps — the PWA is the delivery mechanism

## A drawer boundary is only as good as a tablet's clock (#11)

The drawer's intervals are bounded by payment instants rather than business dates,
so `bills.paid_at` — a **device-claimed** timestamp — decides which side of a
22:00 count a bill falls on. It is checked only against the same device's own
command time, within 300 seconds, so a badly skewed tablet could in principle
place a payment on the wrong side of that line. A 04:00 boundary was less exposed
to this, because almost nothing is rung near it.

**Measured, the exposure is negligible.** Across all 684 settled bills in
production (2026-08-27): median `synced_at − paid_at` of 1.2 to 1.3 seconds, 95th
percentile 2.4 to 3.2 seconds, and 28 bills whose device clock ran *ahead* of the
server by at most 0.9 seconds. A boundary placed to the minute is far outside
that.

This is therefore **a stated bound rather than a guard to build**. The worst
observed lag, 14.9 hours at Kanchrapara, is delivery rather than skew — an offline
queue draining later — and that case is already handled: it raises a
reconciliation exception against the observation whose interval it fell in.
Revisit only if a future device shows minute-scale drift.

## The derived ledger is measured in round trips, not milliseconds

A day and a month are assembled from five sources with no stored row, which is
deliberate: a stored day row can disagree with its sources, and this one cannot.
The read cost is the trade, and **the cost is round trips, not database work.**

That was learned the hard way. The first measurement (#11) timed a month at 285
to 389 ms against a local stack and called it comfortable. On production on
2026-09-24 the same month took 15 to 16.5 s, and a single day 4 to 5 s: every
request from a phone costs about 300 ms whatever it asks, a day made thirteen of
them one after another, and a month about six hundred. A local stack, where a
request costs nothing, could not see any of it.

`the-ledger-reads-fast-and-keeps-its-place` moved the work to where a request is
cheap. A day reads in one round trip: every read starts at once, the drawer
balance at an instant is one server read (`ledger_drawer_balance_at`), the
payment split another (`ledger_day_takings`), and names and adjustments arrive
embedded in their rows. A month reads in one server call (`ledger_month_inputs`)
plus the two small reads it always made. The budget is **one round trip for a
day and at most two for a month**, with a month's request count independent of
its dates.

`supabase/tests/rest/zz-ledger-month-timing.test.ts` holds that budget by delaying
every request by 250 ms, so the clock measures round trips the way a phone does.
It also holds the month and each of its days equal to the paisa, since the month's
inputs are now computed in SQL and the day's in TypeScript.

**Round two, measured after the first deploy.** Opening the Ledger from inside the
app took 1.6 s, a day step 1.1–1.3 s, Billing history 1.8 s and the Drawer 4.2 s.
What remained was one round trip to ask for the outlet's cutover before anything
else, a payments view and a delivery log whose cost grew with every bill ever
rung, a second wave on the Ledger day and nine sequential reads on the Drawer. A
Ledger day is now one round trip, outlet rows are remembered for the signed-in
person and refreshed behind, and the Drawer reads in three waves.

**Round three** took Billing history and the Drawer on: each asks for its
dependent data by outlet and date instead of by the ids of an earlier read, and
partial indexes stop their near-empty reads from walking every order and bill.

If it ever stops holding, **the remedy is still never a stored day row.** The
whole point of the derived reading is that it cannot be wrong about itself.

## A screen does not borrow another screen's privileged read

Attendance opened in 8.6 to 9.7 s on production on 2026-09-25, measured in the
owner's browser, while the day it shows read in half a second. The roll-call
waited on the People list (the screen now called Team), which it used for names and assignments: that list
also asks the `admin-accounts` function for usernames, invites and state
fingerprints, and the function answered them one account after another — two
database round trips per person, sixty for thirty people, 6 to 10 s. A
revalidated session made the screen ask two or three times per open.

`attendance-reads-its-staff-directly` gave Attendance its own read of what it
shows (`listRoster`: one `profiles` read with assignments, scoped by policy), and
rewrote the function to answer in two waves whatever the number of accounts.
The rule it leaves: **a screen reads what it shows from the table that holds it**,
and reaches for a privileged function only for what the policies deliberately
keep from the client. The Team list's identifiers are exactly that; a name and
an assignment are not.

The borrowed read had a second cost that no timing shows. The Team list answers
for the accounts the reader may *manage*, which for a manager excludes anybody
who also works at another outlet — so those people were missing from that
manager's roll-call on any day they had not checked in. Who is on a roll-call is
who the reader may *see*.

**Team, after that.** The rewritten function still took 2.4 s warm on
production on 2026-09-26, against 0.55 s for a function making one database
call, and 4.5 s straight after a deploy: each call it made to the database cost
about 0.3 s and it made four in a row, and a rarely used function starts cold.
`people-shows-names-first` put the names on screen from the direct read, with
the sign-in details following, and gave the function one database call for
every account's facts after the token check. **A rarely opened screen should
not put a privileged function on its critical path**: its start-up is a cost no
change inside it can remove.
