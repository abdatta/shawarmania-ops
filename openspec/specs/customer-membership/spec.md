# Customer Membership

## Purpose

Gold membership, held by a customer at one outlet and in force only there: an
append-only record of grants and revocations, each ending on the date its grant
stored, snapshotted onto every order and bill. The owner and the outlet's own
managers grant and revoke it, and a biller upgrades a customer the outlet's
spending rule has made eligible, told only yes or no. Membership changes a total
only through what its outlet has chosen for gold: the points cap, an earn rate,
and the packaging waiver. The owner reads a customer's recent activity, derived
rather than stored.

## Requirements

### Requirement: Membership is a record of grants and revocations, never a flag

Membership SHALL be stored as dated records carrying who granted or revoked it and
when. A revocation SHALL be recorded as its own fact and SHALL NOT erase the grant
it ends.

A customer's current membership SHALL be derived from those records rather than
stored as a state that has forgotten how it was reached.

A customer who is granted membership again after a revocation SHALL be reported as
a member since the most recent grant, and the earlier period SHALL remain in the
record.

#### Scenario: Membership is taken back
- **WHEN** an owner revokes a membership
- **THEN** the revocation is recorded with its actor and time, and the grant it ends remains readable

#### Scenario: A member returns
- **WHEN** a customer is granted membership again after a revocation
- **THEN** they are reported as a member since the newest grant, and the earlier spell is still recorded

#### Scenario: History is not a surface
- **WHEN** any screen presents a customer's membership
- **THEN** it presents the current state and the date it began, and no earlier spell is displayed

### Requirement: An order and a bill snapshot the membership they were rung under

An order and a bill SHALL record the customer's membership **at the order's or
bill's own outlet, as it stood at the moment of sale**, in the same way a line
snapshots its unit price. The server SHALL determine it from that outlet's
membership history at the instant the sale was rung, whenever the sale reaches
it; no client SHALL be able to set it.

> Replaces a narrower rule the design first carried, under which a sale rung
> offline for a member the tablet had never seen, and paid on the spot, recorded
> no membership because the counter did not know. Honouring that required the
> tablet to send what it knew, which meant a new command version at the money
> boundary. The owner chose the moment-of-sale rule on 2026-09-24, knowing the one
> case it changes is rare.

A bill that settles an order SHALL carry that order's membership. A revision of an
open order that names the same customer SHALL keep the membership the order was
rung under; one that names a different customer SHALL take that customer's.

Every surface presenting a member mark against an order or a bill SHALL read that
snapshot and SHALL NOT consult the live membership.

#### Scenario: Membership is revoked mid-shift
- **WHEN** a customer's membership is revoked after their order was created
- **THEN** that order and the bill it becomes still read as a member's, because that is what was true when it was rung

#### Scenario: A bill is read a year later
- **WHEN** a settled bill is opened long after the membership that produced it ended
- **THEN** it still reports the membership it was rung under, with no membership record consulted

#### Scenario: The counter is offline and knows the customer
- **WHEN** an order is rung for a member the tablet already holds while the network is unreachable
- **THEN** the mark is available from what the tablet holds, and the sale does not wait on a membership read

#### Scenario: An offline sale reaches the server hours later
- **WHEN** a sale rung offline for a customer who was a member at that moment reaches the server after the membership has ended
- **THEN** it records the membership as it stood when it was rung, and a sale rung before a grant records none

#### Scenario: A revision keeps the order's membership
- **WHEN** an open order is revised after its customer's membership was revoked, still naming that customer
- **THEN** the order keeps the membership it was rung under, so a card mid-preparation does not lose its mark

#### Scenario: A client names a membership
- **WHEN** any write to an order or a bill attempts to set its membership directly
- **THEN** the write is refused or overruled, and the recorded membership is the one the history gives

#### Scenario: Gold at another outlet
- **WHEN** a sale is rung at one outlet for a customer who is a member only at another
- **THEN** it records no membership

### Requirement: The owner reads a customer's recent activity, derived and never stored

The management customer path SHALL report, for one customer **at one outlet the
reader has chosen and may read**, how many bills they have paid and what they
have spent there **over a range of business dates the reader chooses** (the last
7, 30 or 90 days, all time, or between two dates, the last 30 days when none is
chosen) and since their first visit there, the average bill of each, when they
were last seen there and when they first bought there, their points balance
there, their membership there with the date it ends and how and by whom it was
given, the three dishes they have ordered most there, and every business day on
which a bill was rung for them there with what was paid that day.

