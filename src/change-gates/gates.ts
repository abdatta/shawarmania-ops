/**
 * Every change gate the code knows, and every one it has retired
 * (a-release-can-be-switched-off, design D4).
 *
 * **A change gate applies or removes one change while the app runs** — the
 * owner's name for it (2026-10-12): "a toggle to apply/remove a change
 * dynamically". It is not a surface gate: `src/gates/registry.ts` decides
 * whether a screen exists, and is changed by a deploy; a change gate decides
 * which behaviour an existing screen runs, and is changed by the owner.
 *
 * **Declared twice, on purpose.** The migration that introduces a gate inserts
 * its row into `change_gates`, so it exists in production before any bundle
 * reads it, with the owner-facing words the Change gates page shows. This file
 * declares the same key, so a toggle point names a gate the compiler knows, and
 * carries what only the repository needs. `npm run lint:change-gates` fails when
 * the two disagree.
 *
 * **One answer for the whole business** (owner, 2026-10-12). **Unknown is off,
 * and off is the behaviour as it was before.**
 */

export type ChangeGateKind =
  /** Temporary. Removed by a retirement change once the change has run on. */
  | 'change'
  /** A permanent kill switch. Rare, and its declaration says why it must stay. */
  | 'ops'

export interface ChangeGateDeclaration {
  kind: ChangeGateKind
  /**
   * Two characters, capitals or digits, at least one a letter: 36² codes,
   * unique among the gates not yet retired, which is the set any one build can
   * name (owner, 2026-10-13). A retired gate's code may be given out again; its
   * key never is. A page's build code lists the codes of the gates it loaded
   * with on — `c1f19c32·DT-KR` — so "which changes is that tablet running?" is
   * one line read off its screen.
   */
  code: string
  /** The OpenSpec change folder that introduced it. Every gate has one. */
  change: string
  /**
   * The gates this one is dependent on (owner, 2026-10-13: "a CG can be
   * dependent on multiple other CGs"). It can be turned on only while every one
   * of them is on; turning any of them off turns it off too; and a page runs it
   * only while every gate it depends on, directly or through another, is on.
   */
  dependsOn?: readonly string[]
  /**
   * The date (YYYY-MM-DD) by which its retirement change is due. Lint warns from
   * this date and fails fourteen days after it; moving it is a reviewed edit with
   * a reason. Every `change` gate has one, except a self-test gate, which is
   * never retired.
   */
  retireBy?: string
  /**
   * How turning it off was proved to strand nothing. `'tested'` when a browser
   * test tagged `@cg-round-trip:<key>` exists; otherwise a sentence starting
   * `none:` saying why there is nothing to strand.
   */
  roundTrip: 'tested' | `none: ${string}`
  /**
   * The gate system's own test switch, kept for good (owner, 2026-10-16). It has
   * no toggle point and depends on nothing, so it doubles nothing a suite must
   * run: it counts toward no limit, has no `retireBy`, and `/next-change` never
   * lists it as due. Declared only here: its row stays a `change` gate.
   */
  selfTest?: true
  /** For an `ops` or a self-test gate: why it is permanent. */
  reason?: string
}

export const CHANGE_GATES = {
  /**
   * Proves the path end to end with no product risk: its only effect is its own
   * code appearing in the build stamp (design D16). The switch the gate system's
   * own tests turn — the demo and authenticated suites, and the staging smoke
   * run after every publish — so it stays.
   */
  probe: {
    kind: 'change',
    code: 'PB',
    change: 'a-release-can-be-switched-off',
    selfTest: true,
    reason:
      'the gate system’s own tests and the staging smoke run turn it to prove a turn reaches every tablet, and no product gate can be turned for that',
    roundTrip: 'none: the probe changes nothing but its code in the build stamp',
  },

  /**
   * #87: a registered outlet's online receipt is a tax invoice, with its GSTIN
   * and the GST included in its total split into CGST and SGST, and a
   * manager's bill detail shows the same split (the-receipt-is-a-tax-invoice,
   * design D1–D8). Read in the database by `bill_tax_invoice`, so the
   * customer's own link obeys it too. Off, both read as today.
   */
  'tax-invoice': {
    kind: 'change',
    code: 'TX',
    change: 'the-receipt-is-a-tax-invoice',
    retireBy: '2027-04-30',
    roundTrip: 'none: the on path reads and writes nothing the off path must live with',
  },

  /**
   * By staff offers whoever was staff in the month on screen, its arrows follow
   * the person, and a reactivation keeps the break, so its days read as time
   * away rather than absence on By day, By staff and My attendance
   * (by-staff-follows-the-month, design D1–D6). Off, all three read as today.
   */
  'staff-months': {
    kind: 'change',
    code: 'SM',
    change: 'by-staff-follows-the-month',
    retireBy: '2027-03-31',
    roundTrip:
      'none: the on path persists nothing; breaks are written by Reactivate whatever the gate, and the off path never reads them',
  },

  /**
   * Five days before Zomato's thirty-day sign-in ends, Zomato counts as one
   * delivery issue on Delivery and Overview, and the Zomato page offers Sign in
   * again, a full sign-in on a session that still answers
   * (zomato-sign-in-is-renewed-before-it-ends, design D1–D5). Off, nothing shows
   * until the sign-in has lapsed, and an early sign-in is refused.
   */
  'zomato-sign-in-due': {
    kind: 'change',
    code: 'SD',
    change: 'zomato-sign-in-is-renewed-before-it-ends',
    retireBy: '2027-03-31',
    roundTrip:
      "none: the on path persists only a real sign-in, stored exactly as the off path's Reconnect stores one",
  },

  /**
   * A form that refuses Save for one field outlines that field's own box,
   * puts the message under it, scrolls to it only if it is out of view,
   * focuses it and shakes it once (a-refused-save-points-at-the-field,
   * design D1–D5). Off, the refusal shows at the foot of the form, and fixed
   * costs and campaigns keep their frame.
   */
  'field-attention': {
    kind: 'change',
    code: 'FA',
    change: 'a-refused-save-points-at-the-field',
    retireBy: '2027-04-30',
    roundTrip: 'none: the on path persists nothing; it changes only where a refusal is drawn',
  },

  /**
   * Once a minute the database writes one `ERROR` log line, SQLSTATE `TM001`,
   * beginning `tablet-minute:`, naming each tablet's last health report, so
   * production's Errors Only log setting keeps a day's look-back of what each
   * tablet was doing (the-logs-keep-each-tablets-minute, design D1–D5). Read
   * only by `log_tablet_minute()` in the database; nothing in the app reads it.
   * Off, no line is written.
   */
  'tablet-minute-log': {
    kind: 'ops',
    code: 'TM',
    change: 'the-logs-keep-each-tablets-minute',
    reason:
      "whether a line a minute is worth its log volume depends on Supabase's Free-plan terms for log ingestion and Errors Only, which have no date, so the switch outlives the change",
    roundTrip: 'none: the on path persists nothing; its scheduler records expire within the hour',
  },
} as const satisfies Record<string, ChangeGateDeclaration>

