import { describe, expect, it } from 'vitest'

import { insideClosedBreak, switchedOnAt, type Assignment } from '@/data-access/adapters'

import { monthRange } from './attendance-range'
import {
  earliestStaffStart,
  nearestStaffMonth,
  splitAtBreaks,
  staffedIn,
  staffMonthList,
  type StaffOutlet,
} from './staff-months'

const CAFE: StaffOutlet = {
  id: 'cafe',
  arrival_deadline: '13:00:00',
  business_day_cutover: '04:00:00',
}
const OTHER: StaffOutlet = { ...CAFE, id: 'other' }
const OUTLETS = [CAFE, OTHER]

/** An IST wall-clock moment as an instant. */
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString()

function employee(
  overrides: Partial<{
    isActive: boolean
    deactivatedAt: string | null
    breaks: { deactivatedAt: string; reactivatedAt: string }[]
    assignments: Assignment[]
  }> = {},
) {
  return {
    isActive: true,
    deactivatedAt: null,
    breaks: [],
    assignments: [
      {
        id: 'a1',
        role: 'employee' as const,
        outletId: 'cafe',
        startedOn: '2026-09-28',
        endedOn: null,
      },
    ],
    ...overrides,
  }
}

/** Naresh as production holds him: deactivated at 23:00 on 27 October, never removed. */
const naresh = employee({ isActive: false, deactivatedAt: ist('2026-10-27', '23:00') })

describe('switchedOnAt', () => {
  it('keeps the day of a deactivation made after the deadline, and drops the next', () => {
    const person = employee({ isActive: false, deactivatedAt: ist('2026-10-12', '15:00') })
    expect(switchedOnAt(person, '2026-10-12', CAFE)).toBe(true)
    expect(switchedOnAt(person, '2026-10-13', CAFE)).toBe(false)
  })

  it('drops the day of a deactivation made before the deadline', () => {
    const person = employee({ isActive: false, deactivatedAt: ist('2026-10-12', '10:00') })
    expect(switchedOnAt(person, '2026-10-12', CAFE)).toBe(false)
  })

  it('reads a night deactivation before the cutover as the business day still running', () => {
    const person = employee({ isActive: false, deactivatedAt: ist('2026-10-13', '02:00') })
    expect(switchedOnAt(person, '2026-10-12', CAFE)).toBe(true)
    expect(switchedOnAt(person, '2026-10-13', CAFE)).toBe(false)
  })

  it('remembers a closed break: reactivated before the deadline, that day is theirs', () => {
    const person = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-12', '15:00'), reactivatedAt: ist('2026-10-20', '10:00') },
      ],
    })
    expect(switchedOnAt(person, '2026-10-12', CAFE)).toBe(true)
    expect(switchedOnAt(person, '2026-10-13', CAFE)).toBe(false)
    expect(switchedOnAt(person, '2026-10-19', CAFE)).toBe(false)
    expect(switchedOnAt(person, '2026-10-20', CAFE)).toBe(true)
  })

  it('reactivated after the deadline, the next day is their first', () => {
    const person = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-12', '15:00'), reactivatedAt: ist('2026-10-20', '15:00') },
      ],
    })
    expect(switchedOnAt(person, '2026-10-20', CAFE)).toBe(false)
    expect(switchedOnAt(person, '2026-10-21', CAFE)).toBe(true)
  })

  it('ignores a break of seconds that covers no deadline', () => {
    const person = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-12', '09:00'), reactivatedAt: ist('2026-10-12', '09:05') },
      ],
    })
    expect(switchedOnAt(person, '2026-10-12', CAFE)).toBe(true)
  })

  it('hides nothing for an inactive account with no recorded moment', () => {
    const person = employee({ isActive: false, deactivatedAt: null })
    expect(switchedOnAt(person, '2030-01-01', CAFE)).toBe(true)
  })
})

describe('insideClosedBreak', () => {
  it('runs from the deactivation business day to the day before the reactivation one', () => {
    const person = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-12', '15:00'), reactivatedAt: ist('2026-10-20', '10:00') },
      ],
    })
    expect(insideClosedBreak(person, '2026-10-11', CAFE)).toBe(false)
    expect(insideClosedBreak(person, '2026-10-12', CAFE)).toBe(true)
    expect(insideClosedBreak(person, '2026-10-19', CAFE)).toBe(true)
    expect(insideClosedBreak(person, '2026-10-20', CAFE)).toBe(false)
  })
})

