import { describe, expect, it } from 'vitest'

import { instantOnBusinessDay, resolveBusinessDate, shiftBusinessDate } from '@/domain'
import { monthRange, shiftMonthRange } from '@/features/attendance/attendance-range'
import { staffedIn } from '@/features/attendance/staff-months'

import { createDemoAccounts, createMockAccountsAdapter } from '../accounts'
import { DEMO_DEACTIVATED_BILLER_ACCOUNT_ID } from './accounts'
import { OUTLET_KALYANI_ID, outletFixtures } from './outlets'
import {
  DEMO_BACK_THIS_MONTH_ID,
  DEMO_GONE_LAST_MONTH_ID,
  DEMO_NEW_JOINER_ID,
  staffMonthsWalkthrough,
} from './staff-months'

/**
 * The staff-months walkthrough reads the same on any day of the month
 * (by-staff-follows-the-month, design D8), and the mock's Reactivate keeps the
 * break it closes, as `account_set_active_v2` will (design D6).
 */

const KALYANI = outletFixtures.find((outlet) => outlet.id === OUTLET_KALYANI_ID)!
const OUTLETS = [KALYANI]
const IDS = [OUTLET_KALYANI_ID]

describe.each(['2026-12-01', '2026-12-02', '2026-12-15', '2026-12-31', '2027-03-01'])(
  'the walkthrough on %s',
  (today) => {
    const now = new Date(instantOnBusinessDay(today, '12:00', KALYANI.business_day_cutover))
    const walk = staffMonthsWalkthrough(today, now)
    const thisMonth = monthRange(today)
    const lastMonth = shiftMonthRange(thisMonth, -1)
    const twoBack = shiftMonthRange(thisMonth, -2)

    const person = (id: string) => ({
      isActive: walk.deactivatedAt[id] === undefined,
      deactivatedAt: walk.deactivatedAt[id] ?? null,
      breaks: walk.breaks[id] ?? [],
      assignments: walk.assignments[id] ?? [],
    })
    const offered = (id: string, range: typeof thisMonth) =>
      staffedIn(person(id), { outlets: OUTLETS, outletIds: IDS, range, today })

    it('puts nothing after now, and no seed on today or before a start', () => {
      for (const at of Object.values(walk.deactivatedAt)) {
        expect(Date.parse(at)).toBeLessThanOrEqual(now.getTime())
      }
      for (const list of Object.values(walk.breaks)) {
        for (const gap of list) {
          expect(gap.deactivatedAt < gap.reactivatedAt).toBe(true)
          expect(Date.parse(gap.reactivatedAt)).toBeLessThanOrEqual(now.getTime())
        }
      }
      for (const seed of walk.seeds) {
        expect(seed.daysAgo).toBeGreaterThan(0)
        const date = shiftBusinessDate(today, -seed.daysAgo)
        const start = walk.assignments[seed.personId]![0]!.startedOn
        expect(date >= start).toBe(true)
      }
    })

    it('offers the person gone last month there, and not this month (case 1)', () => {
      const gone = resolveBusinessDate(
        walk.deactivatedAt[DEMO_GONE_LAST_MONTH_ID]!,
        KALYANI.business_day_cutover,
      )
      expect(gone >= lastMonth.from && gone <= lastMonth.to).toBe(true)
      expect(offered(DEMO_GONE_LAST_MONTH_ID, lastMonth)).toBe(true)
      expect(offered(DEMO_GONE_LAST_MONTH_ID, thisMonth)).toBe(false)
    })

    it('offers the returner two months back and this month, never last month (case 4)', () => {
      expect(offered(DEMO_BACK_THIS_MONTH_ID, twoBack)).toBe(true)
      expect(offered(DEMO_BACK_THIS_MONTH_ID, lastMonth)).toBe(false)
      expect(offered(DEMO_BACK_THIS_MONTH_ID, thisMonth)).toBe(true)
    })

    it('offers the new joiner this month only (case 9)', () => {
      expect(offered(DEMO_NEW_JOINER_ID, thisMonth)).toBe(true)
      expect(offered(DEMO_NEW_JOINER_ID, lastMonth)).toBe(false)
    })
  },
)

describe('the mock Reactivate', () => {
  it('keeps the break it closes, and adds none for an account never switched off', async () => {
    const accounts = createDemoAccounts()
    const adapter = createMockAccountsAdapter(accounts)
    const before = (await adapter.listRoster()).find(
      (row) => row.id === DEMO_DEACTIVATED_BILLER_ACCOUNT_ID,
    )!
    expect(before.isActive).toBe(false)
    expect(before.breaks).toBeUndefined()

    await adapter.setActive(DEMO_DEACTIVATED_BILLER_ACCOUNT_ID, true)

    const after = (await adapter.listRoster()).find(
      (row) => row.id === DEMO_DEACTIVATED_BILLER_ACCOUNT_ID,
    )!
    expect(after.isActive).toBe(true)
    expect(after.deactivatedAt).toBeNull()
    expect(after.breaks).toHaveLength(1)
    expect(after.breaks![0]!.deactivatedAt).toBe(before.deactivatedAt)
    expect(Date.parse(after.breaks![0]!.reactivatedAt)).toBeGreaterThanOrEqual(
      Date.parse(before.deactivatedAt!),
    )

    // Reactivating an active account closes nothing.
    await adapter.setActive(DEMO_DEACTIVATED_BILLER_ACCOUNT_ID, true)
    const again = (await adapter.listRoster()).find(
      (row) => row.id === DEMO_DEACTIVATED_BILLER_ACCOUNT_ID,
    )!
    expect(again.breaks).toHaveLength(1)
  })
})