It SHALL also report where the customer stands, on spend, visits and average
bill separately, among every customer of that outlet with a paid bill in the
chosen range: by place for the first nine, and otherwise only as the smallest of
the top 5, 10, 25 or 50 per cent that holds them, and nothing in the lower half.

One bill SHALL count as one visit. Voided bills SHALL be excluded from every count,
amount, rank and favourite. A range SHALL be read against business dates as the
outlet resolves them, never derived from a timestamp. Amounts SHALL be integer
paise.

These figures SHALL be derived at read time from bills, bill items and points
entries, under the reader's own authority. They SHALL NOT be stored on the
customer record, and no aggregate of a customer's activity SHALL be added to it.

No billing context SHALL be able to read these figures.

An active Super Admin MAY choose any outlet. A Franchise Admin MAY choose only
the outlets their assignments name.

#### Scenario: A regular is assessed
- **WHEN** an active Super Admin opens a customer at an outlet where they have paid several bills this month
- **THEN** the count, the amount and the average over the last thirty days and since their first visit, the last-seen date, the first-visit date, the balance, any membership with its end date, their three most-ordered dishes and their days with bills are reported for that outlet

#### Scenario: Another range is chosen
- **WHEN** the reader chooses figures between two business dates
- **THEN** the count, the amount and the average cover those dates alone, and the balance is unchanged

#### Scenario: A customer who stopped coming
- **WHEN** a customer's bills at the chosen outlet all fall before the chosen range
- **THEN** the range's figures report nothing and the customer has no rank, while last seen, first visit and the figures since their first visit still report

#### Scenario: A bill is voided
- **WHEN** a bill within the range is voided
- **THEN** it counts as neither a visit, nor spend, nor towards a rank or a favourite, and its day still shows a cancelled bill

#### Scenario: A top customer
- **WHEN** a customer has the third-highest spend at the outlet in the range
- **THEN** their spend is ranked third

#### Scenario: A customer among hundreds
- **WHEN** a customer's spend places them 40th of 300 customers with a bill in the range
- **THEN** their spend is reported as in the top 25 per cent, and not by place

#### Scenario: A customer in the lower half
- **WHEN** a customer's spend places them below the middle of the outlet's customers in the range
- **THEN** no rank is reported for it

#### Scenario: Nothing is cached onto the customer
- **WHEN** the figures are read
- **THEN** the customer record is unchanged and carries no visit, spend, rank or points column

#### Scenario: A manager chooses another outlet
- **WHEN** a Franchise Admin requests a customer's figures at an outlet they do not manage
- **THEN** nothing is returned

### Requirement: The owner reads a customer's bills at an outlet on their card

The management customer path SHALL offer, for the outlet it is read for, every
bill that outlet has rung for a customer, in two forms the reader switches
between: **a timeline**, one mark per business day with a bill, sized by what
was paid that day and showing a day whose every bill was cancelled as such, that
opens on the chosen range and scrolls to earlier days; and **a list**, newest
first by the moment paid and then the bill's identity, in pages in that total
order.

Choosing a day on the timeline SHALL read that day's bills, and only them, with
what each bill's summary row shows: the bill number, whether it was paid or
cancelled and how, when it was paid, who rang it and on which till, and its
total. A bill's items, payments, customer and timeline SHALL be read only when
its row is opened, and the row SHALL then show the same summary and the same
detail as Billing. The reader SHALL be able to step from a chosen day to the
day with a bill before or after it.

Every read SHALL be made under the reader's own authority over that outlet's
bills, and SHALL disclose nothing the reader could not already read in Billing.
A Franchise Admin SHALL have the same at the outlets their assignments name. No
billing context or device SHALL have it.

#### Scenario: A customer is opened
- **WHEN** a customer is opened from the list
- **THEN** their days with bills are shown as a timeline over the chosen range, and no bill's summary, items or payments are read

#### Scenario: A day is chosen
- **WHEN** the reader chooses a day on the timeline
- **THEN** that day's bills are listed as Billing's summary rows, and no other day's bills are read

#### Scenario: A bill is opened
- **WHEN** the reader opens one of those rows
- **THEN** that bill alone is read in full and shows Billing's detail

#### Scenario: A cancelled day
- **WHEN** every bill on one of the customer's days was cancelled
- **THEN** that day is marked as cancelled on the timeline, and its bills are listed and marked cancelled when it is chosen

