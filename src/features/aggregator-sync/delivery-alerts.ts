import type { DeliveryReason, IntegrationReason } from '@/domain/delivery-attention'
import { daysBetween, kolkataDate } from '@/domain/zomato-sign-in'
import type { AttentionAlert } from '@/features/attention/alerts'

/**
 * What Overview's Delivery row says (attention-alerts-say-what-and-how-urgent,
 * design D4): one line per thing that wants the owner, with how urgent it is.
 *
 * Something wrong now is `high`: a channel signed out, an OTP waiting, a read
 * gone silent, a reply that could not be read. Something to deal with soon is
 * `medium`: Zomato's sign-in in its last days, a week that does not add up, an
 * expense that may be in twice. Each sentence fits one line on a phone.
 */

export type DeliveryChannelName = 'Zomato' | 'Swiggy' | 'Hyperpure'

/** One channel's reasons, as its count found them, across every outlet. */
export interface ChannelReasons {
  channel: DeliveryChannelName
  /** Per outlet. An integration reason repeats at each; it is said once. */
  reasons: readonly (readonly DeliveryReason[])[]
}

const INTEGRATION: readonly IntegrationReason[] = [
  'otp-waiting',
  'stuck',
  'signed-out',
  'unreadable',
]

function isIntegration(
  reason: DeliveryReason,
): reason is Extract<DeliveryReason, { kind: IntegrationReason }> {
  return (INTEGRATION as readonly string[]).includes(reason.kind)
}

/** `today`, `yesterday`, `3 days ago`, counted in IST calendar days. */
export function agoWords(since: string, now: number): string {
  const days = Math.max(0, daysBetween(kolkataDate(Date.parse(since)), kolkataDate(now)))
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

/** `in 4 days`, `tomorrow`, `today`. */
function endsWords(daysLeft: number): string {
  if (daysLeft <= 0) return 'today'
  if (daysLeft === 1) return 'tomorrow'
  return `in ${daysLeft} days`
}

function integrationText(
  channel: DeliveryChannelName,
  reason: Extract<DeliveryReason, { kind: IntegrationReason }>,
  now: number,
): string {
  switch (reason.kind) {
    case 'signed-out':
      return reason.since
        ? `${channel} signed out · ${agoWords(reason.since, now)}`
        : `${channel} signed out`
    case 'otp-waiting':
      return `${channel} is waiting for your OTP`
    case 'stuck':
      return `${channel}'s read is stuck`
    case 'unreadable':
      return `${channel}'s reply can't be read`
  }
}

/**
 * Every alert the delivery channels raise, the high ones first in channel
 * order, then the medium ones. An integration problem is said once however
 * many outlets carry it, with its earliest date (spec: *A blocked integration
 * counts once*); weeks and duplicates are summed across outlets.
 */
export function deliveryAlerts(
  channels: readonly ChannelReasons[],
  now = Date.now(),
): AttentionAlert[] {
  const high: AttentionAlert[] = []
  const medium: AttentionAlert[] = []
  for (const { channel, reasons } of channels) {
    const all = reasons.flat()
    const integration = all.filter(isIntegration)
    const first = INTEGRATION.map((kind) =>
      integration.filter((reason) => reason.kind === kind),
    ).find((found) => found.length > 0)
    if (first) {
      const dates = first
        .map((reason) => reason.since)
        .filter((since): since is string => Boolean(since))
      const since = dates.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null
      high.push({
        level: 'high',
        text: integrationText(channel, { kind: first[0]!.kind, since }, now),
      })
    }
    const due = all.find((reason) => reason.kind === 'sign-in-due')
    if (due && !first) {
      medium.push({ level: 'medium', text: `${channel} sign-in ends ${endsWords(due.daysLeft)}` })
    }
    const weeks = sum(all, 'week-disputed')
    if (weeks > 0) {
      medium.push({
        level: 'medium',
        text:
          weeks === 1 ? `${channel} week doesn't add up` : `${weeks} ${channel} weeks don't add up`,
      })
    }
    const duplicates = sum(all, 'possible-duplicate')
    if (duplicates > 0) {
      medium.push({
        level: 'medium',
        text:
          duplicates === 1
            ? `${channel} expense looks duplicated`
            : `${duplicates} ${channel} expenses look duplicated`,
      })
    }
  }
  return [...high, ...medium]
}

function sum(all: readonly DeliveryReason[], kind: 'week-disputed' | 'possible-duplicate'): number {
  return all.reduce(
    (total, reason) => total + (reason.kind === kind ? (reason as { count: number }).count : 0),
    0,
  )
}
