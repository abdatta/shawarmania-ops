# Design: Attention alerts say what, and how urgent

## Context

An attention source (`src/features/attention/attention.ts`) returns a count, a
spoken label, and two optional overrides Overview reads: `summaryLabel` and
`tone` (`due` amber, `late` orange). Only fixed costs set a tone. Delivery's
`summaryLabel` is *N delivery issues*, because its count comes from
`countNeedsOwner`, which answers numbers per outlet and nothing about why.

## D1. A source reports alerts; Overview renders them one way

`Attention` gains `alerts?: readonly AttentionAlert[]`, where an alert is
`{ level: 'high' | 'medium' | 'routine'; text: string }`. `summaryLabel` and
`tone` are removed: every source that set them now reports alerts, so Overview
has one way to draw a row and no per-page branch.

Overview's row for a page is its first alert after a stable sort by level (high,
medium, routine); a source lists its own alerts most urgent first, so ties keep
its order. The row's tint is that alert's level. **+N** counts the alerts after
the first. A source with a count and no alerts gets one routine alert,
*`<entry label>: <spoken label>`*, exactly the words the row has today; that is
what keeps a new badged page working on Overview without editing it (spec:
*Overview summarises badged destinations*).

Rows sort by their level, then money first (`PINNED`), then navigation order.

**Rejected:**
- *Keep `summaryLabel` and `tone` and add a level beside them.* Two ways to say
  the same thing, and the owner asked for no per-case overrides.
- *A row per alert.* Three Zomato problems would push attendance off the first
  screen. The page lists them all; the row says the worst and how many more.
- *Level computed by Overview from the alert's kind.* Overview would have to know
  delivery and fixed costs. The source knows why it is asking; it says how loudly.

## D2. Levels reuse the two tints the owner already chose

`high` draws `TONE_SURFACE.late` / `TONE_ICON.late` with semibold text, `medium`
`TONE_SURFACE.due` / `TONE_ICON.due`, `routine` the plain row. The fixed-costs
page keeps using the tone tokens directly; only Overview's names change. The row
carries `data-level`, replacing `data-tone`.

## D3. One line

Each sentence is written to fit `ALERT_TEXT_MAX` characters, measured as the
widest one line holds on a 375-pixel phone (task 4.3). Measured on 14 December
2026 in the app: the text has 240 pixels beside a **+N**, at 12.25-pixel Nunito
Sans, and these sentences run at most about 6 pixels a character in the high
level's semibold (*₹1,02,400 overdue · 3 salaries, 1 rent*, 38 characters, is
207 pixels), so the limit is **38**. A unit test runs every sentence a source
can produce, at its longest inputs, against the limit. The text span also
carries `truncate` (one line, ellipsis), so a sentence that ever outgrows the
limit, a font the phone substitutes, say, shortens instead of wrapping.

**Rejected:** a two-line row with a detail line. The owner asked for one line.

## D4. Delivery's count carries its reasons, from the reads it already makes

Each `countNeedsOwner` entry gains optional `reasons`, built inside the same
pass from what it already reads (the channel's health, the outlet's event rows,
the disputed reconciliations); no request is added:

```ts
type DeliveryReason =
  | { kind: 'signed-out'; since: string | null }   // high
  | { kind: 'otp-waiting' }                        // high
  | { kind: 'stuck' }                              // high, a run silent for 30 min
  | { kind: 'unreadable' }                         // high, shape_changed
  | { kind: 'sign-in-due'; daysLeft: number }      // medium, #88's gate on
  | { kind: 'week-disputed'; count: number }       // medium
  | { kind: 'possible-duplicate'; count: number }  // medium
```

The integration reason comes from `integrationReason(health, now)` in
`src/domain/delivery-attention.ts`, which returns the first of OTP, stuck,
unreadable, signed out, or null. `integrationNeedsAttention` becomes
`integrationReason(...) !== null`, so the count and the words cannot disagree (a
test runs both over the same cases). `since` is the earliest unresolved
`session-lapsed` event's time at that outlet, or null when there is none.

`useDeliveryAttention` turns Zomato's, Swiggy's and Hyperpure's reasons into
alerts. An integration reason is per channel, so it is reported once however
many outlets carry it, the rule the count already follows (*A blocked
integration counts once*). Disputed weeks and duplicates are summed across
outlets. Hyperpure's reason comes from the health its count already reads; it
has no event rows, so its *signed out* has no date.

Words, each at most `ALERT_TEXT_MAX`:

| Reason | Sentence |
|---|---|
| signed-out | *Zomato signed out · 2 days ago*, *· yesterday*, *· today*; *Zomato signed out* without a date |
| otp-waiting | *Zomato is waiting for your OTP* |
| stuck | *Zomato's read is stuck* |
| unreadable | *Zomato's reply can't be read* |
| sign-in-due | `signInDueTitle` from #88, with "signs you out" shortened to *Zomato sign-in ends in 4 days* / *tomorrow* / *today* |
| week-disputed | *Zomato week doesn't add up*, *2 Zomato weeks don't add up* |
| possible-duplicate | *Zomato expense looks duplicated*, *2 Zomato expenses look duplicated* |

Days are IST calendar days, as #88 counts them.

**Rejected:** *a second read for the reasons.* It would double the delivery
reads on every Overview open; the reasons are already in hand.

## D5. Fixed costs

`overdueAlert(unpaid)` returns the level (`late` → high, `due` → medium, from
`overdueTone`, unchanged) and the sentence: amount, then *overdue* (high) or
*due* (medium), then the categories with their counts. When that is longer than
the limit, the categories become a count of costs. The months leave the row; the
spoken label and the Fixed tab keep them. `overdueWords` stays for the label.

## Money, RLS, offline

No money arithmetic changes: the amount is the figure the row shows today, whole
rupees. No table, policy or function is touched, so no RLS. Nothing works offline
that did not before; a count that fails to read keeps its previous value, and
now its previous words with it.

## Version skew

Nothing in the database changes, and nothing is stored. The adapter's new
`reasons` field is optional and read only by this build.

## Release

No gate (proposal). A revert puts the old words back; nothing persisted can be
stranded.
