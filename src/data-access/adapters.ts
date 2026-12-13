import type {
  BillingCommandResult,
  KitchenAnswer,
  KitchenDishState,
  LineKind,
  MonthDayInput,
  MonthFigures,
  MonthReading,
  OutletLoyaltySettings,
  OutletReviewAsk,
  OutletServiceSettings,
  ServiceType,
  SignInRecord,
  SyncStateKind,
} from '@/domain'
import { instantOnBusinessDay, resolveBusinessDate } from '@/domain'
import type { DeliveryReason } from '@/domain/delivery-attention'
import type { PositionReading } from '@/lib/geolocation'

import type { BillingCommand } from '../../shared/billing-command'

import type { Tables } from './database.types'
import {
  includes,
  isStaffRole as isStaffRoleByIncludes,
  STAFF_ROLES_BY_SENIORITY,
} from './role-includes'
import type { TabletKind } from '@/session/counter-session'

export type { TabletKind } from '@/session/counter-session'

/**
 * The adapter seam — one typed interface per domain area, two implementations
 * each: a Supabase adapter (real data) and a mock adapter (fixtures typed
 * from the generated schema types). Screens depend on these interfaces and
 * on nothing below them; swapping an implementation must never touch a
 * screen. See docs/DEMO_MODE.md and design D2 of demo-mode-and-app-shell.
 *
 * Interfaces are added here by the `ui-*` change that needs them, shaped by
 * real screen requirements — not designed speculatively. `outlets` is the
 * exemplar the shells themselves consume.
 */

/**
 * A position captured standing at the counter, with the quality of the fix that
 * produced it. The accuracy is stored, not just checked — an outlet's position
 * judges every future check-in, and a reader deserves to know how good the
 * reading behind it was.
 */
export interface OutletLocation {
  latitude: number
  longitude: number
  accuracyMetres: number
  radiusMetres: number
}

/**
 * A refusal a surface can say something useful about, rather than putting a
 * raw Postgres message in front of someone standing at a counter. The `code`
 * is machine-readable; anything unrecognised surfaces as a generic failure so
 * that an internal string never leaks into the UI.
 *
 * One base for every domain: the per-domain classes below extend it and keep
 * their names, and a surface that catches `DataActionError` catches all of
 * them (design D8).
 */
export class DataActionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'DataActionError'
  }
}

/** A new outlet. `code` is the short handle people say out loud. */
export interface NewOutlet {
  code: string
  name: string
  locationLabel: string
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  district?: string | null
  pincode?: string | null
  phone?: string | null
  /** `HH:MM`, the per-outlet business-day boundary. */
  businessDayCutover?: string
  /**
   * `HH:MM`, the time by which staff are expected to have arrived. Defaults to
   * 13:00. Editing it applies to arrivals from then on and never
   * retrospectively, because each attendance row stamps the deadline that
   * applied to it.
   */
  arrivalDeadline?: string
  /**
   * The outlet's public menu address, `shawarmania.in/menu/<menuSlug>/`.
   * Optional and blank-means-default: on create the database derives it from the
   * name, and on edit a blank keeps the one the outlet has — so clearing the
   * field can never un-publish a menu whose QR codes are already printed
   * (the-menu-is-public, design D1).
   */
  menuSlug?: string
}

export type OutletPatch = Partial<
  NewOutlet & {
    isActive: boolean
  }
>

/**
 * One thing still attached to an outlet, and how much of it. `table` is a
 * database identifier — `profiles`, `counter_devices` — because the set is
 * read from the schema's own foreign keys rather than from a list somebody
 * maintains, and a table added later has no English phrase waiting for it. The
 * surface translates the ones it knows and shows the rest as they are: falling
 * back to an identifier is acceptable, omitting a table is not.
 */
export interface OutletReference {
  table: string
  count: number
}

export interface OutletsAdapter {
  /**
   * Outlets, for the surfaces a role can see. Active only by default, because
   * every caller but the owner's management view is asking "which outlets are
   * trading?" — an assignment list that offers a closed shop is offering a
   * mistake.
   */
  listOutlets(options?: { includeInactive?: boolean }): Promise<Tables<'outlets'>[]>
  /** One outlet by id, or null if it does not exist. */
  getOutlet(id: string): Promise<Tables<'outlets'> | null>
  /** Super Admin only — enforced by `outlets_insert`, not by the caller. */
  createOutlet(outlet: NewOutlet): Promise<Tables<'outlets'>>
  /** Super Admin only — enforced by `outlets_update`. */
  updateOutlet(id: string, patch: OutletPatch): Promise<Tables<'outlets'>>
  /**
   * Record an outlet's surveyed position. Super Admin only — enforced by the
   * `outlets_update` policy, not by whether this method is offered (design D4).
   */
  saveLocation(id: string, location: OutletLocation): Promise<Tables<'outlets'>>
  /**
   * Remove an outlet entirely. Super Admin only, and only while nothing
   * anywhere references it — both enforced in Postgres, by `outlets_delete`
   * and by seventeen foreign keys of which not one cascades.
   *
   * **`outlets` is the only table in this schema any client may delete from**,
   * which is why no other adapter here has a method like this and why adding
   * one would be a schema change rather than an adapter change. The rule is
   * that history is voided, deactivated or corrected rather than removed; an
   * outlet nothing references has no history, which is the entire argument for
   * the exception and the reason it stops at this table.
   *
   * Closing an outlet is the answer for one that traded. This is for one that
   * should never have existed.
   */
  deleteOutlet(id: string): Promise<void>
  /**
   * What is still attached to an outlet, for explaining a refused delete.
   * Returns only non-empty things, so an empty array means the outlet is
   * deletable right now. Super Admin only.
   */
  outletReferences(id: string): Promise<OutletReference[]>
  /**
   * How this outlet serves: order types, tables and packaging
   * (each-outlet-chooses-how-it-serves). Readable by whoever reads the outlet;
   * all-off for an outlet that has chosen nothing, which bills exactly as
   * today.
   */
  getServiceSettings(id: string): Promise<OutletServiceSettings>
  /**
   * Replace service and customer-collection choices as one narrow write. The
   * owner may write any outlet, and a franchise admin their assigned outlets. An
   * inconsistent combination is refused with the problem's own code, exactly
   * where the database's check constraints will refuse it.
   */
  updateServiceSettings(id: string, settings: OutletServiceSettings): Promise<OutletServiceSettings>
  /**
   * The outlet's points and gold rules (a-regular-earns-points-and-gold, #62).
   * Read by whoever reads the outlet; all off for an outlet that has chosen
   * nothing, which bills exactly as before points existed.
   */
  getLoyaltySettings(id: string): Promise<OutletLoyaltySettings>
  /**
   * Replace an outlet's loyalty rules as one write: the owner for any outlet, a
   * Franchise Admin for the outlets they manage, nobody else (design D12). An
   * inconsistent combination is refused with the problem's own code.
   */
  updateLoyaltySettings(id: string, settings: OutletLoyaltySettings): Promise<OutletLoyaltySettings>
  /**
   * Whether the outlet's public table menu opens by asking for a Google review,
   * where its listing takes one, and the review discount percentage
   * (the-menu-asks-for-a-review). Off for an outlet that has chosen nothing.
   */
  getReviewAsk(id: string): Promise<OutletReviewAsk>
  /**
   * Replace the outlet's review ask as one write: the owner for any outlet, a
   * Franchise Admin for the outlets they manage, nobody else.
   */
  updateReviewAsk(id: string, ask: OutletReviewAsk): Promise<OutletReviewAsk>
  /**
   * Replace the outlet's two attendance rules as one write
   * (a-check-in-at-the-shop-approves-itself, design D2): the owner for any
   * outlet, a Franchise Admin for the outlets they manage, nobody else. The
   * rules are read from the outlet row itself, which everybody who checks in
   * there already reads. Its position and radius are not among them: those stay
   * the owner's, through `saveLocation`.
   */
  updateAttendanceRules(id: string, rules: OutletAttendanceRules): Promise<Tables<'outlets'>>
}

/**
 * How an outlet's check-ins are settled (#81). Both off is the default: a
 * check-in at the shop approves itself, and one away waits for a manager.
 */
export interface OutletAttendanceRules {
  /** Every check-in waits for a manager, even one at the shop. */
  needsManager: boolean
  /** A check-in away from the shop, or with no position, is refused outright. */
  blocksAway: boolean
}

export type AppRole = Tables<'assignments'>['role']

/**
 * One place a person works, as one role.
 *
 * Since multi-outlet-people this is where authority lives: a person holds a
 * SET of these rather than a single role-and-outlet pair, and every policy in
 * the database answers by membership in that set. `endedOn` null means live;
 * an ended assignment is kept, because rows written under it have to stay
 * explicable.
 *
 * `outletId` is null exactly for the business-wide `super_admin` role — the
 * same invariant the database checks.
 */
export interface Assignment {
  id: string
  role: AppRole
  outletId: string | null
  startedOn: string
  endedOn: string | null
}

/** The live ones, which are the only ones that confer anything. */
export function liveAssignments(assignments: readonly Assignment[]): Assignment[] {
  return assignments.filter((a) => a.endedOn === null)
}

/**
 * Seniority, for choosing which shell to land somebody in. **Not a hierarchy
 * of permissions** — a Franchise Admin assignment at Kalyani confers nothing at
 * Kanchrapara however senior it is (the role-hierarchy idea was rejected on
 * 2026-07-28). This orders shells, and nothing else.
 */
const MANAGEMENT_SENIORITY: readonly AppRole[] = ['super_admin', 'franchise_admin']

/**
 * Whether `a` is a more senior shell than `b` (staff-roles-include-other-roles,
 * design D7). The owner, then a manager, then a
 * staff role that includes the other; two staff roles on separate branches go
 * by the order `STAFF_ROLE_INCLUDES` lists them in. A role this build does not
 * know is never more senior than anything, so it can never be the shell
 * somebody lands in (staff-roles-include-other-roles, design D6).
 */
function isKnownRole(role: AppRole): boolean {
  return MANAGEMENT_SENIORITY.includes(role) || isStaffRoleByIncludes(role)
}

function moreSenior(a: AppRole, b: AppRole): boolean {
  if (!isKnownRole(a)) return false
  if (!isKnownRole(b)) return true
  const order = [...MANAGEMENT_SENIORITY, ...STAFF_ROLES_BY_SENIORITY]
  if (isStaffRoleByIncludes(a) && isStaffRoleByIncludes(b) && a !== b) {
    if (includes(a, b)) return true
    if (includes(b, a)) return false
  }
  return order.indexOf(a) < order.indexOf(b)
}

/** The highest role a person holds live, or null if they hold none. */
export function highestRole(assignments: readonly Assignment[]): AppRole | null {
  return liveAssignments(assignments).reduce<AppRole | null>(
    (best, a) =>
      isKnownRole(a.role) && (best === null || moreSenior(a.role, best)) ? a.role : best,
    null,
  )
}

/** The outlets this person holds a live assignment at, in the given role. */
export function outletsForRole(assignments: readonly Assignment[], role: AppRole): string[] {
  return [
    ...new Set(
      liveAssignments(assignments)
        .filter((a) => a.role === role && a.outletId !== null)
        .map((a) => a.outletId as string),
    ),
  ]
}

/** Every outlet this person works at, in any role. */
export function assignedOutlets(assignments: readonly Assignment[]): string[] {
  return [
    ...new Set(
      liveAssignments(assignments)
        .filter((a) => a.outletId !== null)
        .map((a) => a.outletId as string),
    ),
  ]
}

/**
 * One person on the Team surface: the account, its invite state, its job
 * title, and the assignments that place it. There is exactly one record per
 * person; a login and a staff-list membership are the same thing, and working
 * at two outlets does not make a second of either.
 */
export type AccountInvitePurpose = 'activation' | 'password_reset'

export interface LiveAccountInvite {
  purpose: AccountInvitePurpose
  expiresAt: string
}

export type AccountLifecycle =
  | { kind: 'needs_setup' }
  | { kind: 'setup_link_issued'; expiresAt: string }
  | { kind: 'active' }
  | { kind: 'password_reset_issued'; expiresAt: string }
  | { kind: 'deactivated' }

export interface AccountLifecycleFacts {
  isActive: boolean
  hasSignedIn: boolean
  invite: LiveAccountInvite | null
}

/**
 * Derive the one product lifecycle label from authoritative facts. Expired
 * links are inert even if a historical row remains unused in the database.
 */
export function deriveAccountLifecycle(
  facts: AccountLifecycleFacts,
  now: Date = new Date(),
): AccountLifecycle {
  if (!facts.isActive) return { kind: 'deactivated' }
  const invite =
    facts.invite && new Date(facts.invite.expiresAt).getTime() > now.getTime() ? facts.invite : null

  if (!facts.hasSignedIn) {
    return invite?.purpose === 'activation'
      ? { kind: 'setup_link_issued', expiresAt: invite.expiresAt }
      : { kind: 'needs_setup' }
  }
  return invite?.purpose === 'password_reset'
    ? { kind: 'password_reset_issued', expiresAt: invite.expiresAt }
    : { kind: 'active' }
}

/** One closed break: switched off, then on again (by-staff-follows-the-month, D6). */
export interface AccountBreak {
  deactivatedAt: string
  reactivatedAt: string
}

export interface AccountSummary {
  id: string
  fullName: string
  /**
   * Canonical product username, returned through the privileged account
   * function. The reserved provider alias is never exposed.
   */
  username: string | null
  /** Private alternate identifier, visible only for authorized Super Admin operations. */
  accountEmail: string | null
  phone: string | null
  isActive: boolean
  /**
   * When the account was last deactivated, by the database clock; null while it
   * is active (a-deactivated-person-leaves-in-two-steps, design D2, D10). An
   * inactive account with none was deactivated before it was recorded.
   */
  deactivatedAt: string | null
  /**
   * Every earlier break a reactivation closed, by the database clock
   * (by-staff-follows-the-month, design D6). The current deactivation is
   * `deactivatedAt`, never in here. Absent where the read did not ask for them,
   * which every reader takes as none.
   */
  breaks?: readonly AccountBreak[]
  /** True only after Auth records a successful sign-in for this account. */
  hasSignedIn: boolean
  /** Free-text job label ("Griller"), distinct from the app-capability role. */
  roleTitle: string | null
  /**
   * Where this person works and as what — every assignment, live and ended.
   * Ended ones are kept because the rows they produced have to stay
   * explicable, and because the Team surface shows "left this outlet in
   * March" rather than nothing at all.
   *
   * A caller sees only the assignments their own authority reaches: a manager
   * gets the ones at outlets they manage, and **not** the other outlet's
   * assignment of somebody who works at both — that row is the other outlet's
   * data.
   */
  assignments: Assignment[]
  /**
   * The outstanding invite, if there is one. Never carries the code — the
   * hash column is not readable by any client (see the account_invites
   * migration), and the code itself exists only in the response that issued
   * it. "Pending since Tuesday" is all a list can honestly show.
   */
  invite: LiveAccountInvite | null
  /** Product state derived from active/sign-in/live-invite facts. */
  lifecycle: AccountLifecycle
  /** Opaque concurrency token covering all facts an account edit may replace. */
  stateFingerprint: string
}

/**
 * A person as the attendance roll-call places them: who, what they do, whether
 * their account is on, and where they work.
 *
 * Deliberately not an `AccountSummary`. The rest of that shape — the username,
 * the invite, the fingerprint — is what Team needs to manage an account, and
 * it lives behind the privileged account function. Attendance needs none of it,
 * and waiting on that function cost the roll-call 7–10 s on production
 * (attendance-reads-its-staff-directly).
 */
export type RosterPerson = Pick<
  AccountSummary,
  | 'id'
  | 'fullName'
  | 'phone'
  | 'roleTitle'
  | 'isActive'
  | 'deactivatedAt'
  | 'assignments'
  | 'breaks'
>

/**
 * What only the privileged account function may say about an account: how it
 * signs in, whether it has, the handover waiting on it, and the token an edit
 * must present. Present only for accounts the caller may manage, and themselves.
 */
export type AccountIdentity = Pick<
  AccountSummary,
  'username' | 'accountEmail' | 'hasSignedIn' | 'invite' | 'stateFingerprint'
>

/**
 * A person and their identity, as the one `AccountSummary` Team manages.
 * The single place the two halves meet, so the list, the demo and every caller
 * derive the lifecycle the same way (people-shows-names-first, design D1).
 */
export function joinAccount(
  person: RosterPerson,
  identity: AccountIdentity,
  now: Date = new Date(),
): AccountSummary {
  return {
    ...person,
    ...identity,
    lifecycle: deriveAccountLifecycle(
      { isActive: person.isActive, hasSignedIn: identity.hasSignedIn, invite: identity.invite },
      now,
    ),
  }
}

/**
 * A new person, and the one place they start working. Creating somebody is
 * still one act — it writes the account and their first assignment together,
 * and an account that reached the list with neither would be a person who
 * exists and works nowhere.
 */
export interface NewAccount {
  fullName: string
  username: string
  /** Required exactly for `super_admin`; null for every outlet-scoped role. */
  accountEmail?: string | null
  phone?: string | null
  role: AppRole
  /** Empty exactly for `super_admin`; every scoped role needs one or more. */
  outletIds: string[]
  roleTitle?: string | null
  /** The assignment's start date, not a fact about the person. */
  joinedOn?: string | null
}

/** @deprecated Account facts now change through the atomic edit command. */
export type StaffFactsPatch = Partial<{
  fullName: string
  roleTitle: string | null
}>

/**
 * The roles that make somebody **staff**: a person who works a shift at a shop,
 * as against a person who manages or owns one (a-biller-is-staff, design D5).
 *
 * A Biller is on this list because a Biller works a shift at the shop and
 * therefore turns up to it. `identity-and-access` requires their assignment to
 * confer personal attendance, and `attendance_submit_attempt` has always
 * accepted either role.
 *
 * One list, because the same question is asked in four places: who is on an
 * outlet's attendance roll-call, which roles a manager may hand out, which
 * assignments a manager may edit, and who may record against the manual ledger.
 * They were four separate spellings of it and one of them was a role short,
 * which is the bug this change exists to correct. A rule worth stating once is
 * worth storing once.
 *
 * The list is no longer spelled here: it is every role `role-includes.ts`'s
 * `STAFF_ROLE_INCLUDES` names, read through `STAFF_ROLES_BY_SENIORITY`
 * (staff-roles-include-other-roles, design D7). A role added to the enum joins
 * nothing until somebody writes which roles it includes (design D1).
 */
/** Does this role make its holder staff at the outlet it is held at? */
export function isStaffRole(role: AppRole): boolean {
  return isStaffRoleByIncludes(role)
}

/**
 * Is this person **staff** at this outlet — somebody whose arrival the outlet
 * tracks (owner-reaches-every-outlet, design D3)?
 *
 * This is the attendance roll-call's question, and it is deliberately narrower
 * than "is assigned here". It used to count a Franchise Admin assignment too,
 * which put every manager on their own outlet's roll-call and put the owner
 * there the moment they granted themselves a manager assignment to see the
 * screen at all. Nobody records a manager's arrival, and a list of people who
 * are not being tracked is a list a manager has to read past.
 *
 * A manager or an owner who **also** holds a staff assignment here qualifies
 * through that assignment, which is exactly the case where their attendance is a
 * real thing.
 *
 * A **staff assignment is an Employee or a Biller one**, which is `isStaffRole`
 * above. This read of it named Employee alone, so a person promoted from
 * Employee to Biller left the roll-call and the by-staff picker on the day of
 * the promotion (a-biller-is-staff).
 *
 * The people surfaces ask no such question: what they may see is decided by the
 * policies, and a manager belongs on their outlet's people list whether or not
 * anybody records their arrival.
 */
export function isStaffAt(account: Pick<AccountSummary, 'assignments'>, outletId: string): boolean {
  return liveAssignments(account.assignments).some(
    (a) => a.outletId === outletId && isStaffRole(a.role),
  )
}

/**
 * Was this person staff at this outlet on an inclusive business date?
 *
 * Unlike `isStaffAt`, this answers a historical fact and therefore includes
 * ended assignments. It does not confer present authority or present list
 * visibility; callers that need both must ask both questions explicitly.
 */
export function wasStaffAtOn(
  account: Pick<AccountSummary, 'assignments'>,
  outletId: string,
  businessDate: string,
): boolean {
  return account.assignments.some(
    (a) =>
      a.outletId === outletId &&
      isStaffRole(a.role) &&
      a.startedOn <= businessDate &&
      (a.endedOn === null || businessDate <= a.endedOn),
  )
}

/**
 * Could this person still have checked in at this outlet on this business day
 * (a-deactivated-person-leaves-in-two-steps, design D8, D10)?
 *
 * True while active, and for a deactivated person only where they were switched
 * off after that day's arrival deadline: before it, they never had the chance,
 * so the day is not theirs to have missed (owner, 2026-11-02). Somebody switched
 * off at 10:00 is not listed that day; at 15:00 they are, and missed it. An
 * outlet with no deadline counts from the start of its business day. An inactive
 * account with no recorded moment reads true: nothing is hidden that might be
 * real (design D2). Asked beside `wasStaffAtOn`: one says where somebody worked,
 * this says until when.
 */
