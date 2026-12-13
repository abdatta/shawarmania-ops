/**
 * The outcomes of a run that read the portal with the session it held.
 *
 * `reconciliation_failed` is one: a run only gets as far as reconciling once it
 * has read and written its weeks, so the reads are working, and the week that
 * did not add up asks the owner on its own row. Treating only `ok` as working
 * kept a lapse asking for a Reconnect the owner had just done, and the health
 * line reading "Stuck" beside a channel that was reading fine (2026-11-12).
 */
export const READING_WORKED = ['ok', 'reconciliation_failed'] as const

export function readingWorked(outcome: string | null): boolean {
  return (READING_WORKED as readonly string[]).includes(outcome ?? '')
}

/**
 * Why an integration wants a person, or null when it does not
 * (attention-alerts-say-what-and-how-urgent, design D4).
 *
 * A normal running sync is not work for a person. Failures and missing
 * credentials on a configured integration are; a never-configured one is not.
 * Stored expiry is advisory: the provider, through a failed read, decides when
 * a session has actually lapsed.
 *
 * In order: an OTP the owner has to give; a run silent for thirty minutes; no
 * session, or one the provider refused; a reply that could not be read.
 */
export type IntegrationReason = 'otp-waiting' | 'stuck' | 'signed-out' | 'unreadable'

export interface IntegrationHealth {
  running: boolean
  hasSession: boolean
  lastOutcome: string | null
  lastRunAt: string | null
  syncedFrom?: string | null
  /** Advisory provider estimate; never sufficient evidence of a lapse. */
  sessionExpiresAt?: string | null
  awaitingOneTimePassword?: unknown
}

export function integrationReason(
  health: IntegrationHealth,
  now = Date.now(),
): IntegrationReason | null {
  const configured = Boolean(health.syncedFrom || health.lastRunAt || health.hasSession)
  const timedOut =
    health.running && health.lastRunAt !== null && now - Date.parse(health.lastRunAt) > 30 * 60_000
  if (health.awaitingOneTimePassword) return 'otp-waiting'
  if (health.running && !timedOut) return null
  if (!configured) return null
  if (timedOut) return 'stuck'
  if (!health.hasSession || health.lastOutcome === 'session_lapsed') return 'signed-out'
  if (health.lastOutcome === 'shape_changed') return 'unreadable'
  return null
}

/** Whether an integration wants a person: exactly when it has a reason to. */
export function integrationNeedsAttention(health: IntegrationHealth, now = Date.now()): boolean {
  return integrationReason(health, now) !== null
}

/**
 * Why one outlet's delivery work wants the owner, as the count found it, so
 * Overview can say which (design D4). The integration reasons are per channel;
 * the rest are this outlet's.
 */
export type DeliveryReason =
  | { kind: IntegrationReason; since?: string | null }
  | { kind: 'sign-in-due'; daysLeft: number }
  | { kind: 'week-disputed'; count: number }
  | { kind: 'possible-duplicate'; count: number }

/** Outlet chips include their connection issue; the page counts that issue once. */
export function deliveryAttentionTotal(
  counts: readonly { needing: number; integrationIssue?: boolean }[],
): number {
  return (
    counts.reduce((sum, row) => sum + row.needing - Number(Boolean(row.integrationIssue)), 0) +
    Number(counts.some((row) => row.integrationIssue))
  )
}

/**
 * When the channel signed us out, as far as one outlet's record says: the
 * earliest unresolved `session-lapsed` row, or null when there is none. A lapse
 * is resolved once the session is back, so this is the current one's start.
 */
export function lapsedSince(
  rows: readonly { at: string; resolvedAt: string | null; event: { kind: string } }[],
): string | null {
  let earliest: string | null = null
  for (const row of rows) {
    if (row.event.kind !== 'session-lapsed' || row.resolvedAt !== null) continue
    if (earliest === null || Date.parse(row.at) < Date.parse(earliest)) earliest = row.at
  }
  return earliest
}
