import { describe, expect, it } from 'vitest'

import { integrationNeedsAttention, integrationReason, lapsedSince } from './delivery-attention'

/** Why an integration wants a person (attention-alerts-say-what-and-how-urgent, D4). */
const NOW = Date.parse('2026-12-14T06:00:00Z')
const healthy = {
  running: false,
  hasSession: true,
  lastOutcome: 'ok',
  lastRunAt: '2026-12-14T05:00:00Z',
  syncedFrom: '2026-08-01',
}

describe('integrationReason', () => {
  const cases: [
    string,
    Parameters<typeof integrationReason>[0],
    ReturnType<typeof integrationReason>,
  ][] = [
    ['a working read', healthy, null],
    ['a read under way', { ...healthy, running: true, lastRunAt: '2026-12-14T05:50:00Z' }, null],
    [
      'a run silent for half an hour',
      { ...healthy, running: true, lastRunAt: '2026-12-14T05:00:00Z' },
      'stuck',
    ],
    ['an OTP waiting', { ...healthy, awaitingOneTimePassword: { since: 'x' } }, 'otp-waiting'],
    [
      'an OTP waiting during a run',
      { ...healthy, running: true, awaitingOneTimePassword: {} },
      'otp-waiting',
    ],
    ['a refused session', { ...healthy, lastOutcome: 'session_lapsed' }, 'signed-out'],
    ['no session at all', { ...healthy, hasSession: false }, 'signed-out'],
    ['an unreadable reply', { ...healthy, lastOutcome: 'shape_changed' }, 'unreadable'],
    [
      'no session and an unreadable reply',
      { ...healthy, hasSession: false, lastOutcome: 'shape_changed' },
      'signed-out',
    ],
    [
      'a reconciliation that failed, reads working',
      { ...healthy, lastOutcome: 'reconciliation_failed' },
      null,
    ],
    [
      'a channel never set up',
      { running: false, hasSession: false, lastOutcome: null, lastRunAt: null },
      null,
    ],
    [
      'an advisory expiry past, reads working',
      { ...healthy, sessionExpiresAt: '2026-12-01T00:00:00Z' },
      null,
    ],
  ]

  it.each(cases)('%s', (_, health, reason) => {
    expect(integrationReason(health, NOW)).toBe(reason)
    // The count and the words cannot disagree: one is the other.
    expect(integrationNeedsAttention(health, NOW)).toBe(reason !== null)
  })
})

describe('lapsedSince', () => {
  const row = (at: string, kind = 'session-lapsed', resolvedAt: string | null = null) => ({
    at,
    resolvedAt,
    event: { kind },
  })

  it('is the earliest unresolved lapse', () => {
    expect(
      lapsedSince([
        row('2026-12-13T08:00:00Z'),
        row('2026-12-12T08:19:00Z'),
        row('2026-11-01T00:00:00Z', 'session-lapsed', '2026-11-12T07:37:00Z'),
        row('2026-12-11T00:00:00Z', 'week-disputed'),
      ]),
    ).toBe('2026-12-12T08:19:00Z')
  })

  it('is null with no open lapse', () => {
    expect(
      lapsedSince([row('2026-11-01T00:00:00Z', 'session-lapsed', '2026-11-12T07:37:00Z')]),
    ).toBeNull()
    expect(lapsedSince([])).toBeNull()
  })
})
