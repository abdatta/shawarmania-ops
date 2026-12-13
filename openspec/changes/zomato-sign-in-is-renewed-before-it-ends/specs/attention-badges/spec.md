## ADDED Requirements

### Requirement: A Zomato sign-in coming due is one integration issue

A Zomato sign-in in its last five days SHALL make Zomato require intervention,
counted exactly as a lapsed Zomato is counted: once, in the Zomato family,
across every outlet, whatever else is waiting. It SHALL raise the Delivery
navigation badge, the Zomato segment, the outlet chips that lead to its repair,
and Overview's one delivery row, all from the same shared count. A Zomato that
is lapsed and due SHALL count once. A sign-in coming due SHALL NOT count toward
Swiggy or Hyperpure.

#### Scenario: Due with nothing else waiting

- **WHEN** the Zomato sign-in is in its last five days and no other delivery
  work waits
- **THEN** Delivery navigation shows 1, the Zomato segment shows 1, the Swiggy
  segment shows nothing, and Overview shows one row for 1 delivery issue

#### Scenario: Due beside other delivery work

- **WHEN** the Zomato sign-in is due and one Zomato week is disputed
- **THEN** Delivery navigation and Overview count 2

#### Scenario: Signing in clears every count

- **WHEN** an early sign-in completes and the counts are next read
- **THEN** Delivery navigation, the Zomato segment and Overview no longer count
  the sign-in

#### Scenario: Outside the last five days nothing counts

- **WHEN** the Zomato sign-in has more than five days left and its reads work
- **THEN** no badge or Overview row counts it
