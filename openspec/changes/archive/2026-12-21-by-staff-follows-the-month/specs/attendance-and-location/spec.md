## MODIFIED Requirements

### Requirement: Attendance is readable by person over a range, not only by day

Attendance SHALL be readable along two axes: **by day**, which is the roll-call
above for one business date across the outlets in scope, and **by staff**, which
is one person over **one calendar month**, defaulting to the current one, with a
summary of how many days were present, late, absent and waiting for approval.

**The outlet choice SHALL scope the surface rather than one axis.** It SHALL be
offered above the axis control, SHALL stay in the same place whichever axis is
read, and SHALL apply to both. This supersedes the earlier rule that the axis is
chosen before the outlet and that the outlet choice belongs to the by-outlet
axis alone.

**The period is a month and there SHALL be no second way to state it.** The
summary exists so somebody can work out pay by hand and pay is monthly; every
absence in the list is derived from the period's bounds, so an arbitrary span
would produce an arbitrary absence count indistinguishable from a meaningful
one. The control SHALL NOT reach a month that has not begun.

**On By staff the month control SHALL follow the person being read.** Its
previous and next SHALL move to that person's nearest earlier or later month
they are offered for, skipping any month they are not, and SHALL be unavailable
where no such month exists. **The month's name SHALL be a button that opens a
month picker**: one year at a time, its twelve months in a grid, with controls
to change the year, over the months from the earliest month anybody at the
selected outlets was staff through the current month. With a person shown,
only the months that offer them SHALL be choosable; with nobody shown, every
one of those months SHALL be. A month nobody offered today was staff in SHALL
be reachable through a person who was staff in it.

The by-staff read SHALL span every outlet the reader may see, and the set of
those outlets SHALL be resolved in the database from the reader's own live
assignments rather than from anything the request names. A Franchise Admin
holding one assignment therefore reads that outlet, a Franchise Admin holding
several reads exactly those, and a Super Admin reads all of them. A reader SHALL
NOT be able to obtain a person's days at an outlet they hold no live assignment
at, by the surface or by a hand-crafted request. **The outlet selection SHALL
NOT be named in that read**, so it can neither widen what comes back nor
contradict the policy that decides it.

