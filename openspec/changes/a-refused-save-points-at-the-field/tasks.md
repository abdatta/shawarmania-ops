# Tasks: a-refused-save-points-at-the-field

Read `proposal.md` and `design.md` first. The rejected looks are in D1 and D2;
the owner chose between them on screenshots, so do not reopen them.

**The off path is today's code, untouched.** Every `setError(sentence)` stays
where it is and still runs with the gate off. The on path is a branch in front
of it (design D3). `<AttentionField>` keeps today's markup when the gate is off
(D4).

**No tables are added**, so there is no isolation case.

## 1. The switch, off

- [x] 1.1 Declare `field-attention` (`FA`) in `src/change-gates/gates.ts`:
  `change: 'a-refused-save-points-at-the-field'`, `retireBy: '2027-04-30'`,
  `roundTrip: 'none: the on path persists nothing; it changes only where a refusal is drawn'`.
- [x] 1.2 Migration in the next free slot after the latest on `origin/stage`:
  the `change_gates` row, off. Title `Field attention`, the proposal's On and
  Off sentences verbatim, `change_number` 90. Run `npm run lint:migrations`.
- [x] 1.3 The gate-registry checks pass, and the key reads off on a fresh
  database.

## 2. The look, in the shared piece

- [x] 2.1 `<AttentionField>` reads `useChangeGate('field-attention')`. Off:
  today's markup exactly. On: no frame layer, `data-field-attention` on the wrapper,
  and the message keeps `role="alert"` with an id the flagged control's
  `aria-describedby` names (design D1).
- [x] 2.2 One rule in `src/index.css`, scoped to `[data-field-attention]`: the box
  (`input`, `select`, `textarea` other than checkbox and radio, or
  `[data-attention-box]`) gets `border-color: var(--danger)` and a 1px danger
  `box-shadow`, and its own `focus-visible` ring is suppressed. No hex. Run
  `npm run contrast`.
- [x] 2.3 `useFieldAttention.flag`, gated: also focus `[data-attention-focus]`
  when there is no text control (D2), set `aria-invalid` on the box, and
  `console.error` in development on an unregistered key.
- [x] 2.4 Unit tests with `describeChangeGate('field-attention', …)` in
  `attention-field.test.tsx`:
  - off → the frame layer renders and no `data-field-attention`;
  - on → no frame layer, `data-field-attention`, the message under the field, and
    `aria-invalid` plus `aria-describedby` on the box;
  - a `data-attention-box` group gets the outline and its first
    `data-attention-focus` gets focus;
  - clearing removes all of it;
  - reduced motion plays the pulse, not the shake.

## 3. The forms, each behind the same gate

For each form: wrap the fields its refusals name in `<AttentionField>`, add
`attention.clear(field)` to their change handlers, and put the gated `flag` in
front of each field-shaped `setError` (D3). Codes map through a
`fieldFor(problem)` beside the message map, so an unmapped code fails to
compile. Unit tests use `describeChangeGate`: on → the message under the field,
the box outlined, nothing at the foot; off → the existing assertion that the
message is at the foot, unchanged.

- [x] 3.1 Add expense, `src/features/expenses/expense-list.tsx` (counter and
  manager): Amount, the category tiles (the group `data-attention-box`, the
  first `data-attention-focus`) or the category box, Note, the cash / non-cash
  choice. Tests in `outlet-expenses-surface.test.tsx` and
  `expense-category-list.test.tsx`.
- [x] 3.2 Add person, `src/features/accounts/accounts-surface.tsx`
  (`onProvision`): Full name, Username (`validateUsername` → Username), Email,
  the outlet checklist.
- [x] 3.3 Add or edit outlet, `src/features/outlets/outlets-surface.tsx`:
  `firstBlankRequiredField` returns the field with the sentence; Name, Short
  code, Location label, Public menu address (`menuSlugProblem`). Tests in
  `outlets-surface.test.tsx`.
