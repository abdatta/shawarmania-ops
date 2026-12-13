## MODIFIED Requirements

### Requirement: Overview summarises badged destinations

Overview SHALL derive one Needs attention row per visible badged destination from the same shared count and permissions as navigation. A row SHALL show that destination's most urgent alert, link to that page, and disappear at zero; when the destination has more than one alert, the row SHALL also show how many more as **+N**. A destination that reports no alerts SHALL show one routine row reading its navigation label and its description. Once every row has read and none has anything waiting, Overview SHALL leave the Needs attention section out entirely rather than show it empty. Adding a new badged page SHALL NOT require editing Overview. Group badges SHALL NOT duplicate their children. Attendance SHALL be one approvals row across authorised outlets.

#### Scenario: Nested work becomes visible

- **WHEN** Attendance has five waiting approvals and Delivery has three issues
- **THEN** Overview shows one row reading *5 attendance approvals* and one Delivery row naming its most urgent issue with **+2**, and navigation's counts are unchanged at 5 and 3

#### Scenario: Nothing waiting

- **WHEN** every badged destination's count has read zero
- **THEN** Overview shows no Needs attention section, neither its heading nor a line saying nothing is waiting

### Requirement: A blocked integration counts once

Delivery attention SHALL count each of Zomato, Swiggy and Hyperpure once when it requires intervention, irrespective of repeated runs or affected outlets, and SHALL retain distinct outstanding reconciliation and duplicate-expense work. A normal running sync SHALL NOT count as an issue. Overview's alerts SHALL follow the same rule: one alert per integration that requires intervention, however many outlets it affects.

#### Scenario: All integrations stuck

- **WHEN** all three integrations require intervention and no other delivery work waits
- **THEN** Delivery navigation shows 3, and Overview shows one high Delivery row naming Zomato's problem with **+2**

#### Scenario: Advisory session expiry passes after a successful read

- **WHEN** a stored provider session expiry has passed but the integration still has a session and its latest read succeeded
- **THEN** Delivery navigation and Overview show no issue for that timestamp alone

## ADDED Requirements

### Requirement: An alert says what is wrong and how urgent it is, in one line

Each Needs attention row SHALL say what is waiting in one sentence that fits one line on a 375-pixel-wide phone, and SHALL be drawn at one of three levels: **high** (the app's orange, bold, with an orange hairline), **medium** (amber), or **routine** (untinted). A sentence that does not fit SHALL end in an ellipsis rather than wrap. Rows SHALL be ordered high, then medium, then routine; within a level, money owed SHALL come first. The navigation badges SHALL NOT change.

Delivery SHALL name its issues and their levels:

- high: a channel signed out, with how long ago when known (*Zomato signed out · 2 days ago*); a sign-in waiting for the owner's OTP; a read that has gone silent; a reply that could not be read;
- medium: Zomato's sign-in in its last five days, while `zomato-sign-in-due` is on; payout weeks that do not add up, with how many; possible duplicate expenses, with how many.

#### Scenario: Zomato signed out two days ago

- **WHEN** Zomato's reads have failed with the session no longer accepted since two IST days ago, and nothing else waits
- **THEN** Overview's Delivery row reads *Zomato signed out · 2 days ago* at the high level, and the Delivery entry still shows 1

#### Scenario: Sign-in coming due

- **WHEN** `zomato-sign-in-due` is on and Zomato's sign-in has four days left, and nothing else waits
- **THEN** Overview's Delivery row reads *Zomato sign-in ends in 4 days* at the medium level

#### Scenario: Two problems at once

- **WHEN** Swiggy is signed out and a Zomato week does not add up
- **THEN** the Delivery row reads *Swiggy signed out* at the high level with **+1**, and the Delivery entry shows 2

#### Scenario: Levels order the rows

- **WHEN** attendance approvals wait, a Zomato week does not add up, and Zomato is signed out
- **THEN** the Delivery row (high) comes before the attendance row (routine)

#### Scenario: A long sentence

- **WHEN** a sentence is longer than one line holds
- **THEN** it ends in an ellipsis on one line, and the row's height is that of every other row
