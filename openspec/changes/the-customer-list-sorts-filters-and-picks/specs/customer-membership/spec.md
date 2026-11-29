## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The owner finds a customer by name, by number or from two lists, and corrects a name in place

**Reason**: The owner asked on 2026-11-25 for one list they sort and filter, with
spend and points on every row (reversing #57's refusal to put money on a list),
in place of the Regulars and Gold lists and a search capped at twenty. Replaced
by *The owner finds customers in one list they sort and filter, and corrects a
name in place*, below.

**Migration**: The two lists and the capped search stay, unchanged, behind the
`customer-list-sorts-and-picks` gate's off path until its retirement; their
database functions are untouched. The new list reads new functions.

## ADDED Requirements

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