export function wasActiveOn(
  person: Pick<AccountSummary, 'isActive' | 'deactivatedAt'>,
  businessDate: string,
  outlet: Pick<Tables<'outlets'>, 'arrival_deadline' | 'business_day_cutover'>,
): boolean {
  if (person.isActive || person.deactivatedAt === null) return true
  const deadline = instantOnBusinessDay(
    businessDate,
    outlet.arrival_deadline ?? outlet.business_day_cutover,
    outlet.business_day_cutover,
  )
  return Date.parse(person.deactivatedAt) > Date.parse(deadline)
}

/**
 * Was this account switched on at this outlet's arrival deadline on this
 * business day (by-staff-follows-the-month, design D1)? The one rule that
 * decides whether a day with no row is the person's to have missed.
 *
 * `wasActiveOn` against the current deactivation, and the same test against
 * every earlier break a reactivation closed: a deadline falling inside a break
 * is a day they could not have checked in. Deactivated at 15:00, the day is
 * theirs; reactivated at 10:00, that day is theirs too; reactivated at 15:00,
 * the next day is their first. An inactive account with no recorded moment
 * reads true, as `wasActiveOn` does.
 */
export function switchedOnAt(
  person: Pick<AccountSummary, 'isActive' | 'deactivatedAt' | 'breaks'>,
  businessDate: string,
  outlet: Pick<Tables<'outlets'>, 'arrival_deadline' | 'business_day_cutover'>,
): boolean {
  if (!wasActiveOn(person, businessDate, outlet)) return false
  const breaks = person.breaks ?? []
  if (breaks.length === 0) return true
  const deadline = Date.parse(
    instantOnBusinessDay(
      businessDate,
      outlet.arrival_deadline ?? outlet.business_day_cutover,
      outlet.business_day_cutover,
    ),
  )
  return !breaks.some(
    (gap) => Date.parse(gap.deactivatedAt) <= deadline && deadline < Date.parse(gap.reactivatedAt),
  )
}

/**
 * Is this business day inside a break a reactivation closed, as the roll-call
 * notes it: from the business day of the deactivation up to the day before the
 * business day of the reactivation (design D2)?
 */
export function insideClosedBreak(
  person: Pick<AccountSummary, 'breaks'>,
  businessDate: string,
  outlet: Pick<Tables<'outlets'>, 'business_day_cutover'>,
): boolean {
  return (person.breaks ?? []).some(
    (gap) =>
      resolveBusinessDate(gap.deactivatedAt, outlet.business_day_cutover) <= businessDate &&
      businessDate < resolveBusinessDate(gap.reactivatedAt, outlet.business_day_cutover),
  )
}

/**
 * The Kolkata calendar day of a deactivation: the day Team shows and Remove ends
 * outlets on (design D10).
 */
export function deactivationDay(deactivatedAt: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(deactivatedAt),
  )
}

/**
 * The business day of a deactivation at an outlet: the day attendance notes it
 * from. Not `deactivationDay`, which is the calendar day and belongs to Team and
 * Remove: somebody switched off at 00:55, during late service, was switched off
 * on the business day still running, and its roll-call says so.
 */
export function deactivationBusinessDay(
  deactivatedAt: string,
  outlet: Pick<Tables<'outlets'>, 'business_day_cutover'>,
): string {
  return resolveBusinessDate(deactivatedAt, outlet.business_day_cutover)
}

/** The one-time code, returned once and never retrievable again. */
export interface AccountHandover {
  profileId: string
  username: string
  code: string
  expiresAt: string
  purpose: AccountInvitePurpose
}

/** Compatibility name retained while older account call sites migrate. */
export type IssuedCode = AccountHandover

export interface IntendedAssignment {
  assignmentId: string | null
  outletId: string | null
  role: AppRole
  startedOn: string
}

export interface EditAccountCommand {
  profileId: string
  expectedStateFingerprint: string
  fullName: string
  phone: string | null
  roleTitle: string | null
  accountEmail: string | null
  /** Complete intended live set; an empty set is reserved for Mark as left. */
  assignments: IntendedAssignment[]
}

export interface AssignmentSetResult {
  profileId: string
  assignments: Assignment[]
  stateFingerprint: string
  replacementHandover: AccountHandover | null
}

/**
 * A refusal from the privileged account functions, whose `code` is the
 * machine-readable one the function itself returned.
 */
export class AccountActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'AccountActionError'
  }
}

/**
 * Team management as the admin surfaces need it. Identity and access writes
 * are privileged operations that run server-side with the service-role key —
 * the adapter is the seam in front of them, not the thing doing them. Facts
 * and placement cross the same atomic privileged boundary.
 */
export interface AccountsAdapter {
  /**
   * People the caller may see: everybody for the Super Admin, and for a
   * Franchise Admin the people live at an outlet they manage.
   */
  listAccounts(): Promise<AccountSummary[]>
  /**
   * Everybody the caller may **see**, with what the roll-call needs to place
   * them. One read, scoped by the row-level policies alone: who the caller may
   * manage does not narrow it, and no identifier, invite or fingerprint is read.
   */
  listRoster(): Promise<RosterPerson[]>
  /**
   * The reader's own closed breaks, for My attendance (by-staff-follows-the-month,
   * design D6). Read only with `staff-months` on.
   */
  listOwnBreaks(): Promise<AccountBreak[]>
  /**
   * The identity of every account the caller may manage, and their own, keyed
   * by person — the privileged half of `listAccounts`, read on its own so Team
   * can list its people before it arrives.
   */
  listIdentities(): Promise<Record<string, AccountIdentity>>
  /** One step creates a working person: account, every assignment, issued code. */
  provision(account: NewAccount): Promise<IssuedCode>
  /** Issue or replace the purpose appropriate to the account's sign-in history. */
  issueHandover(profileId: string): Promise<AccountHandover>
  /** Replace profile facts and the complete intended live assignment set atomically. */
  editAccount(command: EditAccountCommand): Promise<AssignmentSetResult>
  /**
   * The second step, from a deactivated account only: every live assignment
   * ends on the day they were deactivated, and their phone and username are
   * freed (design D3).
   * Resolves to that day.
   */
  markAsLeftV2(profileId: string, expectedStateFingerprint: string): Promise<{ leftOn: string }>
  /** @deprecated Use issueHandover. Retained during the Edge rollout. */
  reissue(profileId: string): Promise<IssuedCode>
  setActive(profileId: string, isActive: boolean): Promise<void>
  /** @deprecated Use editAccount with a complete intended assignment set. */
  grantAssignment(input: {
    personId: string
    role: AppRole
    outletId: string | null
    accountEmail?: string | null
  }): Promise<IssuedCode | null>
  /** @deprecated Use editAccount or markAsLeftV2. */
  endAssignment(assignmentId: string): Promise<IssuedCode | null>
  /**
   * Correct the username an account signs in with. Any outstanding one-time
   * code survives because it is bound to the account, not the username.
   */
  changeUsername(profileId: string, username: string): Promise<void>
  setAccountEmail(profileId: string, accountEmail: string): Promise<void>
  /** @deprecated Use editAccount. */
  updateStaffFacts(profileId: string, patch: StaffFactsPatch): Promise<AccountSummary>
  /**
   * Failed activation attempts across the whole endpoint in the current
   * window. Null when the caller may not ask — which is every role but the
   * Super Admin, and is an answer rather than a failure (design D10).
   */
  failedActivations(): Promise<number | null>
}

/**
 * Above this many failed activations in a window, somebody should look. A real
 * onboarding contributes nothing at all — only failures are counted — so a
 * two-figure number here is already unusual rather than merely busy.
 */
export const FAILED_ACTIVATION_NOTICE = 25

// ─────────────────────────────────────────────────────────────────────────────
// Attendance.

export type AttendanceStatus = Tables<'attendance'>['status']
export type CheckInSource = Tables<'attendance'>['check_in_source']
export type AttendanceDecisionKind = Tables<'attendance_decisions'>['kind']

/**
 * One captured attendance event: an arrival.
 *
 * `distanceMetres` is the database's answer, not the client's: it is recomputed
 * from the coordinates on every write, so a row cannot show a distance its own
 * coordinates contradict. It is null when the fence could not be evaluated at
 * all — no coordinates were supplied, or the outlet has never been surveyed —
 * and that is reported as unknown rather than guessed at.
 *
 * A `manual` event carries an enterer instead of evidence: the admin who
 * typed it in, stamped by the database and snapshotted by name so the person
 * the entry is about can read it too. Wherever attendance is rendered, that
 * stamp is what makes a manual event visibly not a self check-in.
 */
export interface AttendanceEvent {
  at: string
  latitude: number | null
  longitude: number | null
  accuracyMetres: number | null
  distanceMetres: number | null
  source: CheckInSource | null
  enteredBy: string | null
  enteredByName: string | null
}

/** One immutable check-in claim. Older attempts remain visible after a retry. */
export interface AttendanceAttempt extends AttendanceEvent {
  id: string
  outletId: string
  outletName: string | null
  businessDate: string
  arrivalDeadline: string
  supersededAt: string | null
  settledAt: string | null
}

/** One append-only manager decision or correction. */
export interface AttendanceDecision {
  id: string
  attemptId: string | null
  outletId: string
  outletName: string | null
  kind: AttendanceDecisionKind
  by: string | null
  byName: string | null
  at: string
  reason: string | null
  preventsRetry: boolean
  previousStatus: AttendanceStatus
  newStatus: AttendanceStatus
  latitude: number | null
  longitude: number | null
  accuracyMetres: number | null
  distanceMetres: number | null
  /** Effective arrival time before/after a `correct_time` decision. */
  previousCheckInAt: string | null
  newCheckInAt: string | null
  /**
   * The outlet radius that judged an `auto_approved` decision, stamped when it
   * was made (#81, design D4). Absent on every other kind.
   */
  fenceRadiusMetres?: number | null
}

export type AttendanceRetryReason =
  | 'open-denial'
  | 'outside-current'
  | 'unverifiable-current'
  | 'inside-current'
  | 'prevented'
  | 'settled'
  | 'not-absent'

export interface AttendanceRetryEligibility {
  allowed: boolean
  reason: AttendanceRetryReason
}

/**
 * The recorded human decision that makes a day count.
 *
 * Every day goes through one of these: a check-in is a claim about where a
 * phone was, and only an approval says somebody worked. The position is the
 * approver's own, read in direct response to pressing approve, so the record
 * shows whether the manager was standing at the outlet when they vouched — the
 * approving manager is a subject of monitoring here exactly as the employee is.
 *
 * `reason` is null on the honest path: inside the fence, on the row's own
 * business day, an approval is one tap. Anywhere or any day else, the database
 * refuses it without one.
 */
export interface AttendanceApproval {
  by: string
  /** Snapshot on the row, so the employee it concerns can read it too. */
  byName: string | null
  at: string
  reason: string | null
  latitude: number | null
  longitude: number | null
  accuracyMetres: number | null
  /** The database's number, computed from the coordinates above. */
  distanceMetres: number | null
}

/**
 * One person's day. Deliberately one shape for both the manager's day view
 * and the employee's own history: the proposal's insistence that an employee
 * sees exactly what their manager sees is easiest to keep true when there is
 * only one thing to render. Rows key on the person's account — staff are
 * accounts, and `personId` is a `profiles` id.
 */
export interface AttendanceRecord {
  id: string
  outletId: string
  /**
   * Named on the row since multi-outlet-people: a person may work a morning at
   * one outlet and an evening at another, so "which outlet was this day?" is a
   * question their own attendance list has to answer rather than assume.
   */
  outletName: string | null
  personId: string
  personName: string
  businessDate: string
  status: AttendanceStatus
  /** Optimistic command version; every state transition increments it. */
  stateVersion: number
  currentAttemptId: string | null
  outcomeAttemptId: string | null
  latestDecisionId: string | null
  retryBlocked: boolean
  attempts: AttendanceAttempt[]
  decisions: AttendanceDecision[]
  retry: AttendanceRetryEligibility
  checkIn: AttendanceEvent | null
  approval: AttendanceApproval | null
  /**
   * The outlet's arrival deadline as it stood when this check-in landed,
   * `HH:MM:SS` in the outlet's reckoning. Stamped by the database and frozen,
   * so editing an outlet's rule next month cannot relabel a day recorded under
   * the old one. Null on a day with no check-in, and on every day recorded
   * before arrival deadlines existed.
   */
  arrivalDeadline: string | null
}

export interface CheckInInput {
  personId: string
  outletId: string
  businessDate: string
  /**
   * Null when the device could not supply one — permission refused, no fix.
   * The record is still written, because a manager needs a row to approve; the
   * database counts it as nothing until one does.
   */
  reading: PositionReading | null
  /** Stable across a transport retry; generated by the adapter when omitted. */
  attemptId?: string
  /** Required for a retry so a concurrent manager decision wins cleanly. */
  expectedVersion?: number | null
}

/** One outlet's business day at the reference instant the backend supplied. */
export interface AttendanceCurrentOutlet {
  outletId: string
  businessDate: string
}

/**
 * The attendance surface's one authoritative clock read. `serverAt` is shared
 * by every outlet date, so different cutovers can be compared without asking a
 * device what time it is.
 */
export interface AttendanceCurrentContext {
  serverAt: string
  outlets: AttendanceCurrentOutlet[]
}

/**
 * An admin recording an arrival on somebody's behalf — the escape hatch that
 * keeps a hard arrival rule humane: the phone died, the person forgot, the
 * network was down, or the miss was only noticed the next morning. Past times
 * only, on the current or an earlier business day the person was staff there;
 * the database refuses a future date, a future time, an instant belonging to a
 * different business day, and stamps the enterer itself.
 *
 * Recording it is also settling it. The admin has already attested to the
 * arrival by typing it in, and asking them to then approve their own entry
 * would be a second signature on the same sentence.
 */
export interface ManualEntryInput {
  personId: string
  outletId: string
  businessDate: string
  /** The moment the arrival actually happened, as an ISO instant. */
  at: string
  /**
   * The recording session's own id. A convenience for the caller, never a
   * trust boundary — the database overwrites it with the writing session
   * regardless (the same contract as `approve`'s `approverId`).
   */
  enteredBy: string
}

/**
 * One person in a selected set, named with everything the database needs to
 * decide them without re-reading the day.
 *
 * The attempt and the version are the whole of the staleness contract: a retry,
 * another manager's decision or an assignment change moves one of them, and the
 * command then refuses the set rather than settling a row nobody looked at.
 *
 * **The decision id is generated once by the caller and reused unchanged on
 * retry.** That is what makes a lost response harmless: the same identity with
 * the same payload settles the rows once and returns them, and the same identity
 * with anything changed is refused. The adapter used to mint one inside its own
 * loop, so a retry created new identities and a partial failure left a morning
 * half settled with nothing saying which half.
 */
export interface AttendanceDecisionItem {
  attendanceId: string
  expectedAttemptId: string
  expectedVersion: number
  decisionId: string
}

/**
 * What one approval action carries, whether it settles one day or a morning's
 * worth. One position reading and one reason cover the set: the manager is
 * standing in one place making one decision, and the database computes each
 * row's distance to its own outlet from that one reading independently.
 */
export interface ApprovalInput {
  /** The action's own identity, shared by every decision it writes. */
  commandId: string
  /**
   * Null unless the rule requires one. Callers should send what the manager
   * typed and let the database refuse a missing one — the rule is enforced
   * there, and a client that pre-judged it would drift.
   */
  reason: string | null
  /** Null when the approving device could supply no position, which costs a reason. */
  reading: PositionReading | null
  /**
   * The approving session's own id. The database refuses anything else, so this
   * is a convenience for the caller, never a trust boundary.
   */
  approverId: string
}

/**
 * Denial takes the same set shape as approval, and deliberately carries no
 * position: it says the attempts should not count, not that the manager stood
 * anywhere.
 */
export interface DenialInput {
  commandId: string
  reason: string
  preventRetry: boolean
}

export type AttendanceCorrectionAction =
  'present' | 'absent' | 'allow_retry' | 'absent_allow_retry' | 'time'

export interface AttendanceCorrectionInput {
  attendanceId: string
  expectedVersion: number
  action: AttendanceCorrectionAction
  reason: string
  reading: PositionReading | null
  /** Required only for `time`; an absolute instant on the row's business date. */
  correctedAt?: string | null
  decisionId?: string
}

/** Days waiting for a manager at one outlet. */
export interface WaitingCount {
  outletId: string
  outletName: string | null
  waiting: number
  /** The oldest waiting business date, which is what makes a count urgent. */
  oldest: string
  /**
   * The newest waiting business date. With `oldest` this is what marks the day
   * controls on the attendance view: there is unsettled work before the day on
   * screen when `oldest` is earlier, and after it when `newest` is later
   * (notification-badges, design D3). Two extremes answer that question without
   * a second read, so nothing here lists every waiting date.
   */
  newest: string
}

/** A refusal from the attendance write path. */
export class AttendanceActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'AttendanceActionError'
  }
}

/**
 * A refused set settled nothing, so the manager's selection is still worth
 * something — the surface re-reads the day, keeps every row that has not moved,
 * and names the ones that have.
 *
 * A code rather than a message, because a surface that decided this by matching
 * on prose would break the first time the prose was reworded, and the codes are
 * what the adapter already promises.
 */
const RECOVERABLE_REFUSALS = new Set(['stale_state', 'changed_request', 'not_permitted'])

export function isRecoverableSetRefusal(cause: unknown): cause is AttendanceActionError {
  return cause instanceof AttendanceActionError && RECOVERABLE_REFUSALS.has(cause.code)
}

export interface AttendanceAdapter {
  /**
   * Current business dates for the named readable outlets, derived at one
   * backend instant. The caller still chooses the set; the backend decides
   * which outlets it may see.
   */
  getCurrentContext(outletIds: readonly string[]): Promise<AttendanceCurrentContext>
  /**
   * One person's record for a business date, or null if they have not started.
   *
   * The outlet is no longer a parameter: since attendance-one-day-per-person a
   * person holds at most one row per business date across every outlet, so
   * naming one could only ever hide the row that exists.
   */
  getDay(personId: string, businessDate: string): Promise<AttendanceRecord | null>
  /**
   * One person's OWN history, most recent business date first, spanning every
   * outlet they work or worked at — each day naming its outlet, because a
   * person may work some days at one and some at another.
   */
  listHistory(personId: string, from: string, to: string): Promise<AttendanceRecord[]>
  /**
   * One person's days over a range of business dates, for a manager reading a
   * pattern rather than a roll-call.
   *
   * **The scope is the policy's** (attendance-one-day-per-person, design D4).
   * #28's D7 pinned an explicit outlet here so the query would mean one thing
   * rather than quietly widening to whatever RLS allowed. That held while the
   * intended meaning was one outlet; the intended meaning is now exactly the set
   * the policy computes — one outlet for a single-outlet Franchise Admin, their
   * own for a multi-outlet one, all of them for the owner — so naming a set
   * client-side would either duplicate the policy or contradict it. Asserted in
   * supabase/tests/18_attendance_elsewhere.sql rather than assumed.
   */
  listPersonRange(personId: string, from: string, to: string): Promise<AttendanceRecord[]>
  /**
   * The day across a set of outlets, for a manager. One list, each record
   * carrying its own outlet, a person appearing once.
   */
  listOutletDay(outletIds: readonly string[], businessDate: string): Promise<AttendanceRecord[]>
  /**
   * Which people on these outlets' staff lists are accounted for somewhere the
   * caller cannot see, on this business date (design D3).
   *
   * Person ids and nothing else. Not which outlet, not the time, not the
   * status, not the evidence, not the approver. It exists because a Franchise
   * Admin cannot read another outlet's rows and therefore cannot work out for
   * themselves that somebody missing from their roll-call was at work — without
   * it the surface would call them absent on a day they were paid for.
   */
  listElsewhere(outletIds: readonly string[], businessDate: string): Promise<string[]>
  /**
   * How many days are waiting for approval at each outlet the caller can reach,
   * so the owner learns where days are stranded without opening every outlet in
   * turn. A day nobody settles is otherwise invisible until somebody queries
   * their pay.
   */
  countWaitingByOutlet(): Promise<WaitingCount[]>
  /**
   * Record a check-in with its evidence. The claim is always `present`; the
   * database stores `absent` whatever the distance says, because the fence is
   * evidence and only a recorded approval settles a day.
   */
  checkIn(input: CheckInInput): Promise<AttendanceRecord>
  /**
   * Record an arrival on somebody's behalf, at a past time on the business day
   * named in the input — the current one or an earlier one inside the person's
   * staff assignment there. Admin only, and the row permanently shows who
   * entered it — the database stamps the enterer, settles the day under their
   * name, and refuses the write from anyone else.
   */
  recordManualEntry(input: ManualEntryInput): Promise<AttendanceRecord>
  /**
   * Settle an explicitly selected set of waiting days in **one** database
   * command, so a partial failure cannot leave half a morning approved with
   * nothing on screen saying which half (attendance-batch-decisions, design D1).
   *
   * A set of one is the ordinary case and takes the same path, which is what
   * keeps the reason rule, the evidence rule, the authority rule and the device
   * rule to one implementation rather than two.
   *
   * Returns every settled row. The database decides per row whether the reason
   * was required, stores it only there, and refuses the whole set if a row
   * required one and none was given.
   */
  approve(
    items: readonly AttendanceDecisionItem[],
    input: ApprovalInput,
  ): Promise<AttendanceRecord[]>
  /**
   * The same set shape, always reasoned, never capturing manager location, with
   * one retry choice applying to every selected person's own business date.
   */
  deny(items: readonly AttendanceDecisionItem[], input: DenialInput): Promise<AttendanceRecord[]>
  /** Append a reasoned correction without replacing employee evidence. */
  correct(input: AttendanceCorrectionInput): Promise<AttendanceRecord>
}