- [x] 3.4 Menu item, `src/features/menu/menu-surface.tsx` (`firstProblem`):
  Name, Category, Price. Tests in `menu-surface.test.tsx`.
- [x] 3.5 Discount, `src/features/menu/menu-discounts.tsx` (`setProblem`): How
  much, the category checklist.
- [x] 3.6 Highlights, `src/features/menu/menu-highlights.tsx`: Section name.
- [x] 3.7 Categories, `category-list-section.tsx` (Name) and
  `expense-categories-surface.tsx` (merge target).
- [x] 3.8 Orders, `outlet-service-sections.tsx`: `SERVICE_SETTINGS_PROBLEM`
  codes → Price per bag, or the row of the switch the setting needs.
- [x] 3.9 Loyalty, `outlet-loyalty-section.tsx`: `LOYALTY_SETTINGS_PROBLEM`
  codes → the earn pair (both boxes), Max points discount, the gold discount,
  multiplier, duration and monthly spend boxes, or the switch row a setting
  needs. *Orders could not be saved. See above.* stays at the foot.
- [x] 3.10 Google review, `outlet-review-section.tsx`: Review link, Review
  discount.
- [x] 3.11 Sign in, `src/auth/sign-in.tsx`: the username-shape refusal →
  Username or email. The sign-in failure stays at the foot. Tests in
  `src/auth/auth-screens.test.tsx`.
- [x] 3.12 Activate, `src/auth/activate.tsx`: Username, the second password
  box.
- [ ] 3.13 Fixed costs and campaigns: no edit. Check that their existing tests
  pass with the gate off, and add one `describeChangeGate` case each asserting
  the on look (no frame, box outlined).

## 4. Browser tests

- [ ] 4.1 `e2e/field-attention.spec.ts`, tagged `@cg-on:field-attention`,
  phone viewport: Add outlet with nothing typed → Name outlined, the sentence
  under it, nothing at the foot, focus in Name; type a name and Save again →
  Short code. Add person with the outlets unticked → the sheet scrolls to the
  checklist. Then the counter, tablet viewport: Add expense with no amount →
  Amount outlined inside the side panel, and the page behind it does not
  scroll.
- [ ] 4.2 Run the existing browser suites with every gate off and with every
  gate on. Tag `@cg-off:field-attention` only on a test that asserts a
  refusal at the foot of a listed form (`e2e/expense-category-list.spec.ts` is
  the one known so far), and edit it no further.
- [x] 4.3 The request budget is unchanged: nothing here makes a request.

## 5. Look at it

- [x] 5.1 Build and open the demo with the gate on and off. Screenshot Add
  outlet, Add person's outlets, Add expense on the tablet, Loyalty's earn pair
  and a fixed cost, in light and dark, on a phone and on the tablet. Check that
  one outline shows, the focus ring does not double it, and the message sits
  under the field.

## 6. Docs

- [x] 6.1 Update the pages the proposal names (`DESIGN_SYSTEM.md`,
  `SCREENS.md`, `DEMO_MODE.md`), describing the on path and saying it is behind
  `field-attention`.
- [x] 6.2 Add the ROADMAP.md row (#90, wave F, depends on #79) and run
  `npm run roadmap:sync`.

## 7. PHASE GATE

- [ ] 7.1 Before Promote:
  - quick gates (as `verify.yml` lists them), green both ways;
  - push to `stage` only when the owner says so, and Staging is green both
    ways;
  - turn the gate on in staging (`change_gate_force`), smoke Add outlet and Add
    expense, and send the owner the screenshots from 5.1. The owner approves
    them before Promote.
- [ ] 7.2 After Promote: the owner turns `field-attention` on at a quiet hour
  and tries Add expense on the counter with no amount, and Add outlet with
  nothing typed, on their phone.
- [ ] 7.3 Pull it once (off and on again) before archive. Then real use, and
  the owner calls the archive.
