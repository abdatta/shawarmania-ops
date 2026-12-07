import type { AccountBreak, Assignment } from '@/data-access/adapters'
import { instantOnBusinessDay, shiftBusinessDate } from '@/domain'

import type { Tables } from '../../database.types'
import type { AttendanceSeed } from './attendance'
import { OUTLET_KALYANI_ID, outletFixtures } from './outlets'
import { DEMO_MANAGER_ID, DEMO_STAFF_ID } from './personas'

/**
 * The staff-months walkthrough (by-staff-follows-the-month, design D8): one
 * Kalyani employee per case the owner tries in the demo, with their breaks,
 * their deactivation and a believable run of days.
 *
 * Only the demo root asks for it (`createDemoData({ staffMonthsWalkthrough })`),
 * as the delivery walkthrough is asked for, so every test that does not keeps
 * the people, counts and months it always had.
 *
 * **Dated from the demo's business today**, never from fixed dates, so the
 * walkthrough reads the same any day: "last month on the 20th" is always last
 * month. A moment that would land after now is pulled back to now, and a day
 * past a month's end is pulled back to its last day.
 */

const KALYANI = outletFixtures.find((outlet) => outlet.id === OUTLET_KALYANI_ID)!
const CUTOVER = KALYANI.business_day_cutover
const CREATED_AT = '2026-07-26T00:00:00+00:00'

/** Kalyani's counter, as the attendance seeds read it. */
const AT_COUNTER = { latitude: 22.97505, longitude: 88.4346, accuracyMetres: 14 }

export const DEMO_GONE_LAST_MONTH_ID = 'd1000000-0000-4000-c000-000000000001'
export const DEMO_BACK_THIS_MONTH_ID = 'd1000000-0000-4000-c000-000000000002'
export const DEMO_WEEK_OFF_ID = 'd1000000-0000-4000-c000-000000000003'
export const DEMO_LATE_RETURN_ID = 'd1000000-0000-4000-c000-000000000004'
export const DEMO_QUICK_UNDO_ID = 'd1000000-0000-4000-c000-000000000005'
export const DEMO_NEW_JOINER_ID = 'd1000000-0000-4000-c000-000000000006'

const pad = (value: number) => String(value).padStart(2, '0')

