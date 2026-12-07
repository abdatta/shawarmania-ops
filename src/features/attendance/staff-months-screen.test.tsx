import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdaptersContext } from '@/data-access/adapters-context'
import { createDemoData, createMockAdapters, DEMO_PREP_COOK_ACCOUNT_ID } from '@/data-access/mock'
import {
  DEMO_BACK_THIS_MONTH_ID,
  DEMO_GONE_LAST_MONTH_ID,
  DEMO_NEW_JOINER_ID,
  DEMO_WEEK_OFF_ID,
} from '@/data-access/mock/fixtures/staff-months'
import { personaFixtures } from '@/data-access/mock/fixtures/personas'
import { resolveBusinessDate } from '@/domain'
import { SessionContext } from '@/session/context'
import type { Session } from '@/session/session'
import { deriveSessionScope } from '@/session/session'
import { ChangeGatesForTest, describeChangeGate } from '@/test/change-gates'

import { monthRange, shiftMonthRange } from './attendance-range'
import { OutletAttendance } from './outlet-attendance'

/**
 * By staff with `staff-months` (by-staff-follows-the-month, design D2, D4).
 *
 * The walkthrough's "Demo Gone Last Month" was deactivated on the 20th of last
 * month and never removed, so a live staff assignment still names him: the
 * case that started this change. Off, he is offered in this month as he always
 * was; on, only in the months he worked, and his arrows stop at his last one.
 */

const managerSession: Session = {
  mode: 'demo',
  userId: personaFixtures.franchise_admin.profile.id,
  assignments: personaFixtures.franchise_admin.assignments,
  ...deriveSessionScope(personaFixtures.franchise_admin.assignments),
  displayName: personaFixtures.franchise_admin.profile.full_name,
  persona: personaFixtures.franchise_admin,
}

beforeEach(() => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: vi.fn(), watchPosition: vi.fn(), clearWatch: vi.fn() },
  })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation')
})

function show(on: boolean) {
  const adapters = createMockAdapters(
    'franchise_admin',
    createDemoData({ staffMonthsWalkthrough: true }),
  )
  render(
    <ChangeGatesForTest on={{ 'staff-months': on }}>
      <MemoryRouter>
        <SessionContext.Provider value={managerSession}>
          <AdaptersContext.Provider value={adapters}>
            <OutletAttendance />
          </AdaptersContext.Provider>
        </SessionContext.Provider>
      </MemoryRouter>
    </ChangeGatesForTest>,
  )
}

function offered(picker: HTMLElement): string[] {
  return within(picker)
    .getAllByRole('option')
    .map((option) => (option as HTMLOptionElement).value)
}

describeChangeGate('staff-months', (on) => {
  it(
    on
      ? 'offers a deactivated person only in the months they worked, and stops their arrows there'
      : 'offers whoever holds a live staff assignment, whatever the month',
    async () => {
      const user = userEvent.setup()
      show(on)
      await user.click(await screen.findByTestId('axis-staff'))
      const picker = await screen.findByTestId('person-picker')

      if (!on) {
        expect(offered(picker)).toContain(DEMO_GONE_LAST_MONTH_ID)
        // The label is a plain caption, not a month list.
        expect(screen.getByTestId('range-label').tagName).toBe('SPAN')
        return
      }

      expect(offered(picker)).not.toContain(DEMO_GONE_LAST_MONTH_ID)

      // The month name opens a year of months; last month may sit in last year.
      const today = resolveBusinessDate(new Date(), '04:00:00')
      const last = shiftMonthRange(monthRange(today), -1)
      const lastLabel = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        month: 'long',
        year: 'numeric',
      }).format(new Date(`${last.from}T00:00:00Z`))
      // The picker follows the person shown, so show one who worked last month.
      await user.selectOptions(picker, personaFixtures.employee.profile.id)
      await user.click(screen.getByTestId('range-label'))
      const months = await screen.findByTestId('month-picker')
      if (last.from.slice(0, 4) !== today.slice(0, 4)) {
        await user.click(within(months).getByRole('button', { name: 'Previous year' }))
      }
      await user.click(within(months).getByRole('button', { name: lastLabel }))

      await waitFor(() =>
        expect(offered(screen.getByTestId('person-picker'))).toContain(DEMO_GONE_LAST_MONTH_ID),
      )
      await user.selectOptions(screen.getByTestId('person-picker'), DEMO_GONE_LAST_MONTH_ID)
      // Last month was his last: nothing later offers him.
      expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Previous month' })).toBeEnabled()

      // His picker greys out this month, which he did not work. Early in a
      // year it is in a year that holds none of his months, so that year is
      // not offered at all.
      await user.click(screen.getByTestId('range-label'))
      const his = await screen.findByTestId('month-picker')
      if (last.from.slice(0, 4) !== today.slice(0, 4)) {
        expect(within(his).getByRole('button', { name: 'Next year' })).toBeDisabled()
        return
      }
      const thisLabel = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        month: 'long',
        year: 'numeric',
      }).format(new Date(`${monthRange(today).from}T00:00:00Z`))
      expect(within(his).getByRole('button', { name: thisLabel })).toBeDisabled()
    },
  )
})

