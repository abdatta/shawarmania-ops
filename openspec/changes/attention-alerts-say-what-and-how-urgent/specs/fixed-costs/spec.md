## MODIFIED Requirements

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