describe('staffedIn', () => {
  const read = (person: Parameters<typeof staffedIn>[0], month: string, outletIds = ['cafe']) =>
    staffedIn(person, {
      outlets: OUTLETS,
      outletIds,
      range: monthRange(month),
      today: '2026-12-04',
    })

  it('offers somebody deactivated and never removed only up to their last day', () => {
    expect(read(naresh, '2026-10-01')).toBe(true)
    expect(read(naresh, '2026-11-01')).toBe(false)
    expect(read(naresh, '2026-12-01')).toBe(false)
  })

  it('offers a removed person for the months their ended assignment covered', () => {
    const removed = employee({
      isActive: false,
      deactivatedAt: ist('2026-09-09', '21:00'),
      assignments: [
        {
          id: 'a',
          role: 'biller',
          outletId: 'cafe',
          startedOn: '2026-07-31',
          endedOn: '2026-09-09',
        },
      ],
    })
    expect(read(removed, '2026-08-01')).toBe(true)
    expect(read(removed, '2026-09-01')).toBe(true)
    expect(read(removed, '2026-10-01')).toBe(false)
  })

  it('offers nothing for a month spent wholly inside a closed break', () => {
    const back = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-27', '23:00'), reactivatedAt: ist('2026-12-01', '10:00') },
      ],
    })
    expect(read(back, '2026-10-01')).toBe(true)
    expect(read(back, '2026-11-01')).toBe(false)
    expect(read(back, '2026-12-01')).toBe(true)
  })

  it('does not offer a manager for the outlet they manage', () => {
    const manager = employee({
      assignments: [
        {
          id: 'm',
          role: 'franchise_admin',
          outletId: 'cafe',
          startedOn: '2026-01-01',
          endedOn: null,
        },
      ],
    })
    expect(read(manager, '2026-10-01')).toBe(false)
  })

  it('does not offer somebody whose only assignment is at an unselected outlet', () => {
    const elsewhere = employee({
      assignments: [
        { id: 'o', role: 'employee', outletId: 'other', startedOn: '2026-01-01', endedOn: null },
      ],
    })
    expect(read(elsewhere, '2026-10-01')).toBe(false)
    expect(read(elsewhere, '2026-10-01', ['cafe', 'other'])).toBe(true)
  })

  it('offers an assignment that starts on the last day of the month', () => {
    const late = employee({
      assignments: [
        { id: 'l', role: 'employee', outletId: 'cafe', startedOn: '2026-10-31', endedOn: null },
      ],
    })
    expect(read(late, '2026-10-01')).toBe(true)
    expect(read(late, '2026-09-01')).toBe(false)
  })

  it('does not count a start later this month that has not arrived yet', () => {
    const future = employee({
      assignments: [
        { id: 'f', role: 'employee', outletId: 'cafe', startedOn: '2026-12-10', endedOn: null },
      ],
    })
    expect(read(future, '2026-12-01')).toBe(false)
  })
})

describe('nearestStaffMonth', () => {
  const step = (
    person: Parameters<typeof nearestStaffMonth>[0],
    month: string,
    direction: -1 | 1,
  ) =>
    nearestStaffMonth(person, {
      outlets: OUTLETS,
      outletIds: ['cafe'],
      from: monthRange(month),
      direction,
      today: '2026-12-04',
    })?.from ?? null

  it('has no next month after the last one a deactivated person worked', () => {
    expect(step(naresh, '2026-10-01', 1)).toBeNull()
    expect(step(naresh, '2026-10-01', -1)).toBe('2026-09-01')
  })

  it('has no previous month before the first one they started in', () => {
    expect(step(naresh, '2026-09-01', -1)).toBeNull()
  })

  it('skips a month spent wholly inside a break, both ways', () => {
    const back = employee({
      breaks: [
        { deactivatedAt: ist('2026-10-27', '23:00'), reactivatedAt: ist('2026-12-01', '10:00') },
      ],
    })
    expect(step(back, '2026-10-01', 1)).toBe('2026-12-01')
    expect(step(back, '2026-12-01', -1)).toBe('2026-10-01')
  })

  it('never passes the current month', () => {
    const active = employee()
    expect(step(active, '2026-12-01', 1)).toBeNull()
  })
})

describe('staffMonthList', () => {
  it('runs from this month back to the first staff start, newest first', () => {
    const months = staffMonthList([naresh], ['cafe'], '2026-12-04').map((month) => month.from)
    expect(months).toEqual(['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01'])
  })

  it('holds just this month when nobody was ever staff there', () => {
    expect(staffMonthList([], ['cafe'], '2026-12-04').map((month) => month.from)).toEqual([
      '2026-12-01',
    ])
  })

  it('reads the earliest start across people', () => {
    const early = employee({
      assignments: [
        {
          id: 'e',
          role: 'employee',
          outletId: 'cafe',
          startedOn: '2026-07-15',
          endedOn: '2026-08-01',
        },
      ],
    })
    expect(earliestStaffStart([naresh, early], ['cafe'])).toBe('2026-07-15')
  })
})

describe('splitAtBreaks', () => {
  it('cuts a window at a closed break and at a current deactivation', () => {
    const person = employee({
      isActive: false,
      deactivatedAt: ist('2026-10-27', '23:00'),
      breaks: [
        { deactivatedAt: ist('2026-10-12', '15:00'), reactivatedAt: ist('2026-10-20', '10:00') },
      ],
    })
    expect(
      splitAtBreaks(
        person,
        [{ outletId: 'cafe', startedOn: '2026-09-28', endedOn: null }],
        OUTLETS,
        monthRange('2026-10-01'),
      ),
    ).toEqual([
      { outletId: 'cafe', startedOn: '2026-10-01', endedOn: '2026-10-12' },
      { outletId: 'cafe', startedOn: '2026-10-20', endedOn: '2026-10-27' },
    ])
  })

  it('leaves a window untouched for somebody never switched off', () => {
    expect(
      splitAtBreaks(
        employee(),
        [{ outletId: 'cafe', startedOn: '2026-10-05', endedOn: '2026-10-25' }],
        OUTLETS,
        monthRange('2026-10-01'),
      ),
    ).toEqual([{ outletId: 'cafe', startedOn: '2026-10-05', endedOn: '2026-10-25' }])
  })
})
