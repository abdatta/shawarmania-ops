# Design: The Customer List Sorts, Filters and Picks

## Context

Analytics → Customers (#57, one outlet at a time since #62) has a search box,
two tabs (**Regulars**, everybody seen in the last thirty days by visits;
**Gold**, members by newest grant or recent visits), rows of name, number and a
thirty-day visit count, and a card over the page with the figures, gold, a
rename and the customer's bills (`the-card-lists-every-bill`).

The owner asked on 2026-11-25 for spend and points on the rows, for sorting and
filtering like Bills, and (after seeing a first sketch) for picking customers
to start a campaign. A prototype was built in demo mode and tried by the owner
over five days, one round of feedback at a time. **It exists**: uncommitted in
the worktree `.claude/worktrees/customers-list-prototype`, on branch
`claude/customers-list-prototype`, and its files are the starting point of the
build (see *The prototype, and what is not kept*). Every decision below is
marked with the date the owner made it.

## Sketches (as approved, phone width)

The list, default view:

```
Customers                                [Kalyani] [Kanchrapara]
┌──────────────────────────────────────┐ ┌───┐
│ 🔍 Name, or digits of their number    │ │ ⚙ │   ← Billing's Filter button
└──────────────────────────────────────┘ └───┘
198 customers · figures for last 30 days                    Select
┌──────────────────────────────────────────────────────────────┐
│ Ritika Sen ★                     Points 48 · Spent ₹2,958   ⌄ │
│ +91 90000 00101                                 Seen today    │
└──────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────┐
│ Moumta Ghosh                     Points 36 · Spent ₹3,105   ⌄ │
│ +91 90000 00104                             Seen yesterday    │
└──────────────────────────────────────────────────────────────┘
```

With filters in force, one orange line under the search, and Clear:

```
Gold · Spent ₹1,000 or more · Spent, highest                Clear
```

An opened row (gold member; a non-member shows ☆ and no chip):

```
┌──────────────────────────────────────────────────────────────┐
│ Ritika Sen ★                     Points 48 · Spent ₹2,958   ⌃ │
│ +91 90000 00101                                 Seen today    │
├──────────────────────────────────────────────────────────────┤
│ [★ Gold till 16 Apr]  🗓 Seen today                  ⊘    ✎  │
│                       RANK   LAST 30 DAYS   SINCE 16 OCT      │
│ [₹] Spent             (#2)       ₹2,958          ₹3,612        │
│ [🧾] Visits            (#2)            6               8        │
│ [⚖] Avg bill          (#1)         ₹493            ₹452        │
│ [🍴] (Lotus Biscoff Cheesecake ×3) (Classic Chicken ×2) (…)   │
│ ─────────────────────────────────────────────────────────── │
│ BILLS · 9                                      [ ●─ | ☰ ]      │
│ ┃──●──────●─────●──○──●──────●──────●                         │
│  29 Oct     5 Nov    12 Nov    19 Nov    Today                │
│                        ← Older · Tap a dot for its bill       │
└──────────────────────────────────────────────────────────────┘
```

A dot tapped: that day's bills beneath the strip, with steps either side:

```
│ ‹        Fri 21 Nov · 1 bill · 6 of 9         ›               │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ Bill 888 (Paid)  Cash · 21 Nov, 01:10 pm · by Demo Biller │ │
│ │                                              ₹458   ⌄    │ │
│ └──────────────────────────────────────────────────────────┘ │
```

The pencil pressed: the header's own name becomes the box.

```
│ [Moumita Ghosh_] ✓ ✕             Points 36 · Spent ₹3,105     │
│ +91 90000 00104                             Seen yesterday    │
```

Selecting (owner only), pinned at the top while the list scrolls:

```
┌──────────────────────────────────────────────────────────────┐
│ [▣] 2 of 198                          [📣 Campaign]  Cancel   │
└──────────────────────────────────────────────────────────────┘
[✓] ┌ Ritika Sen ★ ……… ┐
[ ] ┌ Moumta Ghosh ……… ┐
```

The sheet, top to bottom (the owner wanted Gold reachable without scrolling):

```
Show customers                                              ✕
SORT BY       [Last visit ↓] [Visits] [Spent] [Points] [Avg bill]
              [First visit] ([Gold since] with Members: Gold)
FIGURES FOR   [Last 7 days] [Last 30 days] [Last 90 days] [All time]
              [Between dates] → From [ date ]  To [ date ]
MEMBERS       [Everyone] [Gold] [Not gold]
LAST VISIT    [Any time] [Last 7/30/90 days] [Not for 30/90 days]
              [Between dates] → From/To + Not back since 27 Oct  ( )
SPENT · LAST 30 DAYS   [Any amount] [₹500+] [₹1,000+] [₹2,000+] [₹5,000+]
VISITS · LAST 30 DAYS  [Any number] [2+] [5+] [10+] [Only 1]
POINTS        [Any] [Has points] [No points]
SENT A CAMPAIGN  [Either way] [Never] [Not for 30 days] [Not for 90 days]
[                            Done                              ]
```

## Decisions

### D1. One list, and Bills' Filter, in place of two tabs

The Regulars and Gold tabs are replaced by one list with a search box, Billing's
Filter button (`SlidersHorizontal`, bordered orange when anything is in force)
and the summary line with **Clear** that Campaigns' picker uses. Regulars is now
*Figures for: Last 30 days, Sort by: Visits*; Gold is *Members: Gold*. The sheet
reuses Billing's `Group` and `Option` (`bill-filter-sheet.tsx`); choices apply as
tapped, **Done** closes it, as Bills does. Owner, 2026-11-25: "similar to how the
UI is for bills, where we have also added a filter recently".

*Rejected:* keeping the two tabs and adding a sort to each. Two lists with
their own sorts duplicate every control, and Gold is one filter among several,
not a second page.

### D2. The figures cover a date range, last 30 days unless changed

**Figures for** decides what Spent, Visits and Avg bill count on every row, in
the opened row's leading column, and in the Spent and Visits filters (whose
headings say so: *Spent · last 30 days*, *Spent · 28 Oct – 26 Nov*). Points are a
balance and are never windowed. It does **not** decide who is on the list:
everyone this outlet has served is, and Last visit is the filter for who came
when. A customer with no bill in the range reads *Spent ₹0* and sorts last on
Spent, which is honest. The count line says the range: *198 customers · figures
for last 30 days*.

