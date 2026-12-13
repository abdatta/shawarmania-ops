## MODIFIED Requirements

### Requirement: Reconnect is a repair ladder, not a login redo

A reconnect SHALL decide what to repair before dispatching anything, by probing
each channel's stored session with one real authenticated call rather than by
trusting stored expiry claims. It SHALL then take the cheapest rung that
repairs the actual state:

- Zomato alive and Hyperpure lapsed or absent → a capture-only run mints the
  Hyperpure session from the stored Zomato session, and no code request is
  opened.
- Both alive → the surface reports the owner is still signed in and nothing is
  dispatched.
- Zomato itself lapsed → the full sign-in runs, opening the mailbox only when
  the login flow reaches a code screen.

A reconnect SHALL NOT perform a full sign-in when a cheaper rung repairs the
state, and SHALL NOT open a code request for a rung that cannot reach one.

**An early Zomato sign-in is not a repair and is the one exception.** A
reconnect that the owner asked for as an early sign-in (because the Zomato
sign-in is coming due) SHALL still probe, and SHALL still answer a probe that
cannot tell with no dispatch. Otherwise it SHALL run the full sign-in whether or
not the stored Zomato session answers, because its purpose is to start a new
sign-in life before the old one ends. An early sign-in SHALL be refused, with
nothing probed or dispatched, while its change gate is off. It SHALL NOT be
offered for Swiggy or Hyperpure.

#### Scenario: A cold Hyperpure under a warm Zomato heals without a code

- **WHEN** the owner reconnects while the stored Zomato session answers an
  authenticated probe and no Hyperpure session exists
- **THEN** a capture-only run mints and stores a Hyperpure session, no auth
  request row is created, and no code prompt appears

#### Scenario: A reconnect on fully healthy sessions does nothing

- **WHEN** the owner reconnects and both probes answer alive
- **THEN** the surface reports they are still signed in, nothing is dispatched,
  and no runner starts

#### Scenario: A dead parent is the only rung that asks for a code

- **WHEN** the Zomato probe answers lapsed
- **THEN** the full login runs, and the code prompt appears only once the login
  flow has actually requested a code

#### Scenario: The probe is real, not a timestamp

- **WHEN** a channel's stored token carries no readable expiry claim
- **THEN** aliveness is still decided by an authenticated call against the live
  API, never by the absence or age of a stored date

#### Scenario: An early sign-in runs the full login on a live session

- **WHEN** the owner asks for an early Zomato sign-in, its gate is on, and both
  probes answer alive
- **THEN** the full login is dispatched, its stages are recorded from
  *starting*, and the code prompt appears only once the login flow has actually
  requested a code

#### Scenario: An early sign-in does not spend a code on a guess

- **WHEN** the owner asks for an early Zomato sign-in and a probe cannot tell
  whether the session is alive
- **THEN** nothing is dispatched and the owner is asked to try again in a moment

#### Scenario: An early sign-in is refused while its gate is off

- **WHEN** a request for an early Zomato sign-in arrives while the gate is off
- **THEN** it is refused, no probe runs, and nothing is dispatched