// ─────────────────────────────────────────────────────────────────────────────
// The menu: what an outlet sells, and for how much.

/**
 * One category and the items under it, already sorted. Categories and items are
 * two tables and one screen — and one billing grid — so the read that serves
 * both returns them joined rather than making every caller re-assemble them and
 * re-decide the sort.
 */
export interface MenuCategoryWithItems {
  category: Tables<'menu_categories'>
  items: Tables<'menu_items'>[]
}

/**
 * One discount the owner is running across part of the menu.
 *
 * It carries the categories it covers rather than the items, because categories
 * are what the owner picks. What it *records* is per line, which is a different
 * question and lives on the bill.
 *
 * There is no date window and no name. It is on or it is off. When scheduling
 * is wanted it has to key on the outlet's business date, not on `now()`, or a
 * discount ending on the 31st misses a bill rung at 00:30 on the 1st that
 * belongs to the 31st.
 */
export interface MenuDiscount {
  id: string
  outletId: string
  basis: 'percent' | 'amount'
  /** Basis points when the basis is a percentage — `1500` is 15%. */
  valueBp: number | null
  /** Paise per unit when the basis is an amount. */
  valuePaise: number | null
  isActive: boolean
  categoryIds: string[]
}

/**
 * What an existing menu discount is being changed to.
 *
 * A discount is edited rather than stopped-and-restarted because the two are
 * different facts: editing changes what is running now, and every line already
 * captured keeps the terms it was sold under either way.
 */
/**
 * One discount the counter offers in one tap.
 *
 * It carries its own unit, because a rupee discount is as ordinary at a counter
 * as a percentage. `value` is basis points for a percentage and paise for an
 * amount, the same integer convention every other discount value uses.
 */
export interface DiscountPreset {
  basis: 'percent' | 'amount'
  value: number
}

export interface MenuDiscountPatch {
  basis: 'percent' | 'amount'
  valueBp?: number | null
  valuePaise?: number | null
  categoryIds: string[]
}

export interface NewMenuDiscount {
  outletId: string
  basis: 'percent' | 'amount'
  valueBp?: number | null
  valuePaise?: number | null
  categoryIds: string[]
}

/**
 * The whole menu as the counter reads it: what is for sale, what is discounted,
 * and the percentages the discount panel offers.
 *
 * One shape rather than three reads, because all three have to reach the tablet
 * by the same path. The counter refreshes on returning to the foreground and on
 * a reported change, and persists what it last read so a cold start with no
 * backend can still bill — and a discount fetched separately would be current on
 * neither of those.
 */
export interface OutletMenu {
  categories: MenuCategoryWithItems[]
  discounts: MenuDiscount[]
  /** The counter panel's presets, in order. Between none and four. */
  presets: DiscountPreset[]
  /**
   * How this outlet serves, on the same path as the menu so a running tablet
   * picks up a change at its next refresh and a cold start with no backend
   * serves the way its outlet does (design D6).
   *
   * **Absent reads as all-off**, which is today's counter. A menu persisted
   * before these choices existed has none, and so does every live read until
   * the database carries them (design D10).
   */
  service?: OutletServiceSettings
  /**
   * The outlet's points and gold rules, on the same path for the same reason
   * (a-regular-earns-points-and-gold, design D12): a running tablet picks up a
   * change at its next refresh, and a cold start knows its caps. Absent reads as
   * all off.
   */
  loyalty?: OutletLoyaltySettings
  /**
   * The outlet's public menu address, carried on the read the Menu screen
   * already makes so its "View public menu" link costs no second request
   * (the-menu-is-public, design D5). Absent on a menu a tablet persisted
   * before the address existed, which simply shows no link.
   */
  publicMenuSlug?: string | null
}

export interface NewMenuCategory {
  outletId: string
  name: string
  sortOrder?: number
}

export type MenuCategoryPatch = Partial<{
  name: string
  sortOrder: number
  isActive: boolean
}>

/** A new menu item. `pricePaise` is integer paise — rupees never reach this layer. */
export interface NewMenuItem {
  outletId: string
  categoryId: string
  name: string
  pricePaise: number
  isVeg: boolean
  description?: string | null
  sortOrder?: number
}

/** The item-first create shape; a new category is created atomically with it. */
export interface NewMenuItemWithCategory extends Omit<NewMenuItem, 'categoryId'> {
  categoryName: string
}

export type MenuItemWithCategoryPatch = Omit<MenuItemPatch, 'categoryId'> & {
  categoryName: string
}

export type MenuItemPatch = Partial<
  Omit<NewMenuItem, 'outletId'> & {
    isAvailable: boolean
  }
>

/** A refusal from the menu write path. */
export class MenuActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'MenuActionError'
  }
}

/** Ordered references backed by the outlet's highlight configuration schema. */
export interface MenuHighlights {
  title: Tables<'menu_highlight_sections'>['title']
  itemIds: Tables<'menu_highlight_items'>['item_id'][]
}

export interface MenuPresentationAdapter {
  readHighlights(outletId: string): Promise<MenuHighlights>
  setHighlights(outletId: string, highlights: MenuHighlights): Promise<MenuHighlights>
  reorderItems(categoryId: string, itemIds: string[]): Promise<void>
}

/** A dish photo's large shape (a-dish-can-show-its-photo, design D5). */
export type MenuPhotoAspect = '4:3' | '1:1' | '4:5'

/** How a photo's files are encoded: WebP wherever the browser can encode it. */
export type MenuPhotoFormat = 'webp' | 'jpeg'

/**
 * A framing, as fractions of the kept original (0..1), so it survives the
 * original being re-scaled and reopens the cropper exactly where it was left.
 */
export interface MenuPhotoCrop {
  x: number
  y: number
  w: number
  h: number
}

/** One photographed dish, as the editor reads it. */
export interface MenuItemPhoto {
  itemId: string
  /** SHA-256 of the large photo's bytes followed by the thumbnail's (design D3). */
  key: string
  format: MenuPhotoFormat
  aspect: MenuPhotoAspect
  /** SHA-256 of the kept original, which only the cropper ever reads. */
  sourceKey: string
  sourceFormat: MenuPhotoFormat
  largeCrop: MenuPhotoCrop
  thumbCrop: MenuPhotoCrop
  /** Addresses the editor can draw: short-lived in production, in memory in the demo. */
  largeUrl: string
  thumbUrl: string
  sourceUrl: string
}

/** One encoded file, ready to upload. */
export interface MenuPhotoFile {
  blob: Blob
  format: MenuPhotoFormat
}

/**
 * What Save sends for a photo: the two files customers see, and the original
 * the framings were cut from. On **Adjust** the original is the saved one, so
 * `source.blob` is null and only the two small files travel.
 */
export interface MenuPhotoUpload {
  key: string
  aspect: MenuPhotoAspect
  large: MenuPhotoFile
  thumb: MenuPhotoFile
  largeCrop: MenuPhotoCrop
  thumbCrop: MenuPhotoCrop
  source: { key: string; format: MenuPhotoFormat; blob: Blob | null }
}

/**
 * Dish photos (#84). Kept apart from the menu rows on purpose: a photo never changes the menu the counter reads.
 */
export interface MenuPhotoAdapter {
  /** The outlet's photographed dishes, removed dishes left out. */
  listPhotos(outletId: string): Promise<MenuItemPhoto[]>
  /**
   * Upload the files, then set the dish's photo. `onProgress` hears each file
   * as it lands, `(done, total)`. Refused for a biller, another outlet, a
   * removed dish.
   */
  setPhoto(
    itemId: string,
    upload: MenuPhotoUpload,
    onProgress?: (done: number, total: number) => void,
  ): Promise<MenuItemPhoto>
  /** Take the dish's photo off. Refused for the same callers `setPhoto` refuses. */
  clearPhoto(itemId: string): Promise<void>
}

export interface MenuAdapter {
  /** Item ordering and outlet-local highlights (#68), rendered through its part gate. */
  presentation?: MenuPresentationAdapter
  /** Dish photos (#84). Absent where not yet built. */
  photos?: MenuPhotoAdapter
  /**
   * The outlet's menu, categories in sort order with their items in sort order.
   *
   * Unavailable items are **included**. The manager's screen has to show what is
   * off in order to turn it back on, and the counter has to show it in order to
   * refuse it — a tile that vanishes when the kitchen runs out reads as a bug to
   * a biller who was looking straight at it.
   */
  listMenu(outletId: string): Promise<MenuCategoryWithItems[]>
  createCategory(category: NewMenuCategory): Promise<Tables<'menu_categories'>>
  updateCategory(id: string, patch: MenuCategoryPatch): Promise<Tables<'menu_categories'>>
  createItem(item: NewMenuItem): Promise<Tables<'menu_items'>>
  createItemWithCategory(item: NewMenuItemWithCategory): Promise<{
    category: Tables<'menu_categories'>
    item: Tables<'menu_items'>
  }>
  updateItemWithCategory(
    id: string,
    patch: MenuItemWithCategoryPatch,
  ): Promise<Tables<'menu_items'>>
  /**
   * Edit an item. A price change here applies to future bills only — bill line
   * items snapshot `item_name` and `unit_price_paise`, so nothing already
   * recorded moves. The surface says so before it saves; this is where it
   * becomes true.
   */
  updateItem(id: string, patch: MenuItemPatch): Promise<Tables<'menu_items'>>
  /**
   * Mark one item available or unavailable. Separate from `updateItem` because it is the
   * frequent action and belongs on the row rather than behind a form — and
   * because sending a whole item patch to flip one boolean invites a stale
   * price riding along with it.
   */
  setItemAvailability(id: string, isAvailable: boolean): Promise<Tables<'menu_items'>>
  /**
   * Remove an item from the menu for good, without deleting its row: captured
   * order and bill lines refer to it. Unavailable is the temporary state; this
   * is the permanent one.
   */
  removeItem(id: string): Promise<void>

  /**
   * Everything the counter prices from, in one read: the menu, the discounts
   * running over it, and the panel's presets.
   *
   * `listMenu` stays for the surfaces that only manage items. This is what the
   * tablet reads, and what its resume record persists.
   */
  readOutletMenu(outletId: string): Promise<OutletMenu>

  listDiscounts(outletId: string): Promise<MenuDiscount[]>
  /**
   * Start one discount over a set of categories.
   *
   * A rupee discount above the cheapest item in any category it covers is
   * refused by the database, not by the form — a per-unit amount larger than the
   * price would drive that line's own discount past its total.
   */
  createDiscount(discount: NewMenuDiscount): Promise<MenuDiscount>
  /**
   * Change a running discount's value, basis or categories.
   *
   * Bound by the same price floor a new one is, and for the same reason. Lines
   * already captured are untouched: they snapshot their discount at the moment
   * they were created, so editing changes what is sold from here on and nothing
   * that has been sold.
   */
  updateDiscount(id: string, patch: MenuDiscountPatch): Promise<MenuDiscount>
  /** Stop one. Existing bills keep what they charged; nothing already sold moves. */
  removeDiscount(id: string): Promise<void>

  /** The counter panel's presets. Between none and four, ordered. */
  setDiscountPresets(outletId: string, presets: DiscountPreset[]): Promise<DiscountPreset[]>
}

// ─────────────────────────────────────────────────────────────────────────────
// The counter: shifts, bills, and the queue they leave through.

export type PaymentMethod = NonNullable<Tables<'bills'>['payment_method']>
export const BILLING_PAYMENT_METHODS = ['cash', 'upi'] as const satisfies readonly PaymentMethod[]

/** One exact tender allocation. Several allocations may settle one bill. */
export interface PaymentAllocation {
  method: PaymentMethod
  amountPaise: number
}

/** Somebody who can hold a shift at this counter. */
export interface CounterBiller {
  profileId: string
  fullName: string
}

/** The open shift, which is what a bill is attributed to. */
export interface CounterShift {
  id: string
  outletId: string
  billerProfileId: string
  /** Snapshotted so the chrome can say who is on without a second lookup. */
  billerName: string
  businessDate: string
  openedAt: string
}

/**
 * One line as the counter holds it.
 *
 * `itemName` and `unitPricePaise` are **snapshots taken when the line was
 * created**, not references resolved at settle time. A price changed mid-order
 * must not rewrite what is already on the panel, and a bill must never be
 * joinable back to the live menu — that rule is the reason `bill_items` carries
 * these two columns at all.
 */
export interface BillLineDraft {
  /**
   * Each dish's own facts (each-dish-is-ticked-off): a new line's identity
   * before it is saved, its note, and how much of it the counter has ticked and
   * the kitchens marked Ready. Absent on a direct payment's lines and on a bill.
   */
  workflowLineId?: string
  note?: string | null
  preparedQuantity?: number
  readyQuantity?: number
  /**
   * When an edit added this line to its order (design R12):
   * absent for the lines an order was created with. The rail sets each edit's
   * lines below a divider.
   */
  addedAt?: string
  /** Existing order-item identity, retained when revising captured prices. */
  orderLineId?: Tables<'order_items'>['id']
  /**
   * `''` where the line has no menu item — which since #60 includes the
   * packaging line — and written back as null.
   */
  menuItemId: string
  itemName: string
  unitPricePaise: number
  quantity: number
  /**
   * What a menu discount took off this line, in paise across the whole
   * quantity. `unitPricePaise` stays the **list** price and the line total stays
   * gross, so the subtotal still sums the lines and the reduction is a fact
   * beside the price rather than inside it.
   */
  discountPaise?: number
  /**
   * The percentage that produced that reduction, or null where it was given in
   * rupees — in which case the per-unit amount is `discountPaise / quantity`.
   */
  discountPercentBp?: number | null
  /** Snapshotted for the same reason `itemName` is: a bill never joins the menu. */
  categoryName?: string | null
  /**
   * An item from the menu, or the packaging line. Absent is an item: every line
   * captured before packaging existed was one.
   */
  kind?: LineKind
}

/**
 * How an order was served, as the counter chose it (design D2). A snapshot like
 * the lines: no later change to the outlet's choices rewrites it, and it is
 * fixed at payment. Absent on a record from before these choices existed, which
 * reads as neither, with no table.
 */
export interface ServiceFacts {
  serviceType?: ServiceType | null
  /** Only ever with dine-in. What the counter calls the order, in place of its number. */
  tableNumber?: number | null
}

/**
 * One discount applied to the whole bill, before it meets an order.
 *
 * The rule only: what basis and what value. What it comes to is a function of
 * the order it is applied to, so it is derived rather than carried here.
 */
export interface BillDiscountRule {
  /**
   * Who the discount came from (a-regular-earns-points-and-gold, design D7): the
   * biller, or the customer's points. Absent is the biller's, which is what
   * every discount before points was. A points discount is an amount in whole
   * rupees, one point to the rupee, and there is at most one on an order.
   */
  source?: BillDiscountSource
  basis: 'percent' | 'amount'
  /** Basis points when the basis is a percentage, else null. */
  valueBp: number | null
  /** Paise when the basis is an amount, else null. */
  valuePaise: number | null
}

export type BillDiscountSource = 'biller' | 'points'

/** One discount applied to the whole bill, resolved against that order. */
export interface BillDiscountDraft extends BillDiscountRule {
  amountPaise: number
}

export interface BillDraft extends ServiceFacts {
  /**
   * Client-generated, and the bill's identity from the moment it exists. The
   * queue may deliver it more than once; the same id must store one bill.
   */
  clientId: string
  outletId: string
  shiftId: string
  /** Resolved from the outlet's cutover at the moment of settle, never at read time. */
  businessDate: string
  payments: PaymentAllocation[]
  lines: BillLineDraft[]
  /** Discounts applied to the whole bill. Menu discounts ride the lines. */
  discounts?: BillDiscountDraft[]
  customerName?: string | null
  customerPhone?: string | null
  /** What the counter knew about the customer's membership when it rang this. */
  customerTier?: CustomerTier | null
}

/**
 * A bill that is waiting to be sent.
 *
 * It carries no bill number, and cannot: numbers are the server's, assigned per
 * outlet and sequentially at insert. Showing a plausible integer before the bill
 * has landed would be the worst possible lie to tell a biller, so the type has
 * nowhere to put one.
 *
 * A delivered bill **leaves** the queue — it is a row in `bills` by then, and an
 * outbox that never empties is not an outbox.
 */
export interface QueuedBill {
  clientId: string
  totalPaise: number
  businessDate: string
  /** Epoch milliseconds it entered the queue — what the escalation clock reads. */
  queuedAt: number
}

export type OrderStatus = Tables<'orders'>['status']
export type BillStatus = Tables<'bills'>['status']

/** A saved order as the counter and manager surfaces read it. */
export interface BillingOrder extends ServiceFacts {
  label?: string | null
  /**
   * A delivery order (delivery-orders-are-made-not-billed): the kitchen makes
   * it and the counter hands it over without a bill. It carries no service,
   * table, customer or discount, and its total is never shown. Absent is false.
   */
  delivery?: boolean
  /** When a delivery order was handed over, while it is; else absent or null. */
  handedOverAt?: string | null
  id: Tables<'orders'>['id']
  outletId: Tables<'orders'>['outlet_id']
  deviceId: Tables<'orders'>['device_id']
  /**
   * `AWAITING_ORDER_NUMBER` until the server assigns the permanent daily one.
   *
   * Numbers are the server's — per outlet, sequential, assigned at insert — so
   * an order that has only reached this tablet's IndexedDB has none yet. The
   * surface draws that gap as a shimmer the shape of the number; it does not
   * fill it with a stand-in, because anything in an identifier slot reads as an
   * identifier and would appear to change when the real number lands.
   */
  orderNumber: Tables<'orders'>['order_number']
  businessDate: Tables<'orders'>['business_date']
  orderedAt: Tables<'orders'>['ordered_at']
  /**
   * The preparation axis, independent of `status` (the money lifecycle). Null
   * means still preparing; a timestamp means prepared, and clearing it back to
   * null is reprepare. Paid-but-null is the upfront payer still waiting for food.
   */
  preparedAt: Tables<'orders'>['prepared_at']
  status: OrderStatus
  creatorId: Tables<'orders'>['created_by']
  creatorName: string
  /**
   * The label of the tablet that took the order, where the reader is allowed to
   * know it.
   *
   * The creator's name stopped predicting a refusal when one person became able
   * to hold a shift on two tablets at one outlet: their own name on a
   * neighbouring tablet's order says nothing about who may act on it. Ownership
   * is per tablet, so the tablet is the fact that explains the refusal before
   * somebody meets it. Null where the label was not readable, which a surface
   * treats as "not this tablet" and never as "this one".
   */
  deviceLabel: string | null
  customerName: Tables<'orders'>['customer_name']
  customerPhone: Tables<'orders'>['customer_phone']
  /**
   * The customer's membership **as it stood when the order was rung** — a fact
   * about the sale, like a line's unit price, and never a live join. Every mark
   * drawn against this order reads it. Optional because a record written before
   * memberships existed has none; absent reads as not a member.
   */
  customerTier?: CustomerTier | null
  lines: BillLineDraft[]
  /**
   * Discounts applied to the whole order. Menu discounts ride the lines.
   *
   * Read back so reopening an order for edit restores what was on it. Without
   * this an edit silently drops every bill-level discount the order carried,
   * and the revision writes a total the customer was never quoted.
   */
  discounts: BillDiscountDraft[]
  /** What the order was rounded up by to reach a whole rupee. */
  roundingPaise: Tables<'orders'>['rounding_paise']
  totalPaise: Tables<'orders'>['total_paise']
  cancelReason: Tables<'orders'>['cancel_reason']
  cancelledAt: Tables<'orders'>['cancelled_at']
  cancelledByName: string | null
  /** When the money arrived — what the five-minute unwind window measures from. */
  paidAt: Tables<'orders'>['paid_at']
  billId: Tables<'orders'>['bill_id']
}

