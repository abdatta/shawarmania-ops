import { describe, expect, it } from 'vitest'

import {
  decideRung,
  decideRungEarly,
  type ProbeLike,
} from '../../supabase/functions/_shared/reconnect-ladder'

/**
 * The early Zomato sign-in's rung (#88, design D5).
 *
 * An early sign-in renews a sign-in nearing its thirty-day end, so on a warm
 * session it must sign in anyway, where the repair ladder would say "still
 * signed in". It keeps the ladder's one caution: a probe that could not tell
 * spends no code. And it leaves the ladder itself exactly as it was.
 */

const alive: ProbeLike = { alive: true }
const dead: ProbeLike = { alive: false }
const unknown: ProbeLike = { alive: null }

describe('decideRungEarly', () => {
  it('signs in on fully warm sessions, where a repair would do nothing', () => {
    expect(decideRungEarly(alive, alive)).toBe('full_login')
    expect(decideRung(alive, alive)).toBe('still_signed_in')
  })

  it('signs in rather than only recapturing Hyperpure under a warm Zomato', () => {
    expect(decideRungEarly(alive, dead)).toBe('full_login')
  })

  it('signs in when Zomato has already lapsed', () => {
    expect(decideRungEarly(dead, alive)).toBe('full_login')
    expect(decideRungEarly(dead, dead)).toBe('full_login')
  })

  it('refuses to guess when either probe could not tell', () => {
    expect(decideRungEarly(unknown, alive)).toBe('probe_failed')
    expect(decideRungEarly(alive, unknown)).toBe('probe_failed')
  })
})
