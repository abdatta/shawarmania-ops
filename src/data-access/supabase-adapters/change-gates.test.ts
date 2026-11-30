import { describe, expect, it, vi } from 'vitest'

import { createSupabaseChangeGatesAdapter } from './change-gates'

/**
 * The live nudge (a-release-can-be-switched-off, D6): a change to any gate, and
 * every join of the channel, asks each listener to re-read — the join because a
 * turn made before the channel was listening would otherwise wait for the
 * minute read.
 */

function fakeClient() {
  let onChange: (() => void) | undefined
  let onStatus: ((status: string) => void) | undefined
  const channel = {
    on: vi.fn((_event: string, _filter: unknown, handler: () => void) => {
      onChange = handler
      return channel
    }),
    subscribe: vi.fn((handler: (status: string) => void) => {
      onStatus = handler
      return channel
    }),
  }
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(async () => 'ok'),
  }
  return {
    client,
    change: () => onChange?.(),
    status: (status: string) => onStatus?.(status),
  }
}

describe('the change-gates live nudge', () => {
  it('nudges every listener on a change and on every join, and on nothing else', () => {
    const fake = fakeClient()
    const adapter = createSupabaseChangeGatesAdapter(fake.client as never)
    const first = vi.fn()
    const second = vi.fn()
    adapter.subscribe(first)
    adapter.subscribe(second)
    expect(fake.client.channel).toHaveBeenCalledTimes(1)

    fake.status('SUBSCRIBED')
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)

    fake.change()
    expect(first).toHaveBeenCalledTimes(2)

    fake.status('CHANNEL_ERROR')
    fake.status('TIMED_OUT')
    expect(first).toHaveBeenCalledTimes(2)

    // A rejoin after a dropped connection reads again.
    fake.status('SUBSCRIBED')
    expect(first).toHaveBeenCalledTimes(3)
  })

  it('leaves the channel when the last listener goes', () => {
    const fake = fakeClient()
    const adapter = createSupabaseChangeGatesAdapter(fake.client as never)
    const stopFirst = adapter.subscribe(vi.fn())
    const stopSecond = adapter.subscribe(vi.fn())
    stopFirst()
    expect(fake.client.removeChannel).not.toHaveBeenCalled()
    stopSecond()
    expect(fake.client.removeChannel).toHaveBeenCalledTimes(1)
  })
})

/**
 * A tablet removed from Tablets keeps its last health report, and the gate's
 * page must not list it as waiting for a build it will never load
 * (the-gates-page-hides-removed-tablets).
 */
describe('the change-gates overview', () => {
  function overviewClient(health: unknown[]) {
    const answer = (data: unknown[]) => {
      const query = {
        select: () => query,
        is: () => query,
        order: () => query,
        then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
          Promise.resolve({ data, error: null }).then(resolve),
      }
      return query
    }
    return {
      from: vi.fn((table: string) => answer(table === 'device_health' ? health : [])),
    }
  }

  function report(deviceId: string, label: string, removedAt: string | null) {
    return {
      device_id: deviceId,
      outlet_id: 'cafe',
      build: 'aa82e161',
      booted_gates: {},
      requests: 0,
      failed: 0,
      slowest_ms: null,
      reported_at: '2026-10-29T17:48:00Z',
      device: { label, kind: 'counter', removed_at: removedAt },
      outlet: { name: 'Kalyani Cafe' },
    }
  }

  it('lists a registered tablet and leaves out a removed one', async () => {
    const client = overviewClient([
      report('laptop', 'Cafe Laptop', null),
      report('cafe-2', 'Cafe 2', '2026-10-31T22:14:00Z'),
    ])
    const adapter = createSupabaseChangeGatesAdapter(client as never)

    const { tablets } = await adapter.overview()

    expect(tablets.map((tablet) => tablet.label)).toEqual(['Cafe Laptop'])
  })
})
