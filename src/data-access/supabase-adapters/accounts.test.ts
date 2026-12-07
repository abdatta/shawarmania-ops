import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Database } from '../database.types'
import { deriveAccountLifecycle } from '../adapters'
import { onHumanSessionInvalid } from '@/session/human-session-invalid'

import { createSupabaseAccountsAdapter } from './accounts'

function clientWithFailure(code: string | null): SupabaseClient<Database> {
  const error = code
    ? {
        context: new Response(JSON.stringify({ error: code }), {
          status: code === 'session_invalid' ? 401 : 403,
          headers: { 'content-type': 'application/json' },
        }),
      }
    : new TypeError('Failed to fetch')
  return {
    functions: { invoke: vi.fn().mockResolvedValue({ data: null, error }) },
  } as unknown as SupabaseClient<Database>
}

let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  stop = undefined
})

describe('real account adapter session classification', () => {
  it('signals the shared human session only for canonical session_invalid', async () => {
    const invalidated = vi.fn()
    stop = onHumanSessionInvalid(invalidated)
    const adapter = createSupabaseAccountsAdapter(clientWithFailure('session_invalid'))

    await expect(adapter.issueHandover('person-1')).rejects.toMatchObject({
      code: 'session_invalid',
    })
    expect(invalidated).toHaveBeenCalledOnce()
  })

  it('keeps a forbidden refusal local to the account action', async () => {
    const invalidated = vi.fn()
    stop = onHumanSessionInvalid(invalidated)
    const adapter = createSupabaseAccountsAdapter(clientWithFailure('forbidden'))

    await expect(adapter.issueHandover('person-1')).rejects.toMatchObject({ code: 'forbidden' })
    expect(invalidated).not.toHaveBeenCalled()
  })

  it('preserves the session when no server response exists', async () => {
    const invalidated = vi.fn()
    stop = onHumanSessionInvalid(invalidated)
    const adapter = createSupabaseAccountsAdapter(clientWithFailure(null))

    await expect(adapter.issueHandover('person-1')).rejects.toMatchObject({ code: 'unavailable' })
    expect(invalidated).not.toHaveBeenCalled()
  })
})

describe('account lifecycle derivation', () => {
  const now = new Date('2026-08-12T12:00:00.000Z')

  it('uses successful sign-in history rather than an invite row as activation truth', () => {
    expect(
      deriveAccountLifecycle(
        {
          isActive: true,
          hasSignedIn: true,
          invite: { purpose: 'password_reset', expiresAt: '2026-08-13T12:00:00.000Z' },
        },
        now,
      ),
    ).toEqual({
      kind: 'password_reset_issued',
      expiresAt: '2026-08-13T12:00:00.000Z',
    })
  })

  it('treats an expired unused invite as inert', () => {
    expect(
      deriveAccountLifecycle(
        {
          isActive: true,
          hasSignedIn: false,
          invite: { purpose: 'activation', expiresAt: '2026-08-11T12:00:00.000Z' },
        },
        now,
      ),
    ).toEqual({ kind: 'needs_setup' })
  })
})

describe('the attendance roster', () => {
  it('is one read of profiles and never the privileged account function', async () => {
    const order = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'person-1',
          full_name: 'Two Outlets',
          phone: null,
          is_active: true,
          role_title: 'Counter staff',
          assignments: [
            {
              id: 'assignment-1',
              role: 'employee',
              outlet_id: 'outlet-1',
              started_on: '2026-07-01',
              ended_on: null,
            },
          ],
        },
      ],
      error: null,
    })
    const select = vi.fn(() => ({ order }))
    const from = vi.fn(() => ({ select }))
    const invoke = vi.fn()
    const adapter = createSupabaseAccountsAdapter({
      from,
      functions: { invoke },
    } as unknown as SupabaseClient<Database>)

    expect(await adapter.listRoster()).toEqual([
      {
        id: 'person-1',
        fullName: 'Two Outlets',
        phone: null,
        roleTitle: 'Counter staff',
        isActive: true,
        assignments: [
          {
            id: 'assignment-1',
            role: 'employee',
            outletId: 'outlet-1',
            startedOn: '2026-07-01',
            endedOn: null,
          },
        ],
      },
    ])
    expect(from).toHaveBeenCalledOnce()
    expect(from).toHaveBeenCalledWith('profiles')
    // No identifier, invite or fingerprint is asked for.
    expect(select).toHaveBeenCalledWith(expect.not.stringMatching(/username|email|invite/))
    expect(invoke).not.toHaveBeenCalled()
  })
})

describe('the break history (by-staff-follows-the-month, design D6)', () => {
  it('rides on the roster read, oldest first, and is absent where there is none', async () => {
    const order = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'person-1',
          full_name: 'Came Back',
          phone: null,
          is_active: true,
          deactivated_at: null,
          role_title: null,
          assignments: [],
          account_breaks: [
            { deactivated_at: '2026-11-10T09:30:00Z', reactivated_at: '2026-11-17T04:30:00Z' },
            { deactivated_at: '2026-10-02T09:30:00Z', reactivated_at: '2026-10-05T04:30:00Z' },
          ],
        },
        {
          id: 'person-2',
          full_name: 'Never Away',
          phone: null,
          is_active: true,
          deactivated_at: null,
          role_title: null,
          assignments: [],
          account_breaks: [],
        },
      ],
      error: null,
    })
    const select = vi.fn(() => ({ order }))
    const adapter = createSupabaseAccountsAdapter({
      from: vi.fn(() => ({ select })),
      functions: { invoke: vi.fn() },
    } as unknown as SupabaseClient<Database>)

    const [cameBack, neverAway] = await adapter.listRoster()
    expect(select).toHaveBeenCalledWith(
      expect.stringContaining('account_breaks(deactivated_at, reactivated_at)'),
    )
    expect(cameBack!.breaks).toEqual([
      { deactivatedAt: '2026-10-02T09:30:00Z', reactivatedAt: '2026-10-05T04:30:00Z' },
      { deactivatedAt: '2026-11-10T09:30:00Z', reactivatedAt: '2026-11-17T04:30:00Z' },
    ])
    expect(neverAway).not.toHaveProperty('breaks')
  })

  it('reads only the reader’s own breaks, even for an owner who may see everyone’s', async () => {
    const eq = vi.fn().mockResolvedValue({
      data: [{ deactivated_at: '2026-11-10T09:30:00Z', reactivated_at: '2026-11-17T04:30:00Z' }],
      error: null,
    })
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    const adapter = createSupabaseAccountsAdapter({
      from,
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'me' } } } }),
      },
      functions: { invoke: vi.fn() },
    } as unknown as SupabaseClient<Database>)

    expect(await adapter.listOwnBreaks()).toEqual([
      { deactivatedAt: '2026-11-10T09:30:00Z', reactivatedAt: '2026-11-17T04:30:00Z' },
    ])
    expect(from).toHaveBeenCalledWith('account_breaks')
    expect(eq).toHaveBeenCalledWith('person_id', 'me')
  })

  it('asks nothing without a session', async () => {
    const from = vi.fn()
    const adapter = createSupabaseAccountsAdapter({
      from,
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
      functions: { invoke: vi.fn() },
    } as unknown as SupabaseClient<Database>)

    expect(await adapter.listOwnBreaks()).toEqual([])
    expect(from).not.toHaveBeenCalled()
  })
})
