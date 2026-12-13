import { describe, expect, it } from 'vitest'

import type { DeliveryReason } from '@/domain/delivery-attention'
import { ALERT_TEXT_MAX } from '@/features/attention/alerts'

import { agoWords, deliveryAlerts, type DeliveryChannelName } from './delivery-alerts'

/** What Overview's Delivery row says (attention-alerts-say-what-and-how-urgent, D4). */
const NOW = Date.parse('2026-12-14T06:00:00Z') // 11:30 IST, 14 Dec
const only = (channel: DeliveryChannelName, ...outlets: DeliveryReason[][]) =>
  deliveryAlerts([{ channel, reasons: outlets }], NOW)

describe('delivery alerts', () => {
  it('say a channel signed out, and how long ago in IST days', () => {
    expect(only('Zomato', [{ kind: 'signed-out', since: '2026-12-12T08:19:00Z' }])).toEqual([
      { level: 'high', text: 'Zomato signed out · 2 days ago' },
    ])
    // 18:40 UTC on the 13th is 00:10 IST on the 14th: today, not yesterday.
    expect(only('Swiggy', [{ kind: 'signed-out', since: '2026-12-13T18:40:00Z' }])[0]?.text).toBe(
      'Swiggy signed out · today',
    )
    expect(only('Zomato', [{ kind: 'signed-out', since: '2026-12-13T18:20:00Z' }])[0]?.text).toBe(
      'Zomato signed out · yesterday',
    )
    expect(only('Hyperpure', [{ kind: 'signed-out', since: null }])[0]?.text).toBe(
      'Hyperpure signed out',
    )
  })

  it('name every other integration problem at the high level', () => {
    expect(only('Zomato', [{ kind: 'otp-waiting' }])).toEqual([
      { level: 'high', text: 'Zomato is waiting for your OTP' },
    ])
    expect(only('Swiggy', [{ kind: 'stuck' }])[0]).toEqual({
      level: 'high',
      text: "Swiggy's read is stuck",
    })
    expect(only('Zomato', [{ kind: 'unreadable' }])[0]).toEqual({
      level: 'high',
      text: "Zomato's reply can't be read",
    })
  })

  it('say an integration problem once however many outlets carry it, from its earliest date', () => {
    expect(
      only(
        'Zomato',
        [{ kind: 'signed-out', since: '2026-12-13T08:00:00Z' }],
        [{ kind: 'signed-out', since: '2026-12-12T08:00:00Z' }],
      ),
    ).toEqual([{ level: 'high', text: 'Zomato signed out · 2 days ago' }])
  })

  it('put the sign-in coming due, weeks and duplicates at the medium level, summed', () => {
    expect(only('Zomato', [{ kind: 'sign-in-due', daysLeft: 4 }])).toEqual([
      { level: 'medium', text: 'Zomato sign-in ends in 4 days' },
    ])
    expect(only('Zomato', [{ kind: 'sign-in-due', daysLeft: 1 }])[0]?.text).toBe(
      'Zomato sign-in ends tomorrow',
    )
    expect(only('Zomato', [{ kind: 'sign-in-due', daysLeft: 0 }])[0]?.text).toBe(
      'Zomato sign-in ends today',
    )
    expect(
      only('Zomato', [{ kind: 'week-disputed', count: 1 }], [{ kind: 'week-disputed', count: 1 }]),
    ).toEqual([{ level: 'medium', text: "2 Zomato weeks don't add up" }])
    expect(only('Swiggy', [{ kind: 'week-disputed', count: 1 }])[0]?.text).toBe(
      "Swiggy week doesn't add up",
    )
    expect(only('Zomato', [{ kind: 'possible-duplicate', count: 1 }])[0]?.text).toBe(
      'Zomato expense looks duplicated',
    )
    expect(only('Zomato', [{ kind: 'possible-duplicate', count: 3 }])[0]?.text).toBe(
      '3 Zomato expenses look duplicated',
    )
  })

  it('list the high ones first, in channel order, then the medium ones', () => {
    const alerts = deliveryAlerts(
      [
        { channel: 'Zomato', reasons: [[{ kind: 'week-disputed', count: 1 }]] },
        { channel: 'Swiggy', reasons: [[{ kind: 'signed-out', since: null }]] },
        { channel: 'Hyperpure', reasons: [[{ kind: 'signed-out', since: null }]] },
      ],
      NOW,
    )
    expect(alerts.map((alert) => alert.text)).toEqual([
      'Swiggy signed out',
      'Hyperpure signed out',
      "Zomato week doesn't add up",
    ])
  })

  it('say nothing when nothing waits', () => {
    expect(only('Zomato', [], [])).toEqual([])
  })

  it('fit one line at their longest', () => {
    const longest: [DeliveryChannelName, DeliveryReason][] = []
    for (const channel of ['Zomato', 'Swiggy', 'Hyperpure'] as const) {
      longest.push(
        [channel, { kind: 'signed-out', since: '2026-09-07T00:00:00Z' }], // 98 days ago
        [channel, { kind: 'otp-waiting' }],
        [channel, { kind: 'stuck' }],
        [channel, { kind: 'unreadable' }],
      )
      // Hyperpure's reason only ever comes from its health: no weeks, no duplicates.
      if (channel !== 'Hyperpure')
        longest.push(
          [channel, { kind: 'sign-in-due', daysLeft: 5 }],
          [channel, { kind: 'week-disputed', count: 99 }],
          [channel, { kind: 'possible-duplicate', count: 99 }],
        )
    }
    for (const [channel, reason] of longest) {
      for (const alert of only(channel, [reason])) {
        expect(alert.text.length, alert.text).toBeLessThanOrEqual(ALERT_TEXT_MAX)
      }
    }
  })
})

describe('agoWords', () => {
  it('never says a date in the future', () => {
    expect(agoWords('2026-12-15T06:00:00Z', NOW)).toBe('today')
  })
})