**The by-staff axis SHALL offer the people who were staff at a selected outlet
during the month on screen**, and nobody else. A person is offered for a month
when one of their staff assignments at a selected outlet, live or ended,
covers at least one business date of that month on which their account was
switched on (*A day is a person's only while their account was switched on*).
Whether an assignment is live today SHALL NOT decide it: somebody deactivated
and never removed is not offered for a month after their deactivation,
somebody removed is still offered for every month their assignment covered,
and a month spent wholly inside a break between a deactivation and a
reactivation offers them for nothing. Who is offered SHALL be decided from the
people and assignments the reader may already read, and this requirement SHALL
NOT widen which people those are.

The outlet selection SHALL NOT narrow anything else about the axis. In
particular a selected person's month SHALL continue to be assembled against
every outlet the reader may see, so a person who moved between outlets inside
the period reads as one continuous month rather than two partial ones.

**The period control SHALL stay on screen whoever is offered.** Where the
outlet selection and the month leave nobody to offer, the axis SHALL say so for
that month and SHALL still let the reader move to another month, rather than
present an empty control or a screen with no way out.

**A person who is not offered SHALL NOT remain the subject of the read.** Where
the person being read is not offered for the selected outlets and month, the
axis SHALL move to somebody it is offering, so the days on screen always belong
to a person the control names. The reader's choice SHALL be remembered while
they stay on the axis, so returning to a month where that person is offered
reads them again.

#### Scenario: The outlet selection narrows the person picker

- **WHEN** a reader who may see two outlets selects one of them and reads by
  staff
- **THEN** only people who were staff at the selected outlet during the month
  are offered, and selecting the second outlet as well offers both outlets'
  people for that month

#### Scenario: Somebody deactivated and not removed leaves the later months

- **WHEN** a reader opens By staff for December, and an Employee was
  deactivated at 23:00 on 27 October, after the outlet's arrival deadline, and
  never removed, their assignment still open
- **THEN** the Employee is not offered for November or December, and is
  offered for October, whose month stops on the 27th

#### Scenario: Somebody removed is still read for the months they worked

- **WHEN** a Super Admin reads By staff for September, and an Employee who
  worked through September was later deactivated and removed, every assignment
  ended
- **THEN** the Employee is offered for September and their September reads as
  it did before they were removed

#### Scenario: The month opens on the current month without them

- **WHEN** the owner opens By staff on 4 December at Kalyani Cafe, where an
  Employee was deactivated at 23:00 on 27 October and never removed
- **THEN** December is shown and the Employee is not in the picker, and moving
  back to October offers them

#### Scenario: The arrows follow the person and stop where their months stop

- **WHEN** the reader picks that Employee in October
- **THEN** next is unavailable, because no later month offers them, and previous
  moves to their September

#### Scenario: A reactivation skips the month spent switched off

- **WHEN** that Employee is reactivated on 1 December and the reader picks them
  in October
- **THEN** next moves straight to December, November is never shown for them,
  and no November day reads absent anywhere

#### Scenario: The month picker offers only the person's months

- **WHEN** a reader is reading an Employee's October and opens the month picker
- **THEN** a month the Employee was not staff in cannot be chosen, and a month
  they were staff in can

#### Scenario: The outlet selection drops the person and returning reads them

- **WHEN** a reader is reading an Employee's October and changes the outlet
  selection to outlets the Employee was not staff at
- **THEN** the picker names somebody it is offering there and the days are
  theirs, and selecting the Employee's outlet again reads the Employee again

#### Scenario: A month nobody offered today worked in is still reachable

- **WHEN** everybody who was staff at the selected outlet in March has since
  been removed, and the reader is on December
- **THEN** March is reached by showing somebody who was staff in both March and
  a later month and choosing March from their month picker, and March offers
  its staff

#### Scenario: A month with nobody to offer

- **WHEN** a reader moves to a month before anybody at the selected outlets was
  staff
- **THEN** the axis says nobody was on these outlets' staff that month, and the
  month control is still there to move to another month

#### Scenario: A narrowed month still spans the outlets the reader may see

- **WHEN** a reader selects one outlet and reads the month of a person who
  worked at two of the outlets that reader may see
- **THEN** every day of that month is listed once, including the days worked at
  the outlet that is not selected, and the read names no outlet

#### Scenario: The period cannot be stated as a loose range

- **WHEN** a reader inspects the period control on either range surface
- **THEN** it offers whole months and no way to enter arbitrary start and end
  dates

A person's days SHALL be counted once per business date in that summary, whatever
outlet each was worked at, because the summary exists to count days somebody
worked so their pay can be computed by hand.

A person who held no staff assignment covering the month at any selected outlet
SHALL NOT be offered for it even if they carry recorded rows there. Such rows are
read on the business day they belong to, which is where anybody settling one
needs them; a range of days for somebody whose days are not tracked would be a
pattern of nothing.

A person reading their own attendance SHALL be offered the same month calendar
with a control that moves a month at a time, and their own history SHALL continue to span every outlet they work or worked
at, each day naming its outlet. Each day SHALL open onto its detail on the same
terms as the roll-call's rows, since an employee sees exactly what their manager
sees.

#### Scenario: A manager reads one person's month

- **WHEN** a Franchise Admin selects a staff member and the current month
- **THEN** every business day in the range within that person's assignment is
  listed with its status, arrival time, late tag and approval, and the summary
  counts present, late, absent and waiting days

#### Scenario: The owner reads a month across outlets

- **WHEN** a Super Admin selects a person who worked at two outlets during the
  month and reads their range
- **THEN** every day is listed once, each naming the outlet it was worked at,
  and no day is counted twice or shown as absent because it was worked elsewhere

#### Scenario: A multi-outlet manager reads their own outlets and no others

- **WHEN** a Franchise Admin holding live assignments at two outlets reads a
  person's range, and that person also worked at a third outlet
- **THEN** the days at the two outlets are listed and the third outlet's days
  are not returned

#### Scenario: The two views agree

- **WHEN** the same business day is read through the day view and through the
  person view
- **THEN** both show the same status, time, evidence, late tag and approval

#### Scenario: A manager cannot read another outlet's days for the same person

- **WHEN** a Franchise Admin hand-crafts a request for a person's days naming an
  outlet they hold no live assignment at
- **THEN** no rows are returned for that outlet

#### Scenario: An employee reads their own month across outlets

- **WHEN** a person who works at two outlets reads their own attendance over a
  range
- **THEN** every day is listed, each naming the outlet it was worked at

### Requirement: By staff paints no day after a deactivation

A person's month on By staff SHALL treat every business day on which their
account was not switched on (*A day is a person's only while their account was
switched on*) as outside their time at the outlet, so that such a day with no
row SHALL never read as absent. This covers the days after a current
deactivation and the days inside any earlier break that a reactivation closed.
A recorded row on any day SHALL still be shown. A deactivated person, removed or
not, SHALL remain selectable on By staff for every month in which they had a
switched-on day, so their earlier months stay readable, and SHALL NOT be offered
for a month with none.

#### Scenario: The month stops at the deactivation day

- **WHEN** a manager opens By staff for an Employee deactivated at 15:00 on 12
  October, with no rows after the 10th
- **THEN** 11 and 12 October read absent, and no day from 13 October on reads
  absent

#### Scenario: A deactivated person is still on the picker

- **WHEN** a manager opens By staff for September while that Employee is
  deactivated and not left
- **THEN** the Employee can be chosen and their September reads as before

#### Scenario: A deactivated person is not offered after their window

- **WHEN** a manager opens By staff for November while that Employee is
  deactivated and not left
- **THEN** the Employee is not offered

#### Scenario: A closed break reads as time away, not absence

- **WHEN** an Employee was deactivated at 15:00 on 12 October and reactivated at
  10:00 on 20 October, with no rows between
- **THEN** 12 October reads absent, 13 to 19 October are outside their time, and
  20 October reads absent


### Requirement: A manager reviews the outlet's attendance day

A Franchise Admin SHALL be able to view attendance for a chosen business day
across one or more of the outlets they hold a live assignment at, showing for
each person listed the check-in time, the
distance and accuracy of the reading, the source, whether it was late, whether
it is waiting for approval, and any flags, and SHALL be able to approve waiting
days and record manual entries from that view. A Super Admin SHALL be able to
view any outlets on the same terms, whether or not they hold an assignment there.

Where more than one outlet is in scope, each listed row SHALL name the outlet it
belongs to, and a person appearing at one of the selected outlets SHALL be listed
once rather than once per outlet.

**Who is listed is a question about staff.** The view SHALL list every person
holding a live **staff** assignment at an outlet in scope — an Employee or a
Biller — and SHALL NOT list a person merely because they hold a manager
assignment there: attendance is recorded for the people whose arrival the outlet
tracks, and a manager or an owner is not one of them. A person holding a staff
assignment alongside any other SHALL be listed, because their attendance is a
real thing.

The view SHALL additionally list any person carrying a recorded row on the day
shown, whatever assignment they hold, so that every recorded day is visible and
every count computed from rows can be settled. A person SHALL be listed at an
outlet on a day with no row only where their account was switched on that day
(*A day is a person's only while their account was switched on*): a day after a
current deactivation, or inside a break a reactivation has since closed, SHALL
NOT list them unless it carries a row.

The count of days waiting for approval SHALL be stated on the view as a badge
against the business day it belongs to, so a manager learns of them without
reading every row.

The view SHALL also state whether **the outlets in scope** hold unapproved
arrivals on business days other than the one on screen, as a mark on the control
that moves to earlier days and on the control that moves to later ones. That
mark SHALL reflect only the outlets in scope: an outlet outside the selection
SHALL NOT mark these controls.

Days waiting for approval SHALL be listed first, since they are the only rows
on this view carrying somebody else's request for attention. The order SHALL be
fixed while the view is open and recomputed when it is opened again or the
chosen day changes, so that settling a day never moves the rows beneath it.

**A row SHALL open onto its detail rather than render it.** Each listed row
SHALL show, without being opened, who it is about and what the day counts as;
the check-in time, the evidence, the approval and the row's actions SHALL be
reachable by opening it. A row **waiting for approval SHALL be open when the
view is opened**, since it is the row asking for a decision and approving is
what the view exists for. Whether a row is open SHALL be the reader's own state:
settling a day SHALL NOT close it. A row with no evidence, no approval and no
action SHALL offer nothing to open.

#### Scenario: A settled day is a headline until it is opened

- **WHEN** a Franchise Admin opens a business day holding an approved arrival
- **THEN** that row shows the person and the day's verdict, its evidence and
  approval are not shown, and opening the row shows them

#### Scenario: A waiting day is already open

- **WHEN** a Franchise Admin opens a business day holding an unapproved arrival
- **THEN** that row is open, with its evidence and its approve action shown
  without any further step

#### Scenario: Settling a day does not close it

- **WHEN** a Franchise Admin approves a waiting row
- **THEN** the row stays open and shows the approval that was just recorded

#### Scenario: A day with nothing recorded offers nothing to open

- **WHEN** a business day is read for a person carrying no row, on a day where
  no arrival may be entered
- **THEN** the row states what the day reads as and offers no way to open it

#### Scenario: A manager opens the day

- **WHEN** a Franchise Admin opens attendance for a business day
- **THEN** every person holding a staff assignment at that outlet has their
  record for that day listed with the time, evidence, late tag and flags; rows
  waiting for approval are distinguished, counted, and listed above the rest;
  and manually entered events show who entered them

#### Scenario: Two outlets are read together

- **WHEN** a reader who may see two outlets selects both and opens a business day
- **THEN** one list is shown covering both, each row naming its outlet, and a
  person who attended one of them appears once

#### Scenario: A manager who is not staff is not on the roll-call

- **WHEN** a Franchise Admin holding no staff assignment at the outlet, and an
  owner holding none there either, are both live at that outlet and its
  attendance day is opened
- **THEN** neither appears on the day

#### Scenario: A manager who is also staff is on the roll-call

- **WHEN** a person holds both a Franchise Admin and a staff assignment at the
  same outlet and that outlet's attendance day is opened
- **THEN** they appear on the day like any other staff member

#### Scenario: A Biller with no Employee assignment is on the roll-call

- **WHEN** a person holds a live Biller assignment and no Employee assignment at
  the outlet, and that outlet's attendance day is opened
- **THEN** they are listed as staff, whether or not they carry a record on the
  day, and are not marked as off the staff list

#### Scenario: A recorded row is listed even for somebody off the staff list

- **WHEN** a person carrying a recorded arrival on the day shown holds no staff
  assignment at that outlet
- **THEN** they are listed for that day with their row, and a row of theirs
  waiting for approval can be approved from the view

#### Scenario: Settling a day does not move the list

- **WHEN** a Franchise Admin approves a waiting day while others are still
  waiting
- **THEN** the approved row keeps its position and shows its new state, and the
  rows beneath it do not move

#### Scenario: Earlier days hold unsettled work

- **WHEN** the outlet in scope has unapproved arrivals on a business day before
  the one on screen
- **THEN** the control that moves to earlier days is marked

#### Scenario: Another outlet's backlog does not mark the day controls

- **WHEN** the outlet in scope has no unapproved arrivals on any other day, and
  a different outlet does
- **THEN** neither day control is marked

#### Scenario: The day on screen is the only one waiting

- **WHEN** the outlet in scope has unapproved arrivals on the day on screen and
  on no other day
- **THEN** the day carries its count and neither day control is marked

#### Scenario: Deactivated after the deadline, listed that day and not after

- **WHEN** a Biller was deactivated at 15:00 on 12 October, after their outlet's
  13:00 deadline, with no row on 12 or 13 October, and a manager opens 12 October
  and then 13 October
- **THEN** the Biller is listed on 12 October, noted as deactivated, and is not
  listed on 13 October

#### Scenario: Deactivated before the deadline, not listed that day

- **WHEN** the Biller was instead deactivated at 10:00 on 12 October
- **THEN** they are not listed on 12 October, since they could no longer check in
  before the deadline

#### Scenario: Deactivated in the night, the day before is theirs

- **WHEN** the Biller was deactivated at 02:00 on 13 October, before the 04:00
  cutover, so during business day 12 October
- **THEN** they are listed on 12 October and not on 13 October

#### Scenario: A real row after the deactivation day is still listed

- **WHEN** that Biller carries a recorded row on 14 October
- **THEN** they are listed on 14 October with that row

#### Scenario: Reactivating lists them again from the day it happens

- **WHEN** the Biller is reactivated at 10:00 on 20 October
- **THEN** they are listed on 20 October and after, and the days from 13 to 19
  October with no row still do not list them, because the break is remembered


### Requirement: A deactivation is noted from the business day it happened on

The By day roll-call SHALL note a listed person as deactivated on the business
day their account was deactivated and on every later day they are listed until
the business day before a reactivation, for the current deactivation and for
every break a reactivation has since closed, and SHALL NOT note them on any
other day. Each business day SHALL be resolved from the moment through the
cutover of the outlet the row belongs to, never from the calendar date, so a
deactivation made after midnight and before the cutover is noted on the business
day still running. An inactive account whose moment of deactivation is not
recorded SHALL be noted on every day it is listed.

#### Scenario: A row inside a closed break is noted

- **WHEN** a Biller was deactivated at 15:00 on 12 October and reactivated at
  10:00 on 20 October, and carries a manual row on 15 October
- **THEN** 15 October lists them with that row, noted as deactivated, and 20
  October lists them without the note

#### Scenario: Deactivated in the night, noted on the day before

- **WHEN** a Biller was deactivated at 02:00 on 13 October, before their
  outlet's 04:00 cutover, and a manager opens 12 October
- **THEN** the Biller is listed on 12 October, noted as deactivated

#### Scenario: Deactivated during late service, noted that same night

- **WHEN** a manager deactivates an Employee at 00:55 and opens today's
  roll-call before the cutover
- **THEN** the Employee's row on that business day is noted as deactivated

## ADDED Requirements

### Requirement: A day is a person's only while their account was switched on

A business day at an outlet SHALL count as a person's, for every attendance
surface that reads a day with no row (the By day roll-call, By staff and My
attendance), only where their account was switched on at that outlet's arrival
deadline on that day, or at the start of its business day where the outlet has
no deadline. "Switched on" SHALL be judged against the account's current
deactivation, if any, and against every earlier break between a deactivation
and the reactivation that closed it. A day that is not the person's SHALL never
read absent, and a recorded row on it SHALL still be shown.

An inactive account whose moment of deactivation is not recorded SHALL count as
switched on, as today: nothing that might be real is hidden. A break that began
before breaks were remembered cannot be recovered and SHALL NOT be guessed at.

#### Scenario: Deactivated and reactivated on the same day before the deadline

- **WHEN** an Employee is deactivated at 09:00 and reactivated at 09:05 on 12
  October, the outlet's deadline being 13:00
- **THEN** 12 October is theirs, and with no row it reads absent

#### Scenario: Reactivated after the deadline

- **WHEN** an Employee is reactivated at 15:00 on 20 October after a break
- **THEN** 20 October is not theirs and 21 October is

#### Scenario: Their own calendar agrees with their manager's

- **WHEN** an Employee who was off from 13 to 19 October reads My attendance for
  October
- **THEN** 13 to 19 October read as outside their time, exactly as their
  manager's By staff shows them, and none of them reads absent
