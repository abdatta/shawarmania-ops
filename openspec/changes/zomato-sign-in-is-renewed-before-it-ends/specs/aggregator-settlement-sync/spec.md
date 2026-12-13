## ADDED Requirements

### Requirement: Zomato's sign-in comes due five days before it ends

The system SHALL treat a Zomato sign-in as lasting thirty days from the moment
its code was accepted. It SHALL take that moment from the latest Zomato sign-in
that ended signed in, never from when the session was last saved or renewed.

From five days before that sign-in ends, the Zomato page SHALL show a card that
says how long is left in whole Asia/Kolkata days (in N days, tomorrow, today)
and offers **Sign in again**, which asks for an early sign-in. The card SHALL
show only while the stored session is present, the latest read worked, and no
sign-in is under way. A lapsed Zomato SHALL show the lapsed card and Reconnect
instead, and a sign-in under way SHALL show its stages instead.

A sign-in that completes SHALL start the thirty days again from its own
accepted code, and the card SHALL go at the next read. A sign-in that stops,
expires or is abandoned SHALL leave the previous date standing.

The card and the date SHALL reach only the owner, through the owner's existing
credential-health read, as a date and nothing from the session.

#### Scenario: Nothing shows a month ahead

- **WHEN** Zomato was signed in ten days ago and its reads are working
- **THEN** the Zomato page shows no sign-in card and nothing counts it

#### Scenario: Five days before the end, the card appears

- **WHEN** Zomato was signed in twenty-five days ago and its reads are working
- **THEN** the Zomato page shows "Zomato signs you out in 5 days" with Sign in
  again

#### Scenario: The countdown is in days the owner lives in

- **WHEN** the sign-in ends at 13:07 IST tomorrow
- **THEN** the card says "tomorrow", and on that day it says "today"

#### Scenario: A daily renewal does not move the date

- **WHEN** a scheduled read renews the session's idle window
- **THEN** the date the sign-in ends is unchanged

#### Scenario: Signing in again starts a new month

- **WHEN** the owner taps Sign in again and the sign-in completes
- **THEN** the card is gone after the read that follows, and the sign-in next
  comes due twenty-five days after this one

#### Scenario: A stopped early sign-in changes nothing

- **WHEN** an early sign-in stops or its code expires
- **THEN** the card returns with the same countdown it had before

#### Scenario: A lapse shows the lapse, not the countdown

- **WHEN** the sign-in is in its last five days and the latest read was refused
  as lapsed
- **THEN** the page shows the lapsed card and Reconnect, and no sign-in card

#### Scenario: The demo never comes due

- **WHEN** the app runs in demo mode
- **THEN** no sign-in card is shown
