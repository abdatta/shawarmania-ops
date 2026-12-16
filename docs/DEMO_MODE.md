# Demo Mode

> The machinery described here is **built** (`demo-mode-and-app-shell`, #3): the adapter seam, the gate registry, the demo session with its role switcher, and the safety rails all exist and are tested. The billing counter (#6), the manager's operational surfaces (#7) and the owner console (#8) are built on it and are all walkable now, over one scenario spanning both outlets. [Running a walkthrough](#running-a-walkthrough) is the route through it.

Demo mode renders the **entire** four-role experience with mocked data, so the product can be shown — to an investor, a prospective franchisee, or the staff who will use it — long before the backend behind it exists.

Demo mode lives at a dedicated route prefix: **`/demo/owner`, `/demo/admin`, `/demo/biller`, `/demo/staff`** — one shareable URL per role. The role lives in the URL, so a deep link or a reload reconstructs the whole demo session with no stored state, and the role switcher is nothing more than navigation between prefixes. The prefix is also the safety structure: the demo route tree has its own provider stack, built only from mock adapters, so mixing demo and real data is unrepresentable rather than merely guarded against.

## Where the link comes from

**The demo is not advertised on anything an unauthenticated visitor reaches**, and has not been since #8. It became something the owner distributes rather than something a visitor stumbles into, so:

- **the Super Admin's account menu** carries a **View Demo** entry;
- where it goes is `/demo` — the demo root, not a role path, because the banner's role switcher is right there and a recipient should not be pinned to whichever role the owner was looking at. Sending it to somebody is the browser's own share or address bar: a copy button that the clipboard may refuse (it does, over plain http on a phone) needs a fallback explaining itself, and that is a lot of menu for something the platform already does;
- **the link is still public.** Anybody it is sent to can open it with no account, because a shared link that demanded a login would not be a demo. What changed is who *finds* it, not who may open it.

Franchise Admins do not have the entry. That is a decision to revisit when somebody asks rather than an oversight — the link is public either way, so nothing is protected by the omission; there is simply no reason to widen an affordance ahead of wanting it.

**If you have been asked to run a demo and have no link, ask the owner for it from that menu.** There is no other route in, which is the point and is also the trap: keeping it out of the way in makes the demo undiscoverable to everyone else.

**Leaving the demo returns to the application root, and the root resolves.** Since the-root-resolves-instead-of-greeting there is no card there to land on, so a visitor with no session continues to sign in. That is the intended destination rather than a rough edge: the exit exists for the owner who was demonstrating, and somebody sent a demo link has no reason to use it. What demo mode owes is that leaving leaves, which the exit's own tests assert.

One consequence to expect rather than report as a bug: **following the link while signed in lands on the "you are signed in — this is the demo" gate**, for the owner exactly as for anybody else. It is not special-cased, deliberately. Continuing is one tap and is held per tab.

It is not a testing convenience bolted on the side. It is the delivery strategy: every screen is built in demo first, then made real one at a time.

## Why the app is built this way

The whole UI ships before any of it is wired up. Three things follow:

- **The product is demonstrable from very early on**, which matters to a business actively selling franchises.
- **Screens get designed against the awkward states** — a failed geofence, a cash mismatch, a sync backlog — which are tedious to reproduce against a real backend and trivial to stage against mocks.
- **Feature work becomes narrow.** A `*-live` change swaps one adapter and promotes one gate. It is not also a design exercise.

The classic failure of UI-first is designing screens the real data model cannot serve. Two rules prevent it:

1. **The schema lands before any UI** (`data-model-and-tenancy`, #2).
2. **Every mock is typed from the generated schema types**, so a fixture that drifts from reality is a compile error rather than a demo that quietly lies about what the system can do.

## The three gate states

Every surface is in exactly one state, declared in a single registry — `src/gates/registry.ts`, a typed build-time constant. Navigation and routing derive from it; promoting a surface is a one-line reviewed diff made by the change that earns it, never a runtime toggle:

| State | Real users see | Demo mode shows |
|---|---|---|
| `hidden` | nothing | nothing — not built yet |
| `demo` | nothing | the full mocked surface |
| `live` | the real feature | the real feature, with demo data |

A `hidden` surface is **absent**, not greyed out. A half-visible product looks unfinished in a way an absent one does not.

**Surface gates are not change gates.** These three states decide whether a screen exists, and only a deploy changes them — `demo-mode-and-app-shell`'s design D3 made the registry a build-time constant, and it still is. A **change gate** decides which behaviour a screen that already exists runs, and the owner turns it while the app runs (see [Releases](RELEASES.md)). That narrows D3 rather than reversing it: D3 refused runtime toggles for *whether a surface is reachable*, and still does; a change gate never adds or removes a surface, and a new surface still arrives `demo`, then `live`, through the registry.

**In the demo, every change gate starts on**, so a walkthrough shows the newest behaviour. The demo's **Change gates** page, at its address `/demo/owner/change-gates` — the demo has no account menu, so nothing links to it — turns a gate off to compare the two behaviours side by side. A demo turn takes effect at once and keeps the demo's orders, because the screens remount under the new answers rather than reloading; the answers and their history are kept in the tab's session storage, so a reload keeps them, and a demo reset forgets them with everything else. Its tablets are fixtures showing every state a real one can be in: running, waiting for a free moment, silent, failing.

Promoting a surface from `demo` to `live` is the visible outcome of every `*-live` change. The roadmap is done when no surface is left in `demo`.

**`hidden` also means "was here and is not any more", and that matters for revert
stories.** `cash-is-counted-not-closed` (#11) set `admin-daily-cash` to `hidden`
rather than deleting it: that change drops and renames nothing, so the old
day-close screen and its tables stay in place, dead, and a revert is one edit to
this file plus a deploy. `hidden` rather than `demo`, because the four-role
walkthrough must no longer offer a day close — the model it demonstrated does not
exist any more, and a demo of it would teach the wrong thing to the one audience
that has not seen the new surface.

**A surface the business decides it will never build is deleted, not hidden**
(#51). `hidden` is for one whose route still resolves in principle and whose
return is plausible; these are not coming back, and carrying seven dead screens
through every future refactor costs more than the one-line reversal is worth.
Deletion takes the **gate, the route, the component and the tests together**, so
no half of a withdrawn surface survives the other.

**It does not take the tables.** `inventory_movements`, `outlet_alerts` and
`alert_responses` keep their schema, their policies and their isolation
coverage. Dropping a live table is irreversible in a way removing a screen is
not, so withdrawing a screen stays a decision about the application. A later
change may retire them once the rows have been confirmed worthless, and it will
carry a down-migration when it does; until then they are recorded in
[Limitations](LIMITATIONS.md) so a reader finds a decision rather than an
apparent oversight.

The seven were `owner-comparison`, `owner-pnl`, `admin-pnl`, `owner-reports`,
`owner-alerts`, `admin-alerts` and `admin-inventory` with its movement ledger.
All had been `demo` since the day they landed, so **no real user ever saw a
navigation entry or a reachable route for any of them.**

**Two `live` surfaces may deliberately answer the same question at once, for as
long as one is being proved against the other.** During #11's overlap the derived
**Ledger** (`owner-ledger-statement`) and the manual **Ledger** form
(`owner-manual-ledger`) were both `live` and both genuinely worked — the manual
one simply had no navigation entry. That was honest, and better than a switch:
**the fallback was a tab, not a runtime toggle**, so the owner could open one
business date in each and compare them, which is the two-day acceptance test they
asked for with no engineering behind it. `retire-the-manual-ledger` (#12) ended
the overlap once that comparison had been made on real trading days: the manual
entry is gone from the registry entirely, not set to `hidden`, because its route
and its surface are gone too.

The owner Swiggy sync tab is live because its browser-free production reader
has completed a no-write rehearsal and a successful scheduled write from the
captured session. A money-reporting surface does not become visible merely
because its mock is complete.

Billing is now a worked example of that promotion without composition drift.
Real personal accounts receive manager history or staff phone surfaces; the
enrolled `/counter` branch constructs the Dexie-backed live adapter. `/demo`
still constructs only the shared mutable mock store, so ringing, undoing or
paying a demo order opens no IndexedDB delivery queue and no Supabase request.

## The adapter seam

```
        screens & features
                │  depend only on the interface
                ▼
    ┌───────────────────────┐
    │  Data adapter (typed) │
    └───────┬───────────────┘
            │
    ┌───────┴────────┐
    ▼                ▼
SupabaseAdapter   MockAdapter
 (real data)      (fixtures, typed from the schema)
```

The session provider is split the same way: a real Supabase session, or a demo session with an instant **role switcher**. Flipping between Super Admin, Franchise Admin, Biller and Employee without signing out is what makes a walkthrough compelling — and it is why demo mode needs no authentication at all, which in turn is why the demo can exist before auth does.

Concretely: interfaces live in `src/data-access/adapters.ts` (one per domain area, added by the `ui-*` change that needs them — `outlets` is the exemplar), mock implementations and their fixtures under `src/data-access/mock/`, real ones under `src/data-access/supabase-adapters/`. Screens read the seam through `useAdapters()` and the session through `useSession()`; the demo tree provides both from `src/demo/`, parsing the role from the URL.

**A screen that reaches for the Supabase client directly has broken the seam.** That is a review failure, not a style preference — and lint enforces it, twice over: no file outside `src/data-access/` may import the client, and nothing under `src/data-access/mock/` or `src/demo/` may import the client *or* the real adapters.

## Safety rules

Demo mode ships to production, because it has to be showable from a deployed URL. That makes these load-bearing rather than nice-to-have:

- **A demo session is structurally incapable of writing to real data.** Not discouraged — incapable, in four layers: the demo route tree only ever constructs mock adapters; lint forbids its modules from importing the client or the real adapters; a runtime tripwire makes `getSupabaseClient()` throw while the demo tree is mounted; and two tests fail if a write escapes anyway — a unit test that walks the demo tree with a spied `fetch`, and a Playwright spec that fails on *any* request leaving the app's own origin.
- **A real signed-in user can never enter demo mode silently.** With a persisted session present, every `/demo/*` URL renders an interstitial naming the signed-in state; continuing is an explicit choice held per-tab (sessionStorage), so it dies with the tab rather than sticking to the account. A biller who wandered into a demo and rang up fake bills would be a genuine operational problem.
- **The demo indicator is always visible and cannot be dismissed.** The banner strip — "Demo — fabricated data", with the role switcher beside it — is chrome, not state: rendered unconditionally by every demo shell, with no close affordance and no prop that hides it. Leaving `/demo` is the only way to remove it. This protects the business more than the viewer: a screenshot of invented revenue circulating as real trading data is a serious problem in a franchise sales conversation.
- **And the banner is how you leave.** **Exit demo** returns to the app root. Leaving is not dismissing, so the invariant above is untouched: the banner goes only because the fabricated data it warns about has gone with it. Every control in the strip either stays inside `/demo` or leaves it entirely, and none of them hides fabricated data still on screen. Before this, somebody handed the link had no way out but the address bar.
- **Mock data is obviously synthetic.** Invented staff (the four demo personas
  are literally named Demo Owner, Demo Manager, Demo Biller, Demo Staff),
  invented usernames, invented customers, plausible-but-fabricated figures.
  Ordinary demo accounts carry no associated email; only the invented Demo
  Owner has an invented account email in the mock's
  privileged account view. The two real outlets and real menu are public
  business facts, but no real people or phone numbers appear. Every fixture is
  typed from generated schema-derived types, so a shape the database could not
  serve fails to compile.

## What the demo dataset starts with

One mutable dataset is built per demo session (`src/data-access/mock/store.ts`) and shared by every mock adapter, so the figures on one screen are the rows behind another: the drawer's takings *are* the bills the counter rang, the Ledger's revenue *is* those same bills plus the recorded channel figures, and the owner console's sales *are* the bills summed. It is constructed per session rather than as a module singleton, so **demo state resets** and every walkthrough starts from the same place.

Nothing in it is authored as a total. Every figure the owner sees is derived at read time from bills, expenses, movements and closed cash records — which is why two screens cannot disagree, and why a fixture that contradicts its own ledger **throws at construction** instead of shipping a demo that cannot answer "why does it say 4 kg?".

Worth knowing before running one:

- **Both outlets trade, and deliberately not identically.** Kalyani is busier and carries every awkward state; Kanchrapara turns over roughly half as much, is short of nothing, and closed yesterday exactly. Two outlets of the same shape would make the comparison screen unreadable — a difference is only legible against something that is not different.
- **Kalyani has six fixed costs** (#79), dated from the session's today so the walkthrough reads the same any day: rent paid on time; a salary paid last month on the 2nd and counted in it, with an advance this month; one paid a month ahead; one who joined last month and is still unpaid for it, which is what Needs attention names; electricity settled higher last month; and garbage.
- **Each outlet numbers its own bills from 1001**, mirroring the per-outlet sequence the database enforces. The outlets have been trading a while: a customer's older visits, which the customer directory carries, are listed on their card as the bills below 1001 in the same sequence (the-card-lists-every-bill).
- **Every demo person has one canonical username.** Account creation on Team, correction
  and activation handover use the same namespace and validation as live mode,
  but the mock adapter never calls Auth, a mail provider or any real endpoint.
- **A shift is already open** for Demo Biller at Kalyani, so a walkthrough lands on the counter able to ring a bill. The whole shift lifecycle is walkable from there: **Hand over** on the tablet, **Leave counter** from the holder's phone, and **Finish day** with its readiness sheet — each ending the shift for a recorded reason, and each leaving the tablet on the request screen a real counter shows overnight. **Start again** puts the open shift back. Kanchrapara's shift has ended; no persona stands at that counter.
- **The full billing day is already coherent.** It includes direct Mark Paid tender capture, a Cash + UPI split, an order paid on handover, a reasoned cancellation, one open order, one payment not sent yet, one command needing attention and a repeat customer found only after their complete phone is entered. Aggregator trade remains in the demo ledger rather than masquerading as a counter tender. The paid examples reuse the same bills counted by Cash and the owner console, so adding lifecycle context does not invent revenue.
- **Six Kalyani people walk By staff month by month** *(by-staff-follows-the-month)*, added by the demo root alone, so no unit test counts them (the browser suites run the demo and do: Team at Kalyani lists *Demo Gone Last Month* under Deactivated), all dated from the session's today: *Demo Gone Last Month*, deactivated on the 20th of last month and never removed (the Naresh case); *Demo Back This Month*, away from the 2nd of two months back to the 1st of this one; *Demo Week Off*, a week off last month with one manual arrival inside it; *Demo Late Return*, back at 15:00, after the deadline; *Demo Quick Undo*, off and on within five minutes; and *Demo New Joiner*, from this month's 2nd. The Staff persona has a two-day break of its own, so My attendance shows one, and *Demo Prep Cook* (switched off today) and *Demo Former Staff* (removed in June 2026) show the other cases. Reactivating anybody from Team records the break it ends, as the live function does. *Change gates → Staff by month* turns it all back to the old picker.
- **Start again** in the demo banner puts everything back. It states what it discards first, and it keeps you on the role you are looking at.
- **The counter handshake is walkable from both ends in one demo session.** Hand over on the tablet, ask for a shift naming a persona by name, then read the four digits and switch roles to type them in — the request, the code and the shift are session state, so they survive the role switch. The shift that opens is the one bills are then attributed to, so the next sale is rung under whoever just approved it. An unrecognised name behaves exactly like a recognised one: same code, same wait, same timeout, and no card on anybody's phone. Three wrong codes destroy the request, as they do for real.
- **Tablets agrees with that same counter.** Kalyani's card names the demo shift
  holder and derives bills, effective Cash/UPI, waiting orders and drawer Cash
  from the shared demo store. Kanchrapara states that nobody is at its counter.
  The reading time and all figures move together only when the surface is opened
  or **Re-read** is pressed, matching the live no-subscription contract.
- **Tablet editing is part of the same walk.** From the owner's Tablets view,
  open **Edit** to rename a tablet. Try an outlet move on the default cards to
  see the confirmation followed by the same actionable refusal live mode gives
  a busy, stale or unresolved tablet; the successful regrouped-card path is
  covered by the UI test with a fresh-zero fixture. Switch to the manager
  persona to see the outlet fixed and the name-only edit; **Start again**
  restores every demo tablet and its original outlet. The walkthrough changes
  device context only — it never edits a historical bill or order.
- **The old counter PIN surface is gone.** The walkthrough uses the same
  tablet↔phone handshake story as production; no personal password or PIN is
  typed on the tablet.
- **The Biller walkthrough is the enrolled tablet's own screen, not a copy of
  it.** `/demo/biller` mounts the same shell `/counter` mounts, so it has no
  navigation, no account menu and no sign-out, and expenses sit as a panel
  beneath the till rather than behind a tab. It is a leaf address: nothing
  resolves beneath it, exactly as nothing resolves beneath `/counter`. The demo
  banner is pinned above it, because that page scrolls and the banner may not.
- **One sale carries an after-departure attribution exception.** The morning
  operator left from their phone at 11:00; the tablet, offline, took ₹417 more at
  11:45 before it learned. That bill stays in the day's takings, keeps the
  departed operator as flagged last-known context, never appears in the incoming
  operator's shift, and waits in Admin → Billing for a manager to confirm the
  operator, name another, or record that it cannot be established.
- **Business dates are relative to today**, resolved through the outlet's own cutover. Every seed written as days back, a person's deactivation included, counts from that same today and never from the calendar day: the two differ from midnight to the cutover, and a seed on the wrong one tells a different story for those hours. **Four days traded at each outlet**: the three before today are counted and signed off, and today is open and can be closed during a walkthrough. Four days rather than one is what gives a period report and a comparison something to be a period *of*.
- **Things have deliberately gone wrong**, all at Kalyani, because a demo where nothing does demonstrates nothing: yesterday's drawer was ₹240 short, a bill for yesterday arrived after that day had been signed off — which the cash screen reports as a reconciliation exception rather than quietly absorbing — arrivals are recorded and waiting for a manager, one of them taken well outside the geofence, the aggregator sync has work needing the owner, and a counter tablet is holding bills it has not managed to send.
- **A delivery platform charged on a day with no orders**: five days ago Kalyani's Swiggy row has no sales and a negative receipt, as Zomato posted at Kalyani Cafe on 1 October 2026, so *One revenue* shows a commission line with no revenue beside it. Its other delivery days cover a stated commission and one still waiting.
- **Today carries a bulk delivery**, bought and mostly unused, so the Ledger reads like a shop rather than like a spreadsheet of identical days. It was here to give the P&L's basis toggle something to show; #12 withdrew the toggle and #51 withdrew the P&L, and it earns its place on the Ledger alone.
- **The menu is the real one**: Kalyani Cafe's sixty items in ten categories, names, prices, descriptions and veg markers as the owner's own Menu screen shows them, at both trading outlets. It is long on purpose — the counter's menu column scrolls, which is what its search is for (`the-demo-bills-like-the-shop`).
- **The Menu screen's Share button hands out a brand-site address.** The brand site serves real trading outlets only, so a demo outlet's address — made from its name exactly as the database makes one — finds no menu there. Sharing it writes nothing; a demo that faked a working public menu would be demonstrating something that does not exist (the-menu-is-public, D6).
- **The offline states are the real ones, reached from the demo indicator.** The yellow strip carries a **connectivity** control on the Biller walkthrough: *Online*, *Offline: network dropped*, and *Offline: closed and reopened*. Nothing about the behaviour is simulated — the queue, the escalation, the drain and the resumed-tablet provenance are the shipped ones, and the control only stands in for the network going away. Aeroplane mode and the DevTools offline toggle still work exactly as they did, and win: if the browser says there is no network, the counter is offline whatever the control reads. The control is absent on the three phone walkthroughs, because no phone shell has a local queue to demonstrate.

## Running a walkthrough

Twelve minutes, four roles, no preparation. **Start by getting the link** — see [Where the link comes from](#where-the-link-comes-from); it is in the Super Admin's account menu and nowhere else. Open it, and if you are signed in, tap **Continue to demo**.

Press **Start again** in the banner first if anybody has used this tab before you.

**A refused save points at the field** (#90). On any of the owner's add sheets, Add outlet for one, press the save button with nothing typed: the first box missing a value turns red, says why underneath, and takes the cursor. Turn `field-attention` off on the Change gates page to see the old sentence at the foot of the sheet instead.

**1 — The owner, and why any of this exists** (`/demo/owner`)

Both outlets are on one screen. Read the two sales figures aloud: they are different, because the two shops are. Point at Kalyani's attention line — *arrivals waiting for approval*, *drawer ₹240 short* — and say that none of it was typed anywhere; each is a count of rows the audience is about to see.

**Show the bar itself while you are here.** Four entries, all of them reachable with a thumb. Tap **Setup**: a card opens above the bar with a tail pointing at the tab that opened it, and the count that was sitting on Setup moves onto Delivery inside it. That is the rule worth naming out loud — folding a screen behind a heading must never fold what it is waiting on out of sight, so a shut group carries the sum and an open one shows the parts, and the two are never both on screen.

Then open **Outlets** from inside Setup: a list, one row per outlet, each saying in one line how its tablets are — *1 unsent*, *3 unsent* — and whether the shop is Open or Closed, in plain words. Tap Kalyani: its own page, with its details as tiles and its **Tablets** underneath, all under its name. **Back** returns to the list; open the same page from Overview's *Online* link and Back returns to Overview instead.

On that page's **Tablets**, open **Edit** on one of the cards and rename it. Try moving a
card and read the confirmation before the default live/stale fixture refuses it;
that refusal is the safety behavior. The component test supplies a fresh-zero
idle fixture to cover the successful regrouping path. Switch to the manager
persona to show that the outlet is fixed for a Franchise Admin and only the name
can be changed. **Start again** restores the original grouping. No part of this
walkthrough changes historical bills or orders.

**How each outlet serves** (#60). The same section, and the same counter, run live against the real settings; here they run against the demo store, where the choices live on the fixture outlets.
Kalyani's page has **Orders** between Details and Tablets, set the way the owner's
shop runs: **Dine-in and takeaway** on with both types offered, **Table numbers**
inside dine-in's reach — there is no count to type — and **Packaging charge**,
offered only because takeaway is, at *Flat per order*, **₹10**, free for gold
members. Each option opens inside the tile it belongs to, on the other of the two
surface tones. Turn **Dine-in and takeaway** off and the page folds to one switch
with nothing beneath it: that is what a new outlet sees, and its counter bills
without asking how the order is served. Turn it back on, pick **Per bag**, and
clear the price: Save refuses to start charging until a price is typed. Take
**Takeaway** off and the packaging goes with it; put it back and press **Cancel**
to return to what is stored. **Kanchrapara**'s page shows the other packaging
choice, ₹5 a bag. Switch to the manager and open Kalyani: the same section, and they can change it too —
but the Details card above it has no Edit, because the cutover and the check-in
fence stay the owner's.

Then open **Attendance** from the owner's own navigation — no appointment, no switching, and the address stays inside the owner's shell. Use the outlet selector to move to **Kanchrapara**, the shop this owner holds no assignment at: one arrival is waiting there, and they settle it. The demo's emulated position is at Kalyani, so the rule asks for a reason first and records that the approver was not on site — the same rule the outlet's own manager answers to. Note who is *not* on that roll-call: the owner and the manager are not staff there, so nobody is pretending to record their arrival. Then open **Cash** at the same outlet: the day is all there, and the close and the withdrawal are not, because the drawer comes from the assignment. Switch the selector back to Kalyani, where the owner *is* the manager, and the same screen offers both — which is the whole boundary in one gesture. The outlet you last picked is where the next screen opens, so nobody answers that question twice.

**Below Orders, Kalyani's Loyalty section** (#62) is already on, with the owner's
numbers: 5 points per ₹200, a 5% cap, gold members at 1× with a 30% cap for six
months, and billers allowed to upgrade at ₹2,000 a month. Change the gold cap in
the **Points** tile and watch the same box under **Gold members** follow — every
gold-only setting is shown in both places as one value. Turn **Gold members** off
and every gold line disappears from the page, the Customers surface and the
counter; turn it back on and press **Cancel**. **Kanchrapara** starts all off.

**Then Customers, from Analytics** (#86). It opens on Kalyani as one list, most recently seen first, each row
reading *Points · Spent* over the last 30 days and when they were last seen.
Open **Filter**: pick **Gold** under Members and watch **Gold since** appear
among the sorts; tap **Spent**, then tap it again to flip it lowest first, and
read the orange line under the search. **Clear** it. Open *Moumta Ghosh* in
place: her figures beside all time with their ranks, her three dishes, and her
bills as a timeline; tap a dot for that day's bill. Correct her name with the
pencil, in the header. Then **Select**, tick two customers and press
**Campaign**: New campaign opens with exactly them chosen. Now go to the counter
as the Biller and key Ritika's or Moumita's number: the star is on the match before
it is accepted, on the order's card and on the bill. Back as the owner, take
Moumita's gold away in her row: the order already rung keeps its star, because it
records what was true when it was rung.

**2 — The manager, where the numbers come from** (Admin in the banner)

**Overview** — the same page the owner just read, under the same name, and say so out loud: the manager did not get a lesser screen, they got the same one with the database answering it differently. One card instead of two, because `outlets_select` hands them the outlet their assignment names and nothing else. The page is titled for that shop rather than "All outlets", and there is no **Open** button — that leads to a Super Admin surface, and a button that ends in a not-found is worse than no button.

**Expenses** — today's spending, with the cash rows marked. Only those reach the drawer. Press **Add**: the category is a tile from the owners' list (#81). Pick **Other** and try to save without a note, and it asks what it was for. As the Owner, **Manage categories** beside Add opens the list, where a choice can be added, renamed, moved or removed, and a new one is a tile at once for Staff.

**Cash** — everything above the one input is worked out. Type a figure a couple of hundred short of the expected closing and watch the difference appear *as you type*, in words as well as sign. Then switch the day picker to yesterday: that day is closed, it was ₹240 short, and **a bill arrived after it was signed off** — reported as a reconciliation exception, with the closed figures untouched. That is the single most important thing this app does.

**Outlets** — the manager's list holds the one shop they run, and nothing else. On its page there is no Edit, no Recapture and no Mark closed, and that is the database's answer rather than the screen's. Its **Tablets** section is the point of the surface: it is the only route to a counter setup code, so this is where a manager whose tablet died starts.

**Customers** — the owner's surface over Kalyani's customers only. *Sourav* has
only ever bought at Kanchrapara, so he cannot be found here at all.
Open *Arjun Das* in place, who has only bought at Kalyani: the pencil and the
star are there. Open *Ritika Sen*, who has bought at both: the pencil is not, but
the star is, because gold at Kalyani is Kalyani's to give (#62). Her figures count
Kalyani's bills alone.

**3 — The counter, which never blocks** (Biller)

**This is the enrolled tablet, not a demo of one.** The same file runs here and
on the hardware at Kalyani: one screen, no tabs, no way out except the demo
banner pinned above it. The header names the *device* rather than a person,
because a tablet is set up rather than signed in.

A shift is already open. Ring a direct sale—tap tiles, decide the customer from the keypad row (or **Skip**), tap **Mark Paid**, then **Cash**, then confirm **Mark Paid**. Cash and UPI both begin neutral. The screen clears after local acceptance; expand the new row under **Bills this shift** and use its relative five-minute action to reopen the prefilled tender dialog without changing the bill. The action counts in minutes, switches to seconds below one minute and disappears at expiry; the adjacent demo controls jump to 59 seconds or expiry without a five-minute wait. Repeat from an order paid on handover. Kalyani offers dine-in and takeaway, so each order waits for one as it waits for the customer: tap **Takeaway** and the ₹10 packaging line joins the bill. For split tender on a takeaway Classic (₹145), key `100`, tap Cash, tap UPI for the ₹45 remainder, then Mark Paid.

Ring another item, decide the customer and choose the primary **Order** action. It appears directly in the Counter's compact **Open orders** rail—there is no separate one-slot latest-order card. Its complete preparation lines and amounts, optional customer and total lead the card; `Order #xyz` is only a small reference, today's timestamp is relative, and the current biller's name is not repeated. Mark it paid, or cancel after a preset fills the editable reason field; the paid bill moves below the divider into **Bills this shift**, where Cash and UPI totals remain visible at zero, rows read **Today** with the time, and each bill expands to immutable details. Tap the customer row to open the keypad. Key `9000` to see the outlet's own recent customer suggested with a count of the others; tap it to fill the number, and the saved name resolves. Key `5003801867` instead to see a ten-digit number the mobile rule refuses turn red and offer no save. **Skip** takes one tap and confirms nothing. Swiggy, Zomato, Card and Other never appear as payment categories; aggregator trade is demonstrated in the Ledger instead.

**Points and gold at the counter** (#62). Do this on a fresh demo (a reload
restarts it), before the owner upgrades Moumita above. Ring a Classic and key
*Moumita*'s number (`9000000104`): her balance, 36, sits large on the right of her
card, and because she has paid over ₹2,000 at Kalyani this month the card says
*Eligible for gold* with **Upgrade to Gold**. The confirmation says to check with
her first and names the date her gold ends, in bold; upgrade her and the
eligibility line goes. Switch the demo offline and try it on somebody else: it
needs the internet. Accept her, and **Use N points** appears beside **Add
discount**, naming the most this bill may take — for a gold member, 30% of the bill
after other discounts, and never more than the balance. Tap it: the pad opens on
that number, with *Balance* and *Max this bill* beneath; type more than the max and
the readout says *At most N on this bill* in red. Use it, and *Points (N)* joins
the bill's rows. On another bill, *Priyanka* (`9000000106`) holds 8 points and is
not gold, so her cap is 5%; *Imran* (`9000000107`) spent points on a bill that was
then voided and sits at −4, so there is nothing to use and the button says so.

**Edit an order, and watch what the workspace does about it.** Tap the pencil. The composer takes the accent outline and names the order; that order leaves the list and its own card slides left to meet the composer's edge, so the two read as one piece of work. The composer's footer—total, customer fields, Save changes and Cancel edit—**moves onto the card**, leaving the composer as the items alone; there is never a second copy of either. Scroll the rail through this shift's bills: the card holds its place until scrolling would lose it, pins at the edge, and comes back. Add an item, change the customer, save, and see the draft you had in progress restored exactly.

**Then serve it the way Kalyani does** (#60, with the owner's settings above).
Tap an item. **Dine-in** and **Takeaway** sit above the customer row, neither
chosen, and **Order** and **Paid** wait for one, as they wait for the customer;
tapping a chosen chip again takes it back.
Tap **Takeaway**: a **Packaging** line of ₹10 joins the bill, last — flat for the
order, so there is nothing to count. Key Ritika's number (`9000000101`): she is
gold, so it reads *₹10* struck through and *Free*, and the total drops by exactly
that; decide *Skip* instead and it is charged again. Tap **Dine-in**: the
packaging goes, and a popup asks which
table on a number pad. Key **3** and *Done*, and the chip reads *Table 3*; save it with
**Order**, and the rail calls it *Table 3*, never by its number. Now tap another
item, **Dine-in** again, and key **3**: it turns red — *Table 3 is already open.* — and *Done* will not take
it. Tap **Edit here.** and table 3's order opens for
editing, as its card's Edit would; *Cancel edit* brings back the bill you had
started. Or key **12** instead, which any number up to 999 may be. Save, then mark it Prepared and Paid: its bill reads *Table 3* under Bills
this shift, and table 3 is free again. Have the owner offer **Takeaway** alone and
come back: no chip at all, and every order is takeaway with its packaging. Turn
**Dine-in and takeaway** off and the counter bills as an outlet that has chosen
nothing does, without asking. **Start again** puts Kalyani back to the owner's
settings.

**Narrow the window** until three columns no longer fit. Nothing rearranges and nothing becomes a tab—the workspace scrolls sideways, each column about a phone's width. That is why there is no Open orders, My shift or Menu entry in this shell: all three are columns that never leave the screen. On a busy evening the middle column scrolls **beneath** its Cash and UPI totals, which stay pinned, and anything needing attention sits above the bills rather than under all of them.

**Then end the day, which is the part that used to refuse without explaining.** Tap **Finish day**. The sheet sends what is ready, asks the server, and then names each thing genuinely in the way — the refused payment and the open orders — with the action that clears it. A still-editable recent payment is advice rather than a blocker: you may review it, keep billing, or finish anyway. So is an order paid upfront whose food is not ticked Prepared yet: the sheet says the day change will mark it prepared at 04:00, and finishing leaves it on the rail until then. Clear both blockers and finish, and the tablet drops to the screen a real counter shows overnight: **ask for a shift, read four digits, and switch roles to approve them**. Three wrong codes destroy the request, as they do for real. An unrecognised name behaves exactly like a recognised one.

**Or leave from the phone instead.** As the persona holding the shift, open their home and use **Leave counter**. The confirmation says authority ends immediately and recommends Hand over for an ordinary change — and warns that an offline tablet may record later sales under your name as flagged context. Which is exactly what the demo's 11:45 bill is.

Switch to **Admin → Billing**. **Bill 18 is marked *After operator left*.** Open it: it explains that the tablet recorded the sale after the morning operator's shift had ended, that the money is included in the takings regardless, and that the operator is preserved as last-known context rather than reassigned. Confirm them, name somebody else, or record that it cannot be established — whichever you choose is *appended*, and the original flag and attribution stay. Then filter the bills by revenue date and open one detail, void it with a reason, then follow the instruction to ring the corrected sale manually on the enrolled tablet. In Open orders, cancel the stranded order with a reason. Delivery shows the same problem as read-only metadata and never exposes its contents or customer.

**Now do the part that convinces people.** In the yellow strip, set **connectivity** to *Offline: network dropped*, and ring three more bills. The counter keeps taking money; the sync indicator counts up and escalates at five waiting. Set it back to *Online* and watch the queue drain, with the bill numbers appearing only as each bill lands — never before, because bill numbers are the server's. Nothing here is simulated but the network itself: aeroplane mode does the same thing, and the control exists because nobody opens DevTools in front of a prospect.

**Then show the harder one.** Set connectivity to *Offline: closed and reopened* — the tablet was shut and started again with no backend. It comes back on the same shift, with the menu, the outlet pipeline and this shift's bills each labelled *as of* their last successful read, because that is the last moment they were known to be true. Hand over is refused, and so is Finish day, which says why rather than failing quietly. Ring a bill anyway; it is captured. Return to *Online* and it delivers, once.

Try to sell the Lebanese Chicken Shawarma: it is on the grid and refuses to be sold, because the kitchen has run out. A tile that vanished would read as a bug to whoever was looking straight at it. It shows **Unavailable** where the others show a price, and no price at all — a figure nobody can sell is a figure a biller might quote by mistake.

**4 — The employee, and the geofence** (Staff)

One big button. Today has not been started, so press it. The demo runs every gate on, so this is #81's Home, the **Today pass**: the button spins while the phone reads, and standing at the counter (where the demo's emulated position puts you) the day is **approved at once**, with a drawn tick where the button was, because a check-in measured inside the fence needs no manager. Late is still recorded.

To try every other case, use the **phone location** switch in the banner, shown to Staff and Admin: *This device* (the browser's own position), *At the shop*, *Away*, *Location off* and *No signal*, each answering after a second as a phone does. Press **Start again** first, then choose *Away* and press Check in: a popup asks *You don't seem to be at Shawarmania Kalyani*, with **Check in anyway** (and *Your manager will need to approve it.* beneath), **Not now**, and **Why?** for the numbers. Check in anyway and the day reads *Waiting for your manager*, with **Check my location again**: press it still *Away* and it writes nothing, saying so in red for three seconds; switch to *At the shop* and press it again, and the day is approved. *Location off* shows how to turn location back on.

As the **Franchise Admin**, open Kalyani from Outlets: **Attendance**, straight after Details, has two switches. Turn **Manager approves every check-in** on, save, and a check-in at the shop waits again, as every check-in did before #81. Turn **Block check-ins away from the shop** on instead and a check-in from *Away*, or with *Location off*, is refused with **Check-in denied** and one **OK**; the manager records that day with **Record arrival**. Press **Start again** afterwards, which puts both switches back off.

Then look at **My attendance**, a month calendar whose counts sit inside the marks they count, with today's date under the heading. Tap any day for its detail. It shows a month rather than a run of good days: a day approved by a manager standing at the counter with no reason asked for; one approved from elsewhere, showing that the approver was not at the outlet and the reason that cost them; days *Auto-approved at the shop*; a day still waiting, one of them from down the road at 13:40 and so late as well (the 23rd in the owner's round); a late arrival against the outlet's 13:00 deadline; and days with nothing recorded at all, which read as absent without any row existing. The employee sees every one of those facts exactly as the manager does. Asymmetric visibility in a monitoring feature is how it becomes something staff resent.

As the **Franchise Admin**, the same days are approvable from the attendance day. Standing at the counter — which is where the demo's emulated position puts you — approving is one tap and asks nothing. Move the browser's position away from Kalyani and the same action asks for a reason first, then records it on the day for the employee to read. Each waiting row also carries a small box ahead of its Approve and Deny: press it on one person and then another — there is no Select all to show, deliberately — and the day picker at the top is replaced by a bar stating the count and offering Approve, Deny and Clear, with the per-row buttons standing down while it is up. Emptying the set puts everything back. Approving names everybody selected before anything is written, one person included. With both outlets on screen the same one reading is inside Kalyani's fence and outside Kanchrapara's, so the sheet says which rows are normal and which need the reason, and afterwards only the far outlet's rows carry it. **By person** then shows one staff member's month with the counts, which is the second axis the day view cannot give you.

The same Kalyani roll-call also demonstrates denial without turning the screen
into an audit console. Deny the runner's outside attempt: the sheet contains an
editable *Not at outlet* reason and one unchecked *Prevent another check-in
today* box, and it never reads the manager's position. Leave it open to show a
staff retry, or check it and then reopen the settled row's single *Correct
attendance* action to allow another check-in with a reason.

The two-outlet person's older day is the wrong-outlet recovery story in one
coherent record: their Kalyani attempt was denied, the absent outcome remains,
and a newer unverifiable Kanchrapara attempt is waiting. Their employee/owner
history names both outlets and every decision; the former outlet manager sees
only the evidence and decision within their own scope. The retry-prevented
runner day and the employee's audited present correction cover the other compact
correction states without inventing a separate scenario.

**5 — Close the loop** (Admin, then Owner)

As the manager, **raise an alert** — four fields. Flip to the owner: it is in the inbox, naming its outlet. Reply to it, and point out that the status did not move — replying and acting are separate. Then **Acknowledge**, **Resolve**, **Close**, and note that the sequence cannot be skipped and that closed is final.

Finish on the owner console. The alert count has changed, because it was always a count of the rows you just wrote.

**Afterwards:** press **Start again** so the next walkthrough begins where this one did.

### The kitchen, rung from the counter *(#70)*

**Kitchen** sits beside the four roles in the switcher while the `kitchen-tablets` part is not hidden. It is the real kitchen board on a kitchen shift already open. Open **Biller** in one browser tab and **Kitchen** in another: an order saved at the counter appears in the kitchen within a second, shaking and ringing, because the demo mirrors its orders between same-origin tabs for exactly this scene. ACK it, edit it at the counter, and watch it come back *EDITED* with the added dish marked; cancel one and watch it turn red until **ACK cancel**. Back in the **Biller** tab, each card's kitchen slot shows a single tick until the kitchen tab presses ACK and a double tick after, because the mirror carries the demo kitchen's acknowledgements and filter too (#72); edit the order and it goes back to a single tick. **Start again** in either tab starts both again, so the counter and the kitchen stay one demo. The mirror is demo-only; real tablets meet at the server and nowhere else.

**The same two tabs walk the rest of #74.** In the **Biller** tab the counter is the menu and a two-column rail with Bills and Expenses below; give a new order a label (*Red shirt*) and put a note on a dish (*No sauce*). In the **Kitchen** tab the dish arrives with its note and without the label, which stays on the counter. Press **Done** there: the card collapses to a gray receipt, and in the Biller tab that kitchen's dishes fill orange and shine while the order's bell swings to the handbell. Tick the dish at the counter and the fill clears, and the receipt leaves the kitchen. Add a dish to the order after Done and a new ticket, *#N · 2*, rings in the kitchen with only the new food; remove food after Done and the kitchen hears nothing. Undo on a receipt returns the card.

**How the mocks know.** `createDemoData({ dishTicks })` takes `'demo'` (ask the demo's own Change gates answer each call; the demo root passes this), `'on'` or `'off'`. A test or component rendered without a gate snapshot gets `'off'`, the default, so its mocks run the old path like the component does. The dish records — labels, notes, ticks, Ready and Undo — live in a typed sidecar on the store, seeded only when the demo starts with the gate on, so the schema-typed fixture rows stay valid. The counter's snapshots own labels, notes and ticks and the kitchen's own Ready and ACK; Ready records merge across tabs by command id and an Undo is never lost. The two-tab mirror is the demo's own channel and is never mounted in the live tree. No demo action writes real data.

### Delivery orders *(#83)*

With **Delivery orders** on in the demo's Change gates (it starts on), Kalyani offers Delivery. The rail opens with two delivery cards: one still cooking, with a *No mayo* note, and *SWG 3342* with every dish ticked, ready to hand over. Tap **Hand over** and watch the button fill for five seconds; tap again to undo, or let it go and the card leaves the rail and appears in My shift, where **Take back** returns it. Ring a new one with the blue **Delivery** chip: no total, no customer, no Paid. The **Kitchen** tab shows the blue DELIVERY tag, and the owner's Billing history has a **Delivered** tab and a Counter / Delivery pill on Stats; Items and Sales have the same pill. Turn the gate off and every one of these goes, and the demo's Kalyani offers no Delivery. `createDemoData({ deliveryOrders, deliveryWalkthrough })` takes the gate the same way `dishTicks` does; the walkthrough's seeded orders are added only for the demo root, so unit tests keep the ordinary seed.

### Campaigns *(#85)*

As the **Owner**, open **Campaigns** under Analytics, beside Customers. No other role has it. The page is a list of three: *New menu* (a draft), *Diwali offer* (a thousand customers, 47 into its third batch of a hundred) and *Weekend combo* (done, with its receipts). **Nothing in the demo sends, links or shows a code**: the sender is a program on the owner's laptop, and the demo has no laptop.

So the banner carries a **sender** switch on these pages, the laptop mark beside the role picker: *sending a batch*, *batch waiting on the laptop*, *outside sending hours*, *offline since yesterday*, *halted by WhatsApp* and *not linked*. Each changes the line above the list and what the batch rows say; *batch waiting* puts Diwali's third batch back to not yet released, which is the row that reads *send from the laptop*. Open *Diwali offer* for its tiles and batch rows, **Pause**, **Resume** and **Stop**. Open *New menu*, or **Add**, to write one: the bubble under the text box follows the typing, greeting you by the first name of whoever is signed in (*Demo*, here); **Send to** opens the customers as a list, nobody ticked, with a search, a **Filter** button as Billing's, the outlet chips and the order above it: tick customers one by one, or **Select all** the filters match; and **Submit** says what happens next before it fixes anything. There is no time to choose: a campaign is submitted, and sent later from the laptop. Under the message, **Test numbers** takes up to five of the owners' own numbers, with the ones used before offered as chips; **Send test** queues the message for them, and Submit queues it again ahead of the first batch, both with no press on the laptop. The demo has no laptop, so a test there waits; *Diwali offer*'s **Tests** shows ones that went. The demo's numbers are invented: `+91 90000 009xx` and `+1 202 555 0142`, in ranges no phone holds. Under **Filter**, *Last ordered* offers **Between dates**: two calendars and a **Not back since** switch, for customers from a past stretch who have not come back. **Stopped** at the foot of the list is the customers an owner added because they asked not to be messaged; nobody is added by a reply.

**Two scales, on purpose.** The customers to choose from are the demo's own: the seven named ones, with their real demo bills, and a crowd of 200 invented ones last seen more than 30 days ago (`fixtures/customer-crowd.ts`, asked for by the demo root only), so the list scrolls and Select all means something. Each is a customer the Customers page also finds by search; none of the crowd is on its thirty-day list or gold, so the Customers walkthrough reads as it did. The two campaigns already scheduled are seeded at the size of the real business, because batch rows cannot be judged over seven people; their recipient rows hold a customer id and nothing else, as the table will. Every figure on a page is counted from those rows when it is read. `createDemoCampaigns()` and the scenes are in `src/data-access/mock/campaigns.ts`.

## Menu ordering and highlights review (#68)

In the Admin or Owner demo, open Menu. On a dish's actions, use Move up/down
to arrange it within its category; the first and last directions are disabled.
Discounts appear first, then a compact highlights card above the ordinary menu.
When highlights are empty, only the name, permanent purpose text and Edit
button appear. Use Highlight on dishes from different categories, then Edit
highlights below discounts. Rename the section, search and select dishes, arrange the selected list,
and Save highlights. Close without saving to discard a draft. Dishes remain in their ordinary
categories; use Share above to open the public menu. Demo selections remain synthetic and never change the live address's data.
An unavailable dish reads Unavailable in both places; removing a dish removes its
highlight too. A sparkle identifies highlighted dishes in their ordinary category
rows, and a crossed-circle identifies unavailable dishes there. Hover titles and
accessible names explain both symbols. Clear the selection to hide the customer section. As Owner,
choose the other outlet: its title and selection are independent, and open drafts
close on an outlet change. Bill discount shortcuts live inside Orders in each
outlet’s settings: one to four shortcuts fill a single equal-width row. Add or remove
shortcuts inline, then Save or Cancel. Orders uses a sibling card with
its own Save; saving or cancelling either preserves the other card's draft.
Saving confirms the result in place and briefly glows the saved card, like Orders; Cancel restores the saved shortcuts. Menu has no preset controls. The `menu-presentation` part gate is live; the same approved controls use the mock in demo and outlet-scoped database commands in real mode. The existing shortcut adapter persists its settings separately from Orders' service choices. Highlights use the public reader's existing section format, leaving the brand Worker unchanged.

## Dish photos (#84)

Menu's dish editor has the Photo field and cropper, and rows show thumbnails that open enlarged. The mock keeps every file as an object URL in this tab's memory and writes nothing anywhere, so a demo photo lasts until the tab closes or the demo resets. It refuses what the database will: a biller, another outlet's dish, a removed dish, a malformed key or framing. A failed upload is shown by going offline (the browser's own offline state): Save keeps the dish's other edits and offers **Retry**.

## Extending it

When a new surface is added:

1. Build it against the mock adapter, behind the gate, in a `ui-*` change.
2. Add its fixtures to the scenario dataset so the numbers still reconcile with everything else. **Give every seed an outlet** — the dataset spans both, and a seed that assumes one is a screen that will be empty for the other.
3. If the surface shows a derived figure, derive it in the mock from rows already in the store rather than adding a total to a fixture. A fixture that may state its own total is a demo that can show a number the system could not produce.
4. If the invariant is worth relying on, assert it in `createDemoStore()`. The one there now — each outlet's bill numbers are gapless from 1001 — exists because getting it wrong would be invisible until somebody read two screens in a row. A second, that a stock quantity equalled its own ledger, went with the stock surfaces in #51.
5. Later, swap the adapter and promote the gate in a `*-live` change — **without redesigning the screen**. If that turns out to be impossible, the mock was the wrong shape; fix the mock's shape and record why in the change.


## Sales and menu analytics

Analytics shares the mature demo history: 185 days of counter bills up to yesterday plus the original recent fixture, about 8,800 bills and 19,000 lines across both outlets, built in roughly 0.1 s. The history is paid by UPI so no drawer, count or cash scenario moves, and its delivery imports stop four days back so the rehearsed delivery days (revised, disputed, missing) are unchanged. Every demo bill line captures its category, as the counter does. The history preserves billing snapshots, varied dish growth and decline, active zero sellers, closed Mondays and hour variation. Items and Sales use the same aggregate contract and series as live, with the same bounds; demo Analytics sends no backend requests and invents no browsing or tracking data.