#### Scenario: A long history
- **WHEN** a customer's days with bills span more than the chosen range
- **THEN** the timeline opens on the range and the earlier days are reached by scrolling, and the list form pages as the reader scrolls, every bill appearing exactly once

#### Scenario: A manager asks about another outlet
- **WHEN** a Franchise Admin asks for a customer's bills at an outlet their assignments do not name
- **THEN** no bill is returned

### Requirement: Membership belongs to an outlet, and carries what that outlet grants

A customer's membership SHALL be held at one outlet and SHALL be in force only
there. One person MAY be a member at one outlet and not at another.

Membership SHALL change a total only through what its outlet has chosen: the
gold points cap, a gold earn rate if the outlet set one, and the packaging waiver.
No other discount, benefit or charge SHALL be computed from it.

#### Scenario: A member at a second outlet
- **WHEN** a member of one outlet is identified at another
- **THEN** they are not a member there, and nothing of the first outlet's membership is disclosed

#### Scenario: Membership changes no other total
- **WHEN** an order is rung for a member with no points used and no packaging, at an outlet whose earn rate is the same for gold
- **THEN** its subtotal, discount and total are identical to the same order for a non-member

### Requirement: Every gold setting is also shown under Gold members, as one value

Every outlet setting that applies only to gold members SHALL be shown in its own
section of the outlet's page and again under that outlet's Gold members, and the
two SHALL be one value: a change made to either SHALL show at once in the other,
and saving from the Gold members section SHALL save it whichever section it
belongs to. While the outlet has gold off, neither copy SHALL be shown.

A setting that applies only to gold members, added by any later change, SHALL be
added under Gold members in that same change.

> Settled by the owner on 2026-09-29, when free packaging for gold members sat in
> Orders, a section above the Gold members switch, and turning gold on gave no
> sign that it had appeared. The rule is for every later gold setting too, so that
> nobody has to ask for it again.

#### Scenario: Free packaging from the Gold members section
- **WHEN** the owner switches free packaging on under Gold members and saves there
- **THEN** Orders shows it on, and it is stored

#### Scenario: Gold is switched off
- **WHEN** the owner switches gold members off
- **THEN** no gold setting shows in any section, its own or Gold members

### Requirement: A membership ends on the date its grant stored

Every grant SHALL store the date it ends, set when it is granted from its outlet's
gold duration, a whole number of months. A later change to that duration SHALL NOT
move the end of any existing grant.

A membership SHALL be in force from its grant until the earlier of its revocation
and its end. A customer SHALL hold at most one membership in force at an outlet at
once. When one ends, a new grant MAY begin.

Every outlet SHALL have a gold duration, six months unless changed, set by the
owner or the outlet's managers.

#### Scenario: Gold lapses
- **WHEN** a membership's stored end passes
- **THEN** the customer is no longer a member there, with nothing written, and a sale afterwards records no membership

#### Scenario: The duration changes
- **WHEN** an outlet shortens its gold duration from six months to three
- **THEN** existing members keep the end dates their grants stored

#### Scenario: A second grant while one is in force
- **WHEN** a grant is attempted for a customer already a member at that outlet
- **THEN** no second membership is written

### Requirement: Eligibility is derived from this outlet's paid bills and disclosed only as yes or no

A customer SHALL be eligible for gold at an outlet when that outlet has gold and
lets billers grant it, the customer is not a member there, and their settled
bills at that outlet, whose business dates fall within the last thirty business
dates counted back from its current business date, total **at least** the
outlet's threshold. What counts
SHALL be each bill's total as paid; voided bills SHALL count for nothing. A bill
SHALL count from the moment the server has it.

Whether an outlet has gold members at all, whether its billers may grant gold,
and its monthly threshold in whole rupees SHALL be that outlet's own settings,
off for every outlet until the owner or the outlet's managers turn them on. The
thirty-day window SHALL NOT be a setting. Where an outlet has gold off, nobody
SHALL be gold there, no grant SHALL be accepted there, and no surface SHALL offer
anything about gold for it.

Eligibility SHALL be derived when asked and SHALL NOT be stored. A billing context
SHALL learn it only as yes or no, and SHALL NOT learn the amount, the visits or
the dates behind it.

#### Scenario: Exactly the threshold
- **WHEN** a customer's bills at an outlet with a ₹2,000 threshold over 30 days total exactly ₹2,000 within the window
- **THEN** they are eligible