/** Which kind of act voided a settled bill, stamped by the performing transaction. */
export type BillVoidKind = NonNullable<Tables<'bills'>['void_kind']>

export interface SaveOrderInput extends ServiceFacts {
  label?: string | null
  /** A delivery order (delivery-orders-are-made-not-billed). Absent is false. */
  delivery?: boolean
  clientId: string
  outletId: string
  shiftId: string
  businessDate: string
  lines: BillLineDraft[]
  /** Discounts applied to the whole order. Menu discounts ride the lines. */
  discounts?: BillDiscountDraft[]
  customerId?: string | null
  customerName?: string | null
  customerPhone?: string | null
  /** What the counter knew about the customer's membership when it rang this. */
  customerTier?: CustomerTier | null
}

export interface BillingBill extends ServiceFacts {
  /**
   * The label its order carried, kept after the order left the rail
   * (delivery-orders-are-made-not-billed, D5). Shown beside the bill in My
   * shift and Billing history; never printed on it. Absent where unread.
   */
  orderLabel?: string | null
  id: Tables<'bills'>['id']
  outletId: Tables<'bills'>['outlet_id']
  billNumber: Tables<'bills'>['bill_number']
  /** The order this bill settled, when it came from one. What unwinds chain to. */
  orderId: Tables<'bills'>['order_id']
  orderNumber: Tables<'orders'>['order_number'] | null
  businessDate: Tables<'bills'>['business_date']
  orderedAt: Tables<'bills'>['ordered_at']
  paidAt: Tables<'bills'>['paid_at']
  paymentBusinessDate: Tables<'bills'>['payment_business_date']
  /** Exact tender allocations; their sum is always the bill total. */
  payments: PaymentAllocation[]
  /** Revision zero is the immutable original allocation. */
  paymentRevision: number
  /** True while this tablet may still append a tender correction to this bill. */
  paymentEditable: boolean
  /**
   * When that window closes — or **null while it has not started**, which is
   * the unprepared order's case: the food is still owed, the ticket is not
   * finished, and there is nothing yet to count down to. A null here is never
   * "not editable"; `paymentEditable` is the field that answers that.
   */
  paymentEditableUntil: string | null
  /** Convenience label for summaries; `mixed` is not itself a tender method. */
  paymentMethod: PaymentMethod | 'mixed'
  status: BillStatus
  /** Snapshotted attribution resolved for display; never inferred from the reader's session. */
  billerName: string
  /**
   * The till that took the payment, where the reader may know it.
   *
   * A manager reconciling a two-counter outlet needs to know which till a bill
   * came off, and the operator's name does not say: one person may hold a shift
   * on both. Null where the label was not readable, which a surface renders as
   * nothing rather than as a guess.
   */
  tillLabel: string | null
  /**
   * How the sale was recorded (a-sale-taken-on-paper-says-so). `paper` is a sale
   * written on paper and entered afterwards: it names no till, shift or biller,
   * so `billerName` and `tillLabel` say nothing true about it and a surface
   * shows **Paper** with who entered it instead. Absent reads as `counter`.
   */
  entrySource?: 'counter' | 'paper'
  /** Who entered a paper bill, and when; null on a counter bill. */
  enteredByName?: string | null
  enteredAt?: string | null
  /** The original shift operator id. It never changes when attribution is reviewed. */
  billerId?: string
  /** True only when the server accepted this sale in the bounded remote-leave gap. */
  recordedAfterShiftEnd?: boolean
  /** Snapshotted remote departure time; paired with `recordedAfterShiftEnd`. */
  attributionShiftEndedAt?: string | null
  /** Manager/owner review, kept beside rather than written over original attribution. */
  attributionReview?: BillingAttributionReview | null
  customerName: Tables<'bills'>['customer_name']
  customerPhone: Tables<'bills'>['customer_phone']
  /** The membership the bill was rung under. Final once it is a bill. See `BillingOrder`. */
  customerTier?: CustomerTier | null
  lines: BillLineDraft[]
  /** Discounts applied to the whole bill. Menu discounts ride the lines. */
  discounts: BillDiscountDraft[]
  /** What the bill was rounded up by to reach a whole rupee. */
  roundingPaise: Tables<'bills'>['rounding_paise']
  totalPaise: Tables<'bills'>['total_paise']
  /**
   * The structured kind stamped when this bill was voided: `manager_void`,
   * `counter_unpay` or `cancelled_after_paid`. Legacy rows read null and are
   * displayed as manager voids. Never inferred at read time.
   */
  voidKind: Tables<'bills'>['void_kind']
  voidReason: Tables<'bills'>['void_reason']
  voidedAt: Tables<'bills'>['voided_at']
  /** The actor stamped by the database when the immutable bill was cancelled. */
  voidedBy: ExpenseActor | null
  /**
   * The customer's own receipt, at the URL a surface shares.
   *
   * Read, never created: the database mints one link per bill on insert, so
   * there is nothing here for a surface to enable, mint or revoke — sharing is
   * a read of a link that already exists, and grants no visibility a role did
   * not already hold.
   *
   * Null where the bill has no link yet, which is a real state and not an
   * error: the token is written when the row reaches Postgres, so a bill still
   * in a tablet's outbox has none. A surface renders nothing rather than a URL
   * that would refuse.
   */
  receiptUrl: string | null
  /** Automatic SMS status. Absent on pre-launch, unsynced or numberless bills. */
  receiptDelivery?: {
    state: 'queued' | 'sending' | 'submitted' | 'delivered' | 'failed' | 'unknown' | 'skipped'
    failureCode: string | null
  } | null
}

export type BillingAttributionOutcome = 'confirmed_original' | 'assigned_other' | 'operator_unknown'

export interface BillingAttributionReview {
  id: string
  outcome: BillingAttributionOutcome
  resolvedOperatorId: string | null
  resolvedOperatorName: string | null
  reason: string | null
  reviewedBy: string
  reviewedByName: string
  reviewedAt: string
}

/** One current tablet answer assembled after an automatic drain attempt. */
export interface FinishDayReadiness {
  unsentCount: number
  needsAttentionCount: number
  openOrderCount: number
  /**
   * Orders at this business date that are paid and whose preparation is not
   * recorded. Its own count, not folded into `openOrderCount`: a paying
   * customer still owed food sends the biller to different work. Never a
   * blocker since #69 — the food may still be cooking, and the day change
   * finishes the order at `foodOwedFinishesAt` if nobody ticks it first.
   */
  foodOwedCount: number
  /**
   * When the day change will mark those orders prepared: the cutover ending
   * this shift's business day, which is the shift's own expiry.
   */
  foodOwedFinishesAt: string
  /**
   * Payments whose edit window has not passed — including those whose window
   * has not started, because their order is not prepared yet. Never a blocker:
   * finishing the day ends the window early.
   */
  editablePaymentCount: number
  serverReachable: boolean
  /** Flagged prior-shift bills are financially included and never block finish. */
  attributionExceptionCount: number
  canFinish: boolean
}

export interface BillingHistoryFilters {
  outletId: string
  businessDate?: string
  status?: BillStatus | 'all'
  paymentMethod?: PaymentMethod | 'all'
}

export interface BillingMethodTotal {
  method: PaymentMethod
  totalPaise: number
}

/**
 * A bill as a manager's list row shows it, and nothing more: what
 * `ManagerBillSummary` prints. The lines, payments, discounts, customer and
 * receipt are the detail's, read with `getBill` when the row is opened.
 */
export type BillingBillSummary = Pick<
  BillingBill,
  | 'id'
  | 'billNumber'
  | 'status'
  | 'voidKind'
  | 'recordedAfterShiftEnd'
  | 'paymentMethod'
  | 'paidAt'
  | 'billerName'
  | 'tillLabel'
  | 'entrySource'
  | 'totalPaise'
>

/**
 * The Bills tab's sort and filter (billing-day-at-a-glance, design D4), as the
 * server applies it (billing-history-reads-what-it-shows, design D1). Within a
 * group choices widen; across groups they narrow; an empty group does not
 * filter. `bill-filter.ts` holds the words and the reference implementation.
 */
export type BillSort = 'paid' | 'ordered' | 'amount' | 'wait'
export type BillKind = 'paid' | 'cancelled' | 'cancelled_after_paid' | 'payment_undone'
export type BillTender = 'cash' | 'upi' | 'mixed'
export type BillCustomer = 'all' | 'with_number' | 'without' | 'gold'
export type BillService = 'dine_in' | 'takeaway'
export type BillTrait = 'discount' | 'payment_changed' | 'receipt_failed'

export interface BillFilter {
  sort: BillSort
  /** Newest, highest or longest first: the order the reader reaches for. */
  descending: boolean
  kinds: readonly BillKind[]
  tenders: readonly BillTender[]
  customer: BillCustomer
  services: readonly BillService[]
  traits: readonly BillTrait[]
  tablets: readonly string[]
}

/**
 * Where the next page of rows starts: the last row's sort key and bill number
 * (billing-history-reads-what-it-shows, design D1). Opaque to a surface.
 */
export interface BillingRowCursor {
  k: number
  n: number
}

/**
 * A bill as Billing history's list holds it: what its folded card prints, and
 * what its detail needs from the list so opening it costs one read — its
 * effective payments and order time. No customer name or phone.
 */
export type BillingBillRow = BillingBillSummary &
  Pick<BillingBill, 'orderedAt' | 'paymentRevision' | 'payments' | 'orderLabel'> & {
    cursor: BillingRowCursor
  }

export interface BillingBillRowPage {
  rows: BillingBillRow[]
  /** How many bills of the outlet-day the filter keeps, across every page. */
  matching: number
}

/** Rows per page of Billing history: a phone's screenful and a margin. */
export const MANAGER_BILL_ROWS_PAGE_SIZE = 30

/**
 * Everything Billing history shows about one outlet-day as a figure, in one read
 * (billing-history-reads-what-it-shows, design D2). Cash and UPI are #76's
 * revenue definition, the one Overview and the Ledger read.
 */
export interface BillingDayNumbers {
  cashPaise: number
  upiPaise: number
  /** AOV's divisor. */
  settledBills: number
  /** Every bill of the day, whatever its state: the Bills tab's total. */
  bills: number
  stats: BillingDayStats
  /** The day's refused commands, newest first: the sync problems. */
  refusals: BillingDeliveryDiagnostic[]
  /** The outlet's newest received command, whatever day: the chip's age. */
  newestCommandAt: string | null
  openOrders: number
  unpaidPaise: number
  /** The day's billing tablets by name, for the Filter sheet. */
  tablets: string[]
  /**
   * The day's delivery orders' Stats (delivery-orders-are-made-not-billed, D6),
   * read with the rest so the Counter · Delivery switch costs no request.
   * Absent where the gate is off; `stats` then counts every order as today.
   */
  deliveryStats?: DeliveryDayStats
}

/**
 * One outlet-day's delivery orders, for Stats → Delivery. Counts and the two
 * averages; never money (delivery-orders-are-made-not-billed, D6).
 */
export interface DeliveryDayStats {
  placed: number
  updated: number
  cancelled: number
  handedOver: number
  seen: number
  ready: number
  toReadySeconds: number | null
  handoverSeconds: number | null
}

/**
 * How long a handover may be taken back: five minutes, a payment take-back's
 * window (delivery-orders-are-made-not-billed, D4). The server measures it from
 * the stored handover time; this only says when to stop offering it.
 */
export const DELIVERY_TAKE_BACK_MS = 5 * 60_000

/** One dish of a delivery order as My shift and Billing history list it. */
export interface DeliveryLine {
  id: string
  itemName: string
  quantity: number
  note?: string | null
}

/**
 * A delivery order this shift handed over, listed in My shift beside its bills
 * (delivery-orders-are-made-not-billed, D7). No amount: a delivery order
 * carries no money the counter can speak for.
 */
export interface DeliveryHandover {
  orderId: string
  orderNumber: number
  label: string | null
  orderedAt: string
  handedOverAt: string
  /** The end of the five-minute take-back, or null once it has passed. */
  takeBackUntil: string | null
  lines: DeliveryLine[]
}

/** A delivery take-back as Billing history shows it. */
export interface DeliveryTakeBack {
  takenBackAt: string
  takenBackByName: string | null
  handedOverAt: string
  reason: string
}

/** A finished delivery order in Billing history → Delivery: handed over or cancelled. */
export interface DeliveryHistoryOrder {
  orderId: string
  orderNumber: number
  status: 'handed_over' | 'cancelled'
  orderedAt: string
  label: string | null
  createdByName: string | null
  handedOverAt: string | null
  handedOverByName: string | null
  cancelledAt: string | null
  cancelledByName: string | null
  cancelReason: string | null
  lines: DeliveryLine[]
  takeBacks: DeliveryTakeBack[]
}

/**
 * One page of a customer's bills at one outlet (the-card-lists-every-bill),
 * as summaries. `next` is where the following page starts, or null at the end.
 */
export interface CustomerBillPage {
  bills: BillingBillSummary[]
  next: number | null
}

/**
 * Summaries per page of a customer's history. Ten, because the card's window
 * shows four or five and a long history should cost what is scrolled to.
 */
export const CUSTOMER_BILLS_PAGE_SIZE = 10

export interface ShiftBillingHistory {
  bills: BillingBill[]
  totals: BillingMethodTotal[]
  /**
   * The shift's handed-over delivery orders (delivery-orders-are-made-not-billed),
   * newest first. Absent where the gate is off; they add nothing to `totals`.
   */
  deliveries?: DeliveryHandover[]
}

/**
 * One outlet-day's figures for Billing history's Stats tab
 * (billing-day-at-a-glance, design D3). Counts, and two averages in whole
 * seconds that are null where nothing could be measured.
 */
export interface BillingDayStats {
  placed: number
  updated: number
  cancelled: number
  paid: number
  seen: number
  ready: number
  toReadySeconds: number | null
  handoverSeconds: number | null
  billsCancelled: number
  cancelledAfterPaid: number
  paymentUndone: number
  paymentChanged: number
}

/**
 * The command results that are not a sync problem. Every other result is a
 * refusal, and `billing_day_numbers` lists it by the same rule.
 */
export const ROUTINE_COMMAND_RESULTS: ReadonlySet<string> = new Set([
  'accepted',
  'replay',
  'applied',
  'corrected',
  'discarded',
])

/** Non-identifying delivery metadata safe to show on a manager phone. */
export interface BillingDeliveryDiagnostic {
  reference: Tables<'billing_commands'>['id']
  commandType: Tables<'billing_commands'>['command_type']
  resultCategory: Tables<'billing_commands'>['result_category']
  receivedAt: Tables<'billing_commands'>['received_at']
  ageMs: number
  /**
   * The order the refusal named, or null. A daily order number is a
   * non-identifying reference, which is what makes it showable here.
   */
  orderNumber: number | null
}

/** The richer local trace that never leaves the originating tablet surface. */
export interface BillingAttentionItem extends BillingDeliveryDiagnostic {
  deviceId: NonNullable<Tables<'billing_commands'>['device_id']>
  refusedTrace: string
  state: 'needs_attention' | 'corrected' | 'discarded'
  linkedCorrectionId: string | null
  resolvedAt: string | null
  resolvedBy: string | null
  discardReason: string | null
}

export interface SyncState {
  kind: SyncStateKind
  pending: number
}

/** Everything the counter chrome and the counter screen both read. */
export interface CounterState {
  shift: CounterShift | null
  /** The outbox: bills settled and not yet delivered, oldest first. */
  queued: QueuedBill[]
  sync: SyncState
}

/** A refusal from the counter. */
export class BillingActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'BillingActionError'
  }
}

/**
 * A bill's tax invoice (the-receipt-is-a-tax-invoice, D3): its outlet's GST
 * registration in force on the bill's business date, and the GST its stored
 * total includes. `split` is null for a cancelled bill, which charged no tax.
 */
export interface BillTaxInvoice {
  gstin: string
  legalName: string
  address: string
  stateName: string
  stateCode: string
  sac: string
  rateBp: number
  cgstRateBp: number
  sgstRateBp: number
  split: {
    taxablePaise: number
    cgstPaise: number
    sgstPaise: number
    taxPaise: number
  } | null
}

export interface BillingAdapter {
  /**
   * The current counter state. Stable by reference between changes, so it can
   * be read through `useSyncExternalStore` without re-rendering on every tick.
   */
  getCounterState(): CounterState
  /** Subscribe to counter changes. Returns the unsubscribe function. */
  subscribeCounter(listener: () => void): () => void
  /** The outlet's billers, for manager billing history. */
  listBillers(outletId: string): Promise<CounterBiller[]>
  closeShift(shiftId: string): Promise<void>
  /** Drain, then explain every condition relevant to Finish Day. */
  inspectFinishDay(shiftId: string): Promise<FinishDayReadiness>
  /**
   * Hand a bill to the queue.
   *
   * **Resolves once it is queued, never once it is sent**, and the counter does
   * not await it either way: the panel clears the instant this is called. The
   * caller already knows the bill's identity and its total, because it made
   * both — so there is nothing to wait for.
   */
  settleBill(draft: BillDraft): Promise<void>
  /**
   * Append a complete replacement tender allocation during the edit window.
   */
  correctBillPayment(
    billId: string,
    expectedRevision: number,
    payments: PaymentAllocation[],
  ): Promise<BillingBill>
  saveOrder(input: SaveOrderInput): Promise<BillingOrder>
  reviseOrder(
    orderId: string,
    input: Pick<
      SaveOrderInput,
      | 'lines'
      | 'label'
      | 'discounts'
      | 'customerId'
      | 'customerName'
      | 'customerPhone'
      | 'customerTier'
      | 'serviceType'
      | 'tableNumber'
      | 'delivery'
    >,
  ): Promise<BillingOrder>
  listOpenOrders(outletId: string): Promise<BillingOrder[]>
  /**
   * The pipeline as this tablet holds it now, with no request
   * (the-counter-shows-what-it-saved, design D1): what `listOpenOrders` would
   * return if the server failed, read without asking it first. **Null** before
   * the first read of this outlet on this page has given it anything to hold.
   */
  peekOpenOrders(outletId: string): Promise<BillingOrder[] | null>
  /**
   * Record tender against an open order. When the order is already prepared
   * this settles it into a bill and resolves with that bill; when its food is
   * still owed the money is held against the order and **null** resolves — no
   * bill exists yet, because an order enters Bills only when prepared and paid.
   */
  payOrder(orderId: string, payments: PaymentAllocation[]): Promise<BillingBill | null>
  cancelOrder(orderId: string, reason: string): Promise<BillingOrder>
  /**
   * Mark an order prepared, or reprepare it by clearing the mark. The order
   * must be open — or paid but not yet prepared, the upfront payer's path into
   * Bills: settling that order is what marking prepared does. Repreparing a
   * paid order is refused: the bills border is terminal in that direction.
   */
  markOrderPrepared(orderId: string, prepared: boolean): Promise<BillingOrder>
  /**
   * Tick or untick dishes on this tablet's own order (each-dish-is-ticked-off):
   * a durable, idempotent outbox command, queued with the `dishes` variant so it
   * reaches `prepare_order_lines_v2` (design R3).
   */
  markOrderLinesPrepared(
    id: string,
    orderId: string,
    lines: { id: string; prepared: boolean }[],
  ): Promise<BillingOrder>
  /**
   * Take this tablet's own payment back within the grace window. A settled
   * bill is voided as `counter_unpay`; money held against a paid-but-unprepared
   * order is discarded. Either way the order reopens. Queued behind the payment
   * it reverses, so offline acceptance cannot overtake it.
   */
  unpayOrder(orderId: string, billId: string | null, reason: string): Promise<BillingOrder>
  /**
   * Cancel a paid order within the same window: one reasoned act that voids
   * the bill as `cancelled_after_paid` and cancels the order — warned about
   * first by the surface, because the money leaves the drawer.
   */
  cancelPaidOrder(orderId: string, reason: string): Promise<BillingOrder>
  /**
   * Hand this tablet's own delivery order to its rider
   * (delivery-orders-are-made-not-billed, D4): every dish still owed is ticked,
   * and the order leaves the rail as handed over. No bill, no money.
   */
  handOverOrder(orderId: string): Promise<BillingOrder>
  /**
   * Put a handed-over delivery order back on the rail, as it was, within five
   * minutes of the handover and on the tablet that made it, with a reason.
   */
  takeBackHandover(orderId: string, reason: string): Promise<BillingOrder>
  /** An outlet-day's handed-over and cancelled delivery orders, for Billing history. */
  listDeliveryHistory(outletId: string, businessDate: string): Promise<DeliveryHistoryOrder[]>
  listShiftHistory(shiftId: string): Promise<ShiftBillingHistory>
  /**
   * This shift's bills as this tablet holds them now, with no request
   * (the-counter-shows-what-it-saved, design D1): the last bills it drew with
   * its queued work laid over them. **Null** when it holds none — no read of
   * this shift on this page and no resume record.
   */
  peekShiftHistory(shiftId: string): Promise<ShiftBillingHistory | null>
  /**
   * One page of an outlet-day's bills for Billing history, sorted and filtered
   * by the server over the whole day (billing-history-reads-what-it-shows,
   * design D1). `after` is the last row's cursor; `limit` defaults to
   * `MANAGER_BILL_ROWS_PAGE_SIZE` and is capped at 100.
   */
  listManagerBillRows(
    outletId: string,
    businessDate: string,
    filter: BillFilter,
    options?: { after?: BillingRowCursor | null; limit?: number },
  ): Promise<BillingBillRowPage>
  /** The outlet-day's figures, sync and open orders in one read (design D2). */
  readDayNumbers(outletId: string, businessDate: string): Promise<BillingDayNumbers>
  /**
   * A listed row's whole bill, in one request: its payments and tablet are the
   * row's own, so only the rest is read (design D3).
   */
  readManagerBillDetail(row: BillingBillRow): Promise<BillingBill | null>
  /**
   * One customer's bills at one outlet, newest first, one page of summaries
   * from `offset` (the-card-lists-every-bill): the history on their Customers
   * card, read under the same authority as Billing and only when the card asks
   * for it. **Summaries only** — a row opened reads its detail with `getBill` —
   * so a long history costs only the rows scrolled to. The order is total —
   * paid at, then id — so pages neither repeat nor skip a bill while nothing is
   * rung in between.
   */
  listCustomerBills(outletId: string, customerId: string, offset: number): Promise<CustomerBillPage>
  /**
   * One customer's bills at one outlet on one business day, as the same
   * summaries (the-customer-list-sorts-filters-and-picks, design D10): what a
   * tapped dot on their bill timeline opens, and nothing else. Newest first by
   * the moment paid, then id.
   */
  listCustomerBillsOn(
    outletId: string,
    customerId: string,
    businessDate: string,
  ): Promise<BillingBillSummary[]>
  getBill(billId: string): Promise<BillingBill | null>
  /**
   * The tax invoice a bill's receipt carries, or null: while `tax-invoice` is
   * off, for a bill the caller cannot read, or with no GST registration in
   * force on its business date (the-receipt-is-a-tax-invoice, D3). The same
   * database reader the receipt asks, so the two cannot disagree. Asked only
   * while the gate is on.
   */
  billTaxInvoice(billId: string): Promise<BillTaxInvoice | null>
  voidBill(billId: string, reason: string): Promise<BillingBill>
  /**
   * One outlet-day's open orders for Billing history: open, or paid and not yet
   * prepared. A manager's own read, with no tablet overlay and no till names
   * (billing-history-reads-what-it-shows, design D5).
   */
  listManagerOpenOrders(outletId: string, businessDate: string): Promise<BillingOrder[]>
  managerCancelOrder(orderId: string, reason: string): Promise<BillingOrder>
  reviewAttribution(
    billId: string,
    outcome: BillingAttributionOutcome,
    resolvedOperatorId?: string | null,
    reason?: string | null,
  ): Promise<BillingAttributionReview>
  listAttention(): Promise<BillingAttentionItem[]>
  correctAttention(reference: string, correctionId: string): Promise<BillingAttentionItem>
  discardAttention(reference: string, reason: string): Promise<BillingAttentionItem>
  /** Demo-only clock control; live adapters deliberately omit it. */
  advanceDemoPaymentClock?(milliseconds: number): void
}

