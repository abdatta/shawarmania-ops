# Proposal: Zomato Sign-in Is Renewed Before It Ends

> **Model**: Opus · **Wave**: D · **Depends on**: #46 · **Gate**: five days
> before Zomato's monthly sign-in runs out, the Delivery entry, the Zomato
> segment and Overview's Needs attention each count one delivery issue, and the
> Zomato page shows a card that says how long is left with a **Sign in again**
> button; tapping it runs the full sign-in with its stages and an OTP even though
> Zomato still answers, the card and every count clear once it completes, and
> the next lapse moves about thirty days on; a lapsed Zomato still shows the
> lapsed card, not this one, and counts once; nothing beyond a date reaches a
> client; and the four-role demo walkthrough still walks.

## Why

Zomato's partner sign-in has a hard life of thirty days, and the daily reads
cannot stretch it. They only keep its 24-hour idle clock wound. Production shows
it three times over, counting from the moment each sign-in's code was accepted:

| Signed in (IST) | Still reading at | Refused by | Life |
|---|---|---|---|
| 23 Aug 12:00 | 22 Sep 06:30 | 22 Sep 14:54 | 29.8–30.1 days |
| 23 Sep 00:17 | 22 Oct 20:57 | 23 Oct 01:43 | 29.9–30.1 days |
| 12 Nov 13:07 | 11 Dec 17:09 | 12 Dec 13:49 | 29.2–30.0 days |

So the date Zomato will sign the owner out is known a month ahead. Today the app
says nothing until it has happened: the first sign is a failed read, then a
lapsed card on the Delivery page, and only if the owner happens to open it.
Every Zomato read in between is lost until someone signs in again. After the 22
October lapse that took three weeks (sign-in attempts on 4 and 8 November
expired or were abandoned; it came back on 12 November). On 13 December Zomato
has been signed out since 12 December for the same reason.

Nothing is wrong in any figure while it is out, because a failed read writes
nothing, but the week's Zomato money is not read, a disputed week is not
noticed, and the owner finds out late.

The owner asked for the warning to show where they already look: as a number on
the Delivery entry and on Overview, once fewer than a set number of days are
left.

## What Changes

**A sign-in coming due is waiting work.** From five days before Zomato's
sign-in turns thirty days old, Zomato counts as needing the owner, exactly as a
lapsed Zomato does today, so it raises the same badges the same way:

- **Delivery** in the navigation shows 1 (added to any other delivery work).
- **The Zomato segment** of the channel switch and the outlet chip show 1.
- **Overview's Needs attention** shows its one delivery row, "1 delivery
  issue", linking to Delivery. No Overview code changes: the row already follows
  the Delivery count.

It counts once. A Zomato that is both due and lapsed is one issue, not two.

**The Zomato page says how long is left and offers the sign-in.** While it is
due, the page shows a Needs-you card in the same place and style as the lapsed
card:

```
┌─────────────────────────────────────────────┐
│ Zomato signs you out in 5 days              │
│ Sign in now and the reads carry on.         │
│                                             │
│ [ Sign in again ]                           │
└─────────────────────────────────────────────┘
```

The title counts down: "in 5 days", "in 4 days", "tomorrow", "today". **Sign in
again** runs the full Zomato sign-in, the same one Reconnect runs after a lapse,
with the stages from #46 holding the page and the code field appearing at
*Waiting for your OTP*. It runs even though Zomato still answers, because the
point is to start a new thirty days before the old one ends. Hyperpure is
brought along as it always is. When the sign-in completes, the card goes, the
counts drop, and the next due date is thirty days from that sign-in.

**What the owner does not see changes.** Before the five days, nothing new is
shown anywhere. A lapsed Zomato shows today's lapsed card and Reconnect, never
this card. While a sign-in is under way, its stages show, not this card.

## Change gate

**`zomato-sign-in-due` (`SD`)**, depends on nothing.

- **On:** Five days before Zomato's monthly sign-in runs out, Delivery and Overview count it as one issue and the Zomato page offers Sign in again.
- **Off:** Zomato's sign-in shows nothing until it has run out, and then asks for Reconnect.

The early sign-in is gated twice: the card that offers it only renders with the
gate on, and `request-aggregator-sync` refuses an early request while the gate
is off (it reads `app_change_gate` with the service role). Turning the gate off
strands nothing. The on path's only write is a real sign-in, which stores a
session in exactly the shape the off path's Reconnect stores, so `roundTrip` is
`none:`.

## Non-goals

- **Swiggy.** Its session has no measured life. The 12 November Swiggy sign-in
  is still reading on 13 December, past thirty days, so there is no date to warn
  against. It keeps its lapse-then-Reconnect behaviour.
- **Hyperpure.** Its token does not expire on its own and is recaptured by every
  Zomato sign-in. It gets no countdown of its own.
- **Signing in without an OTP.** The sign-in still needs the owner's phone.
  Whether Zomato's `scope=offline` refresh token could renew the session with no
  code is a separate question. If it ever can, this card goes away.
- **A countdown shown all month.** Outside the five days, nothing is shown. A
  date that is always on screen is status, not work, and the owner's surfaces
  keep status quiet.
- **Pushing a notification to the phone.** The app has no push. The badge is
  read when the app is opened, like every other count.
- **A setting for the five days.** It is a constant beside the thirty days. If
  the owner wants a different window it is a one-line change.
- **The demo.** The demo adapter returns no sign-in date, so the demo never shows
  the card. The four-role walkthrough is unchanged.

## Docs to update before archiving

- `docs/OPERATIONS.md`: *Expect a Zomato sign-in about once a month* (the
  five-day card and Sign in again, the thirty-day life with this table's
  evidence, replacing "roughly a month"), and the stage paragraph's
  `aggregator_credential_health_v2` reference, which becomes v3 on the on path.
- `docs/SCREENS.md`: the Delivery page's Zomato section (the due card).
- `docs/OPERATIONS.md` again: the early rung in the reconnect-ladder paragraph,
  which is where the ladder is described (`ARCHITECTURE.md` does not cover it).
- `docs/LIMITATIONS.md`: the thirty days is measured, not stated by Zomato; if
  Zomato shortens it the card comes late, and the lapsed card still catches it.
