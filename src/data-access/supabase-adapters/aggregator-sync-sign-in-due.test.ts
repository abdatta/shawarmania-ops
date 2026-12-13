import type { SupabaseClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'

import { describeChangeGate } from '@/test/change-gates'

import type { Database } from '../database.types'
import {
  createSupabaseAggregatorSyncAdapter,
  createSupabaseSwiggySyncAdapter,
} from './aggregator-sync'

/**
 * A Zomato sign-in coming due is one integration issue (#88, design D3–D4),
 * through the real adapter against a stubbed client.
 *
 * With the gate off the adapter must read and count exactly as before: v2,
 * no date, nothing due. With it on, v3 replaces v2 one for one (no extra
 * request) and a sign-in in its last five days raises Zomato's issue once.
 */

const DAY = 24 * 60 * 60_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString()

interface Fixture {
  lastOutcome?: string
  signedInDaysAgo?: number
  disputed?: number
}

function clientFor({ lastOutcome = 'ok', signedInDaysAgo = 28, disputed = 0 }: Fixture = {}) {
  const tables: string[] = []
  const rpc = vi.fn((name: string) => {
    const credential = {
      has_session: true,
      session_expires_at: daysAgo(-1),
      has_login_identifier: true,
      awaiting_code_since: null,
      awaiting_code_expires_at: null,
      awaiting_code_attempts: 0,
      login_stage: 'done',
      login_stage_at: daysAgo(signedInDaysAgo),
      ...(name === 'aggregator_credential_health_v3'
        ? { last_signed_in_at: daysAgo(signedInDaysAgo) }
        : {}),
    }
    const result = { data: credential, error: null }
    return {
      maybeSingle: () => Promise.resolve(result),
      then: (resolve: (value: unknown) => void) => resolve(result),
    }
  })
  const client = {
    from(table: string) {
      tables.push(table)
      const single = (): { data: unknown; error: null } => {
        if (table === 'aggregator_sync_runs') {
          return {
            data: {
              started_at: daysAgo(0.1),
              finished_at: daysAgo(0.09),
              outcome: lastOutcome,
              rehearsal: false,
              reads_per_day: 2,
            },
            error: null,
          }
        }
        if (table === 'outlet_channel_sync') {
          return { data: { synced_from: '2026-08-01' }, error: null }
        }
        return { data: null, error: null }
      }
      const many = (): { data: unknown; error: null } => {
        if (table === 'outlet_channel_sync') return { data: [{ outlet_id: 'o-1' }], error: null }
        if (table === 'aggregator_cycle_reconciliations') {
          return {
            data: Array.from({ length: disputed }, () => ({ outlet_id: 'o-1' })),
            error: null,
          }
        }
        return { data: [], error: null }
      }
      const builder: Record<string, unknown> = {}
      for (const method of [
        'select',
        'eq',
        'neq',
        'in',
        'not',
        'is',
        'or',
        'gt',
        'gte',
        'lt',
        'lte',
        'order',
        'limit',
        'range',
      ]) {
        builder[method] = () => builder
      }
      builder['maybeSingle'] = () => Promise.resolve(single())
      builder['single'] = () => Promise.resolve(single())
      builder['then'] = (resolve: (value: unknown) => void) => resolve(many())
      return builder
    },
    rpc,
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: { outcome: 'dispatched' }, error: null }),
    },
    auth: { getUser: vi.fn() },
  }
  const typed = client as unknown as SupabaseClient<Database>
  return {
    zomato: createSupabaseAggregatorSyncAdapter(typed),
    swiggy: createSupabaseSwiggySyncAdapter(typed),
    rpc,
    tables,
    invoke: client.functions.invoke,
  }
}