/**
 * The settled live command seam. It is intentionally separate from the
 * demo-gated BillingAdapter until #10 promotes the surface and supplies the
 * durable dependency-ordered queue.
 */
export interface BillingCommandAdapter {
  execute(command: BillingCommand): Promise<BillingCommandResult>
  readiness(
    outletId: string,
    businessDate: string,
  ): Promise<{
    status: 'ok' | 'authorization_refused'
    ready?: boolean
    openOrders?: number
    liveShifts?: number
    missingConfirmations?: number
    staleConfirmations?: number
  }>
}

// ─────────────────────────────────────────────────────────────────────────────
// Counter tablets, and the two-device handshake that opens a shift (#9).

/**
 * One tablet, as the management surface reads it.
 *
 * `lastSeenAt` and `lastReportedUnresolved` are **what the tablet last said**, never
 * what is true now: they are written by the tablet's own heartbeat, so a tablet
 * that is switched off, offline or broken reports nothing at all and its figures
 * simply stop moving. The surface says "as of" for that reason, and stale
 * telemetry is marked rather than rendered as though it were current.
 */
export interface CounterDeviceSummary {
  id: string
  outletId: string
  label: string
  setUpAt: string
  lastSeenAt: string | null
  lastReportedUnresolved: number
  /** Null for a clear report and for legacy positive reports that did not carry it. */
  lastReportedOldestUnresolvedAt: string | null
  /** What the tablet is for (#70). Absent means `counter`, as every tablet was before. */
  kind?: TabletKind
}

/**
 * One server-coherent reading of the counter currently standing behind a
 * tablet. This is deliberately smaller than billing history: an oversight
 * phone needs operational totals, not customer or bill contents.
 */
export interface CounterDeviceOperations {
  shiftId: string
  operatorName: string
  openedAt: string
  businessDate: string
  billCount: number
  cashTotalPaise: number
  upiTotalPaise: number
  openOrderCount: number
  /** Cash the shift's effective bill allocations contributed to the drawer. */
  drawerCashPaise: number
}

/**
 * Hardware telemetry and counter operations returned by one database read.
 * `readAt` is stamped by that read, so every operational figure on a card is
 * honestly from the same moment.
 */
export interface CounterDeviceOperationalSnapshot extends CounterDeviceSummary {
  readAt: string
  /** A live counter shift's figures. Always null on a kitchen, which has none. */
  operations: CounterDeviceOperations | null
  /** Who holds a kitchen's live shift, and since when. Null on a counter (#70). */
  kitchenShift?: { shiftId: string; operatorName: string; openedAt: string } | null
  /** A kitchen's filter, in words. Null on a counter. */
  kitchenFilter?: KitchenFilterSummary | null
}

/** A kitchen's category filter as the Tablets list states it. */
export interface KitchenFilterSummary {
  mode: KitchenFilterMode
  /** Active categories named by the filter, in menu order. */
  categoryNames: string[]
}

/**
 * A pending request for somebody to open a counter, as the person it names sees
 * it on their own phone.
 *
 * **There is no code on this type, and that absence is the design.** The column
 * is withheld by grant from every client role, including this person: the code
 * lives on the tablet's screen, which is the whole point of asking for it.
 */
export interface CounterShiftRequest {
  id: string
  /** Whether the person is being asked to open a counter or a kitchen. Absent means counter. */
  kind?: TabletKind
  deviceId: string
  deviceLabel: string | null
  outletId: string
  outletName: string | null
  createdAt: string
  expiresAt: string
}

/** A live shift, on somebody's hardware. */
export interface LiveCounterShift {
  id: string
  /**
   * Who is accountable. Carried because `counter_shifts_select` admits an
   * outlet's manager and the owner as well as the operator, so "is this mine?"
   * is a question the reader has to be able to answer rather than assume.
   */
  personId: string
  /** A counter shift or a kitchen shift (#70). Absent means counter. */
  kind?: TabletKind
  deviceId: string
  deviceLabel: string | null
  outletId: string
  outletName: string | null
  openedAt: string
  businessDate: string
  expiresAt: string
}

/** What the tablet gets back for asking, and the only place the code exists. */
export interface IssuedShiftRequest {
  requestId: string
  /** Four digits, displayed large. Returned to the requesting tablet alone. */
  code: string
  expiresAt: string
  /**
   * What the tablet is now. An admin may have changed it since the tablet
   * loaded; a tablet that finds itself a different kind reloads into it (#70).
   */
  deviceKind?: TabletKind
}

/**
 * A refusal from the counter handshake.
 *
 * `wrong_code`, `exhausted` and `not_eligible` are deliberately distinct: each
 * is a different thing for the person holding the phone to do next, and none of
 * them says anything about an account other than their own.
 */
export class CounterActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'CounterActionError'
  }
}

/**
 * Tablets, and the handshake.
 *
 * One interface for three callers — an admin, an operator's phone, and the
 * tablet itself — because the boundary between them is the database's and the
 * Edge Function's, not this seam's. A method offered to a caller who may not use
 * it is refused where refusals belong; splitting the interface would only move
 * the appearance of a boundary somewhere it is not enforced.
 */
export interface CounterAdapter {
  /** Tablets at outlets the caller may see. Removed ones are not listed. */
  listDevices(): Promise<CounterDeviceSummary[]>
  /**
   * One coherent operational read for the requested outlets. RLS still decides
   * which of those outlets the caller may actually see.
   */
  readDeviceOperations(outletIds: readonly string[]): Promise<CounterDeviceOperationalSnapshot[]>
  /**
   * Mint a setup code for an outlet with no live tablet. Returned once and never
   * retrievable: only its hash is kept.
   */
  issueSetupCode(
    outletId: string,
    label: string,
    kind?: TabletKind,
  ): Promise<{ code: string; validFor: string }>
  /**
   * Rename a tablet, and for a Super Admin optionally transfer its future work
   * to another outlet without replacing its machine identity or session.
   */
  editDevice(input: {
    deviceId: string
    label: string
    outletId: string
    /** Omitted leaves the kind as it is. A change ends any live shift on the tablet. */
    kind?: TabletKind
  }): Promise<void>
  /** Permanent, immediate, and it ends any live shift with it. */
  removeDevice(deviceId: string): Promise<void>

  /** The tablet asks for a named person to open the counter. */
  requestShift(username: string): Promise<IssuedShiftRequest>
  /** The tablet withdraws its own request, for the ordinary mistyped name. */
  cancelRequest(): Promise<void>
  /** One request by id, for the tablet watching its own resolve. */
  getRequestResolution(requestId: string): Promise<string | null>

  /** Requests naming the reader, pending and unexpired. */
  listPendingRequests(): Promise<CounterShiftRequest[]>
  /**
   * Live shifts the reader can see, which for a manager or the owner is more
   * than their own. Callers narrow by `personId`.
   */
  listLiveShifts(): Promise<LiveCounterShift[]>
  confirmShift(requestId: string, code: string): Promise<void>
  rejectRequest(requestId: string): Promise<void>
  endShift(shiftId: string): Promise<void>

  /**
   * Be told when a request naming this person, or a shift they hold, changes.
   *
   * Returns an unsubscribe function. **Every surface that uses this must resolve
   * correctly without it** — it is a live nudge over a channel that may be
   * unavailable, not the way the data arrives.
   */
  subscribeToOwnHandshake(personId: string, onChange: () => void): () => void
  /** The tablet's own version of the above, watching its request and its shift. */
  subscribeToDeviceHandshake(deviceId: string, onChange: () => void): () => void
  /**
   * Be told that this outlet's menu or billing activity moved, each nudge naming
   * the table that moved, so a caller can tell a menu edit from a sale
   * (the-app-asks-the-server-less, D4). The event is a nudge only: callers must
   * re-read and must also refresh on foreground so a silently dead channel
   * cannot leave prices or open work stale all evening.
   */
  subscribeToOutletBillingTables(
    outletId: string,
    onChange: (table: OutletBillingTable) => void,
  ): () => void
  /** The tablet's heartbeat: what it last said about unresolved local work. */
  reportState(unresolved: number, oldestUnresolvedAt: string | null): Promise<void>
}

// ─────────────────────────────────────────────────────────────────────────────
// The kitchen (#70): a filtered copy of the counter's rail, with alerts.

export type KitchenFilterMode = 'include' | 'exclude'
/** The board's order, the tablet's own choice; cooks work oldest first. */
export type KitchenSort = 'oldest_first' | 'newest_first'
export type KitchenAlertKind = 'new' | 'edit' | 'cancel'

/** One line as the kitchen sees it: a dish and how many. Never a price. */
export interface KitchenLine {
  note?: string | null
  id: string
  menuItemId: string | null
  itemName: string
  quantity: number
}

/** This tablet's latest acknowledgement of an order, with what it acknowledged. */
export interface KitchenAcknowledgement {
  kind: KitchenAlertKind
  orderVersion: string
  lines: KitchenLine[]
  ackedAt: string
}

/**
 * One order on the kitchen board.
 *
 * **What is absent is the design.** No customer, no amount, no discount, no
 * payment, no packaging: the database's board function returns none of them,
 * and a kitchen shift holds no select on the tables that carry them.
 */
export interface KitchenOrder {
  /** Done receipt: distinct ticket identity, original order for commands. */
  sourceOrderId?: string
  readyId?: string
  ticketNumber?: number
  id: string
  orderNumber: number
  serviceType: ServiceType | null
  tableNumber: number | null
  /** A delivery order (delivery-orders-are-made-not-billed): the card reads Delivery. */
  delivery?: boolean
  orderedAt: string
  /** The order's last revision or creation; an acknowledgement names it. */
  version: string
  status: 'open' | 'paid' | 'cancelled'
  cancelledAt: string | null
  /** This kitchen's lines under its filter. */
  lines: KitchenLine[]
  /** Item lines another kitchen holds. */
  otherItemCount: number
  /** Whether this tablet ever acknowledged the order as new. */
  acknowledged: boolean
  latestAck: KitchenAcknowledgement | null
}

export interface KitchenBoard {
  readAt: string
  /** Server time of this tablet's last filter save; widening then alerts silently. */
  filterChangedAt: string | null
  outletId: string
  businessDate: string
  shiftId: string
  /** Who holds this kitchen's shift, as the counter's header names its operator. */
  operatorName: string
  filter: { mode: KitchenFilterMode; categoryIds: string[] }
  /** How this tablet lays the board out; the orders below arrive oldest first either way. */
  sort: KitchenSort
  /** Oldest first. */
  orders: KitchenOrder[]
}

export interface KitchenCategory {
  id: string
  name: string
  isActive: boolean
}

/**
 * What the counter knows of its kitchens (#72): the kitchen tablets on shift at
 * its outlet, in label order, and per open order each one's answer in that same
 * order — `null` where that kitchen does not carry the order. Orders no kitchen
 * carries are absent. Nothing about dishes, times or people.
 */
export interface KitchenMarks {
  readyQuantities?: Record<string, Record<string, number>>
  /** Per kitchen, in the same stable order as `kitchens`; null means not carrying. */
  dishStates?: Record<string, (KitchenDishState | null)[]>
  kitchens: { id: string; label: string }[]
  orders: Record<string, (KitchenAnswer | null)[]>
  /**
   * Kitchen tablets set up at the outlet, on shift or not: with some set up and
   * none on shift, the counter says the kitchen is offline.
   */
  kitchenTablets: number
  /**
   * The owner's read only (design R11): per order, the item lines every kitchen
   * still owing them has acknowledged. The counter's read leaves it out.
   */
  ackedLines?: Record<string, string[]>
}

/** Why an acknowledgement did not land. `stale`: the order changed; re-read. */
export type KitchenAcknowledgeOutcome = 'accepted' | 'stale'

/**
 * The kitchen tablet's whole reach: one board, the outlet's categories for its
 * filter, its own filter, and its own acknowledgements. Everything is online:
 * the kitchen holds no outbox and caches nothing for a restart.
 */
export interface KitchenAdapter {
  /** The review demo can walk both kitchen stations. */
  setDemoStation?(station: number): void
  /**
   * The board (each-dish-is-ticked-off, design D7): notes, only the food still
   * owed, each Done receipt as its own card, and a later ticket's number. Never
   * a label.
   */
  readDishBoard(): Promise<KitchenBoard>
  /** ACK: it records the full lines, notes included (R4). */
  acknowledgeDish(input: {
    id: string
    orderId: string
    kind: KitchenAlertKind
    orderVersion: string
  }): Promise<KitchenAcknowledgeOutcome>
  /** Done: the lines and quantities the cook was shown (D5). */
  ready(input: {
    id: string
    orderId: string
    lines: { id: string; quantity: number }[]
  }): Promise<void>
  /** Undo a Done. No time window; the counter's handover stays (D5). */
  undoReady(id: string, readyId: string): Promise<void>
  listCategories(): Promise<KitchenCategory[]>
  /** Saves the filter and the sort together, as the one sheet on the tablet does. */
  /**
   * The counter's read of its kitchens (#72, each-dish-is-ticked-off D8): each
   * kitchen's answers, its slot and each dish's ready quantity. Needs a live
   * **counter** shift; a kitchen shift is refused. Paired with `subscribe`,
   * whose pulse also fires on an ACK, a filter change and a kitchen shift
   * starting or ending.
   */
  readDishMarks(): Promise<KitchenMarks>
  /**
   * The same read for an outlet's owner and franchise admins, for the Orders
   * tab (each-dish-is-ticked-off, design R11). Read when
   * the tab opens, never on a timer.
   */
  readManagerDishMarks(outletId: string): Promise<KitchenMarks>
  setFilter(
    mode: KitchenFilterMode,
    categoryIds: readonly string[],
    sort: KitchenSort,
  ): Promise<void>
  /**
   * Be told the outlet's orders moved. A nudge only, like the counter's: the
   * screen also re-reads on a timer and on foreground. `onStatus` reports
   * whether the live channel is subscribed, which the sync alert reads.
   */
  subscribe(outletId: string, onNudge: () => void, onStatus?: (live: boolean) => void): () => void
}

// ─────────────────────────────────────────────────────────────────────────────
// Customers: one identity for the whole business, reachable only by phone.

/**
 * A customer as a billing context is permitted to see one.
 *
 * **What is absent is the design** (global-customer-identity). There is no
 * outlet, no bill, no visit count, no spend total and no timestamp here,
 * because a counter that could read any of those could read the OTHER outlet's
 * trade through a customer both outlets serve. The database returns these three
 * columns and no more; this type says the same thing in the language screens
 * read, so a surface cannot render what it was never given.
 */
export interface CustomerIdentity {
  id: string
  /** Canonical `+91XXXXXXXXXX`. Never the string somebody typed. */
  phone: string
  /** The saved billing name, which plenty of customers never give. */
  name: string | null
  /**
   * Whether this customer holds a membership **now, at this counter's outlet**,
   * and nothing else about it (a-gold-member-is-a-label; per outlet since
   * a-regular-earns-points-and-gold). No date, no actor, no history: the counter is
   * told the state so a biller can act on it, and is told nothing it could use
   * to reason about the customer's trade.
   *
   * Optional because a remembered result written before memberships existed has
   * none, and absent reads as not a member, which is what it meant.
   */
  tier?: CustomerTier | null
  /**
   * Their points balance **at this counter's outlet**, net of points already on
   * their open orders here, or null where the outlet has points off
   * (a-regular-earns-points-and-gold, design D10). Points belong to the outlet
   * that gave them, so a till is never told another outlet's.
   *
   * Absent on a remembered result written before points existed.
   */
  pointsBalance?: number | null
  /**
   * Whether they have spent enough **here** to be upgraded to Gold at the counter, as a
   * yes or no and nothing more (design D3). Never the amount behind it.
   */
  goldEligible?: boolean
  /** Set only when an offline counter reused this exact result from its last read. */
  remembered?: true
}

/**
 * The only membership there is. A union of one, so a second tier is a type
 * change rather than a redesign — and so nothing ships pretending there are two.
 */
export type CustomerTier = 'gold'

/**
 * A refusal from the customer directory.
 *
 * `phone_required` and `phone_incomplete` are the form's business.
 * `not_permitted` and `rate_limited` are the boundary's, and a counter should
 * treat both the same way: carry on with the bill. **A customer lookup is never
 * allowed to stop a sale** — the counter does not block.
 */
export class CustomerActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'CustomerActionError'
  }
}

/**
 * How much of a number must be typed before anything is suggested.
 *
 * Four, and the floor is doing less work here than the outlet scope above: a
 * till may only ever match its own customers, so the number of digits governs
 * how useful the suggestion is rather than how much it discloses. Four is also
 * about where a biller starts expecting the screen to react
 * [owner, 2026-09-19].
 */
export const PARTIAL_PHONE_MIN_DIGITS = 4

/**
 * The one customer a partial number surfaces, and how many it did not.
 *
 * **The count is a number and never a list.** Its whole job is to tell the
 * biller that the name in front of them is a best guess rather than the answer,
 * so they keep typing instead of tapping. Anything that let them open the other
 * matches would be the browse path this product refuses to build.
 */
export interface PartialPhoneMatch {
  /** The best match: the customer this outlet served most recently. */
  customer: CustomerIdentity
  /** How many OTHER customers of this outlet also match. Never who they are. */
  otherMatches: number
}