export type ChangeGateKey = keyof typeof CHANGE_GATES

/** In declaration order. */
export const CHANGE_GATE_KEYS = Object.keys(CHANGE_GATES) as ChangeGateKey[]

/**
 * Tombstones. A key here is never declared again — a name that once gated one
 * change must never wake up meaning another (Knight Capital, design research).
 * The database enforces the same with rows that are never deleted. Codes are
 * not tombstoned: they are unique among live gates only.
 */
export const RETIRED_CHANGE_GATES: readonly string[] = [
  // retire-customer-list-sorts-and-picks: Customers is one list the owner sorts,
  // filters and picks from; the Regulars and Gold tabs and the card are gone.
  'customer-list-sorts-and-picks',
  // retire-customer-names-capitalised: the counter capitalises a new customer's
  // name in the box as each word is finished.
  'customer-names-capitalised',
  // retire-dish-photos: a manager frames a dish's photo in Menu, and the
  // customer menu shows it and opens it large.
  'dish-photos',
  // retire-deactivate-then-leave: a deactivated person moves to Deactivated,
  // Remove is offered only there, and attendance stops after their day.
  'deactivate-then-leave',
  // retire-owner-access-in-the-database: nobody grants or removes owner access,
  // or deactivates an owner, from the app.
  'owner-access-in-the-database',
  // retire-agreed-part-months: a part month costs the figure agreed for it,
  // stopping asks for the final payment, and a stopped cost keeps its place.
  'agreed-part-months',
  // retire-a-tablet-keeps-its-login: a set-up tablet opens only its own home,
  // and a person's sign-in or activation is refused over a tablet's session.
  'a-tablet-keeps-its-login',
  // retire-delivery-orders: an outlet may offer Delivery, whose orders the
  // kitchen makes and the counter hands over without a bill.
  'delivery-orders',
  // retire-auto-approve-at-the-shop, with the two gates that depended on it: a
  // check-in inside the fence approves itself under the outlet's rules, the
  // staff screens are the refreshed ones, and an expense's category is picked
  // from the owners' list. Children first, as the auth suite turns their rows
  // on in reverse, parents first.
  'expense-category-list',
  'refreshed-staff-screens',
  'auto-approve-at-the-shop',
  // retire-pro-rata-pnl: Overview and the Ledger's current month show Pro-rata
  // P&L beside P&L, and a fixed-cost payment carries the Fixed chip.
  'pro-rata-pnl',
  // retire-tablet-health: tablets count their requests and report their health
  // each minute.
  'tablet-health',
  // retire-role-includes: every check of what a staff member may do asks which
  // staff role includes which.
  'role-includes',
  // retire-fewer-requests: the app skips the re-reads nothing asked for, and a
  // tablet's minute gate answers ride on its health report.
  'fewer-requests',
  // retire-one-revenue: Overview, the Ledger and Analytics count revenue one
  // way, and `pro-rata-pnl` no longer depends on it.
  'one-revenue',
  // retire-outside-tap-closes: a tap outside a pop-up always closes it.
  'outside-tap-closes',
  // retire-dish-ticks, with the two gates that depended on it: the counter is
  // the menu and a two-column rail, each dish is ticked off on its own, the
  // kitchen marks food Done, and the counter draws its own saves at once.
  'instant-saves',
  'kitchen-ready',
  'dish-ticks',
]

export function isChangeGateKey(key: string): key is ChangeGateKey {
  return Object.prototype.hasOwnProperty.call(CHANGE_GATES, key)
}

/** The declared gates a declaration depends on directly. */
export function dependenciesOf(key: ChangeGateKey): ChangeGateKey[] {
  const declared = CHANGE_GATES[key] as ChangeGateDeclaration
  return (declared.dependsOn ?? []).filter(isChangeGateKey)
}

/** A code is two characters, capitals or digits, at least one of them a letter. */
export const GATE_CODE = /^(?=.*[A-Z])[A-Z0-9]{2}$/