Owner, 2026-11-25: "today I think we check the last 30 days… I don't mind if we
keep it that way. But also would be nice to keep a toggle to make it all time".
2026-11-26: "in filters can we keep date range picker which defaults to last 30
days so the places we say last 30 days can be changed to specific range of
days". Between dates opens on the last 30 days; its two calendars are Campaigns'
`Stretch` behaviour (neither passes the other; nothing ends after today).

*Rejected:* a **Last 30 days | All time** pressed pair on the page (the first
prototype round): a third choice (a custom range) did not fit it, and the owner
asked for it in the filters. *Rejected:* making the range also decide who is
listed: then "Last visit: Not for 30 days" with figures for the last 30 days
lists nobody, and the two controls fight.

### D3. Sorts, one chip each, flipping

Sorts: **Last visit** (default, newest first), **Visits**, **Spent**,
**Points**, **Avg bill**, **First visit**, and **Gold since**. Each is one chip:
a tap selects it with its first direction (always descending: newest, most,
highest), a second tap flips it, and the selected chip carries `ArrowDown` or
`ArrowUp`. The accessible name says the direction in words (*Spent, lowest
first*); the summary line says it too (*Spent, lowest*). Owner, 2026-11-26:
"combine the UI for sort by and order by… each item have an up state and a down
state with icons".

Every sort is total: ties go to the most recent visit, then the customer's id,
so paging neither repeats nor skips anybody. A customer with no value for the
key (no visit in the range for Avg bill; not gold for Gold since) sorts **last
in either direction**.

