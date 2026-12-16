# Design: A Refused Save Points at the Field

## Context

`src/components/ui/use-field-attention.ts` (from #79) holds which field a form
refused for. `flag(field, message)` records it, scrolls the field's wrapper
into view with `block: 'nearest'` (no scroll when it is already in view),
focuses its first `input`, `select` or `textarea`, and plays a shake through
the Web Animations API, or a pulse under `prefers-reduced-motion`.
`src/components/ui/attention-field.tsx` is the wrapper. While flagged it draws an
absolutely positioned `ring-2 ring-danger` layer at `-inset-2` around
everything inside it (label, box and message) and puts the message under the
field in a `role="alert"` paragraph.

Two surfaces use it: the fixed-costs sheets (`pay-sheet.tsx`,
`fixed-costs-surface.tsx`) and the campaign composer (`composer.tsx`). Every
other form calls `setError(sentence)` (`setProblem` in `menu-discounts.tsx`),
and `FormSheet` or the section draws that sentence above its footer.

This change does two things behind one gate: it gives `<AttentionField>` the
look the owner chose, and it moves the listed forms from `setError` to
`flag`.

## Decisions

### D1. One outline, on the box itself

On, `<AttentionField>` draws no layer of its own. It sets `data-field-attention`
on its wrapper, and one rule in `src/index.css` draws the outline on the field's
box. Not `data-invalid`: #79 already sets that while a field is flagged, gate
or no gate, so a rule keyed on it would change the off look too.

- the wrapper's `input`, `select` and `textarea` (not checkboxes or radios),
  or, where the field marks one, the element carrying `data-attention-box`;
- `border-color: var(--danger)` plus a 1px `box-shadow` of the same colour,
  which reads as a heavier border without moving anything;
- the same box with focus keeps that red border as its only ring. The
  component's own `focus-visible` ring is suppressed under `[data-field-attention]`, so
  a flagged box with the cursor in it has one outline, not two.

The flagged control also gets `aria-invalid="true"` and
`aria-describedby` pointing at the message, which keeps `role="alert"`, so a
screen reader hears the sentence and which box it belongs to.

Rejected:

- **The #79 frame around label, box and message.** The owner rejected it on 16
  December: with the focused box's own ring inside it, it reads as rings inside
  rings.
- **A red frame and a red box.** Both outlines at once is the same complaint.
- **Restyling every `Input` permanently through `aria-invalid` in the
  component.** It would apply wherever any caller sets `aria-invalid`, gated or
  not. A rule scoped to `[data-field-attention]`, which only `<AttentionField>`
  sets and only with the gate on, cannot reach anything else.

### D2. A group outlines its own box

A field that is not one box marks which element is its box with
`data-attention-box`:

- **a checklist** (the outlets on Add person, the categories on a discount): the
  bordered list;
- **a switch** (Orders and Loyalty settings that need another one on): the
  switch's row card;
- **the expense category tiles**: the group, given a border that stays clear
  until it is refused (the owner chose one border round the group over each
  tile outlined, 2026-12-16);
- **a pair of boxes** (Loyalty's earn rate): both boxes, by marking each.

For a group, focus goes to its first choice. `flag` today looks only for
`input:not([type=radio]), select, textarea`. With the gate on it also accepts
`[data-attention-focus]`, which the tiles and switches set on their first
button, so a keyboard user lands in the group too.

Rejected:

- **Outlining a wrapper drawn round the group.** That is the frame again, one
  layer out from the list's own border.
- **Leaving groups at the foot of the form.** Add person's outlets and a
  discount's categories are exactly the far-down fields the owner meant.

### D3. Each form gains a toggle point at its refusal, and nothing else moves

Every listed form keeps its checks, in their order, word for word. At each
place that today calls `setError(sentence)` for a field-shaped refusal:

```ts
if (fieldAttention) return attention.flag('name', sentence)
setError(sentence)
return
```

`fieldAttention` is `useChangeGate('field-attention')`, read once per
component. The field is wrapped in `<AttentionField>` and its `onChange` calls
`attention.clear(field)`. With the gate off the wrapper renders its children
unchanged (D4), `flag` is never called, and the refusal reaches the foot of the
form exactly as it does today. The off path is the existing code, not a
rewrite of it.

Where a check returns a code rather than a sentence (`loyaltySettingsProblem`,
`serviceSettingsProblem`, `reviewAskProblem`, `menuSlugProblem`,
`validateUsername`), the form gets a small `fieldFor(problem)` map beside the
existing `…_PROBLEM_MESSAGES`, in the same file as the messages, so a new
problem code without a field is a type error. The sentence still comes from the
existing map.

Server and network refusals are untouched: they still call `setError`, so
they still show at the foot (proposal, Non-goals).

### D4. Off, fixed costs and campaigns look as they do today

`<AttentionField>` reads the gate itself. Off, it renders exactly today's
markup, frame layer and all. That is why fixed costs and campaigns need no
toggle point of their own. On, it renders D1. The hook's shake, scroll and
focus are unchanged in both states. Only D2's extra focus target is gated.

### D5. Where the message sits

Under the field, inside the wrapper, as today's `<AttentionField>` already
places it (`mt-2 text-sm font-semibold text-danger`). For the earn-rate pair it
sits under the pair, not under each box. For a switch row, it sits under the
row.

## Offline, money and policies

- **Offline:** nothing here reads or writes the outbox, IndexedDB or a queued
  item. Add expense on the counter still records exactly what it records today,
  through the same adapter. Only where its refusal is drawn changes.
- **Money:** no arithmetic changes. Amounts are still parsed and refused by the
  same checks, and still become paise in the same calls.
- **RLS and policies:** none touched.

## Version skew

The one database object is the gate's row in `change_gates`, inserted off by a
new migration. No function, table, column or policy is added or changed. A
build published before this change never reads the row, and a build with it
reads off until the owner turns it on. Turning it off strands nothing because
the on path persists nothing: `roundTrip: 'none: the on path persists nothing;
it changes only where a refusal is drawn'`.

## Risks

- **A form whose field is not where the check thinks it is.** `flag` on a key
  that was never registered records the message but scrolls and focuses
  nothing, and the message would then show nowhere. Each form's on-path test
  asserts the message renders under the expected field, and a dev-only
  `console.error` in `flag` names an unregistered key.
- **The counter tablet.** The expense sheet is a side panel on a 1280×800
  screen. Its scroll is the panel's, and `block: 'nearest'` scrolls the panel,
  not the page behind it. Checked on the tablet viewport in the browser
  suite.
- **The shake on the tablet** plays once per refused Save, 420 ms. It is a
  transform on the field, so the panel does not reflow.