export interface CustomersAdapter {
  /**
   * Find a returning customer by their COMPLETE phone number.
   *
   * There is deliberately no search, prefix, or list method on this interface,
   * and there is no database verb behind one either. Resolves `null` when the
   * number is complete and nobody has used it — which is an answer, not a
   * failure. An incomplete number never reaches the database at all.
   */
  lookupByPhone(phone: string): Promise<CustomerIdentity | null>
  /**
   * Save this phone against the sale, creating the identity the first time it
   * is seen.
   *
   * **It never rewrites a profile that already exists.** A name typed at the
   * counter that differs from the saved one belongs on the bill's own snapshot,
   * which is history; changing the global profile from a till would let any
   * counter rename anybody.
   */
  createOrGet(input: { phone: string; name?: string | null }): Promise<CustomerIdentity>
  /**
   * The best match for a PARTIAL number, among customers **this outlet has
   * already served**.
   *
   * **The outlet scope is the whole of its safety.** `customers` is
   * business-wide, so a prefix search over the directory itself would let one
   * franchise's till read another franchise's customers — which is the thing
   * `global-customer-identity` was built not to allow. Scoped to the callers's
   * own outlet, a partial number can only ever surface somebody this counter
   * has served itself, which it already knew.
   *
   * Three rules the implementations share, and that a later change must not
   * quietly relax:
   *
   *   1. **Never fewer than `PARTIAL_PHONE_MIN_DIGITS`.** Below that the answer
   *      is null without asking anybody.
   *   2. **One match or none, never a list.** A list is a directory. The count
   *      of the others is returned so the counter can say "keep typing", and
   *      that count is the only thing about them that ever leaves the server.
   *   3. **The outlet comes from the caller's own authority**, never from an
   *      argument — a till cannot ask about an outlet it does not work at.
   *
   * A complete number is a different question and keeps a different answer:
   * `lookupByPhone` reaches the whole business, because a number given in full
   * was given by the person it belongs to.
   */
  suggestByPartialPhone(partial: string): Promise<PartialPhoneMatch | null>
  /**
   * Make an eligible customer gold at this counter's outlet, once they have
   * agreed (a-regular-earns-points-and-gold, design D4).
   *
   * The outlet is the counter's own, never an argument. **Eligibility is decided
   * again here**, by the server, and a customer who is not eligible is refused
   * however the tablet's cached flag reads. A second call for a customer already
   * gold here answers with the same state rather than a refusal. Online only:
   * it is not a sale and it is never queued. There is no revoke from a counter.
   */
  grantGoldAtCounter(customerId: string): Promise<CustomerIdentity>
}

// ─────────────────────────────────────────────────────────────────────────────
// The owner's customers: a separate boundary, and a separate adapter.

/** Rows per page of a list. */
export const DIRECTORY_PAGE_SIZE = 20

/**
 * One customer's card.
 *
 * `memberSince` is the **newest** grant: a customer who lost gold and got it
 * back reads from the second grant, and earlier spells are on no screen. The
 * thirty-day figures and `lastSeenAt` come from bills at read time; voided
 * bills count for nothing.
 */
export interface DirectoryCustomerCard {
  id: string
  phone: string
  name: string | null
  memberSince: string | null
  /** When that gold ends, as its grant stored it (design D2). */
  memberUntil: string | null
  /**
   * How the gold in force was given: by the owner or a manager, or by a biller
   * at the counter, and by whom. Null when not gold here.
   */
  grantedVia: 'management' | 'counter' | null
  grantedByName: string | null
  /** Their points balance at this outlet, or null where the outlet has points off. */
  pointsBalance: number | null
  visits30d: number
  spend30dPaise: number
  lastSeenAt: string | null
  /**
   * For the owner, when the customer was first saved anywhere. For a manager,
   * their **first visit at the manager's own outlets** — the business-wide date
   * would say when somebody first bought at another shop.
   */
  customerSince: string
  /**
   * Whose directory this card was read from: `business` is the owner, reading
   * every outlet's bills; `outlets` is a manager, whose figures count only their
   * own outlets' bills.
   */
  scope: DirectoryScope
  /**
   * Whether this reader may correct the name and grant or revoke gold.
   *
   * Always for the owner. For a manager, **only while every outlet this customer
   * has ever been served at is one of theirs** [owner, 2026-09-24]: a manager
   * must never change a customer another outlet also serves, because the name
   * and the membership are the same at every outlet. Decided by the server from
   * the customer's whole history, and decided again at the moment of any write,
   * so a customer who visits a second outlet between the card opening and the
   * tap is refused rather than changed.
   */
  editable: boolean
}

/** See `DirectoryCustomerCard.scope`. */
export type DirectoryScope = 'business' | 'outlets'

/**
 * The management customer path (a-gold-member-is-a-label): the owner's, and a
 * manager's over their own outlets.
 *
 * **Deliberately not methods on `CustomersAdapter`.** #32 wrote the till's
 * lookup and the owner's directory as separate database functions with
 * separate authority checks so that widening one could never widen the other;
 * one adapter holding both would be the place they quietly merged.
 *
 * **One reader, two scopes** [owner, 2026-09-24]. The owner reads every
 * outlet's bills; a Franchise Admin reads only the customers who have bought at
 * the outlets their assignments name, with every figure counted from those
 * outlets' bills alone. The scope comes from the caller's own authority and
 * never from an argument, and it is applied in one place underneath every read,
 * so search, lists and card cannot disagree about who a manager may see.
 *
 * **A manager writes only to customers wholly their own.** The owner may grant,
 * revoke and rename anybody. A manager may do the same only for a customer who
 * has never been served anywhere but the manager's own outlets — see
 * `DirectoryCustomerCard.editable` — and is refused for anybody else. A Biller,
 * an Employee or a tablet is refused all of it.
 */
export interface CustomerDirectoryAdapter {
  card(outletId: string, customerId: string): Promise<DirectoryCustomerCard>
  /** Correct a saved name. Refuses an empty one: a name is corrected, never erased. */
  rename(outletId: string, customerId: string, name: string): Promise<DirectoryCustomerCard>
  /** Gold at this outlet, for any customer it has served (design D4). */
  grantMembership(outletId: string, customerId: string): Promise<DirectoryCustomerCard>
  revokeMembership(outletId: string, customerId: string): Promise<DirectoryCustomerCard>
  /**
   * One page of the Customers list (the-customer-list-sorts-filters-and-picks,
   * design D1–D6, D12): everybody this outlet has served, narrowed and ordered
   * by `query`, twenty from `offset`, with how many match in all. Every figure
   * is derived when read. A campaign narrowing is the owner's alone and is
   * refused to anybody else.
   */
  browse(
    outletId: string,
    query: DirectoryBrowseQuery,
    offset: number,
  ): Promise<DirectoryBrowsePage>
  /**
   * Every customer `query` matches, in the list's order, for Select all. The
   * owner's alone, because picking an audience is; past 5,000 (what a campaign
   * accepts) it refuses with `too_many` rather than cut the list short.
   */
  browseIds(outletId: string, query: DirectoryBrowseQuery): Promise<string[]>
  /**
   * What a row shows once opened, read once when it opens (design D7–D10):
   * where they stand here over `range`, their three most-ordered dishes, every
   * day they were billed here, how their gold was given, and whether this
   * reader may rename them.
   */
  opened(outletId: string, customerId: string, range: DirectoryRange): Promise<DirectoryOpened>
}

/**
 * The business dates Spent, Visits and Avg bill count, both ends included
 * (design D2): the last so many business dates here, today included; all time;
 * or between two dates. Points are a balance and never windowed.
 */
export type DirectoryRange =
  { kind: 'last'; days: number } | { kind: 'all' } | { kind: 'between'; from: string; to: string }

/**
 * The list's orders (design D3). Every one exists on every customer except
 * `gold_since`, which the page offers only while the list shows members.
 */
export type DirectorySort =
  'last_visit' | 'visits' | 'spent' | 'points' | 'average' | 'first_visit' | 'gold_since'

/**
 * What the Customers list is narrowed and ordered by: a superset of a campaign
 * audience's narrowings (`CampaignAudience`), with Spent and Visits counted over
 * `range` (design D4).
 */
export interface DirectoryBrowseQuery {
  range: DirectoryRange
  sort: DirectorySort
  descending: boolean
  /** Campaigns' "Last ordered", with its semantics: Between dates and Not back since included. */
  lastVisit:
    | { kind: 'any' }
    | { kind: 'within' | 'not_within'; days: number }
    | { kind: 'between'; from: string; to: string; notSince: boolean }
  /** Over the range. */
  spentAtLeastPaise: number | null
  /** Over the range. */
  visits: { kind: 'any' } | { kind: 'at_least' | 'at_most'; count: number }
  points: 'any' | 'has' | 'none'
  gold: 'any' | 'gold' | 'not_gold'
  /** Campaigns' "Sent a campaign": the owner's alone. */
  campaigns: { kind: 'any' } | { kind: 'never' } | { kind: 'not_within'; days: number }
  /** A name, or digits of the number, by the directory's rules; under three of either it narrows nothing. */
  search: string
}

/** One customer as the list shows them, and what their opened row's figures need. */
export interface DirectoryBrowseRow {
  id: string
  phone: string
  name: string | null
  /** Gold here now; null at an outlet with gold off. */
  tier: CustomerTier | null
  /** When the gold in force here was given, and when it ends. */
  memberSince: string | null
  memberUntil: string | null
  /** Over the query's range. One settled bill is one visit; voids count for nothing. */
  visitsInRange: number
  spendInRangePaise: number
  /** The last thirty business dates here, for the opened row when the range is all time. */
  visits30d: number
  spend30dPaise: number
  /** Since their first visit here. */
  visitsAll: number
  spendAllPaise: number
  /** Their balance here; null where the outlet has points off and the balance is nought. */
  pointsBalance: number | null
  lastSeenAt: string | null
  firstSeenAt: string | null
  /** When a campaign last reached them, by anybody's campaign; null for a manager. */
  lastSentAt: string | null
}

export interface DirectoryBrowsePage {
  rows: DirectoryBrowseRow[]
  next: number | null
  /** How many customers the query matches in all. */
  total: number
}

/** A business day a customer was billed here: how many bills, what was paid, and whether all were cancelled. */
export interface DirectoryBillDay {
  date: string
  bills: number
  /** Settled bills only; a cancelled bill pays nothing. */
  paise: number
  allCancelled: boolean
}

/** What a row shows once opened (`CustomerDirectoryAdapter.opened`). */
export interface DirectoryOpened {
  /**
   * Their place here on each figure among customers with a settled bill in the
   * range, 1 the highest; null with no bill in the range. `of` is how many had
   * one. The page says it as #1–#9 or a step (design D8).
   */
  rank: { spent: number | null; visits: number | null; average: number | null; of: number }
  /** Their most-ordered dishes here, all time, by quantity: at most three. */
  favourites: { name: string; count: number }[]
  /** Every day they were billed here, oldest first. */
  billDays: DirectoryBillDay[]
  /** How the gold in force here was given, and by whom. Null when not gold here. */
  grantedVia: 'management' | 'counter' | null
  grantedByName: string | null
  /** Whether this reader may correct the name (`DirectoryCustomerCard.editable`). */
  editable: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Expenses: what the outlet spent, and how.

/** Who touched an expense row, resolved through the least-privilege people RPC. */
export interface ExpenseActor {
  id: string
  name: string | null
}

export interface ExpenseRecord {
  id: string
  outletId: string
  businessDate: string
  category: string
  /** Whether this expense left the cash drawer. */
  isCash: boolean
  amountPaise: number
  note: string | null
  occurredAt: string | null
  createdAt: string
  updatedAt: string
  recordedBy: ExpenseActor | null
  source: { system: string; ref: string } | null
  updatedBy: ExpenseActor | null
  recordedAway: boolean
  voidedAt: string | null
  voidedBy: ExpenseActor | null
  voidedReason: string | null
  /**
   * Set only on a counter expense still held on the tablet. Absent means the
   * server has this row. `needs_attention` means the server *answered* and
   * refused it, so retrying alone will never clear it.
   */
  delivery?: { state: 'pending' | 'needs_attention'; refusal: string | null }
}

export interface NewExpense {
  outletId: string
  businessDate: string
  category: string
  /** Integer paise. Rupees are converted at the input boundary, never here. */
  amountPaise: number
  isCash: boolean
  note?: string | null
}

export type ExpensePatch = Partial<Pick<NewExpense, 'category' | 'isCash' | 'amountPaise' | 'note'>>

export class ExpenseActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'ExpenseActionError'
  }
}

export interface ExpensesAdapter {
  /** One outlet's expenses for one business date, most recent first. */
  listExpenses(outletId: string, businessDate: string): Promise<ExpenseRecord[]>
  /** Several requested business dates, newest date first. */
  listRecentExpenses(outletId: string, businessDates: readonly string[]): Promise<ExpenseRecord[]>
  createExpense(expense: NewExpense): Promise<ExpenseRecord>
  updateExpense(id: string, patch: ExpensePatch): Promise<ExpenseRecord>
  voidExpense(id: string, reason?: string | null): Promise<ExpenseRecord>
  /**
   * Discard a counter expense the server refused, so it stops blocking the end
   * of the day. Only a `needs_attention` row can be discarded, and only from
   * the tablet holding it; every other caller is a no-op.
   */
  discardRefusedExpense?(id: string): Promise<void>
}

// ─────────────────────────────────────────────────────────────────────────────
// Expense categories: a business-wide suggestion list and owner curation.

export interface ExpenseCategorySuggestion {
  id: string
  name: string
  ledgerUsageCount: number
  expenseUsageCount: number
  createdAt: string
}

export interface ExpenseCategoryOperation {
  id: string
  operation: 'rename' | 'merge'
  nameBefore: string
  nameAfter: string
  ledgerRowsMoved: number
  expenseRowsMoved: number
  performedBy: string
  performedAt: string
}

export interface ExpenseCategoryMoveResult {
  ledgerRowsMoved: number
  expenseRowsMoved: number
}

export interface ExpenseCategoriesAdapter {
  list(): Promise<ExpenseCategorySuggestion[]>
  rename(from: string, to: string, rewriteHistory: boolean): Promise<ExpenseCategoryMoveResult>
  merge(from: string, into: string): Promise<ExpenseCategoryMoveResult>
  retire(name: string): Promise<void>
  listOperations(): Promise<ExpenseCategoryOperation[]>
  /**
   * The owners' list, in their order: the tiles an expense's category is
   * picked from (#81, design D11).
   */
  choices(): Promise<ExpenseCategoryChoice[]>
  /**
   * Add a choice, or change one by id. A changed name renames that category
   * everywhere, recorded expenses included, and is logged as a rename.
   * Owner only.
   */
  saveChoice(input: ExpenseCategoryChoiceInput): Promise<void>
  /** One place up or down the list. Owner only. */
  moveChoice(id: string, direction: 'up' | 'down'): Promise<void>
  /** Off the list; recorded expenses keep their name. Owner only. */
  removeChoice(id: string): Promise<void>
}

export interface ExpenseCategoryChoice {
  id: string
  name: string
  /** The note becomes "What was it for?" and is required. Other's. */
  asksNote: boolean
  /** Offered to the owner and managers, never to staff or the counter. */
  managersOnly: boolean
}

