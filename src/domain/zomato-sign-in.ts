/**
 * When Zomato's sign-in comes due (zomato-sign-in-is-renewed-before-it-ends, #88).
 *
 * Zomato's partner sign-in lives thirty days from the moment its code is
 * accepted, and the scheduled reads cannot stretch it: they renew only the
 * token's 24-hour idle claim. Measured three times in production (design,
 * Context): each sign-in was refused between 29.2 and 30.1 days after its code,
 * and the three windows overlap between 29.9 and 30.0.
 *
 * So the end is known a month ahead, and from five days before it the owner is
 * asked to sign in again: as one Zomato integration issue on every badge, and as
 * a card on the Zomato page. This file is the one place that decides whether
 * that moment has come, so the badge and the card cannot disagree.
 *
 * It answers only while the channel's last read worked. A refused read is a
 * lapse, which is already an integration issue (`integrationNeedsAttention`) and
 * has its own card and Reconnect. Asking "is it due?" of a lapsed channel would
 * put two cards on one problem; requiring a working read hands over from this
 * card to that one on the first refusal, with the badge at 1 throughout
 * (design D6).
 */

import { OUTLET_TIME_ZONE } from './datetime'
import { readingWorked } from './delivery-attention'
import { readSignIn, type SignInRecord } from './sign-in-progress'

/** How long a Zomato sign-in lives, from the accepted code. Measured, not stated by Zomato. */
export const ZOMATO_SIGN_IN_LIFE_DAYS = 30

/** How many days before the end the owner is asked. The owner chose five (2026-12-13). */
export const SIGN_IN_DUE_WITHIN_DAYS = 5

const DAY_MS = 24 * 60 * 60_000

export interface SignInDueInput {
  channel: string
  /** When the latest sign-in's code was accepted, as the server recorded it, or null. */
  signedInAt?: string | null
  hasSession: boolean
  lastOutcome: string | null
  lastRunAt: string | null
  /** The latest sign-in's recorded stage, to tell whether one is under way. */
  signIn: SignInRecord | null
}

export interface SignInDue {
  /** When the sign-in is expected to stop being accepted. */
  endsAt: string
  /** Whole Asia/Kolkata calendar days until then: 0 is today, 1 is tomorrow. */
  daysLeft: number
}

/** The calendar date an instant falls on in Asia/Kolkata, as YYYY-MM-DD. */
export function kolkataDate(instant: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: OUTLET_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant))
}

/** Calendar days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/**
 * Whether Zomato's sign-in is in its last five days, and how long is left.
 *
 * Null when it is not due, when the date is unknown, for any channel but
 * Zomato, when there is no session, when the last read did not work (a lapse
 * speaks for itself), and while a sign-in is under way (its stages hold the
 * page).
 */
export function signInDue(input: SignInDueInput, now: number = Date.now()): SignInDue | null {
  if (input.channel !== 'zomato') return null
  if (!input.signedInAt || !input.hasSession) return null
  if (!readingWorked(input.lastOutcome)) return null

  const signedIn = Date.parse(input.signedInAt)
  if (Number.isNaN(signedIn)) return null

  const view = readSignIn(input.signIn, now, input.lastRunAt)
  if (view.kind === 'live') return null

  const endsAt = signedIn + ZOMATO_SIGN_IN_LIFE_DAYS * DAY_MS
  if (now < endsAt - SIGN_IN_DUE_WITHIN_DAYS * DAY_MS) return null

  // Past the end with the last read still working: the cap is not exact to the
  // hour, so it is "today" until a read is refused, never "in 0 days" or "ago".
  const daysLeft = Math.max(0, daysBetween(kolkataDate(now), kolkataDate(endsAt)))
  return { endsAt: new Date(endsAt).toISOString(), daysLeft }
}

/** The card's title for a due sign-in. */
export function signInDueTitle(daysLeft: number): string {
  if (daysLeft <= 0) return 'Zomato signs you out today'
  if (daysLeft === 1) return 'Zomato signs you out tomorrow'
  return `Zomato signs you out in ${daysLeft} days`
}
