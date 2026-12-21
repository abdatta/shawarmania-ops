# Fixed Costs

## Purpose

An outlet's recurring costs — salaries, rent, utilities and others — carried over every month from a start date until a stop date, paid through expenses that only the pay action can mark as fixed, with each month's balance running until it is paid or dropped, and the unpaid share charged to the month in P&L (Pro-rata).

## Requirements

### Requirement: A fixed cost carries over every month, prorated by calendar days

An outlet SHALL hold fixed costs, each with a name, a category of **Salary**,
**Rent**, **Utility** or **Other**, a monthly amount in integer paise, a start
date, an optional stop date and an optional note. A fixed cost SHALL NOT be
linked to an account.

For each calendar month that has at least one date between its start and stop
dates inclusive, a fixed cost SHALL cost the monthly amount in effect for that
month, multiplied by those dates and divided by the days in the month, rounded
down to the paisa, unless that month has been settled, in which case it SHALL
cost the latest unvoided settlement. No month SHALL be written by a scheduled
job; every month's cost SHALL be derived on read.

A changed monthly amount SHALL apply from a chosen month on and SHALL NOT change
an earlier month. A fixed cost SHALL never be deleted: it stops, and a
settlement is voided rather than removed.

#### Scenario: A whole month carries over

- **WHEN** a ₹10,000 salary started on 1 October and nothing was entered in November
- **THEN** November costs ₹10,000

#### Scenario: Joining part-way through a month

- **WHEN** a ₹10,000 salary starts on 20 November
- **THEN** November costs ₹3,666.66 (11 of 30 days) and December ₹10,000

#### Scenario: Leaving part-way through a month

- **WHEN** a ₹31,000 salary stops on 12 December
- **THEN** December costs ₹12,000 and January costs nothing and is not listed

#### Scenario: A raise from next month

- **WHEN** the amount is changed to ₹12,000 from December during November
- **THEN** November still costs ₹10,000 and December ₹12,000

### Requirement: A fixed cost's balance runs across months, and a payment pays the oldest month owed

A fixed cost's balance SHALL be the sum of every month's cost from its start
through the current month in full, less every effective payment counted in a
month up to then. It SHALL read **To pay** with the amount above zero, **All
clear** at zero, and **Paid ahead** with the amount's magnitude below zero, and
SHALL never be shown as a negative number.

No payment SHALL store a month. Which month a payment paid SHALL be derived
first in first out, oldest month first, in the order payments count in. A month
SHALL be **unpaid** once it has ended with part of its cost not covered.

A payment SHALL count only while its expense is effective, at the expense's
current amount, so that correcting or withdrawing the expense corrects the
balance.

#### Scenario: An advance across two months

- **WHEN** a ₹10,000 salary is paid ₹15,000 in October as paid ahead
- **THEN** October reads paid, the balance reads **Paid ahead ₹5,000**, and on 1
  November it reads **To pay ₹5,000**

#### Scenario: An advance across three months

- **WHEN** a ₹10,000 salary is paid ₹30,000 in October as paid ahead
- **THEN** October, November and December are covered and nothing is owed until
  January

#### Scenario: A withdrawn payment

- **WHEN** a payment's expense is withdrawn on the Expenses page
- **THEN** the balance rises by its amount and the months it covered are owed again

### Requirement: Paying a different amount offers three choices before it saves

A payment SHALL record the amount, the date it was paid, the date it counts in,
whether it was paid from the drawer, and a note. When the amount differs from
what is owed through the month it counts in, the payment SHALL NOT save until
one of three choices is taken, and the server SHALL recompute the choice's
effect and refuse a payment whose effect it computes differently.

For less than owed: **keep the rest pending** (the default, recording nothing
more), **drop the rest just this month** (settling the month at what it has
covered), or **make the amount the new monthly amount** (that settlement, and the
amount from the next month). For more than owed: **paid ahead** (recording nothing
more), **extra just this month** (settling the month at its cost plus the
excess), or **the new monthly amount** (that settlement, and the amount from the
next month). Paid ahead SHALL be the default for Salary and Rent, extra for
Utility and Other. The new-monthly-amount choice SHALL NOT be offered where the
month is prorated. Paying exactly what is owed SHALL ask nothing.

