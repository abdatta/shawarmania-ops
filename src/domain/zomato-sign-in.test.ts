import { describe, expect, it } from 'vitest'

import { signInDue, signInDueTitle, type SignInDueInput } from './zomato-sign-in'

// 12 Nov 2026 13:07:51 IST, the real sign-in the thirty days were measured from.
const SIGNED_IN = '2026-11-12T07:37:51Z'
const DAY = 24 * 60 * 60_000
const after = (days: number) => Date.parse(SIGNED_IN) + days * DAY

function input(overrides: Partial<SignInDueInput> = {}): SignInDueInput {
  return {
    channel: 'zomato',
    signedInAt: SIGNED_IN,
    hasSession: true,
    lastOutcome: 'ok',
    lastRunAt: '2026-12-01T00:00:00Z',
    signIn: { stage: 'done', at: '2026-11-12T07:38:10Z' },
    ...overrides,
  }
}

describe('signInDue', () => {
  it('says nothing ten days in', () => {
    expect(signInDue(input(), after(10))).toBeNull()
  })

  it('says nothing just short of the last five days', () => {
    expect(signInDue(input(), after(24.9))).toBeNull()
  })

  it('comes due five days before the end', () => {
    expect(signInDue(input(), after(25))).toEqual({
      endsAt: '2026-12-12T07:37:51.000Z',
      daysLeft: 5,
    })
  })

  it('counts whole days in Asia/Kolkata, across UTC midnight', () => {
    // The end is 12 Dec 13:07 IST. 11 Dec 00:10 IST is 10 Dec 18:40 UTC: by UTC's
    // calendar that would be two days, by the owner's it is tomorrow.
    expect(signInDue(input(), Date.parse('2026-12-10T18:40:00Z'))?.daysLeft).toBe(1)
    // 10 Dec 23:50 IST is still two days.
    expect(signInDue(input(), Date.parse('2026-12-10T18:20:00Z'))?.daysLeft).toBe(2)
  })

  it('reads today on the last day, before and after the hour', () => {
    expect(signInDue(input(), Date.parse('2026-12-12T00:30:00Z'))?.daysLeft).toBe(0)
    expect(signInDue(input(), Date.parse('2026-12-12T10:00:00Z'))?.daysLeft).toBe(0)
  })

  it('stays at today past the end while reads still work', () => {
    expect(signInDue(input(), after(31))?.daysLeft).toBe(0)
  })

  it('hands over to the lapsed card when a read is refused', () => {
    expect(signInDue(input({ lastOutcome: 'session_lapsed' }), after(28))).toBeNull()
    expect(signInDue(input({ lastOutcome: 'shape_changed' }), after(28))).toBeNull()
  })

  it('still counts after a read that found a week to check', () => {
    expect(signInDue(input({ lastOutcome: 'reconciliation_failed' }), after(28))).not.toBeNull()
  })

  it('says nothing without a session', () => {
    expect(signInDue(input({ hasSession: false }), after(28))).toBeNull()
  })

  it('says nothing while a sign-in is under way', () => {
    const now = after(28)
    const signIn = { stage: 'waiting_for_code' as const, at: new Date(now - 60_000).toISOString() }
    expect(signInDue(input({ signIn }), now)).toBeNull()
  })

  it('comes back after a sign-in that stopped', () => {
    const now = after(28)
    const signIn = { stage: 'stopped' as const, at: new Date(now - 60_000).toISOString() }
    expect(signInDue(input({ signIn }), now)?.daysLeft).toBe(2)
  })

  it('clears once a fresh sign-in is recorded', () => {
    const now = after(28)
    const fresh = new Date(now - 5 * 60_000).toISOString()
    expect(
      signInDue(input({ signedInAt: fresh, signIn: { stage: 'done', at: fresh } }), now),
    ).toBeNull()
  })

  it('never answers for Swiggy or Hyperpure', () => {
    expect(signInDue(input({ channel: 'swiggy' }), after(28))).toBeNull()
    expect(signInDue(input({ channel: 'hyperpure' }), after(28))).toBeNull()
  })

  it('says nothing when the date is unknown or unreadable', () => {
    expect(signInDue(input({ signedInAt: null }), after(28))).toBeNull()
    expect(signInDue(input({ signedInAt: 'not a date' }), after(28))).toBeNull()
  })
})

describe('signInDueTitle', () => {
  it('counts down in the owner’s words', () => {
    expect(signInDueTitle(5)).toBe('Zomato signs you out in 5 days')
    expect(signInDueTitle(2)).toBe('Zomato signs you out in 2 days')
    expect(signInDueTitle(1)).toBe('Zomato signs you out tomorrow')
    expect(signInDueTitle(0)).toBe('Zomato signs you out today')
  })
})