describeChangeGate('zomato-sign-in-due', (on) => {
  const options = on ? { signInDue: true } : undefined

  it(on ? 'reads v3 and carries the last sign-in' : 'reads v2 and carries no date', async () => {
    const { zomato, rpc } = clientFor()
    const health = await zomato.getHealth('o-1', options)

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0]?.[0]).toBe(
      on ? 'aggregator_credential_health_v3' : 'aggregator_credential_health_v2',
    )
    if (on) expect(Date.parse(health.signedInAt ?? '')).toBeCloseTo(Date.now() - 28 * DAY, -4)
    else expect(health).not.toHaveProperty('signedInAt')
  })

  it(on ? 'counts a sign-in in its last five days once' : 'counts nothing for it', async () => {
    const { zomato } = clientFor({ signedInDaysAgo: 28 })
    const counts = await zomato.countNeedsOwner(options)

    expect(counts).toMatchObject([{ outletId: 'o-1', needing: on ? 1 : 0, integrationIssue: on }])
  })

  it('counts nothing with more than five days left', async () => {
    const { zomato } = clientFor({ signedInDaysAgo: 20 })
    expect(await zomato.countNeedsOwner(options)).toMatchObject([
      { outletId: 'o-1', needing: 0, integrationIssue: false },
    ])
  })

  it('adds the sign-in to other waiting work', async () => {
    const { zomato } = clientFor({ signedInDaysAgo: 28, disputed: 1 })
    expect(await zomato.countNeedsOwner(options)).toMatchObject([
      { outletId: 'o-1', needing: on ? 2 : 1, integrationIssue: on },
    ])
  })

  it('counts a lapsed Zomato once, due or not', async () => {
    const { zomato } = clientFor({ signedInDaysAgo: 29, lastOutcome: 'session_lapsed' })
    expect(await zomato.countNeedsOwner(options)).toMatchObject([
      { outletId: 'o-1', needing: 1, integrationIssue: true },
    ])
  })

  it('never makes Swiggy due, and Swiggy keeps reading v2', async () => {
    const { swiggy, rpc } = clientFor({ signedInDaysAgo: 28 })
    expect(await swiggy.countNeedsOwner(options)).toMatchObject([
      { outletId: 'o-1', needing: 0, integrationIssue: false },
    ])
    expect(rpc.mock.calls.every(([name]) => name === 'aggregator_credential_health_v2')).toBe(true)
  })

  it('asks no more of the database than the off path does', async () => {
    const off = clientFor()
    await off.zomato.countNeedsOwner()
    const these = clientFor()
    await these.zomato.countNeedsOwner(options)

    expect(these.tables).toEqual(off.tables)
    expect(these.rpc).toHaveBeenCalledTimes(off.rpc.mock.calls.length)
  })
})

it('sends early only for Sign in again, and every other reconnect as before', async () => {
  const { zomato, invoke } = clientFor()

  await zomato.requestReconnect('o-1', 'zomato', { early: true })
  expect(invoke).toHaveBeenLastCalledWith('request-aggregator-sync', {
    body: { outlet_id: 'o-1', channel: 'zomato', mode: 'reconnect', early: true },
  })

  await zomato.requestReconnect('o-1')
  expect(invoke).toHaveBeenLastCalledWith('request-aggregator-sync', {
    body: { outlet_id: 'o-1', channel: 'zomato', mode: 'reconnect' },
  })
})

/** The count says why, from the reads it already makes (attention-alerts-say-what-and-how-urgent, D4). */
it('carries why each outlet is counted', async () => {
  const lapsed = clientFor({ signedInDaysAgo: 29, lastOutcome: 'session_lapsed', disputed: 1 })
  const [entry] = await lapsed.zomato.countNeedsOwner()
  expect(entry?.reasons).toEqual([
    { kind: 'signed-out', since: null },
    { kind: 'week-disputed', count: 1 },
  ])

  const due = clientFor({ signedInDaysAgo: 28 })
  const [dueEntry] = await due.zomato.countNeedsOwner({ signInDue: true })
  expect(dueEntry?.reasons).toEqual([{ kind: 'sign-in-due', daysLeft: 2 }])

  // Nothing to say when nothing is counted, and no reason for the sign-in without the gate.
  const [quiet] = await clientFor({ signedInDaysAgo: 28 }).zomato.countNeedsOwner()
  expect(quiet).toEqual({ outletId: 'o-1', needing: 0, integrationIssue: false, reasons: [] })
})
