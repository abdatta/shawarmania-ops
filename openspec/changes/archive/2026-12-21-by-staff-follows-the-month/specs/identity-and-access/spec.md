## MODIFIED Requirements

### Requirement: Departure and access are independent and departure is explicit

The people model SHALL keep whether an account may sign in and where the person works as independent facts. Deactivating an account SHALL end its open session immediately without ending assignments, and SHALL record the moment of the deactivation on the account; reactivating SHALL clear it from the account and SHALL keep the break, its deactivation and its reactivation moments, in the account's history, so that the days between can be read as time away rather than absence. Both moments SHALL be taken from the database clock, never from the browser, and the history SHALL be written only by the database function that reactivates. It SHALL be readable by exactly the readers who may read the person's profile, and by nobody else. Editing assignments SHALL leave active state untouched.

A person leaves the business only through an explicit Remove action, offered and accepted only for an account already deactivated. That action SHALL require confirmation and, in one transaction, end every live assignment without deleting history, dated by the recorded deactivation day (or, where none is recorded, the current Kolkata day) and never before the assignment's own start, and clear the person's phone. The person's username SHALL then be released. Removing the final row in ordinary Edit SHALL NOT silently invoke departure.

#### Scenario: The panic button does not falsify placement

- **WHEN** an admin deactivates the account of someone currently assigned
- **THEN** the session ends immediately, the day is recorded, and every assignment and attendance fact remains

#### Scenario: Reactivating restores the person as they were

- **WHEN** an admin reactivates a deactivated person who has not left
- **THEN** they can sign in again with their password, hold the same assignments and roles, and carry no current deactivation, and the break from their deactivation to now is kept in their history

#### Scenario: The history is read only where the person is

- **WHEN** a Franchise Admin at another outlet, or an Employee who is not the person, reads that person's breaks directly
- **THEN** nothing is returned, while the owner, the person's own manager and the person themself read them

#### Scenario: Nobody writes the history by hand

- **WHEN** any signed-in reader hand-crafts an insert, update or delete on the history
- **THEN** it is refused

#### Scenario: Ordinary editing cannot mark someone as left

- **WHEN** an admin edits outlet or role fields
- **THEN** no default checkbox or empty assignment set deactivates the account or ends every placement

#### Scenario: An active person cannot be removed from Team

- **WHEN** an authorized admin hand-crafts Remove for an active account
- **THEN** the request is refused and nothing changes

#### Scenario: Remove is dated by the deactivation

- **WHEN** a person was deactivated on 12 June and an authorized admin confirms Remove on 30 October
- **THEN** every live assignment ends on 12 June, the phone is cleared, the username is released, and every historical row remains readable

#### Scenario: An assignment started after the deactivation ends the day it began

- **WHEN** a deactivated person was given an assignment starting 20 June and is removed from Team on 30 October with a deactivation day of 12 June
- **THEN** that assignment ends on 20 June, and every other live assignment ends on 12 June