**Gold since** is offered only while Members is Gold (owner, 2026-11-28), and
the sheet says so under the chips when gold is on and the filter is not Gold:
*Pick Gold under Members to sort by Gold since*. It is what today's Gold tab
calls **Newest**, kept because billers grant gold at the counter and this is how
the owner reviews recent grants. Leaving Gold drops the sort back to Last visit.

*Rejected:* the Bills sheet's separate **Order** section (two radio buttons under
the sorts): the owner wanted the space back. *Rejected:* Gold since for
everyone: Bills' rule is that every sort exists on every row (no "cancel time"
sort, `bill-filter.ts`), and a sort most rows have no value for is noise.

### D4. The filters: a superset of Campaigns'

In the sheet's order, with the reason for the order:

| Group | Choices | Notes |
|---|---|---|
| Sort by | D3 | |
| Figures for | Last 7 / 30 / 90 days, All time, Between dates | D2 |
| Members | Everyone, Gold, Not gold | outlets with gold on; **above Last visit** so it never scrolls away when Between dates opens its calendars (owner 2026-11-29: "gold is currently much below… let's take a call") |
| Last visit | Any time, Last 7 / 30 / 90 days, Not for 30 / 90 days, Between dates (+ Not back since) | Campaigns' "Last ordered", same semantics |
| Spent · *range* | Any, ₹500 / 1,000 / 2,000 / 5,000 or more | integer paise |
| Visits · *range* | Any, 2+ / 5+ / 10+, Only 1 | |
| Points | Any, Has points, No points | outlets with points on; balance > 0 is "has" |
| Sent a campaign | Either way, Never, Not for 30 / 90 days | **owner only**: campaign data is the owner's (#85) |

Owner, 2026-11-26: "would be great if the filters here are a super set at least
of the filters in campaigns". Campaigns' Spent and Orders count all time; here
they follow the range, so with **All time** chosen every Campaigns audience can
be found here.

### D5. Search narrows the list

The search box (name, or three digits anywhere in the number; the matching
rules of `customer-search.ts`, exact and then loose) narrows the filtered,
sorted list instead of replacing it, as Campaigns' picker does. Matches are
paged like the list, exact matches before loose ones, each in the chosen order,
with the matched part bold as today (owner, 2026-09-24).

*Rejected:* keeping today's separate result block of at most twenty with a count
of the rest. That cap ("a count and never a door") existed because the lists
then showed only recent visitors and gold members; this list already pages
through everyone the outlet has served, so the cap would hide nobody the list
does not show.

### D6. A row

```
Name ★                         Points 36 · Spent ₹3,105
+91 90000 00104                          Seen yesterday
```

