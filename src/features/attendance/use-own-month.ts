import { useEffect, useMemo, useState } from 'react'

import { useChangeGate } from '@/change-gates/context'
import { useAdapters, type Tables } from '@/data-access'
import type { AccountBreak, AttendanceRecord } from '@/data-access/adapters'
import { useSession } from '@/session/context'

import { assembleRange, type DateRange, type DayRow } from './attendance-range'
import { splitAtBreaks } from './staff-months'

/**
 * One month of a person's own days, as My attendance reads them
 * (a-check-in-at-the-shop-approves-itself, design D7–D8):
 * the month calendar, and Home's one line about the month so far.
 *
 * One read of `listHistory` for the range, again when the app returns to the
 * foreground and when `nonce` changes (a check-in just landed), and never on a
 * timer.
 */
export function useOwnMonth(
  personId: string | null,
  outlets: readonly Tables<'outlets'>[] | null,
  range: DateRange | null,
  nonce: unknown = null,
): { days: DayRow[] | null; failed: boolean } {
  const session = useSession()
  const { attendance, accounts } = useAdapters()
  const staffMonths = useChangeGate('staff-months')
  // Their own closed breaks, read once (by-staff-follows-the-month, design D2):
  // a day inside one was not theirs, so it reads as nothing rather than absent,
  // the same way By staff reads it. Null until read; a failed read paints the
  // month as it was before the change rather than not at all.
  const [breaks, setBreaks] = useState<readonly AccountBreak[] | null>(null)
  const [records, setRecords] = useState<{ key: string; rows: AttendanceRecord[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [visible, setVisible] = useState(0)
  const key = personId && range ? `${personId}:${range.from}:${range.to}` : ''

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setVisible((count) => count + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  useEffect(() => {
    if (!staffMonths || !personId) return
    let active = true
    void accounts
      .listOwnBreaks()
      .then((rows) => {
        if (active) setBreaks(rows)
      })
      .catch(() => {
        if (active) setBreaks([])
      })
    return () => {
      active = false
    }
  }, [accounts, staffMonths, personId])

  useEffect(() => {
    if (!personId || !range) return
    let active = true
    void attendance
      .listHistory(personId, range.from, range.to)
      .then((rows) => {
        if (!active) return
        setFailed(false)
        setRecords({ key: `${personId}:${range.from}:${range.to}`, rows })
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [attendance, personId, range, visible, nonce])

  const days = useMemo(() => {
    if (!outlets || !range || !records || records.key !== key) return null
    if (staffMonths && breaks === null) return null
    // The session's own assignments, so a range reaching before they were
    // hired paints nothing there.
    const windows = session.assignments
      .filter((assignment) => assignment.outletId !== null)
      .map(({ outletId, startedOn, endedOn }) => ({
        outletId: outletId as string,
        startedOn,
        endedOn,
      }))
    return assembleRange({
      records: records.rows,
      outlets,
      range,
      // Signed in, so switched on now: only the closed breaks cut the month.
      windows:
        staffMonths && breaks !== null
          ? splitAtBreaks({ isActive: true, deactivatedAt: null, breaks }, windows, outlets, range)
          : windows,
    })
  }, [key, outlets, range, records, session.assignments, staffMonths, breaks])

  return { days, failed }
}