#### Scenario: Paid less, the rest kept

- **WHEN** ₹8,000 is paid against ₹10,000 owed with the default choice
- **THEN** the balance reads **To pay ₹2,000** and the month stays unpaid after it ends

#### Scenario: Paid less, dropped

- **WHEN** ₹8,000 is paid against ₹10,000 owed and the rest is dropped
- **THEN** the month costs ₹8,000, the balance reads **All clear**, and the next month costs ₹10,000

#### Scenario: Paid more, a new monthly amount

- **WHEN** ₹12,000 is paid against ₹10,000 owed as the new monthly amount
- **THEN** the month costs ₹12,000 and every later month costs ₹12,000

#### Scenario: A prorated month withholds the new amount

- **WHEN** a payment is made in a month the fixed cost started part-way through
- **THEN** the choices offered are keep pending and drop, or paid ahead and extra

### Requirement: A payment for an earlier month counts in that month, and keeps the day it was paid

When an earlier month still has a balance and the payment is not from the drawer,
the payment SHALL count, by default, on the last day of the latest such month,
and SHALL offer to count on the day paid instead. A payment from the drawer SHALL
count on the day it was paid. The day paid SHALL be stored apart from the day it
counts in, and both SHALL be shown wherever the payment is listed with its fixed
cost.

#### Scenario: October's salary paid on 2 November

- **WHEN** a salary with October unpaid is paid by transfer on 2 November
- **THEN** it counts on 31 October, October's P&L includes it, and its listing reads
  *paid 2 Nov · counted in October*

#### Scenario: Garbage paid from the drawer

- **WHEN** a fixed cost with October unpaid is paid in cash on 2 November
- **THEN** it counts on 2 November and the drawer's expected cash falls by it then

### Requirement: A payment is an expense that only the pay action can mark as fixed

A payment SHALL be recorded as an expense row, written under the same policy,
guard and category capture as an expense the owner records, with the category's
word as its category and the fixed cost's name as its description. Paid from the
drawer, it SHALL reduce the drawer's expected cash as every cash expense does.

What marks the expense as a fixed-cost payment SHALL be its link to the fixed
cost, which only the pay action writes. No text in an expense SHALL make it read
as one.

#### Scenario: A typed lookalike

- **WHEN** someone records an ordinary expense with *[fixed]* in its category and note
- **THEN** it reads as typed, with no Fixed chip, and no fixed cost's balance changes

### Requirement: An unpaid month is named until it is paid or dropped