export interface ExpenseCategoryChoiceInput {
  /** Absent to add a choice. */
  id?: string
  name: string
  asksNote: boolean
  managersOnly: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Insights: the owner's derived figures.

/** An inclusive range of business dates. Dates, never timestamps. */
export interface InsightsPeriod {
  from: string
  to: string
}

/** Money taken by one payment method. */
export interface MethodTotal {
  method: PaymentMethod
  amountPaise: number
}

/** Money spent under one category. */
export interface CategoryTotal {
  category: string
  amountPaise: number
}

/**
 * One outlet's today, as the console shows it.
 *
 * **Nothing here is supplied by a caller.** Every figure is summed from the
 * rows the operational surfaces write, which is what keeps the console and the
 * counter from contradicting each other (design D4).
 */
export interface OutletDaySummary {
  outletId: string
  businessDate: string
  salesPaise: number
  billCount: number
  salesByMethod: MethodTotal[]
  /** What the drawer should hold: the same invariant the cash screen states. */
  expectedCashPaise: number
  dayClosed: boolean
  /** Null while the day is open — nobody has counted it yet. */
  cashDifferencePaise: number | null
  /**
   * Arrivals recorded today. A recorded arrival is a claim, not a settled day —
   * `waitingApprovalCount` is how many of them still count for nothing.
   */
  checkedInCount: number
  /** Arrivals nobody has approved. A day left here counts for nothing at all. */
  waitingApprovalCount: number
}

/**
 * The owner's derived figures — **one outlet's day, and nothing wider**.
 *
 * It answered three questions until #51: a day, a period summary carrying an
 * estimated profit, and a comparison of two outlets. The last two went with the
 * screens that asked them, because the business does not ask them: the Ledger
 * says what a day took and what it cost from recorded rows, and an estimate on
 * top of that is a second number to reconcile rather than an answer.
 *
 * `outletDay` may answer `null` — **which is a real answer, not a failure**.
 * `owner-dashboard` is a `live` surface, so this adapter's Supabase
 * implementation is genuinely called today. The console renders the outlet with
 * the absence stated rather than a fabricated zero (design D3).
 */
export interface InsightsAdapter {
  outletDay(outletId: string, businessDate: string): Promise<OutletDaySummary | null>
}

/**
 * A day's measured Zomato figures, and where they came from.
 *
 * It carries the figures now, because they live on their own row rather than the
 * day's, so a caller holding a day has nowhere else to read them. A day the sync
 * has never touched has no settlement at all.
 */
export interface ZomatoSettlement {
  /** What Zomato stated the day took, before commission. */
  revenuePaise: number
  /**
   * What Zomato kept. **`null` means undetermined**, not nought: the week has not
   * settled and no route reaches the figure yet. A channel that sold nothing is
   * charged nought, which is known and so not null.
   */
  commissionPaise: number | null
  /**
   * `provisional` the week is not paid yet; `settled` it is paid and reconciles;
   * `disputed` it is paid and does not. The third is not a kind of provisional:
   * a disputed week will never settle on its own.
   */
  state: 'provisional' | 'settled' | 'disputed'
  /**
   * Which origin wrote the figures: the twice-daily reader, a settlement
   * statement, or a statement supplied by hand when the reader was blocked.
   */
  origin: 'daily_reader' | 'settlement' | 'supplied_by_hand'
  /** What an earlier origin's figures were, where this write replaced them. */
  supersededTyped: { revenuePaise: number; commissionPaise: number | null; at: string } | null
  /**
   * What the day read before its week settled, kept only where settling moved
   * it. Present is precisely what "revised" means.
   */
  revisedFrom: { revenuePaise: number; commissionPaise: number | null } | null
  revisedAt: string | null
  /**
   * The moment the source was current, which is when the figures were last
   * **confirmed** rather than when they last **moved**.
   *
   * A run that re-read the day and found it unchanged still advances this, and
   * that is the point: "checked again at 4 am and it held" is the reassurance a
   * static number cannot give on its own. Where a figure did move, `revisedFrom`
   * beside it already tells that story and this does not retell it.
   *
   * `null` on rows written before sources were named.
   */
  asOfAt: string | null
}

/**
 * The same shape, on any restaurant channel.
 *
 * Swiggy's channel-day rows carry exactly the facts Zomato's do — stated
 * revenue, commission where determined, the state of the cycle behind them,
 * what superseded what — because both tables are written by the same ingest
 * contract. The alias records that the reading is channel-neutral without
 * renaming a type half the surface already imports.
 */
export type ChannelSettlement = ZomatoSettlement

// ─────────────────────────────────────────────────────────────────────────────
// Change gates (a-release-can-be-switched-off).

/** What a change gate is, in the owner's words, and which way it is now. */
export interface ChangeGateSummary {
  key: string
  /** Two characters, capitals or digits, unique among live gates; the build code lists it. */
  code: string
  kind: 'change' | 'ops'
  /** Owner-facing name, e.g. "Dish ticks". */
  title: string
  /** One sentence each, shown on the gate's page. */
  onMeans: string
  offMeans: string
  /** The OpenSpec change folder that introduced it. Every gate has one. */
  changeName: string
  /** Its roadmap number when it has one; tooling and fixes do not. */
  changeNumber: number | null
  /** The gates this one is dependent on; empty when it stands alone. */
  dependsOn: string[]
  enabled: boolean
  /** The last turn, or null for a gate nobody has turned since it was declared. */
  changedAt: string | null
  changedByName: string | null
}

/** One turn of a gate, as its history lists it. */
export interface ChangeGateEvent {
  key: string
  enabled: boolean
  at: string
  byName: string | null
  reason: string | null
  /** `operator` when turned from the Supabase dashboard rather than the app. */
  source: 'app' | 'operator'
}

/**
 * One tablet's latest health report (design D13). A live reading, overwritten
 * every minute, and generic: it says how the tablet is talking to the server,
 * whichever changes it runs. Nothing in it can name a customer, an order or an
 * amount.
 */
export interface DeviceHealthReading {
  deviceId: string
  label: string
  kind: 'counter' | 'kitchen'
  outletId: string
  outletName: string
  build: string
  /** The gates this tablet's page loaded with on. */
  bootedGates: string[]
  /** The last minute's requests, failures and slowest request. */
  requests: number
  failed: number
  slowestMs: number
  reportedAt: string
}

export interface ChangeGatesOverview {
  gates: ChangeGateSummary[]
  tablets: DeviceHealthReading[]
}

export interface ChangeGatesAdapter {
  /** Every live gate's own answer, for a device's store. Never the history. */
  read(): Promise<Record<string, boolean>>
  /** Calls back whenever any gate turns; returns the unsubscribe. */
  subscribe(onChange: () => void): () => void
  /** The owner's Change gates page: every live gate and every tablet's health. */
  overview(): Promise<ChangeGatesOverview>
  /** One gate's turns, newest first. */
  history(key: string): Promise<ChangeGateEvent[]>
  /**
   * Owner only; the database refuses anybody else. Turning a gate on is refused
   * while any gate it depends on is off; turning one off turns off every gate
   * that depends on it, directly or through another.
   */
  turn(key: string, enabled: boolean, reason: string | null): Promise<void>
  /**
   * A tablet's health for the last minute (D13), answered with every live gate's
   * answer, as `read()` gives it (the-app-asks-the-server-less, D8): one request
   * a minute instead of two. The device and its outlet come from the tablet's
   * own session; a person's session is refused.
   */
  reportHealthReadingGates(report: DeviceHealthReport): Promise<Record<string, boolean>>
}

/** What a tablet reports about itself each minute. Counts only. */
export interface DeviceHealthReport {
  build: string
  bootedGates: string[]
  windowSeconds: number
  requests: number
  failed: number
  slowestMs: number
}

/** The tables whose changes `subscribeToOutletBillingTables` reports. */
export type OutletBillingTable = 'menu_categories' | 'menu_items' | 'orders' | 'bills'

/** The bag of domain adapters a session provider supplies to its tree. */
export interface DataAdapters {
  /** Change gates: the owner turns them, every device reads them. */
  changeGates: ChangeGatesAdapter
  analytics: import('./analytics').AnalyticsAdapter
  overview: import('./overview').OverviewAdapter
  outlets: OutletsAdapter
  accounts: AccountsAdapter
  attendance: AttendanceAdapter
  menu: MenuAdapter
  billing: BillingAdapter
  /** Tablets, and the handshake that opens a shift on one (#9). */
  counter: CounterAdapter
  /** The kitchen tablet's board, filter and acknowledgements (#70). */
  kitchen: KitchenAdapter
  customers: CustomersAdapter
  /** The owner's customers: search, two lists, a card, and membership (#57). */
  customerDirectory: CustomerDirectoryAdapter
  expenses: ExpensesAdapter
  expenseCategories: ExpenseCategoriesAdapter
  /** An outlet's fixed costs and what pays them (#79). */
  fixedCosts: import('./fixed-costs').FixedCostsAdapter
  /** WhatsApp campaigns, the sender line and the stopped list, for the owners (#85). */
  campaigns: import('./campaigns').CampaignsAdapter
  insights: InsightsAdapter
  addressLookup: AddressLookupAdapter
  /** The drawer as a continuous balance, observed at instants (#11). */
  cashDrawer: CashDrawerAdapter
  /** The per-day and per-month reading, derived on read with nothing typed in (#11). */
  ledgerStatement: LedgerStatementAdapter
  /** What the Zomato sync has done, and the two things the owner can do about it (#42). */
  aggregatorSync: AggregatorSyncAdapter
  /**
   * The same seam, pointed at Swiggy.
   *
   * An independent session, mailbox and set of figures, so a Zomato outage can
   * never be visible on the Swiggy surface or the reverse. The interface is
   * deliberately shared: runs, reconciliations and channel days answer the same
   * questions, and two interfaces would drift exactly where they agree.
   */
  swiggySync: AggregatorSyncAdapter
}

// ─────────────────────────────────────────────────────────────────────────────
// The aggregator sync, as the owner sees it.

/**
 * One thing that happened, rather than one time the job ran.
 *
 * The sync runs four times a day against every outlet, so a row per run would be
 * roughly a hundred and twenty rows a month of which nearly all say nothing
 * changed — and a log nobody reads is the same as no log. The health line above
 * the list carries "it ran, it was fine"; this list carries only what moved.
 */
export type AggregatorSyncEvent =
  | { kind: 'days-written'; days: number; from: string; to: string }
  | { kind: 'week-settled'; from: string; to: string; netPaise: number }
  | {
      kind: 'day-revised'
      businessDate: string
      /** Both figures, because "it changed" without "from what" is not a record. */
      fromNetPaise: number
      toNetPaise: number
    }
  | {
      kind: 'week-disputed'
      from: string
      to: string
      computedPaise: number
      statedPayoutPaise: number
      differencePaise: number
    }
  | { kind: 'session-lapsed'; detail: string | null }
  | { kind: 'shape-changed'; detail: string | null }
  /**
   * Two expenses that may be the same purchase entered twice.
   *
   * **Both sides are carried, because they will not agree.** A hand-entered row
   * is typed from a paper bill or from memory: the amount may be rounded, the
   * date may be when it was noticed rather than when it was spent, and the note
   * is whatever the owner writes. Reporting one amount and one date would be
   * describing one of the two rows and calling it both.
   *
   * The matching itself is deliberately loose. A flag the owner dismisses costs
   * one tap; a duplicate nobody flags overstates costs and understates profit
   * quietly and permanently. The asymmetry decides the tolerance.
   */
  | {
      kind: 'possible-duplicate-expense'
      typed: { businessDate: string; amountPaise: number; note: string | null; expenseId: string }
      synced: { businessDate: string; amountPaise: number; note: string | null; expenseId: string }
    }

export interface AggregatorSyncEventRow {
  id: string
  outletId: string
  at: string
  event: AggregatorSyncEvent
  /**
   * When this stopped needing anybody, if it ever did.
   *
   * Resolved rather than removed. The page's job is answering "why did this
   * change", so deleting the week that would not reconcile once it was settled
   * would delete the only record that it ever did not. A row that is still
   * listed as needing you after you have dealt with it is the opposite failure,
   * and this is what tells the two apart.
   */
  resolvedAt: string | null
  /**
   * What was decided, where the row was one that offered a choice. Kept so the
   * settled row can say which way it went rather than only that it went.
   */
  resolution?: 'not-a-duplicate'
}

/**
 * What one run of the sync did (#48).
 *
 * **A row on the history is a run**, which overturns the founding rule that a
 * row is an event. What makes that survivable is compression and laziness: runs
 * telling an identical story collapse to one line, and the list loads a page at
 * a time. Anything that wants a person keeps its louder home in *Needs you*.
 *
 * `summary` is null for a run recorded before summaries were, which is not the
 * same as a run that changed nothing — that one carries an empty summary. The
 * surface says the two differently, and an honest cut-off line says where
 * recording begins.
 */
export interface AggregatorSyncRunRow {
  id: string
  outletId: string
  channel: string
  startedAt: string
  /** Null while the run is still going. There is no separate flag to disagree. */
  finishedAt: string | null
  outcome: AggregatorRunOutcome
  detail: string | null
  /** How it began, or null for a run recorded before that was recorded. */
  startedBy: 'schedule' | 'owner' | null
  summary: AggregatorRunSummary | null
  /**
   * The cadence THIS run ran under, not today's.
   *
   * Which is the point of recording it per run: after a schedule changes, an
   * older row keeps saying what was true when it happened rather than being
   * retold under the new number.
   */
  readsPerDay: number | null
}

/**
 * Every word the run table's own check constraint permits.
 *
 * All five, deliberately. The events read asked for two of them, so a run
 * refused over money and a run holding for a code both appeared as nothing at
 * all — which is the absence this change exists to close.
 */
export type AggregatorRunOutcome =
  'ok' | 'session_lapsed' | 'awaiting_one_time_password' | 'shape_changed' | 'reconciliation_failed'

/** One business day's figures, as the run found them or left them. */
export interface AggregatorRunDayFigures {
  revenuePaise: number | null
  commissionPaise: number | null
  netPaise: number | null
}

export interface AggregatorRunDayMovement {
  businessDate: string
  movement: 'first_measured' | 'revised'
  /** Null for a first measurement: there was no figure to come from. */
  from: AggregatorRunDayFigures | null
  to: AggregatorRunDayFigures
}

export interface AggregatorRunCycleSettled {
  cycleStart: string
  cycleEnd: string
  computedPaise: number
  statedPayoutPaise: number | null
}

/**
 * What a run moved, as the write contract recorded it at the time.
 *
 * Money is integer paise, exactly as the columns hold it. Rupees happen at the
 * display edge and nowhere before it.
 */
/** The window of business days a run considered, or null if it read none. */
export interface AggregatorRunRead {
  from: string
  to: string
  days: number
}

export interface AggregatorRunSummary {
  /**
   * What the run LOOKED AT, which is what makes "nothing moved" a sentence.
   *
   * A run that considered seven days and found none of them changed has said
   * something; a run that reached no data at all has said something else. The
   * payload is gone by the time anybody asks, so it is recorded rather than
   * derived, for the same reason the movements are.
   */
  read: AggregatorRunRead | null
  days: AggregatorRunDayMovement[]
  cyclesSettled: AggregatorRunCycleSettled[]
  supplyOrders: { added: number; amended: number }
  datesWithoutARecordedDay: string[]
}

/** One page of history, and whether asking again could bring more. */
export interface AggregatorSyncRunPage {
  runs: AggregatorSyncRunRow[]
  /**
   * Pass to the next call to continue. Null when the page came back short,
   * which is how the list ends — there is no count query, because counting the
   * whole history to render the first screen is the thing pagination is for.
   */
  before: string | null
}

/**
 * Whether the sync is running, quiet, or waiting on somebody.
 *
 * `awaitingOneTimePassword` is deliberately not a kind of `sessionLapsed`. One
 * says the login died and nobody has started fixing it; the other says a repair
 * is under way and the job is waiting for a person to read a code off a phone.
 * They ask different things of the reader, so they are different words.
 */
export interface AggregatorSyncHealth {
  outletId: string
  lastRunAt: string | null
  lastOutcome: 'ok' | 'session_lapsed' | 'shape_changed' | 'reconciliation_failed' | null
  running: boolean
  /** Present while the job is blocked on a one-time password for this outlet. */
  awaitingOneTimePassword: { requestedAt: string; expiresAt: string } | null
  /**
   * Codes the platform has already refused on the open request, 0 when none is
   * open. Lets the code field say "that one was not accepted" (#46, design D6).
   */
  codeAttempts: number
  /**
   * Where the channel's latest full sign-in has got to, as the server recorded
   * it (#46), or null if none has been recorded. A word and a time, never
   * anything from the sign-in itself. The surface judges live, quiet, stopped
   * or done from it with `readSignIn`.
   */
  signIn: SignInRecord | null
  /** Whether the configured channel still has captured session material, never the material itself. */
  hasSession: boolean
  /**
   * When the channel's latest sign-in had its code accepted (#88, design D1), or
   * null/absent when unknown. Read only when `getHealth` is asked for it (the
   * `zomato-sign-in-due` gate on); absent on the off path, so nothing comes due.
   */
  signedInAt?: string | null
  /** Null until an outlet is switched on; the surface says so rather than showing nil. */
  syncedFrom: string | null
  /**
   * How often the reader is scheduled, as the runner itself reported it.
   *
   * Parsed by the runner from its own workflow cron, because it is the only
   * thing that knows: it runs under that schedule and the file is in its
   * checkout. Null where nothing has reported yet, and the surface then falls
   * back to its own constant rather than guessing a cadence from timings.
   */
  readsPerDay: number | null
}

/**
 * Hyperpure's health, which is account-level and thinner than Zomato's.
 *
 * Hyperpure rides Zomato's login, so it has no reconnect of its own and no
 * one-time-password: a stale session is fixed by reconnecting Zomato, which
 * refreshes both. And it is a supply cost, not a payout, so there is no synced-from
 * boundary and no reconciliation — only whether the last read worked and whether
 * the session it rides is still alive. `shape_changed` is the maintainer's signal;
 * `session_lapsed` is the one that asks the owner to reconnect Zomato.
 */
/**
 * Hyperpure's health, which is account-level and thinner than Zomato's.
 *
 * Hyperpure rides Zomato's login (Model A: one reconnect fixes both channels),
 * but its session can lapse independently of the parent's — and since the
 * capture-only repair landed, a lapsed Hyperpure under a warm Zomato is
 * repaired without any sign-in at all. It is a supply cost, not a payout, so
 * there is no synced-from boundary and no reconciliation — only whether the
 * last read worked and whether the session is still alive. `shape_changed` is
 * the maintainer's signal; `session_lapsed` asks the owner to reconnect.
 */
export interface HyperpureHealth {
  lastRunAt: string | null
  lastOutcome: 'ok' | 'session_lapsed' | 'shape_changed' | null
  running: boolean
  hasSession: boolean
  sessionExpiresAt: string | null
  /**
   * How often the reader is scheduled, as the runner itself reported it.
   *
   * Parsed by the runner from its own workflow cron, because it is the only
   * thing that knows: it runs under that schedule and the file is in its
   * checkout. Null where nothing has reported yet, and the surface then falls
   * back to its own constant rather than guessing a cadence from timings.
   */
  readsPerDay: number | null
}

/**
 * What a reconnect decided, from the repair ladder.
 *
 * `dispatched` means a runner is on it (capture-only or the full login — the
 * surface follows the health reads either way). `still_signed_in` means the
 * probe found both channels alive and nothing was dispatched: the owner is
 * told so rather than being shown a busy button for nothing.
 */
export type ReconnectResult = { outcome: 'dispatched' | 'still_signed_in' }

/**
 * What a health read or a count is asked to include. `signInDue` is the
 * `zomato-sign-in-due` gate (#88): on, the read carries the last sign-in date
 * and a sign-in in its last five days counts as Zomato's integration issue;
 * off, both read exactly as before the change.
 */
export interface AggregatorReadOptions {
  signInDue?: boolean
}

export interface AggregatorSyncAdapter {
  getHealth(outletId: string, options?: AggregatorReadOptions): Promise<AggregatorSyncHealth>
  /**
   * Hyperpure's health, account-level (no outlet). Null-ish fields until the first
   * read runs; the surface shows a read-only line, since reconnect is Zomato's.
   */
  getHyperpureHealth(): Promise<HyperpureHealth>
  listEvents(outletId: string): Promise<AggregatorSyncEventRow[]>
  /**
   * The history of runs, newest first, a page at a time (#48).
   *
   * **Healing does not apply here, and that split is the point.** `listEvents`
   * and the badge keep the newest-run-wins rule: one successful run ends every
   * failure older than it, because they were symptoms of one dead session and
   * the owner should stop being asked. Applied to history that rule deletes the
   * record of an outage at the moment the outage ends — so a session that died
   * at 4:10 am and was repaired at noon still shows all nine failed reads.
   *
   * Rehearsals are excluded. A rehearsal writes nothing, so it reports nothing
   * about the figures; that is a decision here rather than an inherited filter.
   *
   * `before` continues from the oldest run of the previous page, keyed on
   * `started_at` rather than an offset, so a run arriving mid-scroll cannot
   * shift a boundary and duplicate a row.
   */
  listRuns(
    outletId: string,
    options?: { before?: string | null; limit?: number },
  ): Promise<AggregatorSyncRunPage>
  /**
   * How many things want the owner, per outlet they can reach.
   *
   * Per outlet rather than one total, because two questions are asked of the
   * same read and answering only the first leaves the second unanswerable. The
   * navigation badge wants the sum: a discrepancy at Kanchrapara that only
   * appeared once Kanchrapara was selected would hide exactly when it is
   * needed. The outlet chips want the split, so a reader looking at one outlet
   * can see where the rest of that sum is instead of hunting for it.
   *
   * Tenancy comes from the policies, as it does for every other count.
   */
  countNeedsOwner(options?: AggregatorReadOptions): Promise<
    readonly {
      outletId: string
      needing: number
      integrationIssue?: boolean
      /** Why, from the same reads: what Overview's alert says (design D4). */
      reasons?: readonly DeliveryReason[]
    }[]
  >
  /**
   * Start a run now.
   *
   * Resolves when the run has been *asked for*, not when it has finished — the
   * surface then follows `getHealth`. A call that resolved on dispatch would let
   * a button say "synced" about a job that had not started reading anything.
   */
  requestRun(outletId: string): Promise<void>
  /**
   * Begin repairing a channel, through the repair ladder.
   *
   * The server probes both sessions first: a warm parent with a cold child
   * dispatches the capture-only runner, a cold parent dispatches the full
   * login (whose runner asks for a code only when the login requests one), and
   * two warm channels mean nothing is dispatched at all — the owner simply
   * learns they are still signed in. Resolves once the ladder has decided,
   * not when any repair finished.
   */
  requestReconnect(
    outletId: string,
    channel?: 'zomato' | 'swiggy' | 'hyperpure',
    /**
     * `early`: a Zomato sign-in coming due (#88). The server still probes, but
     * runs the full sign-in even when Zomato answers, and refuses it while the
     * `zomato-sign-in-due` gate is off. Only the due card passes it.
     */
    options?: { early?: boolean },
  ): Promise<ReconnectResult>
  /**
   * The code the owner read off their own phone.
   *
   * It is a credential in transit: never logged, never echoed back, never put in
   * a URL. The adapter hands it over and keeps nothing.
   */
  answerOneTimePassword(outletId: string, code: string): Promise<void>
  /** Re-read a disputed week from the aggregator and reconcile it again. */
  recheckWeek(outletId: string, from: string, to: string): Promise<void>
  /** Accept a disputed week, recording the gap rather than absorbing it. */
  acceptDifference(outletId: string, from: string, to: string): Promise<void>
  /**
   * Say that two expenses which look alike are both real.
   *
   * The flag's other ending is the owner withdrawing one of them, which happens
   * in the ledger where the row sits among that day's other costs rather than
   * here, where it is two lines of text out of context. Withdrawing is
   * append-only and cannot be undone, and it should be done looking at the day
   * it changes.
   *
   * This is the answer the ledger cannot give: buying the same thing twice on
   * one day is ordinary, and without a way to say so the flag would sit there
   * forever asking a question that has already been answered.
   */
  markNotDuplicate(outletId: string, eventId: string): Promise<void>
  /**
   * Bring a period in from a statement supplied by hand, when the reader cannot.
   *
   * This is the disaster-recovery path: the file is self-sufficient, parsed by
   * the same code the reader uses, and written for the outlets the caller may
   * reach. It resolves to what was written — which kind of file it was and how it
   * landed — so the surface can say so rather than leaving the owner to wonder
   * whether a silent upload did anything.
   *
   * A `StatementUploadConfirmation`-shaped return with `needsConfirmation` set
   * means the file would replace figures a settlement had already closed; the
   * surface asks, and calls again with `confirmed`.
   */
  uploadStatement(file: StatementUpload): Promise<StatementUploadResult>
}

/** A statement's bytes, on their way to the parser. */
export interface StatementUpload {
  /** The file's own name, kept for the audit trail, never used to recognise it. */
  filename: string
  /** The raw file, base64-encoded for transit. */
  base64: string
  /** Set on a second call to go ahead past a settled-week replacement. */
  confirmed?: boolean
}

export interface StatementUploadResult {
  /** What the file turned out to be, once its content was read. */
  kind:
    | 'zomato-order-history'
    | 'zomato-settlement'
    | 'hyperpure-statement'
    | 'swiggy-annexure'
    | 'swiggy-metrics-evidence'
  /** A short, human line per outlet the upload touched. */
  wrote: readonly string[]
}

// ─────────────────────────────────────────────────────────────────────────────
// Looking up a postal address.

/**
 * A place somebody can pick, reduced to the parts of a postal address.
 *
 * **There is no latitude or longitude here, and that absence is the design.**
 * `outlets.latitude/longitude` is read directly by the check-in trigger, so a
 * coordinate from a map search would arm the geofence against a rooftop
 * centroid and mark somebody absent while they stand at their own counter.
 * Capturing a position on site is the only thing that surveys an outlet
 * (attendance design D4).
 *
 * A comment saying "do not use these" survives exactly until somebody needs
 * them. A type that cannot carry them does not.
 */
export interface AddressSuggestion {
  /** Stable within one result set; only ever used as a React key and an id. */
  id: string
  /** What the person reads in the list — enough to tell three near-identical places apart. */
  label: string
  /** Offered for the outlet's location label, and only when that field is empty. */
  placeName: string
  addressLine1: string
  addressLine2: string
  city: string
  pincode: string
}

/**
 * Postal address lookup: suggestions as somebody types, and the one field no
 * geocoder answers correctly for India.
 *
 * Both calls are optional to whatever operation is in progress. Neither throws
 * — an unreachable, refused or slow service resolves to nothing, because this
 * is a convenience on an optional block and an error here would imply something
 * needs fixing when nothing does.
 */
export interface AddressLookupAdapter {
  suggest(query: string, signal?: AbortSignal): Promise<AddressSuggestion[]>
  /**
   * The Indian revenue district for a PIN code — Nadia for 741235, North 24
   * Parganas for 743145. Deliberately not taken from the geocoder: OpenStreetMap's
   * `district` for Kalyani is the sector `B-7` and its `county` is the
   * municipality, neither of which is what goes on an invoice.
   */
  districtForPincode(pincode: string, signal?: AbortSignal): Promise<string | null>
}

// ─────────────────────────────────────────────────────────────────────────────
// The cash drawer, as a continuous balance (#11).

/**
 * A cash movement into or out of the drawer that is not a sale or an expense.
 *
 * `amountPaise` is **signed and non-zero**: positive is cash leaving the drawer,
 * negative is cash added to it. There is deliberately no separate record, kind
 * or surface for cash going in, because the interval arithmetic subtracts this
 * term whatever its sign and subtracting a negative adds (design D5).
 */
export interface DrawerCashOutRecord {
  id: string
  outletId: string
  kind: 'collection' | 'spend'
  amountPaise: number
  occurredAt: string
  recordedBy: string
  recordedByName: string | null
  /** Set when this movement was written as part of an observation. */
  observationId: string | null
  /** Required for a spend, absent on a routine collection. */
  reason: string | null
  onSite: boolean
  awayReason: string | null
}

/** A correction posted after an observation went load-bearing. */
export interface DrawerAdjustmentRecord {
  id: string
  observationId: string
  originalCountedTotalPaise: number
  correctedCountedTotalPaise: number
  reason: string
  adjustedBy: string
  adjustedByName: string | null
  adjustedAt: string
}

/**
 * One observation of the drawer.
 *
 * `openingPaise`, `expectedPaise` and `differencePaise` are **all null exactly
 * when this is the outlet's anchor** — its first observation, which has no
 * interval and therefore no arithmetic (design D18). Every other row carries all
 * three, and the database enforces `difference = counted − expected`.
 *
 * Every one of those three is computed by the database inside the transaction
 * that writes the row. A caller cannot supply them; there is no field for it.
 */
export interface DrawerObservationRecord {
  id: string
  outletId: string
  /** Human-supplied: the instant the drawer was actually counted. */
  countedAt: string
  /** The server's clock, so the lag between the two cannot be understated. */
  recordedAt: string
  isAnchor: boolean
  openingPaise: number | null
  expectedPaise: number | null
  differencePaise: number | null
  countedTotalPaise: number
  /** Historical count whose hour was never recorded; distinct from approximation. */
  isLegacyImprecise: boolean
  isApproximate: boolean
  toleranceMinutes: number
  recordedBy: string
  recordedByName: string | null
  correctedBy: string | null
  correctedByName: string | null
  onSite: boolean
  awayReason: string | null
  note: string | null
  /** Movements written as part of this observation. Excluded from its own figures. */
  ownCashOut: DrawerCashOutRecord[]
  adjustments: DrawerAdjustmentRecord[]
  /**
   * Set when this row's stored opening disagrees with the previous observation's
   * carry-forward. **Reported, never repaired** (design D4): a stored figure a
   * person's count produced is evidence, and a recomputed one is not.
   * Production's notebook already carries eleven such breaks.
   */
  openingBreakPaise: number | null
}

/** A cash bill near a candidate count instant. */
export interface NearbyCashBillRecord {
  billId: string
  billNumber: number
  paidAt: string
  cashPaise: number
}

/**
 * Work that landed inside an interval an observation had already covered.
 *
 * **Derived, never stored.** What makes this an exception is that the payment or
 * occurrence instant falls inside the interval and the row arrived after the
 * observation was recorded — both already facts on rows the schema holds. Only
 * the acknowledgement is written down.
 */
export interface DrawerExceptionRecord {
  sourceKind: 'bill' | 'expense'
  sourceId: string
  /** A bill reference, or an expense's category, for naming it on screen. */
  label: string
  amountPaise: number
  occurredAt: string
  arrivedAt: string
  observationId: string
  /** What the observation's difference would have been had this been present. */
  differenceWouldHaveBeenPaise: number
  /**
   * True when this arrival accounts for the variance the observation recorded.
   * The recorded figure still stands; the explanation sits beside it.
   */
  explainsRecordedVariance: boolean
  acknowledgedAt: string | null
  acknowledgedByName: string | null
  acknowledgementNote: string | null
}

/**
 * One business date's share of the pending interval.
 *
 * **The partition is of the INTERVAL, never of the calendar day** (design D1).
 * The interval is `(last count, now]` and is bounded by instants; these groups
 * only say which business date each part of it fell on, resolved through the
 * outlet's own cutover by the database. So the oldest group is routinely a
 * *fragment* of its business date — the part after the count that cut it — and
 * the surface has to say so rather than implying it holds the whole day.
 *
 * **They sum to the scalar they explain, by construction.** Both lists come
 * from readers built on the same relation, predicate and interval convention as
 * `cashReceiptsSincePaise` and `cashExpensesSincePaise`, one `group by` apart. A
 * breakdown that did not add up to the figure it was opened from would be worse
 * than no breakdown at all, so nothing here is summed in TypeScript.
 */
export interface DrawerReceiptsDay {
  businessDate: string
  paise: number
  /** Distinct settled bills contributing cash, not allocations. */
  bills: number
}

export interface DrawerExpensesDay {
  businessDate: string
  paise: number
  rows: number
}

/**
 * What the Cash drawer surface opens on: a balance, not a date picker.
 *
 * That is the question the collector has when they walk in, and it is why every
 * figure here is "since the last count" rather than "for a business date".
 */
export interface DrawerState {
  outletId: string
  /** Null at an outlet with no observation yet: the drawer is not tracked. */
  lastObservation: DrawerObservationRecord | null
  /** What should be in the drawer right now. Null before the anchor. */
  expectedNowPaise: number | null
  /** What the last observation left behind: counted less its own cash out. */
  leftInDrawerPaise: number | null
  cashReceiptsSincePaise: number
  /** The TRUE number of contributing bills, never a capped sample's length. */
  cashReceiptsSinceCount: number
  cashExpensesSincePaise: number
  cashExpensesSinceCount: number
  /**
   * The interval's cash receipts, by business date, newest first.
   *
   * `sum(paise)` equals `cashReceiptsSincePaise` and `sum(bills)` equals
   * `cashReceiptsSinceCount`. The oldest entry may be a fragment of its business
   * date — the part after the count that bounds the interval.
   */
  receiptsByDay: DrawerReceiptsDay[]
  /** The same, for the interval's cash expenses. Sums to the expense scalar. */
  cashExpensesByDay: DrawerExpensesDay[]
  /** Signed, so a top-up since the last count raises this. */
  cashOutSincePaise: number
  cashOutSinceCount: number
  /**
   * How many business dates the pending interval covers. The surface says so
   * once it exceeds one, before the count is taken, because a long interval
   * blurs attribution and the screen should not imply precision it lacks.
   *
   * **Derived from the grouped days, which carry the outlet's own cutover.** It
   * used to be computed against a hardcoded `04:00` — right at both outlets and
   * wrong the first time one opens with a different one. So it is now the
   * inclusive span between the oldest and newest business dates the interval
   * actually touched, and one where the interval touched nothing at all: an
   * interval with no cash movement in it has no attribution to blur.
   */
  daysCovered: number
  /**
   * The FIRST page of the count history, newest first, so the surface renders
   * from one read. Older pages arrive through `listObservations` — the list is
   * paged rather than capped, because two outlets counted daily outgrow any cap
   * in a fortnight (design D21).
   */
  recentObservations: DrawerObservationRecord[]
  /** For the movable boundary and the exact-coincidence report. */
  nearbyCashBills: NearbyCashBillRecord[]
  /**
   * Devices holding undelivered work. **An advisory, never a block**: the
   * collector is standing at the counter holding cash and must be able to record
   * what they counted.
   */
  unsyncedDevices: { count: number; since: string | null }
  exceptions: DrawerExceptionRecord[]
}

/**
 * The Drawer's balance: everything on `DrawerState` but the count history and the
 * exceptions, which are read on their own so each part of the surface appears
 * when its own reading lands (the-ledger-reads-fast-and-keeps-its-place, D18).
 * The balance card, the count action and the count sheet's checks need only this.
 */
export type DrawerBalance = Omit<DrawerState, 'recentObservations' | 'exceptions'>

export interface RecordObservationInput {
  outletId: string
  countedAt: string
  countedTotalPaise: number
  /** True when the recorder asserted the instant rather than approximating it. */
  certain: boolean
  position: PositionReading | null
  /** Required when the recorder was not inside the outlet's fence. */
  awayReason?: string | null
  note?: string | null
  /**
   * The collection taken at the same moment, written in the same transaction.
   * Signed: negative is cash added to a thin drawer.
   */
  cashOut?: {
    amountPaise: number
    kind: 'collection' | 'spend'
    reason?: string | null
  } | null
}

export interface RecordCashOutInput {
  outletId: string
  /** Signed and non-zero. Negative is cash added. */
  amountPaise: number
  kind: 'collection' | 'spend'
  occurredAt?: string | null
  /** Required for a spend. */
  reason?: string | null
  position: PositionReading | null
  awayReason?: string | null
}

/**
 * A correction to a count nothing has anchored on — the whole observation.
 *
 * **Each field absent means "leave it as it is".** That is not politeness: the
 * note used to be wiped by every amount edit, because the adapter never sent one
 * and the command assigned it unconditionally. So `note: undefined` leaves the
 * stored note alone, while `note: ''` — or an explicit `null` — clears it on
 * purpose, which is a thing only a caller who meant it can send.
 *
 * **A moved `countedAt` moves the interval's upper bound**, so the database
 * recomputes that observation's expected total and difference from it. That is
 * the entire reason to offer the instant: a count taken at 22:00 and recorded at
 * 23:30 is otherwise measured against ninety minutes of bills that were never in
 * the drawer, and the only knob left is the physical count.
 */
export interface DrawerEdit {
  countedTotalPaise: number
  note?: string | null
  countedAt?: string | null
}

export class CashDrawerActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'CashDrawerActionError'
  }
}

