import { describe, expect, it } from 'vitest'

import { alertsOf } from './alerts'

/** attention-alerts-say-what-and-how-urgent, design D1. */
describe('a page’s alerts', () => {
  it('are none while nothing waits, whatever the source says', () => {
    expect(
      alertsOf({ count: 0, label: 'x', alerts: [{ level: 'high', text: 'x' }] }, 'Delivery'),
    ).toEqual([])
  })

  it('fall back to one routine line in the words the row always had', () => {
    expect(alertsOf({ count: 2, label: '2 items need you' }, 'Delivery')).toEqual([
      { level: 'routine', text: 'Delivery: 2 items need you' },
    ])
    expect(alertsOf({ count: 2, label: '2 items need you', alerts: [] }, 'Delivery')).toEqual([
      { level: 'routine', text: 'Delivery: 2 items need you' },
    ])
  })

  it('come most urgent first, keeping the source’s order within a level', () => {
    const alerts = alertsOf(
      {
        count: 4,
        label: '',
        alerts: [
          { level: 'routine', text: 'r' },
          { level: 'medium', text: 'm1' },
          { level: 'high', text: 'h1' },
          { level: 'medium', text: 'm2' },
          { level: 'high', text: 'h2' },
        ],
      },
      'Delivery',
    )
    expect(alerts.map((alert) => alert.text)).toEqual(['h1', 'h2', 'm1', 'm2', 'r'])
  })
})