#### Scenario: A bill leaves the window
- **WHEN** the oldest bill that made a customer eligible passes out of the window and the rest total less than the threshold
- **THEN** they are no longer eligible

#### Scenario: Spend at another outlet
- **WHEN** a customer's spend reaches the threshold only by counting bills at another outlet
- **THEN** they are not eligible here

### Requirement: The owner and the outlet's managers grant and revoke membership there, and a biller grants only to the eligible

An active Super Admin SHALL be able to grant and revoke membership at any outlet,
for any customer. A Franchise Admin SHALL be able to do the same at the outlets
their assignments name, for any customer those outlets have served. Neither SHALL
need the customer to be eligible.

A Biller or counter device SHALL be able to grant membership **at its own
outlet**, taken from its own authority and never from an argument, **only to a
customer eligible there at the moment of the write**, as decided by the database
and not by the tablet. It SHALL NOT be able to revoke. Every other principal SHALL
be refused, including by a hand-crafted request carrying a valid session.

A grant SHALL record who made it, how (by management or at the counter), and at
the counter which device. Revocation SHALL record who made it. Granting at the
counter SHALL be confirmed before it takes effect. Granting and revoking by
management SHALL each be confirmed in the same way as each other.

#### Scenario: A biller grants to an eligible customer
- **WHEN** a biller confirms Upgrade to Gold for a customer eligible at their outlet
- **THEN** a membership is written at that outlet, recording the operator, the device and that it was granted at the counter

#### Scenario: A biller's hand-crafted grant for an ineligible customer
- **WHEN** a counter device sends a grant for a customer below the threshold
- **THEN** the database refuses it and nothing is written

#### Scenario: A biller tries to revoke
- **WHEN** a Biller or counter device calls the revoke path with a valid session
- **THEN** the request is refused and the membership is unchanged

#### Scenario: A manager changes a customer another outlet also serves
- **WHEN** a Franchise Admin grants gold at their outlet to a customer another outlet has also served
- **THEN** the membership is written at their outlet only

#### Scenario: A manager reaches another outlet
- **WHEN** a Franchise Admin grants or revokes at an outlet they do not manage
- **THEN** the request is refused and nothing is written

#### Scenario: A double tap at the counter
- **WHEN** a counter grant is sent twice for the same customer
- **THEN** one membership exists, and the second call reports the same outcome as the first

### Requirement: The counter is told membership, balance and eligibility at its own outlet, and nothing else

A billing context SHALL learn, for an identified customer and for its own outlet
only, whether they are a member, their points balance, and whether they are
eligible for gold. It SHALL NOT learn when a membership began or ends, who granted
it, whether it was ever revoked, anything about another outlet, or any spend or
visit figure.

The mark SHALL appear beside the identified customer on the composer, on the
match and on the partial-number suggestion inside the customer dialog, on the
order's card in the preparation pipeline, on the open-order card and on the shift
bill list. The balance SHALL appear with the identified customer in the customer
dialog, and the points the bill can take SHALL appear on the control that uses
them. An eligible customer SHALL be marked eligible, with the control to upgrade
them to Gold.

The same mark SHALL appear on an order's and a bill's detail in Billing history
for the roles that already read that history, read from the order's or bill's own
snapshot, with no date, actor or figure.

#### Scenario: A member is identified at the till
- **WHEN** a biller identifies a customer who is a member here
- **THEN** the mark and their balance here are shown, and no date, actor, history or spend accompanies them

#### Scenario: An eligible customer is identified
- **WHEN** a biller identifies a customer eligible here
- **THEN** they are marked eligible and the control to upgrade them to Gold is offered, with no amount beside it

#### Scenario: The till asks for more
- **WHEN** a billing context requests membership, spend or visit detail beyond these three
- **THEN** no such path exists and nothing further is disclosed

### Requirement: The owner finds customers in one list they sort and filter, and corrects a name in place

The management customer path SHALL work **at one outlet the reader has chosen and
may read**, chosen with the remembered outlet selection every outlet-scoped
surface shares, and SHALL present every customer that outlet has served as one
list, with each customer's points balance there, what they spent there over the
chosen range, and the figure the list is ordered by.

The list SHALL be ordered by the reader's choice of last visit, visits, spend,
points, average bill, first visit, or, while only members are shown, the date
their membership began, each either way, and SHALL be delivered in pages of
twenty in a total order, so consecutive pages neither repeat nor omit a customer
while the list is unchanged; a customer with no value for the order SHALL come
last either way.

