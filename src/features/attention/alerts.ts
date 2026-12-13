import type { Attention } from './attention'

/**
 * How urgent an alert is (attention-alerts-say-what-and-how-urgent, design D1).
 *
 * `high` is something wrong now: money overdue, a channel signed out. `medium`
 * is something to deal with soon: a sign-in coming due, a week that does not
 * add up. `routine` is work that is waiting rather than wrong, such as
 * attendance approvals. The source decides, because only it knows why it is
 * asking; Overview only draws the level.
 */
export type AttentionLevel = 'high' | 'medium' | 'routine'

/** One thing a page is asking about, in one line. */
export interface AttentionAlert {
  level: AttentionLevel
  /** At most `ALERT_TEXT_MAX` characters, so it fits one line on a phone (D3). */
  text: string
}

/**
 * The longest sentence one Needs attention row holds on one line on a
 * 375-pixel phone (task 4.3, measured 14 December 2026 in the app): the text
 * has 240 pixels beside a **+N**, and the sentences these sources write run at
 * most about 6 pixels a character in the high level's semibold, so 38
 * characters is about 228. A test holds every sentence a source can write to
 * it; the row also truncates, so a font the phone substitutes shortens a
 * sentence rather than wrapping it.
 */
export const ALERT_TEXT_MAX = 38

export const LEVEL_RANK: Record<AttentionLevel, number> = { high: 0, medium: 1, routine: 2 }

/**
 * A page's alerts, most urgent first. Stable, so a source's own order breaks
 * ties. A source with work waiting and no alerts gets one routine alert in the
 * words its row has always had, which is what lets a new badged page reach
 * Overview without Overview knowing it.
 */
export function alertsOf(attention: Attention, entryLabel: string): readonly AttentionAlert[] {
  if (attention.count === 0) return []
  const alerts =
    attention.alerts && attention.alerts.length > 0
      ? attention.alerts
      : [{ level: 'routine' as const, text: `${entryLabel}: ${attention.label}` }]
  return [...alerts].sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level])
}
