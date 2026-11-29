# Proposal: The Customer List Sorts, Filters and Picks

> **#86** · **Model**: Opus · **Wave**: F · **Depends on**: #57
> `a-gold-member-is-a-label`, #62 `a-regular-earns-points-and-gold`, #85
> `a-campaign-goes-out-on-whatsapp` · **Gate**: with
> `customer-list-sorts-and-picks` on, Analytics → Customers is one list of an
> outlet's customers that the owner sorts and filters like Bills, each row
> showing its Points and Spent, each opening in place onto that customer's
> figures, rank, favourite dishes and a timeline of their bills, with the name
> and gold changed in place and a set of customers picked from the list starting
> a campaign; off, the page is exactly today's Regulars and Gold tabs and card

## Why

The owner reads the Customers page to decide who to make gold, to understand a
regular, and now (since #85) to pick who a campaign goes to. On 2026-11-25 they
found it hard to use: it lists who came recently and how often, but not what
each spent or what points they hold, it cannot be sorted or filtered, and every
number beyond a visit count is a card away, one person at a time. Billing's Bills
tab, by contrast, sorts and filters behind one button (`billing-day-at-a-glance`),
and Campaigns' customer picker filters by spend, visits, gold and when they last
came. The owner asked for the Customers page to work the same way, with the
amount and points on every row.

The page was built (#57) to keep money off lists on purpose ("a list ranked by
money is a league table"), and the card (`the-card-lists-every-bill`) restated
that refusal. That was a design call, never the owner's, and Campaigns already
lists customers by spend. **The owner reverses it** (2026-11-25).

Everything here was settled in a working prototype the owner tried in the demo
over 2026-11-25 to 2026-11-29, round by round. `design.md` carries each round's
decision and what lost, because the build happens without that conversation.

## What changes

All behind the gate; off is today's page untouched. Both the owner's surface and
a manager's (`owner-customers`, `admin-customers`) change, a manager's over their
own outlets as now.

**One list, sorted and filtered like Bills.** The Regulars and Gold tabs go. A
search box and Billing's Filter button sit at the top; the filters in force read
as one line under them with **Clear**. The list loads twenty at a time as it
scrolls, as now. The sheet holds, in this order:

- **Sort by**: Last visit (the default, newest first), Visits, Spent, Points,
  Avg bill, First visit, and **Gold since**, offered only while Members is Gold.
  A sort and its direction are one chip: a tap picks it, a second tap flips it,
  an arrow says which way.
- **Figures for**: Last 7 / 30 / 90 days, All time, or Between dates (two
  calendars). **Last 30 days by default.** It decides what Spent, Visits and Avg
  bill count, everywhere on the page. Points are a balance and never windowed.
- **Members**: Everyone, Gold, Not gold (outlets with gold on).
- **Last visit**: Any time, Last 7 / 30 / 90 days, Not for 30 / 90 days, or
  Between dates with **Not back since**: Campaigns' own choices.
- **Spent** and **Visits** over the chosen dates, with Campaigns' steps.
- **Points**: Any, Has points, No points (outlets with points on).
- **Sent a campaign**: Either way, Never, Not for 30 / 90 days (owner only).

Every filter Campaigns' picker has is here, so whoever Campaigns could choose,
this page can find.

**Each row.** Name (with the gold star) and number on the left. On the right,
**Points 48 · Spent ₹2,958** on one line, and on the line under it whatever the
list is sorted by: *Seen yesterday*, *6 visits*, *Avg ₹493*, *Since 16 Oct*,
*Gold 1 Nov*. The label of the figure being sorted by turns orange. Spent counts
the chosen dates.

**A row opens in place**, like a bill on Billing. Top to bottom:

- One line: the gold chip (*Gold till 16 Apr*), when they were last seen, a star
  that gives or takes gold (asking first, as the card does, and saying who gave
  it before it is taken), and a pencil that turns the name **in the row's
  header** into a text box. The name is never shown twice.
- A small table: Spent, Visits and Avg bill for the chosen dates beside the same
  since their first visit (the column reads *Since 16 Oct*), with no comparison
  between the two, and a **Rank** chip on each: **#1 to #9**, then **Top 5%, 10%,
  25% or 50%**, and a dash in the lower half.
- Their three most-ordered dishes, with counts.
- Their bills as a **timeline**: one dot per day billed, sized by what they paid
  that day, hollow red where every bill that day was cancelled; the axis orange
  across the chosen dates. It opens on those dates and scrolls sideways to older
  days. Tapping a dot opens that day's bills beneath it as Billing's own rows;
  ‹ › step visit to visit. One toggle swaps it for the plain list of bills.

The card no longer opens from this list: the opened row is the card.

**Picking customers for a campaign (owner only).** **Select** beside the count
turns the count line into Attendance's pinned selection bar: a tick to select
all (everyone the filters match, not only the rows loaded), *2 of 198*,
**Campaign** (with the campaigns megaphone) and **Cancel**. Ticks stay through
filter changes. **Campaign** opens New campaign with exactly those customers
chosen, ready to write.

## Non-goals

- **No comparison between the chosen dates and all time**, as a bar, percentage
  or arrow. All time only grows, so a share of it only shrinks; the owner
  rejected both a share bar and a "vs before" column (2026-11-26).
- **No visit-rhythm or "due in N days" line.** People do not visit a food counter
  on a schedule, and most come once or a few times (owner, 2026-11-26).
- **No points row in the figures table.** A balance has no "last 30 days"; points
  sit on the row's header beside Spent (owner, 2026-11-26).
- **No raw rank among hundreds** ("#214"): below the ninth it is a step, and the
  lower half shows nothing rather than "Bottom 20%" (owner, 2026-11-28).
- **No campaign from a manager's page**, and no campaign history in a manager's
  filters: campaigns are the owner's alone (#85).
- **No change to what a counter, kitchen or billing context can read.** Nothing
  here reaches a till.
- **No stored figures.** Every figure, rank and favourite is derived when read,
  as #57 requires; nothing is added to the customer record.
- **The card is not deleted.** It stays for the gate's off path, and is retired
  with it.

## Change gate

- **`customer-list-sorts-and-picks`** (*CL*)
  - **On:** Customers is one list you sort and filter, with Points and Spent on
    each row, rows that open in place onto the customer's figures, dishes and
    bills, and customers you can pick to start a campaign.
  - **Off:** Customers shows the Regulars and Gold tabs and opens a customer as a
    card, as today.

**Off is today.** The surface reads the gate once and renders either the new
list or today's tabs and card, whose code is left untouched. This page cannot
reach the counter or kitchen and a revert would undo it cleanly, so a gate is not
required; it is taken because the change replaces a page the owner uses
whole, and flipping between the two in seconds lets them compare and back out
without a Promote.

**What the on path persists.** Nothing new. A rename and a grant or revoke go
through the same functions the card calls; a campaign draft is saved by the
composer as any draft is. Turned off, every one of those reads as it always has.
Round trip `none:`.

## Durable documentation

Before archive: `docs/SCREENS.md` (the Customers section, rewritten: the list,
its sheet, a row, an opened row, the timeline, picking for a campaign; and
Campaigns' New campaign arriving with customers chosen), `docs/DATA_MODEL.md`
(the management customer path's row: the new reads and what each returns, and
that every figure is still derived), `docs/DEMO_MODE.md` (the Customers
walkthrough, rewritten for the list).

## Decisions taken with the owner

Recorded here because the implementing session will not have the conversation.
Every one was made in the demo, on the prototype. Reasons and rejected options
are in `design.md`.

1. **Spend and points on every row** (2026-11-25), reversing #57's "no money on a
   list".
2. **Bills' Filter button and sheet, and a superset of Campaigns' filters**
   (2026-11-25, 2026-11-26).
3. **Figures cover a date range, last 30 days unless changed**, chosen in the
   sheet (2026-11-25, 2026-11-26).
4. **Sort and direction in one chip that flips** (2026-11-26).
5. **Last visit has Between dates** (2026-11-26).
6. **Rows open in place with everything in them** ("Everything", 2026-11-26,
   confirmed 2026-11-29); the card is not opened from the list.
7. **Figures: the range and all time side by side as plain numbers** (2026-11-26),
   after four styles were tried; Compare was kept.
8. **Favourite dishes kept** (2026-11-26).
9. **Rank as #1–#9, then Top 5/10/25/50%, dash below** (2026-11-28).
10. **Points and Spent share the header's top line; what the list is sorted by
    has the line under it** (2026-11-26).
11. **Bills as a sideways-scrolling timeline that opens on the chosen dates, tap a
    dot for its bill, a toggle to the list** (2026-11-26).
12. **Name and gold on one line at the top of an opened row; the pencil edits the
    header's name; no name shown twice** (2026-11-26).
13. **Gold since as a sort, only with the Gold filter** (2026-11-28).
14. **Picking customers starts a campaign; the selection bar sits at the top like
    Attendance's, with the megaphone** (2026-11-26, 2026-11-29).
15. **Members sits high in the sheet** (2026-11-29; placed under Figures for).
