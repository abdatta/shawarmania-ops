import type { Tables } from '@/data-access'
import { isStaffRole, switchedOnAt, type RosterPerson } from '@/data-access/adapters'
import { shiftBusinessDate } from '@/domain'

import {
  monthRange,
  shiftMonthRange,
  type AssignmentWindow,
  type DateRange,
} from './attendance-range'

/**
 * Who By staff offers, and where its arrows go, once the month decides it
 * (by-staff-follows-the-month, design D2, D4). Pure, and asked only with
 * `staff-months` on: the off path offers whoever holds a live staff assignment
 * and steps a month at a time, as it always has.
 *
 * A person's day at an outlet is theirs when a staff assignment there covers it
 * and their account was switched on at that day's deadline (`switchedOnAt`). A
 * month offers them when it holds one such day at a selected outlet, up to
 * today. Everything below is that one question, asked of a different span.
 */

type Person = Pick<RosterPerson, 'isActive' | 'deactivatedAt' | 'breaks' | 'assignments'>

/** The outlet facts a day's question needs. */
export type StaffOutlet = Pick<
  Tables<'outlets'>,
  'id' | 'arrival_deadline' | 'business_day_cutover'
>

function eachDay(from: string, to: string, visit: (date: string) => boolean | void): void {
  for (let date = from, guard = 0; date <= to && guard < 400; guard += 1) {
    if (visit(date) === true) return
    date = shiftBusinessDate(date, 1)
  }
}

/** Was this one of the person's staff days at one of these outlets? */
function staffDayAt(
  person: Person,
  date: string,
  outlets: readonly StaffOutlet[],
  outletIds: readonly string[],
): boolean {
  return person.assignments.some((assignment) => {
    if (assignment.outletId === null || !outletIds.includes(assignment.outletId)) return false
    if (!isStaffRole(assignment.role)) return false
    if (date < assignment.startedOn) return false
    if (assignment.endedOn !== null && date > assignment.endedOn) return false
    const outlet = outlets.find((candidate) => candidate.id === assignment.outletId)
    return outlet !== undefined && switchedOnAt(person, date, outlet)
  })
}

/**
 * Does this month (up to today) hold at least one of the person's staff days at
 * a selected outlet? The picker's whole question.
 */
export function staffedIn(
  person: Person,
  {
    outlets,
    outletIds,
    range,
    today,
  }: {
    outlets: readonly StaffOutlet[]
    outletIds: readonly string[]
    range: DateRange
    today: string
  },
): boolean {
  const last = range.to < today ? range.to : today
  let found = false
  eachDay(range.from, last, (date) => {
    found = staffDayAt(person, date, outlets, outletIds)
    return found
  })
  return found
}

/** The first day any of these people started as staff at one of these outlets. */
export function earliestStaffStart(
  people: readonly Person[],
  outletIds: readonly string[],
): string | null {
  let earliest: string | null = null
  for (const person of people) {
    for (const assignment of person.assignments) {
      if (assignment.outletId === null || !outletIds.includes(assignment.outletId)) continue
      if (!isStaffRole(assignment.role)) continue
      if (earliest === null || assignment.startedOn < earliest) earliest = assignment.startedOn
    }
  }
  return earliest
}

/**
 * The person's nearest earlier (`-1`) or later (`1`) month that offers them,
 * skipping every month that does not, or null where there is none (design D4).
 * Bounded below by their own earliest staff start and above by this month.
 */
export function nearestStaffMonth(
  person: Person,
  {
    outlets,
    outletIds,
    from,
    direction,
    today,
  }: {
    outlets: readonly StaffOutlet[]
    outletIds: readonly string[]
    from: DateRange
    direction: -1 | 1
    today: string
  },
): DateRange | null {
  const start = earliestStaffStart([person], outletIds)
  if (start === null) return null
  const floor = monthRange(start).from
  const ceiling = monthRange(today).from
  for (
    let month = shiftMonthRange(from, direction);
    month.from >= floor && month.from <= ceiling;
    month = shiftMonthRange(month, direction)
  ) {
    if (staffedIn(person, { outlets, outletIds, range: month, today })) return month
  }
  return null
}

/**
 * Every month the month list offers, newest first: this month back to the month
 * the first of these people started as staff at a selected outlet (design D4).
 */
export function staffMonthList(
  people: readonly Person[],
  outletIds: readonly string[],
  today: string,
): DateRange[] {
  const current = monthRange(today)
  const start = earliestStaffStart(people, outletIds)
  if (start === null) return [current]
  const floor = monthRange(start).from
  const months: DateRange[] = []
  for (
    let month = current;
    month.from >= floor && months.length < 600;
    month = shiftMonthRange(month, -1)
  ) {
    months.push(month)
  }
  return months
}

/**
 * Assignment windows cut at the days the account was not switched on, within
 * the range read, so a break is outside every window and never paints absent
 * (design D2). Each window keeps its own outlet's deadline. Days outside the
 * range are dropped: the calendar walks the range and nothing else.
 */
export function splitAtBreaks(
  person: Pick<RosterPerson, 'isActive' | 'deactivatedAt' | 'breaks'>,
  windows: readonly AssignmentWindow[],
  outlets: readonly StaffOutlet[],
  range: DateRange,
): AssignmentWindow[] {
  const pieces: AssignmentWindow[] = []
  for (const window of windows) {
    const outlet = outlets.find((candidate) => candidate.id === window.outletId)
    if (!outlet) {
      // An outlet this reader cannot place paints nothing anyway; keep the
      // window as it was so a recorded row there still reads.
      pieces.push(window)
      continue
    }
    const from = window.startedOn > range.from ? window.startedOn : range.from
    const to = window.endedOn === null || window.endedOn > range.to ? range.to : window.endedOn
    let open: string | null = null
    let previous: string | null = null
    eachDay(from, to, (date) => {
      const on = switchedOnAt(person, date, outlet)
      if (on && open === null) open = date
      if (!on && open !== null) {
        pieces.push({ outletId: window.outletId, startedOn: open, endedOn: previous })
        open = null
      }
      previous = date
    })
    if (open !== null) pieces.push({ outletId: window.outletId, startedOn: open, endedOn: to })
  }
  return pieces
}