Once a month has ended, fixed costs with that month unpaid SHALL be shown under
Needs attention for the owner and the outlet's manager, and as the Expenses
entry's badge, and SHALL clear when each is paid or dropped. The Needs attention
line SHALL lead with the amount left unpaid, then *due* or *overdue*, then each
category with its count, in one line; when the categories do not fit, they SHALL
be given as a count of costs. The months SHALL be named in the Expenses badge's
spoken label and on the Fixed tab. The line SHALL be a medium alert (amber) from
the 1st to the 5th of the month and a high alert (the app's own orange) from the
6th, or as soon as a month older than the last is unpaid, and SHALL be listed
first among the rows of its level.

#### Scenario: Salaries not recorded by the 1st

- **WHEN** it is 1 November, three salaries and the rent have October unpaid, ₹57,300 in all, and attendance is waiting too
- **THEN** Needs attention's first row reads *₹57,300 due · 3 salaries, 1 rent* in amber, opening the Fixed tab, with attendance below it

#### Scenario: Still unpaid on the 6th

- **WHEN** it is 6 November and the same is still unpaid
- **THEN** the row reads *₹57,300 overdue · 3 salaries, 1 rent* in the app's own orange

#### Scenario: Too many kinds to fit

- **WHEN** salaries, rent, utilities and other costs are all unpaid
- **THEN** the row gives them as a count, such as *₹1,02,400 overdue · 7 costs*

#### Scenario: Paid on the 2nd

- **WHEN** the three are paid on 2 November, counted in October
- **THEN** the line and the badge disappear

### Requirement: Only the owner and the outlet's manager reach fixed costs

Every fixed-cost table and read SHALL admit the owner and the Franchise Admin
assigned to the outlet and SHALL refuse every other reader, including a Biller,
an Employee, a counter shift, another outlet's Franchise Admin with a
hand-crafted request, a deactivated account and an anonymous one. The pay action
SHALL refuse anyone else before any expense is written. Nothing SHALL be deleted.

#### Scenario: Another outlet's manager

- **WHEN** a Franchise Admin requests another outlet's fixed costs directly
- **THEN** the request is refused, not answered with an empty list

#### Scenario: A Biller calls the pay action

- **WHEN** a Biller calls the pay action for their own outlet's fixed cost, in cash
- **THEN** it is refused and no expense is recorded

### Requirement: A part month costs the figure agreed for it

A fixed cost that starts or stops part-way through a month SHALL cost, for that month, the figure agreed for it, recorded
as that month's settlement when the start or stop is saved. Adding or editing a
fixed cost to start on a day other than the 1st SHALL require what that month
comes to, in whole rupees. No screen SHALL show a count of days for a fixed
cost. Pro-rata P&L SHALL charge a part month's agreed figure from its start day
and by its stop day.

#### Scenario: Joining part-way through a month

- **WHEN** a ₹10,000 salary is added to start on 20 November, with November agreed at ₹3,500
- **THEN** November costs ₹3,500 and December ₹10,000

#### Scenario: A stopped month is charged in full by its last day

- **WHEN** a cost stops on 28 October, closed at ₹4,000 with ₹2,000 paid, and Pro-rata P&L is read on the 29th
- **THEN** it charges the unpaid ₹2,000 in full

### Requirement: Stopping closes a fixed cost

Stopping a fixed cost SHALL ask for any final payment at close in whole rupees, starting empty, 0 for none, on top of what
payments already leave for the stop month once every earlier month is paid.
The stop month SHALL then cost that amount plus the final payment, every
earlier month left short SHALL be settled at what it covered, and a final
payment above 0 SHALL be recorded as a payment on the last day, all in one
transaction. The last day SHALL be today or earlier. A stopped cost SHALL owe
nothing, SHALL NOT offer Pay, and SHALL NOT be stopped again. A cost stopped
before this, its stop month with no agreed figure, SHALL offer to close that
month the same way. A stop SHALL be undoable from the cost's page after a
confirmation, taking back the closing figures and the final payment it wrote.

#### Scenario: Jayanta Da's closing

- **WHEN** a ₹6,000 salary with ₹2,000 paid on 21 October is stopped on 28 October with a final payment of ₹2,000
- **THEN** a ₹2,000 payment is recorded on 28 October, October costs ₹4,000, all paid, and the cost offers no Pay

#### Scenario: Nothing at close

- **WHEN** it is stopped with 0 at close
- **THEN** October costs ₹2,000, what was paid

#### Scenario: An earlier month still owed

- **WHEN** a cost with September ₹1,000 short is stopped in October with 0 at close
- **THEN** September closes at what was paid for it and nothing is owed

#### Scenario: A stop undone

- **WHEN** Jayanta Da's stop, with its ₹2,000 final payment, is undone and the confirmation accepted
- **THEN** he runs again, October costs ₹6,000 with ₹2,000 paid, and the final payment is withdrawn

#### Scenario: Stopped twice

- **WHEN** Stop is saved for a cost already stopped and closed
- **THEN** it is refused and no month changes

### Requirement: A stopped cost stays in its place for the month it stopped in

The Fixed list SHALL keep a stopped fixed cost in its place while its stop month is the current month or while it is not
closed, saying that it stopped but not when. Once Stop is saved it SHALL be
shown as done, greyed with no Pay, its paid ring unchanged. After its stop month it
SHALL leave the list for one line at the foot that shows the stopped costs when
tapped.

#### Scenario: Next month

- **WHEN** a cost stopped and fully paid in October is read in November
- **THEN** it is not in the list, and the foot reads Stopped · 1 · Show