/**
 * One page of an outlet's count history.
 *
 * **Cursored on the counted instant, never on an offset.** A count recorded
 * while somebody is reading shifts every offset below it by one, which either
 * repeats a row or hides one — and the row it hides is a count nobody asked to
 * hide. `before` is exclusive, so a page continues from the oldest row already
 * on screen. The counted instant is strictly increasing per outlet, enforced by
 * `record_drawer_observation`, so it is a total order and a safe cursor.
 */
/**
 * How many counts a page holds. One number, shared by `getState`'s first page,
 * both adapters and the surface, so "is there another page?" is never answered
 * by two different sizes disagreeing.
 */
export const DRAWER_HISTORY_PAGE = 10

export interface ObservationPageQuery {
  /** Exclusive upper bound: the `countedAt` of the oldest row already shown. */
  before?: string | null
  limit?: number
}

export interface ObservationPage {
  observations: DrawerObservationRecord[]
  /** False once the oldest count has been reached, so the list can say so. */
  hasMore: boolean
}

export interface CashDrawerAdapter {
  /**
   * The whole drawer in one answer, composed from the three reads below. The
   * surface reads those separately; this stays for readers that want everything.
   */
  getState(outletId: string): Promise<DrawerState>
  /** The balance, for the balance card and the count action. */
  getBalance(outletId: string): Promise<DrawerBalance>
  /** Late arrivals inside an observed interval, derived and never stored. */
  getExceptions(outletId: string): Promise<DrawerExceptionRecord[]>
  /**
   * A page of past counts, newest first. `getState` returns the first page; this
   * returns the ones after it (design D21).
   */
  listObservations(outletId: string, query?: ObservationPageQuery): Promise<ObservationPage>
  /**
   * The primary action. Refused for an instant in the future, one not later than
   * the previous observation's, or one before the outlet's earliest drawer
   * activity — each named by what it collided with.
   */
  recordObservation(input: RecordObservationInput): Promise<DrawerObservationRecord>
  /**
   * **Unreachable from the app, and deliberately still here.**
   *
   * `the-drawer-explains-its-figures` deleted Only Collect and Other Spend from
   * the drawer surface, so every movement the app creates now belongs to a
   * count — which is what makes the three tiles on the balance card a complete
   * account of the headline rather than a nearly complete one. Nothing in the
   * database changed: `drawer_cash_out` keeps both kinds, their constraints,
   * their policies and their grants, and `record_drawer_cash_out` keeps its
   * grant. Two production rows already exist and must keep reading.
   *
   * So this method stays, unused, because re-offering a spend when a real case
   * for one turns up is a matter of adding a control rather than writing a
   * migration — and because a reader finding the command in the database and no
   * method here would spend an afternoon working out whether that was an
   * oversight.
   */
  recordCashOut(input: RecordCashOutInput): Promise<DrawerCashOutRecord>
  /**
   * Full edit, no reason and no trail — available only while no later
   * observation at that outlet has anchored on this one.
   */
  editObservation(observationId: string, edit: DrawerEdit): Promise<DrawerObservationRecord>
  /** The only path once a later observation exists. Reason required. */
  adjustObservation(
    observationId: string,
    correctedCountedTotalPaise: number,
    reason: string,
  ): Promise<DrawerAdjustmentRecord>
  /**
   * One of the two resolutions. The other is recording a fresh observation,
   * which needs no method of its own. Neither alters a stored figure.
   */
  acknowledgeException(
    observationId: string,
    sourceKind: 'bill' | 'expense',
    sourceId: string,
    note?: string | null,
  ): Promise<void>
}

// ─────────────────────────────────────────────────────────────────────────────
// The ledger as a derived statement (#11).

/** One movement on the drawer's timeline, ordered by instant rather than grouped. */
export type LedgerDrawerEvent =
  | { kind: 'cash-sales'; instant: string; paise: number; bills: number }
  | { kind: 'cash-expense'; instant: string; paise: number; label: string }
  | { kind: 'cash-out'; instant: string; paise: number; label: string; spend: boolean }
  | { kind: 'observation'; instant: string; observation: DrawerObservationRecord }

export interface LedgerChannelReading {
  channel: string
  grossPaise: number
  /** Null means **not known yet**, and must never render as nought. */
  commissionPaise: number | null
  netPaise: number | null
  settlementState: string
  /** When these figures were last confirmed. Null where nothing recorded it. */
  asOfAt: string | null
}

/**
 * One business date, computed on read from bills, expenses, sourced aggregator
 * channel days, drawer cash out and drawer observations.
 *
 * **No table stores this.** Two properties follow and both are worth the read
 * cost: the row can never disagree with itself, and a day nobody touched still
 * renders in full.
 */
export interface LedgerStatementDay {
  outletId: string
  businessDate: string
  revenue: {
    cashPaise: number
    cashBills: number
    upiPaise: number
    upiBills: number
    channels: LedgerChannelReading[]
    totalPaise: number
    /** True while any channel's commission is undetermined, so the total is a ceiling. */
    isCeiling: boolean
    /**
     * What this day's counter bills gave away.
     *
     * Reported beside the revenue rather than folded into it, because the
     * revenue above is already net of it: a reader comparing two days would
     * otherwise be left to infer why one is lower, which is the whole reason a
     * promotion looks like a slump. Voided bills are excluded here exactly as
     * their sales are.
     */
    discountPaise: number
  }
  drawer: {
    /**
     * `counted` — an observation falls in this date.
     * `carried` — the app's belief, unchecked. The only word on the month view
     *   that says how much the numbers can be trusted.
     * `not-tracked-yet` — before this outlet's anchor. A different claim from
     *   `carried`: there is no belief here to leave unchecked (design D18).
     */
    state: 'counted' | 'carried' | 'not-tracked-yet'
    openingPaise: number | null
    closingPaise: number | null
    lastConfirmedAt: string | null
    /** How many business dates the observation covering this date spans. */
    observationCoversDays: number | null
    timeline: LedgerDrawerEvent[]
  }
  expenses: {
    totalPaise: number
    rows: Array<{
      id: string
      label: string
      /**
       * The category on its own, because `label` prefers the description and a
       * described expense therefore loses its category entirely. The month
       * groups by this; the day still renders `label` (#52 design D6).
       */
      category: string
      paise: number
      isCash: boolean
      instant: string
      recordedByName: string | null
    }>
  }
  verifications: Array<{
    id: string
    verifiedByName: string | null
    verifiedAt: string
    note: string | null
  }>
  /**
   * Non-empty when a figure this day depends on moved after it was verified.
   * Names what moved. Blocks nothing: settlement legitimately restates a day.
   */
  changedSinceVerified: string[]
}

export interface LedgerStatementMonth {
  outletId: string
  month: string
  /**
   * What the month earned, spent and kept — folded from the same day readings
   * `getDay` builds, by `readMonth` in the domain layer so both adapters cannot
   * fold it differently (#52).
   *
   * **The thirty-one drawer rows are gone.** They answered one question — has
   * anybody counted the drawer lately — and answered it at the cost of the whole
   * screen. The reading carries the counted / carried / not-tracked tallies
   * instead, and the detail lives on the day view where it always belonged.
   */
  reading: MonthReading
  /**
   * The same month on One Revenue's definition (revenue-reads-the-same-everywhere):
   * delivery before commission, commission among the expenses. Folded from the
   * same day inputs as `reading`, with no extra read.
   */
  figures: MonthFigures
  /**
   * Cash out that is deliberately outside the month's operating figure — a
   * spend. Reported so a ₹40,000 fridge is findable without touching the P&L
   * (open question 2).
   */
  spends: DrawerCashOutRecord[]
}

/**
 * One day reading, reduced to what the month's fold needs from it.
 *
 * Here rather than in either adapter because both build the same
 * `LedgerStatementDay` and must reduce it identically; the fold itself is
 * `readMonth` in the domain layer, which cannot import this file.
 */
export function toMonthDayInput(
  day: LedgerStatementDay,
  options: { withExpenseIds?: boolean } = {},
): MonthDayInput {
  return {
    businessDate: day.businessDate,
    cashPaise: day.revenue.cashPaise,
    upiPaise: day.revenue.upiPaise,
    discountPaise: day.revenue.discountPaise,
    channels: day.revenue.channels.map((channel) => ({
      channel: channel.channel,
      grossPaise: channel.grossPaise,
      commissionPaise: channel.commissionPaise,
      netPaise: channel.netPaise,
      asOfAt: channel.asOfAt,
    })),
    expenses: day.expenses.rows.map((row) => ({
      businessDate: day.businessDate,
      category: row.category,
      // `label` is the description where one exists and the category otherwise,
      // so a label equal to the category carries no note — printing it again
      // beside the heading it already sits under would say the same word twice.
      note: row.label === row.category ? null : row.label,
      amountPaise: row.paise,
      isCash: row.isCash,
      // Only where a reader asks for it (fixed-costs-are-spread-over-the-month):
      // `ledger_month_inputs` carries no id, and its parity test compares whole objects.
      ...(options.withExpenseIds ? { expenseId: row.id } : {}),
    })),
    drawerState: day.drawer.state,
  }
}

export class LedgerStatementActionError extends DataActionError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = 'LedgerStatementActionError'
  }
}

/**
 * How a ledger read may be abandoned.
 *
 * The reader steps past a date or a month mid-read constantly, and a read left
 * running queues ahead of the one they actually want: on 2026-09-24 a month
 * reached two skipped months late took 26 s rather than 15. So every read takes
 * a signal, and aborting it cancels the requests rather than ignoring them.
 */
export interface LedgerReadOptions {
  signal?: AbortSignal
  /**
   * The outlet's own business-day change, `HH:MM`, for resolving the month's
   * today. One Revenue passes it so the Ledger and Overview agree on "today";
   * without it the month resolves today at 04:00, as before.
   */
  cutover?: string
}

/** What an abandoned ledger read rejects with — never a failure to report. */
export class LedgerReadAborted extends Error {
  constructor() {
    super('The ledger read was abandoned.')
    this.name = 'LedgerReadAborted'
  }
}

export interface LedgerStatementAdapter {
  /**
   * The day, or a rejection. **Never part of a day**: a source that could not
   * be read fails the whole reading, because every one of them feeds a figure,
   * a section or a word, and a missing one would render as nought.
   */
  getDay(
    outletId: string,
    businessDate: string,
    options?: LedgerReadOptions,
  ): Promise<LedgerStatementDay>
  /** The month, or a rejection, on the same terms as `getDay`. */
  getMonth(
    outletId: string,
    month: string,
    options?: LedgerReadOptions,
  ): Promise<LedgerStatementMonth>
  /**
   * An attributed acknowledgement. Freezes nothing, is required by nothing, and
   * does not stop a settlement restating the day afterwards.
   */
  verifyDay(outletId: string, businessDate: string, note?: string | null): Promise<void>
}