The list SHALL be narrowed by any combination of: membership there (members, or
everybody who is not one); when they last bought there (within or not within a
number of days, or on some day between two dates and, optionally, never after
the second); spend and visits over the chosen range at or above a floor, or
visits at most one; whether they hold points there; and, for an active Super
Admin only, whether and when a campaign last reached them. These SHALL include
every narrowing a campaign's audience offers.

It SHALL also be narrowed by any part of the saved name of three or more
characters, ignoring case, or by three or more digits appearing anywhere in the
number, matched as the owner's search has matched since #57, customers whose
name contains the query ranked before those whose name contains its characters
in order with gaps, each in the chosen order.

Every figure and ordering SHALL be derived at read time and SHALL NOT be stored.
A customer the chosen outlet has not served SHALL be indistinguishable, there,
from one who does not exist. No billing context or device SHALL have the list
or any other list of customers.

An active Super Admin SHALL be able to correct any customer's saved name. A
Franchise Admin SHALL be able to correct the name of a customer **every one of
whose orders and bills belongs to an outlet their assignments name**, evaluated at
the moment of the write, because the name is the person's at every outlet. A
correction SHALL change the saved profile only; bills and orders already
snapshotted SHALL be unchanged by it. A saved name SHALL NOT be corrected to
nothing.

A customer SHALL be presented for reading and editing without their identity
appearing in an address.

#### Scenario: The owner opens the page
- **WHEN** an active Super Admin opens the customer surface at an outlet
- **THEN** every customer the outlet has served is listed, most recently seen first, each with their points balance and their spend there over the last thirty days

#### Scenario: The owner looks for their biggest spenders
- **WHEN** the owner orders the list by spend, highest first, over all time
- **THEN** the customers who have spent most at the outlet come first

#### Scenario: The owner finds gold members by when they were made gold
- **WHEN** the owner shows members only and orders by when membership began, newest first
- **THEN** the most recently granted members come first

#### Scenario: The order is offered without members only
- **WHEN** the list is not narrowed to members
- **THEN** ordering by when membership began is not offered

#### Scenario: Customers who have not come back
- **WHEN** the owner narrows to customers who bought between two dates and not since the second
- **THEN** only customers with a paid bill in that stretch and none after it are listed

#### Scenario: Everybody a campaign could choose
- **WHEN** a set of narrowings a campaign's audience offers is chosen here with all time as the range
- **THEN** exactly the customers that audience matches at the outlet, before its stopped list, are listed

#### Scenario: The owner looks somebody up by name
- **WHEN** an active Super Admin searches with part of the saved name of a customer the outlet served, in any case
- **THEN** that customer is in the list, and narrowings in force still apply

#### Scenario: A name is half-remembered
- **WHEN** the search has letters that appear in a customer's name in order but not together
- **THEN** that customer is listed after every customer whose name contains the query exactly

#### Scenario: A query is too short
- **WHEN** fewer than three letters or three digits are typed
- **THEN** the list is not narrowed by them

#### Scenario: The list grows long
- **WHEN** the list holds more than twenty customers
- **THEN** it is delivered twenty at a time, and every customer appears exactly once across the pages

#### Scenario: A manager asks for campaign history
- **WHEN** a Franchise Admin narrows by when a campaign last reached a customer
- **THEN** the request is refused and no customer is disclosed

#### Scenario: A manager looks for another outlet's customer
- **WHEN** a Franchise Admin lists, searches for, or opens by id a customer only an outlet they do not manage has served
- **THEN** that customer is not returned, exactly as though they did not exist

#### Scenario: A manager renames a shared customer
- **WHEN** a Franchise Admin renames a customer who has been served at any outlet they do not manage
- **THEN** the request is refused and nothing is written

#### Scenario: The list is asked for from the counter
- **WHEN** a billing context requests the list
- **THEN** the request is refused and no customer is disclosed

#### Scenario: A name is cleared
- **WHEN** an active Super Admin attempts to correct a saved name to an empty one
- **THEN** the correction is refused and the saved name is unchanged

#### Scenario: A misspelt name is corrected
- **WHEN** an active Super Admin corrects a customer's name
- **THEN** the saved profile changes and every existing bill and order still reports the name it snapshotted

#### Scenario: A customer is opened
- **WHEN** an active Super Admin opens a customer from the list
- **THEN** their details are presented in place, without a navigable address identifying them
