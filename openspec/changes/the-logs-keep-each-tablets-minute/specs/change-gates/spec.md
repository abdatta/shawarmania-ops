## ADDED Requirements

### Requirement: The logs keep each tablet's minute while tablet-minute-log is on

While the `ops` gate `tablet-minute-log` is on, the database SHALL, once a
minute, write one log line of severity `ERROR`, SQLSTATE `TM001`, whose message
begins `tablet-minute:`. The line SHALL name every tablet still in service that reported
in the last twelve hours, by outlet and label, with its latest report's build,
the codes of the gates its page loaded with on, requests, failures, slowest
request and age, and SHALL mark as silent a tablet whose report is older than
two minutes. It SHALL carry nothing a tablet's health report does not, and SHALL
be at most 2,000 characters.

When no tablet still in service has reported in the last fifteen minutes, or the gate
is off, the database SHALL write no such line. The job SHALL write no table of
its own. The scheduler's run records of the job SHALL be kept no longer than
about an hour. No client role SHALL be able to run the function that writes the
line.

#### Scenario: A trading minute is logged

- **WHEN** the gate is on and a counter and a kitchen reported in the last minute
- **THEN** the next run raises one `TM001` error whose message begins
  `tablet-minute:` and names both, each with its build, requests, failures,
  slowest request and age

#### Scenario: Errors Only keeps it

- **WHEN** the project's log volume control is Errors Only and the gate is on
- **THEN** the line appears in `postgres_logs` with error severity `ERROR`

#### Scenario: A silent tablet is named

- **WHEN** one tablet reported 40 seconds ago and another 25 minutes ago
- **THEN** the line names both, and the second as silent

#### Scenario: A shut shop writes nothing

- **WHEN** no tablet still in service has reported for fifteen minutes
- **THEN** the run ends without an error and no line is written

#### Scenario: Off writes nothing

- **WHEN** the gate is off
- **THEN** the run ends without an error and no line is written

#### Scenario: A removed tablet is not named

- **WHEN** a tablet removed from Tablets still has a recent health row
- **THEN** the line does not name it

#### Scenario: No client runs it

- **WHEN** an anonymous or signed-in caller calls the function that writes the
  line
- **THEN** the database refuses it