/** Day `day` of the month `monthsAgo` back from `today`, kept inside that month and not after today. */
export function monthDay(today: string, monthsAgo: number, day: number): string {
  const [year, month] = today.split('-').map(Number) as [number, number]
  const first = new Date(Date.UTC(year, month - 1 - monthsAgo, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const date = `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(day, last))}`
  return date > today ? today : date
}

/** Whole days from `date` back to `today`. */
function daysBack(today: string, date: string): number {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000,
  )
}

/** An IST time on a Kalyani business day, as an instant, never later than now. */
function at(day: string, time: string, now: Date): string {
  return new Date(
    Math.min(now.getTime(), Date.parse(instantOnBusinessDay(day, time, CUTOVER))),
  ).toISOString()
}

function profile(id: string, fullName: string, roleTitle: string, isActive = true) {
  return {
    id,
    full_name: fullName,
    phone: null,
    is_active: isActive,
    deactivated_at: null,
    role_title: roleTitle,
    created_at: CREATED_AT,
  } satisfies Tables<'profiles'>
}

function kalyaniEmployee(id: string, startedOn: string): Assignment[] {
  return [
    {
      id: `da000000-0000-4000-c000-${id.slice(-12)}`,
      role: 'employee',
      outletId: OUTLET_KALYANI_ID,
      startedOn,
      endedOn: null,
    },
  ]
}

export interface StaffMonthsWalkthrough {
  profiles: Tables<'profiles'>[]
  assignments: Record<string, Assignment[]>
  /** The current deactivation of anybody switched off now. */
  deactivatedAt: Record<string, string>
  /** Closed breaks, by person, the persona included. */
  breaks: Record<string, AccountBreak[]>
  /** Their days, as ordinary attendance seeds, `daysAgo` from `today`. */
  seeds: AttendanceSeed[]
}

/**
 * The walkthrough, built for one business today. `now` is the demo's clock;
 * nothing it returns is later than it.
 */
export function staffMonthsWalkthrough(
  today: string,
  now: Date = new Date(),
): StaffMonthsWalkthrough {
  const twoMonthsBack = monthDay(today, 2, 1)
  const yesterday = shiftBusinessDate(today, -1)

  /** Present at the counter, approved by the fence, on every day in `from..to` not skipped. */
  const presentDays = (
    personId: string,
    from: string,
    to: string,
    skip: (date: string) => boolean = () => false,
  ): AttendanceSeed[] => {
    const seeds: AttendanceSeed[] = []
    for (let date = from, guard = 0; date <= to && guard < 200; guard += 1) {
      // A believable month: the odd day missed, so absent still means something.
      const dayOfMonth = Number(date.slice(8))
      if (!skip(date) && dayOfMonth % 9 !== 0) {
        seeds.push({
          personId,
          outletId: OUTLET_KALYANI_ID,
          daysAgo: daysBack(today, date),
          status: 'present',
          checkIn: { time: `09:${pad(10 + (dayOfMonth % 40))}`, ...AT_COUNTER },
          autoApproved: true,
        })
      }
      date = shiftBusinessDate(date, 1)
    }
    return seeds
  }

  const between = (from: string, to: string) => (date: string) => date >= from && date <= to

  // 1. Deactivated last month on the 20th at 23:00 and never removed: Naresh.
  const goneOn = monthDay(today, 1, 20)
  // 4. Away from the 2nd of two months back until 10:00 on the 1st of this month.
  const backAwayFrom = monthDay(today, 2, 2)
  const backOn = monthDay(today, 0, 1)
  // 5. A week off last month, 15:00 on the 10th to 10:00 on the 17th, and one
  //    manual arrival recorded inside it (case 8).
  const weekFrom = monthDay(today, 1, 10)
  const weekTo = monthDay(today, 1, 17)
  const manualDay = monthDay(today, 1, 13)
  // 6. Back at 15:00, after the deadline: that day is not theirs.
  const lateFrom = monthDay(today, 1, 5)
  const lateTo = monthDay(today, 1, 12)
  // 7. Switched off and on again within five minutes, before the deadline.
  const undoDay = monthDay(today, 1, 8)
  // 9. Started on the 2nd of this month, or today if that is later.
  const joinedOn = monthDay(today, 0, 2)
  // 13. The Staff persona's own short break, so My attendance shows one.
  const staffFrom = shiftBusinessDate(today, -16)
  const staffTo = shiftBusinessDate(today, -14)

  const breaks: Record<string, AccountBreak[]> = {
    [DEMO_BACK_THIS_MONTH_ID]: [
      { deactivatedAt: at(backAwayFrom, '15:00', now), reactivatedAt: at(backOn, '10:00', now) },
    ],
    [DEMO_WEEK_OFF_ID]: [
      { deactivatedAt: at(weekFrom, '15:00', now), reactivatedAt: at(weekTo, '10:00', now) },
    ],
    [DEMO_LATE_RETURN_ID]: [
      { deactivatedAt: at(lateFrom, '15:00', now), reactivatedAt: at(lateTo, '15:00', now) },
    ],
    [DEMO_QUICK_UNDO_ID]: [
      { deactivatedAt: at(undoDay, '09:00', now), reactivatedAt: at(undoDay, '09:05', now) },
    ],
    [DEMO_STAFF_ID]: [
      { deactivatedAt: at(staffFrom, '15:00', now), reactivatedAt: at(staffTo, '10:00', now) },
    ],
  }
  // A break that has not begun yet (early in a month) is no break at all.
  for (const [personId, list] of Object.entries(breaks)) {
    breaks[personId] = list.filter((gap) => gap.deactivatedAt < gap.reactivatedAt)
  }

  return {
    profiles: [
      profile(DEMO_GONE_LAST_MONTH_ID, 'Demo Gone Last Month', 'Grill', false),
      profile(DEMO_BACK_THIS_MONTH_ID, 'Demo Back This Month', 'Prep'),
      profile(DEMO_WEEK_OFF_ID, 'Demo Week Off', 'Counter staff'),
      profile(DEMO_LATE_RETURN_ID, 'Demo Late Return', 'Prep'),
      profile(DEMO_QUICK_UNDO_ID, 'Demo Quick Undo', 'Runner'),
      profile(DEMO_NEW_JOINER_ID, 'Demo New Joiner', 'Counter staff'),
    ],
    assignments: {
      [DEMO_GONE_LAST_MONTH_ID]: kalyaniEmployee(DEMO_GONE_LAST_MONTH_ID, twoMonthsBack),
      [DEMO_BACK_THIS_MONTH_ID]: kalyaniEmployee(DEMO_BACK_THIS_MONTH_ID, twoMonthsBack),
      [DEMO_WEEK_OFF_ID]: kalyaniEmployee(DEMO_WEEK_OFF_ID, twoMonthsBack),
      [DEMO_LATE_RETURN_ID]: kalyaniEmployee(DEMO_LATE_RETURN_ID, twoMonthsBack),
      [DEMO_QUICK_UNDO_ID]: kalyaniEmployee(DEMO_QUICK_UNDO_ID, twoMonthsBack),
      [DEMO_NEW_JOINER_ID]: kalyaniEmployee(DEMO_NEW_JOINER_ID, joinedOn),
    },
    deactivatedAt: { [DEMO_GONE_LAST_MONTH_ID]: at(goneOn, '23:00', now) },
    breaks,
    seeds: [
      ...presentDays(
        DEMO_GONE_LAST_MONTH_ID,
        twoMonthsBack,
        goneOn < yesterday ? goneOn : yesterday,
      ),
      ...presentDays(
        DEMO_BACK_THIS_MONTH_ID,
        twoMonthsBack,
        yesterday,
        (date) => date > backAwayFrom && date < backOn,
      ),
      ...presentDays(
        DEMO_WEEK_OFF_ID,
        twoMonthsBack,
        yesterday,
        (date) => date > weekFrom && date < weekTo,
      ),
      {
        personId: DEMO_WEEK_OFF_ID,
        outletId: OUTLET_KALYANI_ID,
        daysAgo: daysBack(today, manualDay),
        status: 'present' as const,
        checkIn: {
          time: '11:00',
          manual: { byId: DEMO_MANAGER_ID, byName: 'Demo Manager' },
        },
      },
      ...presentDays(DEMO_LATE_RETURN_ID, twoMonthsBack, yesterday, (date) =>
        between(shiftBusinessDate(lateFrom, 1), lateTo)(date),
      ),
      ...presentDays(DEMO_QUICK_UNDO_ID, twoMonthsBack, yesterday, (date) => date === undoDay),
      ...presentDays(DEMO_NEW_JOINER_ID, joinedOn, yesterday),
    ].filter((seed) => seed.daysAgo > 0),
  }
}
