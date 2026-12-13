# Proposal: Attention alerts say what, and how urgent

> **Model:** Opus. **Roadmap:** #89, after #88.

## Why

Overview's Needs attention reads *1 delivery issue* whether Zomato signed us out
two days ago, a payout week does not add up, or Zomato's sign-in ends in four
days. The owner has to open Delivery to learn which, and how much it matters.
Fixed costs already say what is owed and are tinted by how late it is; nothing
else is. The owner asked for the same everywhere, without a case-by-case
override per page (13–14 December 2026), and approved the mockup that follows.

## What changes

Every Needs attention row says what is wrong in one line, and is tinted by how
urgent it is.

- **Two levels of alert, and routine work.** **High** is orange, bold, with an
  orange hairline: the look overdue fixed costs have today. **Medium** is amber,
  the look fixed costs have in the days they are normally paid. **Routine** is
  the plain row, for work that is waiting rather than wrong, such as attendance
  approvals.
- **One line, always.** Each sentence is written to fit a 375-pixel phone on one
  line. If one ever does not, it ends in "…" rather than wrapping.
- **One row per page, its most urgent alert first.** When a page has more than
  one alert, the row shows the most urgent and a small **+N** for the rest; the
  row opens the page, where every one is listed.
- **Order.** High rows first, then medium, then routine. Within a level, money
  owed still comes first (owner, 2026-10-20).
- **Delivery says which.**

  | Alert | Level |
  |---|---|
  | *Zomato signed out · 2 days ago* (also Swiggy, Hyperpure; *today*, *yesterday*) | high |
  | *Zomato is waiting for your OTP* | high |
  | *Zomato's read is stuck* | high |
  | *Zomato's reply can't be read* | high |
  | *Zomato sign-in ends in 4 days* (*tomorrow*, *today*; with `zomato-sign-in-due` on) | medium |
  | *Zomato week doesn't add up*, *2 Zomato weeks don't add up* | medium |
  | *Zomato expense looks duplicated*, *2 Zomato expenses look duplicated* | medium |

- **Fixed costs, shorter.** *₹27,300 overdue · 3 salaries, 1 rent* (high from
  the 6th), *₹18,000 due · 3 salaries* (medium, the 1st to the 5th). The months
  move to the Fixed tab, which already lists them. When the kinds do not fit,
  they become a count: *₹27,300 overdue · 5 costs*.
- **Attendance**: *2 attendance approvals*, routine, as today.

```
⚠ Needs attention
┃ ₹27,300 overdue · 3 salaries, 1 rent ›   high, orange
┃ Zomato signed out · 2 days ago   +1  ›   high, orange
┃ Zomato sign-in ends in 4 days        ›   medium, amber
  2 attendance approvals               ›   routine, plain
```

Badges do not change: the Delivery entry, the Zomato and Swiggy segments, the
outlet chips and the Expenses entry show the same numbers as before, and Overview
counts nothing differently. Only the words and the tint of Overview's rows move.

## Non-goals

- Changing what counts as an issue, or any badge's number.
- Words or tints on the navigation badges, the outlet chips or the channel switch.
- Naming the outlet in a delivery alert. One outlet trades; when two do, the row
  opens the page that names it.
- Notifications, sounds or an alert that comes to the owner unasked.
- A setting for the levels. They are fixed in code, one rule per alert.
- Dates on a disputed week. The Zomato page lists them; the row says how many.

## Change gate

No gate: a revert is enough (AGENTS.md, *A revert is enough*).

1. **The revert is clean.** Nothing is stored: no migration, no row, no outbox
   item, nothing in the browser's storage. The new words come from reads the
   build already makes, the same requests with the same answers. Reverting puts
   back the old words and nothing else.
2. **It cannot reach the counter or kitchen.** Needs attention is on Overview,
   which only the owner and a Franchise Admin open. The navigation badge, the one
   piece of the shell that reads an attention source, reads the count and the
   spoken label, and neither changes. The delivery and fixed-cost reads belong to
   the owner's and manager's sessions; a counter or kitchen session never makes
   them. No request is added anywhere.

## Docs to update before archive

- `docs/SCREENS.md`: Overview's Needs attention.
- `docs/OPERATIONS.md`: what each delivery alert means and what to do about it.
