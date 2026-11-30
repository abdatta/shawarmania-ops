## MODIFIED Requirements

### Requirement: The month runs through today, and a comparison is the same dates up to the same time

The current month SHALL run from its 1st through the outlet's current business
date, resolved through the outlet's cutover. A comparison with an earlier month
SHALL use the same day-of-month span, with its last date clamped to that month's
length; a whole month SHALL compare with whole months. A month SHALL be whole
only once it is over: while its last date is today, it SHALL compare like any
other day of the month.

When a compared window ends today, the matched last date of each earlier window
SHALL count counter bills ordered only up to the same time elapsed since that
date's business-day start as has elapsed today, and SHALL count its delivery
only once today's delivery has been imported. Where the matched date was
clamped, the earlier window SHALL count whole. A chart point or table row for an
earlier date SHALL remain that date's whole figure; only comparison figures are
cut.

Where an earlier window has no sales, the comparison SHALL say so in words and
SHALL NOT show a percentage.

#### Scenario: Mid-month afternoon

- **WHEN** it is 15:40 on 15 October at an outlet whose day changes at 04:00
- **THEN** October 1–15 is compared with September 1–14 whole and September 15
  up to 15:40

#### Scenario: A longer month against a shorter one

- **WHEN** it is 31 October
- **THEN** October 1–31 is compared with the whole of September 1–30, uncut

#### Scenario: The last day of a shorter month

- **WHEN** it is 09:20 on 30 November
- **THEN** November 1–30 is compared with October 1–29 whole and October 30 up
  to 09:20, not with the whole of October

#### Scenario: A finished month

- **WHEN** the owner, in October, picks September 1–30
- **THEN** it is compared with the whole of August, uncut

#### Scenario: An outlet with no earlier month

- **WHEN** an outlet opened on 1 October and it is 15 October
- **THEN** the comparison reads _No sales 1–15 Sep_ with no percentage

#### Scenario: The server decides today

- **WHEN** a phone's clock is a day wrong
- **THEN** Overview's month, today and cut are still those of the server's clock
  and the outlet's cutover
