# Design: Zomato Sign-in Is Renewed Before It Ends

## Context

Zomato's sign-in lives thirty days from the moment the code is accepted (the
proposal's table: three sign-ins, each refused between 29.2 and 30.1 days
later, all three windows overlapping between 29.9 and 30.0). The scheduled
reads renew only the 24-hour idle claim (`bExp`) and cannot extend the
thirty days. A full sign-in from a fresh browser starts a new thirty days.
`login.yml` always launches a clean Playwright context and reads only the
login identifier from the store (`src/auth.mjs` in `shawarmania-sync`), so it
does that whether or not the old session still answers.

Today the owner learns about the end only from a failed read
(`session_lapsed`), which `integrationNeedsAttention` turns into one Zomato
integration issue and the page turns into the lapsed card with Reconnect.

This change adds one more reason for that same integration issue, a sign-in
that is about to end, and a way to act on it before it does.

## Decisions

### D1. The clock starts at the last accepted code, read from the auth-request history

The due date is `last Zomato sign-in + 30 days`, and the last Zomato sign-in is
`max(closed_at)` over `aggregator_auth_requests` where `channel = 'zomato'` and
`outcome = 'signed_in'`. The reader door's `finish_login` writes that row the
moment the runner reports the code accepted. Production has one for every
Zomato sign-in since 20 August, and they are what the proposal's table was
measured from.

Rejected:

- **`aggregator_channel_credentials.session_saved_at`.** Every scheduled read
  that renews the idle claim saves the session again, so it moves daily. In
  production on 13 December it reads 11 December, a month after the sign-in.
- **`login_stage_at` where `login_stage = 'done'`.** It is the latest
  attempt's stage, not the latest success's. The next Reconnect overwrites it
  with `starting`, and an attempt that stops leaves `stopped`, which would wipe
  the date a stopped early sign-in should not have touched. It is also null for
  sign-ins before #46.
- **A claim in Zomato's token.** The only expiry the token is known to carry is
  `bExp`, the idle window. Looking for a hard-expiry claim means opening stored
  session material, and the date it would give already agrees with the
  measured thirty days. If Zomato ever changes the life, the lapsed card still
  catches it (D6), and the constant is one line.

A full sign-in that never asks for a code would open no request and leave the
old date standing. The card would then come early, never late, which is the
safe way to be wrong. No such sign-in has been seen.

### D2. Thirty days and five days are constants in the domain

`src/domain/zomato-sign-in.ts` holds `ZOMATO_SIGN_IN_LIFE_DAYS = 30`,
`SIGN_IN_DUE_WITHIN_DAYS = 5` and one pure function:

```ts
signInDue(
  { channel, signedInAt, hasSession, lastOutcome, signIn }, now
): { endsAt: string; daysLeft: number } | null
```

It answers non-null only when all of these hold:

- the channel is Zomato;
- `signedInAt` is known;
- the session is present;
- the last read worked (`readingWorked`), because a lapsed channel is already
  an issue and shows its own card;
- no sign-in is under way (`readSignIn` is not live), because then the stages
  hold the page;
- `now >= endsAt - 5 days`.

`daysLeft` is whole calendar days in Asia/Kolkata between now and `endsAt`, so
the title reads "in 5 days", "in 4 days", "tomorrow" and "today" and never
"in 0 days". Past `endsAt` with the last read still working (the cap is not
exact to the hour), it reads "today".

Rejected: a setting on the owner's page. Nobody has asked to tune it, and a
setting is a migration, a screen and a test for a number that may never move.

### D3. A new owner-only health read, `aggregator_credential_health_v3`

It returns everything v2 returns, plus `last_signed_in_at timestamptz`, the D1
date for the asked channel. It is `security definer` with v2's owner check,
`revoke ... from public` and `grant execute ... to authenticated`. Like v2,
it returns dates, booleans and a word, never anything from the session.

The adapter's `health()` calls v3 with the gate on and v2 with the gate off,
which is the toggle point for the read. Calling v3 in place of v2 keeps the
number of requests the same, so the request budget does not move. With the
gate off the adapter never calls v3.

Rejected: a separate `aggregator_last_sign_in(channel)` function. It would add
a request per outlet to every health read and to every badge count, for a date
that belongs with the rest of the credential state.

`AggregatorSyncHealth` gains `signedInAt: string | null`. The mock adapter
returns `null`, so the demo never shows the card (proposal, Non-goals).

### D4. The badge is the existing Zomato integration issue, with one more reason

`countNeedsOwner` already marks an outlet's `integrationIssue` when
`integrationNeedsAttention(state)` holds, and `deliveryAttentionTotal` counts
that issue once across outlets. With the gate on, the condition becomes
`integrationNeedsAttention(state) || signInDue(state) !== null`. Nothing else
in the counting chain changes, so the Delivery entry, the Zomato segment, the
outlet chips and Overview's one delivery row all follow (attention-badges:
*Delivery count surfaces share one channel breakdown*, *Overview summarises
badged destinations*). A Zomato that is both lapsed and due cannot be both,
because D2 requires a working last read, and even if it could it is one flag.