describe('By staff with staff-months on, through the walkthrough', () => {
  const today = () => resolveBusinessDate(new Date(), '04:00:00')
  const label = (from: string) =>
    new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
      new Date(`${from}T00:00:00Z`),
    )

  async function open(personId: string) {
    const user = userEvent.setup()
    show(true)
    await user.click(await screen.findByTestId('axis-staff'))
    await user.selectOptions(await screen.findByTestId('person-picker'), personId)
    await screen.findByTestId('attendance-calendar')
    return user
  }

  it('steps a returner from this month straight back over the month away (case 4)', async () => {
    const user = await open(DEMO_BACK_THIS_MONTH_ID)
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    const twoBack = shiftMonthRange(monthRange(today()), -2)
    await waitFor(() =>
      expect(screen.getByTestId('range-label')).toHaveTextContent(label(twoBack.from)),
    )
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled()

    // And her picker greys out the month she was away.
    await user.click(screen.getByTestId('range-label'))
    const picker = await screen.findByTestId('month-picker')
    const away = shiftMonthRange(monthRange(today()), -1)
    if (away.from.slice(0, 4) === twoBack.from.slice(0, 4)) {
      expect(within(picker).getByRole('button', { name: label(away.from) })).toBeDisabled()
    }
  })

  it('leaves a week off blank, and still shows the arrival recorded inside it (cases 5, 8)', async () => {
    const user = await open(DEMO_WEEK_OFF_ID)
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    const last = shiftMonthRange(monthRange(today()), -1)
    await waitFor(() =>
      expect(screen.getByTestId('range-label')).toHaveTextContent(label(last.from)),
    )
    const day = (n: number) => `${last.from.slice(0, 8)}${String(n).padStart(2, '0')}`

    await waitFor(() =>
      expect(screen.getByTestId(`calendar-day-${day(10)}`)).toHaveAttribute('data-mark', 'present'),
    )
    for (const n of [11, 12, 14, 15, 16]) {
      expect(screen.queryByTestId(`calendar-day-${day(n)}`)).not.toBeInTheDocument()
    }
    expect(screen.getByTestId(`calendar-day-${day(13)}`)).toHaveAttribute('data-mark', 'present')
    expect(screen.getByTestId(`calendar-day-${day(17)}`)).toHaveAttribute('data-mark', 'present')
  })

  it('offers a new joiner this month only, with nowhere for the arrows to go (case 9)', async () => {
    await open(DEMO_NEW_JOINER_ID)
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
  })

  it('offers somebody switched off today in the days before it (case 2)', async () => {
    if (today().endsWith('-01')) return // Their only day this month is today.
    const user = userEvent.setup()
    show(true)
    await user.click(await screen.findByTestId('axis-staff'))
    expect(offered(await screen.findByTestId('person-picker'))).toContain(DEMO_PREP_COOK_ACCOUNT_ID)
  })
})