**Points and Spent share the top line** (owner, 2026-11-26: "those are similar
kind of things, and seen yesterday is a different thing"); the line under it is
the figure the list is sorted by: *Seen today* / *Seen yesterday* / *Seen 3 days
ago* / *Seen 12 Oct* (Last visit), *6 visits* (Visits, Spent, Points),
*Avg ₹493*, *Since 16 Oct*, *Gold 1 Nov*. That line is white when it is the sort,
grey when it is visits under a Spent or Points sort. The *Points* or *Spent*
label turns orange when it is the sort. Points are hidden at an outlet with
points off and nothing held; a negative balance is red. Spent is labelled
because a bare rupee figure could be read as an average (owner, 2026-09-24).

**"Seen" counts business days**, never hours: the prototype's hour count said
"Seen 1 days ago" for last night (owner's screenshot, 2026-11-26). A bare
"Today" was rejected as unclear (owner, 2026-11-26: "Today is not clear what is
today"). It first counted calendar days in Asia/Kolkata, and in production at
01:53 IST on 2026-11-30 the row read *Seen yesterday* above a timeline whose
last dot, the same visit, sat on *Today*. Every day the page names now comes
from one business day turning at 04:00, the outlets' cutover: the range, the
timeline, *Seen …* and *Since …* for a first visit. Gold's dates stay calendar
days, since they are not visits. The page does not read the outlet's own
cutover; if an outlet's moves off 04:00 (as the Cafe's did for Puja), these
words are off by a day for the hours between, as the range and the timeline
already were.

Packaging can be a favourite. The Cafe's menu has a ₹10 *Packaging* item under
*Add On*, which the counter rings for an extra box, and the opened row showed
it as a top-three dish for a regular. The owner kept it (2026-11-30: "ignore
packaging that's fine for now, its an extra box"); favourites are what the menu
sells, add-ons included.

### D7. An opened row: a status line, and the name edited in its header

A row opens in place, like a bill on Billing (`BillDetailTransition`, one open
at a time), onto, top to bottom: the status line (this decision), the figures
(D8), favourites (D9) and the bills (D10).

**The status line**: the gold chip (*Gold till 16 Apr*, star filled in the
member colour; *Gold* where a grant stored no end), *Seen …*, then two icon
buttons on the right: the **star** (☆ to give gold, ⊘ to take it away) and the
**pencil**. The star asks first, in the card's own `ConfirmDialog` with the
card's words; taking gold away also says who gave it (*Given at the counter by
Priya. Gold here ends now…*), which is where that fact now lives (it is also the
chip's hover title). The pencil is shown only when the reader may rename (the
card's `editable`: always the owner; a manager only for a customer served at no
other outlet).

**The pencil turns the name in the row's header into the text box** (owner,
2026-11-26: "is name really necessary again?… clicking the edit button can
directly maybe try to change the name that's on the header already"). Nothing
looks different until it is pressed. Enter or ✓ saves through the existing
rename; Esc or ✕ puts it back; the tick waits for something typed (a name is
corrected, never erased); a refusal reads in red where the number was. A save
lays the new name over the row, as the card's changes always have.

*Rejected:* the prototype's first in-row layout, the card's body inside the row
(a name row with a pencil, then *Gold until 16 Apr 2027 / Given by Demo Owner*
or *Not a gold member here* on a row of its own): two rows, the name twice,
roughly 110 px for what the status line says in 40 (owner, 2026-11-26).
*Rejected:* **Figures + Open**, a row showing only figures with an **Open**
button to today's card: the owner chose everything in the row (2026-11-26,
confirmed 2026-11-29). So the list never opens the card; the card stays only
for the gate's off path.

### D8. The figures: two plain columns, and where they rank

```
                    RANK   LAST 30 DAYS   SINCE 16 OCT
[₹]  Spent          (#2)       ₹2,958          ₹3,612
[🧾] Visits          (#2)            6               8
[⚖]  Avg bill       (Top 25%)    ₹493            ₹452
```

The leading column is the chosen range (its heading orange, its numbers bold);
the other is everything since their first visit, its heading reading *Since 16
Oct* rather than *All time* (it is the same thing, and it says when they
started). With **All time** chosen, the narrow column is the last 30 days and
the all-time column leads. Avg bill is whole rupees (rounded at display; the
paise stay integers). Each figure wears an icon badge (`IndianRupee`,
`ReceiptText`, `Scale`) in the accent tint.

**Nothing compares the two columns** (owner, 2026-11-26: "all time will just
getting bigger and bigger… what's even the point?… I'm happy to see those values
side by side"). Rejected, in the order they were tried:

- **A bar for the range's share of all time** (the first Compare): it only
  shrinks as the history grows, so it measures how long they have been coming.
- **Three other styles** (2026-11-26): *Headline* (one big Spent with a share
  bar, pills, and a visit timeline), *Icons* (badges and chips), *Rhythm* (four
  big numbers and a 20-week heat strip). Compare was kept, with the badges and
  chips of Icons folded in and the timeline moved to the bills (D10).
- **"Vs before"**: each figure's pace in the range against before it (▲ 81%,
  Steady, New). It compared with a stretch the page never showed, and "▼ 100%"
  beside ₹0 said nothing (2026-11-26).
- **A habit line** ("Every ~6 days · mostly lunchtime · Due in 2 days", with a
  gauge): "people are not… recurring like that synchronously" (2026-11-26).
- **A Points row** (balance across both columns, with a rank): a balance has no
  "last 30 days" (2026-11-26).

**Rank** compares the customer with every customer of this outlet who has a bill
in the chosen dates, on each figure separately (1 the highest), and reads
(owner, 2026-11-28, refined from "#2 of 6" and then "Rank /6" to "Rank"):

| Place | Chip | Colour |
|---|---|---|
| 1st to 9th | `#3` | orange in the top tenth (or 1st), else grey |
| within the top 5 / 10 / 25 / 50 % | `Top 5%` … `Top 50%` (smallest step that holds) | orange for 5 and 10, grey for 25 and 50 |
| the lower half, or no bill in the range | `–` | grey |

Fixed steps, because "Top 13%" beside "Top 14%" is a difference that means
nothing; the lower half shows nothing because "Top 80%" reads oddly and "Bottom
20%" reads harshly next to a customer's name. *Rejected:* a raw place among
hundreds ("#214"), which the owner doubted was useful at all (2026-11-28).

### D9. Favourite dishes

Their three most-ordered dishes here, all time, by quantity, from the item lines
of their settled bills (`kind = 'item'`, by the snapshotted `item_name`), as
chips: *Classic Chicken Shawarma ×7*. Owner, 2026-11-26: "the food they prefer…
that's a nice new addition". A dish renamed on the menu counts under each name
it was sold as; that is the snapshot rule, and acceptable here.

### D10. Bills as a timeline

Replaces the card's **See bills** inside the row. A header **BILLS · 9** (every
bill, cancelled ones included) with a two-way toggle: timeline (default) and
the plain list (the card's `BillList`, unchanged).

**The timeline**: one dot per business day with a bill, sized by what was paid
that day (8 px up to 18 px, square-root of the share of their biggest day, and
never wider than about a day and a third so neighbours touch rather than pile
up); a day whose every bill was cancelled is a hollow red ring; more than one
bill that day adds a small count. The axis runs exactly from their first billed
day (or the range's start, if earlier) to today: grey, and **orange across the
chosen dates**, with a small orange cap where the range stops short of either
end. Dates under it at a step that keeps labels apart (a day, a week, a
fortnight, a month…), the right end reading *Today*.

**It opens on the chosen dates** filling the width (last 30 days by default, so
it opens scrolled to the right end) and **scrolls sideways** for the rest,
older to the left (owner, 2026-11-26: "if we fix its width the dots may get too
crowded… make just the timeline horizontally scrollable, with the portion
visible initially without scrolling being the selected range"). All time fits
the whole history. A fade on the left edge appears once scrolled; the hint under
the strip says *← Older*, *Newer →* (when the range ends before today) and *Tap
a dot for its bill*.

**A tapped dot** opens that day's bills beneath the strip as Billing's own rows
(`ManagerBillSummary` and detail, actions included: the card's `BillList` given
those bills), with a header *Fri 21 Nov · 1 bill · 6 of 9* and **‹ ›** to step
to the visit before or after (scrolling the dot into view), because next-door
days touch and a precise tap should never be needed. Tapping the dot again
closes it.

*Rejected:* a rounded orange band behind the range: it overlapped the end dots
and the axis ran past it (owner, 2026-11-26). *Rejected:* keeping *See bills* as
the only way in: the owner wanted the bills' shape visible without a tap.

### D11. Picking customers, and starting a campaign (owner only)

**Select** (right of the count line, owner only) turns the count line into the
selection bar, **Attendance's pattern** (`SelectionBar` in
`outlet-attendance.tsx`): it takes the count line's slot so nothing jumps, and is
`sticky top-0` with the page's backing bled across the padding so rows pass
under it. It holds a tick (select all / none; part-ticked when some are), the
count (*Select all 198* before any are ticked, then *2 of 198*), **Campaign**
with the `Megaphone` icon (owner, 2026-11-29: "the campaign icon that we had
earlier looked better" than a plus), greyed until somebody is ticked, and
**Cancel**. Each row gains a tick to its left; the row itself still opens.

**Select all** ticks everybody the filters and search match, read whole from the
server (`customer_directory_browse_ids`), not only the rows loaded. **Ticks stay
through filter and search changes**, so somebody can be picked under one filter
and more under another. Changing outlet or leaving ends the selection.

**Campaign** opens New campaign (`../campaigns/new`) with
`{ ...nobodyAt(outletId), picked: { kind: 'only', ids } }` in the navigation's
state (**never the address**: a list of customer ids in a URL would sit in
history), and the composer starts from that audience instead of none. The
composer then reads its count as for any audience, so a customer on the stopped
list (STOP) is left out there and the count may be lower than the ticks.
More than 5,000 ticks is refused by the campaign as any audience is
(`marketing_audience`); the bar says so rather than opening the composer.

*Rejected:* a bar floating over the foot of the list (the prototype's first
round): it overlapped the list and the Analytics bar (owner, 2026-11-29: "weirdly
overlapping at the bottom… I would prefer it to be something at the top").
*Rejected:* handing Campaigns the filters as a live "everybody matching" audience:
Campaigns cannot express a windowed Spent, and what the owner ticked is what
they mean to send to.

### D12. The server reads (live)

Three new functions, beside the six #57 and #62 added, under the same authority
and scope (`customer_directory_require_outlet`, `app_customer_directory_outlets()`,
`customer_directory_reach`), `security definer`, `stable`, `set search_path = ''`,
revoked from `public` and `anon`, granted to `authenticated`. None is reachable
from a billing context. None stores anything.

1. **`customer_directory_browse(p_outlet uuid, p_query jsonb, p_offset integer)`**
   One page of twenty-one rows (one past the page says there is another), in the
   total order of D3, with `count(*) over ()` as `total`. `p_query` carries
   `range`, `sort`, `descending`, `lastVisit`, `spentAtLeastPaise`, `visits`,
   `points`, `gold`, `campaigns`, `search`, validated key by key as
   `marketing_audience` validates an audience: an unknown key, kind or bound is
   refused (`invalid_parameter_value`), Between dates must be ordered and end on
   or before the outlet's business date. A non-`any` `campaigns` filter from
   anybody but an owner is refused (`not_permitted`), and `last_sent_at` is null
   for a manager. Per row: `id, phone, name, is_member, member_since,
   member_until, visits_in_range, spend_in_range_paise, visits_30d,
   spend_30d_paise, visits_all, spend_all_paise, points_balance, last_seen_at,
   first_seen_at, last_sent_at, total`. One settled bill is one visit; voids
   count for nothing; ranges are business dates (`bills.business_date`) against
   the outlet's cutover (`app_business_date`), never derived from a timestamp.
   Points are the ledger's sum, null where the outlet has points off and the
   balance is nought (as `customer_directory_card`). Gold follows
   `customer_gold_spell_at` and is nothing at an outlet with gold off. Average
   for sorting is `round(spend / visits)` paise, integer. Search follows
   `customer_directory_search`'s matching, exact before loose.
2. **`customer_directory_browse_ids(p_outlet uuid, p_query jsonb)`**: every id the
   same query matches, for Select all; owner only (it exists to pick an
   audience); refuses past 5,000 (`too_many`).
3. **`customer_directory_opened(p_outlet uuid, p_customer uuid, p_range jsonb)`**:
   read once when a row opens. One row: `rank_spent, rank_visits, rank_average,
   rank_of` over the outlet's customers with a settled bill in the range;
   `favourites` (jsonb, at most three `{name, count}`); `bill_days` (jsonb, every
   business day with a bill here: `{date, bills, paise, all_cancelled}`, paise
   from settled bills only); `granted_via`, `granted_by_name`, `editable` (as the
   card computes them). A customer out of reach is not found, as everywhere.

**A tapped day's bills need no function**: the adapter reads them as
`listCustomerBills` already does, a `select` on `bills` under `bills_select`, the
same columns, with `business_date = :date`. The plain list is the card's
existing read.

**Version skew.** Every function above is new; none of the six existing
directory functions, `bills_select` or any campaign function is edited, so a
build published before this change runs exactly as it did, and the old page
(the gate's off path, and every older build) calls only what it called. The
`change_gates` row is new. Nothing writes: the on path's writes are the existing
rename, grant and revoke, and the composer's existing draft save. **Turning the
gate off** returns the old page; nothing the new page did needs undoing, because
it persisted nothing the old page cannot read. Round trip `none:`.

**RLS.** No table, column or policy is added or changed. The new functions read
across the outlet's customers the way the existing directory functions do, so
their isolation is proved the same way: pgTAP cases that a manager is refused
another outlet, that a customer only another outlet served is not found, that a
billing context and an employee are refused, and that a manager's campaign
filter is refused.

**Money.** Spend is summed integer paise; the Spent filter compares integer
paise; the average is rounded to integer paise in SQL and to whole rupees only on
screen. No float reaches a stored value.

**Offline.** None. This is the owner's online page; nothing reaches the outbox.

**Load.** Each page is one aggregate over the outlet's settled bills (the scale
`customer_directory_list` already reads, about 2,100 customers and their bills
at Cafe), plus the points ledger's sum and the membership spell. Opening a row is
one read. Nothing polls. The counter's request budget is untouched.

### D13. The demo

The prototype's mock (`createMockCustomerDirectoryAdapter`) already derives
every figure from the demo's bills: keep it, reshaped to the live split (browse
rows without ranks and favourites; an `opened` read with ranks, favourites, bill
days, gold given-by and `editable`), and the campaign sends for *Sent a
campaign*. Older visits' item lines come from `olderVisitBill`, so favourites
are the demo bills' real lines.

### D14. The gate and its toggle point

`customer-list-sorts-and-picks` (*CL*). One toggle point, in `CustomersSurface`:
on, the new list (`customers-list.tsx`); off, today's page (`CustomersToday`:
the tabs, the search and `CustomerCardDialog`), its code untouched but for the
gold hook moving, body unchanged, into `loyalty-offered.ts` for both to share.

**The list loads as a chunk of its own** (`React.lazy` behind `Suspense`, a
shimmer meanwhile). Found while building: the app ships as one chunk that sat
just under the service worker's 2 MiB precache limit, and this page tipped the
production build over it (`vite-plugin-pwa` refuses a precache asset past the
limit). Splitting this page changes nothing the counter or kitchen loads;
*rejected:* raising `workbox.maximumFileSizeToCacheInBytes`, which changes the
service worker every tablet runs, and is therefore not a change an owner page
may make. The split chunk is still precached, so the page opens offline. The
one big chunk is the next change's problem as much as this one's, and worth a
look of its own. The campaign composer's new `initialAudience`
prop needs no gate: only the on path ever passes one, and absent it the composer
is unchanged.

## The prototype, and what is not kept

Keep (made real): `src/features/customers/customers-browse.tsx`,
`customer-stats.tsx`, `customer-bill-timeline.tsx`, the `browse` types in
`adapters.ts` (reshaped per D12), the mock's `browseMatching`, the composer's
`initialAudience` and the campaign page passing it.

Not kept: the **Try a variation** panel and `useVariations` (every question it
held is decided: Everything, Gold since with the Gold filter); the **Figures +
Open** branch and the `Open` button; `CardBody`'s `inline` mode (unused once the
status line exists); the `PROTOTYPE` constant (the gate replaces it);
`vite.prototype.config.ts` and the worktree's `.claude/launch.json` (local
tooling); every `PROTOTYPE` comment; the live adapter's `not_built` refusals.

## Open questions, deliberately left open

- **Did a campaign bring them back?** ("Campaign 3 Nov → came back 5 Nov") and
  **points earned and used** per range were offered for the freed space on
  2026-11-28 and not taken; the owner chose rank. Either is a later change.
- **Stopped customers in a selection.** They can be ticked and are left out by
  the campaign. Whether the list should mark them is open.