`integrationNeedsAttention` itself is not edited. It is shared with Hyperpure
and Swiggy, and the gate must leave them untouched. The OR lives in the Zomato
`countNeedsOwner`, inside the gate.

This fits the badge rule. A due sign-in is work only the owner can do (it needs
their OTP), and it resolves only when they do it. The existing scenario
*Advisory session expiry passes after a successful read* still holds: that is
`session_expires_at`, the idle claim, which this change does not read.

Rejected:

- **A separate Overview alert block.** Overview's Needs attention is derived
  from the badged destinations and adding a badged page must not need Overview
  edits. A second block would say the same thing twice.
- **A dot instead of a number.** The count is meaningful (1), and every other
  delivery issue is a number.

### D5. The card is the lapsed card's sibling, and Sign in again is a Reconnect that skips the probe's "still signed in"

`reconnectCopy` gains a fourth case, evaluated after the three lapsed cases so
a lapse always wins:

- Title: `Zomato signs you out in N days` / `tomorrow` / `today`.
- Body: `Sign in now and the reads carry on.`
- Action: `Sign in again`, `data-testid="sign-in-due-zomato"`.

It reuses `ReconnectCard` unchanged, the same warning card the lapsed states
use, in the same slot above the Needs-you rows. The owner-UI rule of one short
sentence and a verb-only button is kept, and the button names the act, because
"Reconnect" reads as repairing something broken.

Tapping it calls `requestReconnect(outletId, 'zomato', { early: true })`. In
`request-aggregator-sync`, a `reconnect` for `zomato` with `early: true`:

- **gate off** (`app_change_gate('zomato-sign-in-due')` read with the service
  role): refused `400 early_not_enabled`, and nothing is probed or dispatched;
- **gate on:** probes as today. `probe_failed` still answers 503 (no code is
  spent on a guess). Otherwise the rung is `full_login` whatever the probes
  said, and everything after it (dispatch, the `starting` stage, the stepper,
  the code field, the Hyperpure hop) is #46's path unchanged.

The decision is a new pure function beside `decideRung`:
`decideRungEarly(zomato, hyperpure)`, which returns `probe_failed` or
`full_login`. It has its own unit tests, so `decideRung` and its tests are not
edited.

A completed early sign-in writes a new `signed_in` row, so `signedInAt` moves
to now, `signInDue` answers null, and the card and every count clear on the
next read. That read is the one the stepper's **Done** already starts. A
stopped or abandoned early sign-in writes `expired` or `abandoned`, so the old
date stands and the card comes back with the same countdown.

Rejected:

- **Reusing Reconnect as is.** It probes, finds Zomato alive and answers "still
  signed in". That is the right answer to a repair and the wrong one here.
- **Dispatching `login.yml` from the client or a new function.** The dispatch,
  its dedupe and its `starting` stage live in `request-aggregator-sync`, and a
  second dispatcher would be a second copy of them.
- **A scheduled sign-in.** It needs the owner's OTP, so it cannot run unattended.

### D6. The lapsed path is the backstop and is not touched

If the constant is wrong, or the owner ignores the card for five days, the
session lapses exactly as today: `session_lapsed`, the lapsed card, Reconnect.
D2's "last read worked" rule hands over from this card to that one on the first
refused read, and the badge stays at 1 throughout.

## Security, money and offline

- **RLS:** no table or policy changes. `aggregator_auth_requests` stays
  unreadable to every client role. The date reaches the owner only through v3,
  which carries v2's owner check. The isolation suite gets one case: a manager
  and a biller calling v3 are refused.
- **Money:** none. No figure is read, written or computed.
- **Offline:** none. This is an owner surface and a server dispatch. The counter
  and kitchen read nothing it adds, and the outbox is untouched.

## Version skew

- **`aggregator_credential_health_v3`** is a new function. A published build
  calls v2, which is not edited and keeps working. A new build with the gate
  off calls v2 as well.
- **`change_gates` row `zomato-sign-in-due`** is inserted off, so a published
  build, which does not know the key, reads it as off.
- **`request-aggregator-sync`** gains an optional `early` field. A published
  build never sends it, so its requests take today's path byte for byte. Edge
  Functions deploy with the migration, ahead of the build. The new field is
  refused while the gate is off, so the function's behaviour for every caller
  is unchanged until the owner turns the gate.
- **`shawarmania-sync`** needs no change. `login.yml` already runs a full
  sign-in when dispatched, whatever the stored session's state.
- **Turning the gate off:** the card and the extra count go at the next page
  load, and an early request is refused. Anything the on path persisted is a
  real sign-in (a session saved by the same reader door, a `signed_in` request
  row), identical to what the off path's Reconnect writes, so nothing is
  stranded and no round-trip test is needed (`roundTrip: none:`).

## Open question to settle in the phase gate, not before

That a fresh sign-in while the old session is alive starts a new thirty days is
inferred (a new OAuth code grant, a new token), not yet observed. The phase gate
checks it on the first early sign-in: the next lapse must come about thirty days
after it, not thirty days after the previous one. If Zomato instead ties the
life to something an early sign-in does not reset, the card still gives the
owner five days' notice of the lapse, and Sign in again changes to wait for it.
That would be a follow-up, not a reason to hold this one.
