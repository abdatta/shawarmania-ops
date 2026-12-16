# Proposal: A Refused Save Points at the Field

> **Model**: Opus · **Wave**: F · **Depends on**: #79 · **Gate**: with
> `field-attention` on, every form that lets Save be tapped and then refuses it
> for one field outlines that field's own box in red, puts the message right
> under it, scrolls to it only if it is out of view, puts the cursor in it and
> shakes it once; a group of choices outlines the group's own box; the message
> no longer appears at the foot of the form; fixed costs and campaigns lose the
> frame around label and message for the same single outline; forms whose Save
> is greyed out until they are complete are unchanged; and the four-role demo
> walkthrough still walks.

## Why

On 19 October the owner asked that across the whole app, when a form refuses to
save, the field responsible is pointed at instead of a message sitting at the
foot of the form ("just a message is very annoying"). On a phone the field is
often scrolled out of sight, so the message names a box the reader then has to
hunt for. Add outlet is the worst case: one sentence under a sheet ten fields
long.

#79 built the shared piece (`useFieldAttention` and `<AttentionField>`) and used
it only in the fixed-costs sheets, and the campaign composer picked it up later.
Every other form still refuses at the foot. On 16 December the owner reviewed
screenshots of every such form and agreed the list below.

They also rejected the look #79 shipped: a red frame drawn around the label, the
box and the message together, with the focused box drawing its own orange focus
ring inside it. Rings inside rings looks wrong. The owner picked one outline, on
the box itself, from mockups made on the demo:

```
Today (fixed costs)                       On
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Name                           ┃      Name
┃ ┌────────────────────────────┐ ┃      ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ │▌e.g. Nayan, or Shop rent   │ ┃      ┃▌e.g. Nayan, or Shop rent   ┃  ← red border,
┃ └────────────────────────────┘ ┃      ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛    no other ring
┃ Give it a name: a person or…   ┃      Give it a name: a person or…     ← red text
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
```

and, for a group of choices such as the outlets on Add person:

```
Outlets
Choose one or more. They will have the same role at each.
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ ☐ Shawarmania Kalyani              ┃   ← the list's own border, red
┃ ☐ Shawarmania Kanchrapara          ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
Choose at least one outlet for this person.
```

## What Changes

**When Save is refused for one field**, on every form listed below:

- **The field's own box turns red.** For a text box, a number box or a dropdown,
  its border is drawn in the danger colour, a little heavier. While the cursor
  is in it, that red border is its focus ring: the usual focus ring is not drawn
  on top of it. Nothing is drawn around the label or the message.
- **For a group of choices**, the group's own box turns red: a checklist's
  border, a switch's row. Expense category tiles get one border round the
  group, clear until the choice is refused.
- **Where a field is a pair of boxes** (Loyalty's *5 points for every ₹200*),
  both boxes turn red.
- **The message sits right under the field**, in red, and **not** at the foot of
  the form.
- **The screen scrolls to the field only if it is out of view**, the cursor goes
  into it (into the first choice, for a group), and it **shakes once**. A reader
  who asked their phone for reduced motion gets a short pulse instead.
- **Changing the field clears it**: the red and the message go together.
- **One field at a time**, the first one wrong in the form's order, as today's
  single message already is.

**The forms, and which field each refusal points at:**

| Form | Where | Refusal → field |
|---|---|---|
| Add expense | counter tablet; Expenses for a manager | amount → Amount; category → the tiles (or the category box); note asked for → Note; how it was paid → the cash / non-cash choice |
| Add person | Team | name → Full name; username → Username; Super Admin email → Email; no outlet → the outlet checklist |
| Add or edit outlet | Outlets | name → Name; code → Short code; location → Location label; menu address → Public menu address |
| Add or edit menu item | Menu | name → Name; category → Category; price → Price |
| Add or edit discount | Menu | value, over 100% → How much; no category → the category checklist |
| Edit highlights | Menu | no name → Section name |
| Add or rename category | Ledger → Categories | no name → Name |
| Merge category | Ledger → Categories | no target → the category box |
| Orders | the outlet's page | packaging price missing, not whole, too low → Price per bag; a setting that needs another one on → that switch's row |
| Loyalty | the outlet's page | earn rate → both earn boxes; points discount → Max points discount; gold discount → its box; multiplier → its box; gold duration → its box; monthly spend → its box; a setting that needs another one on → that switch's row |
| Google review | the outlet's page | link missing or wrong → Review link; discount out of range → Review discount |
| Sign in | sign-in screen | username shape → Username or email |
| Activate account | the invite link | username differs → Username; passwords differ → the second password box |
| Fixed costs (pay, add, edit) | Ledger → Fixed costs | already pointing; the frame becomes the single outline |
| Campaign composer | Campaigns | already pointing; the frame becomes the single outline |

**Not changed, on purpose:**

- **Forms whose Save is greyed out until they are complete** keep it that way:
  recording a drawer count, editing one, cash out and adjust, renaming a tablet,
  Edit person, Change username, Account email, the handshake code and asking for
  a shift. The owner chose to leave them (16 December).
- **Refusals that belong to no single field** stay at the foot of the form: the
  bill's *There is nothing on this bill yet* and *The payment split must exactly
  match the bill total*, and every server or network failure (*That did not
  work. Try again in a moment.*, a wrong password, a username already taken).
- **Customer rename** keeps its message where it is, beside the name it edits.

## Change gate

**`field-attention` (`FA`)**, depends on nothing.

- **On:** When a form refuses to save, the field at fault is outlined, shows the message under it, scrolls into view and shakes.
- **Off:** When a form refuses to save, the message shows at the foot of the form, and fixed costs and campaigns frame the field as they do today.

It reaches the counter tablet (Add expense) and app-wide pieces (the sign-in
screen and the shared field component), so a revert is not enough and it needs
a switch. The on path persists nothing: it changes only where a refusal is
drawn, so `roundTrip` is `none:`.

## Non-goals

- **Pointing at the field for a server refusal.** *That username is taken* or
  *That short code is used by another outlet* come back from the database as a
  sentence. Mapping each to a field is a separate change if the owner wants it.
- **Showing every wrong field at once.** One at a time, as today.
- **Changing what any refusal says.** Every sentence stays word for word.
- **The greyed-out forms**, and turning their Save on.
- **New checks.** No form refuses anything it does not refuse today.
- **The browser's own validation bubbles.** `noValidate` stays on every form.

## Docs to update before archiving

- `docs/DESIGN_SYSTEM.md`: the `noValidate` paragraph (*an explicit guard on
  submit refuses and says which field*) gains how the field is pointed at: one
  outline on the box, the group rule, the message under it, the scroll, focus
  and shake, and that greyed-out single-purpose sheets keep their disabled
  Save.
- `docs/SCREENS.md`: line 166's *A refusal keeps the sheet open with its
  actionable reason* says where the reason now shows.
- `docs/DEMO_MODE.md`: one line in the walkthrough, Add outlet with nothing
  typed, so a demo shows the change.
