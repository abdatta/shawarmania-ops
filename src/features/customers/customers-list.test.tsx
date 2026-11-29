import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import type { DataAdapters } from '@/data-access/adapters'
import { AdaptersContext } from '@/data-access/adapters-context'
import { createMockAdapters } from '@/data-access/mock'
import {
  customerIdForPhone,
  DEMO_MEMBER_CUSTOMER_PHONE,
  DEMO_REGULAR_CUSTOMER_PHONE,
  DEMO_RETURNING_CUSTOMER_PHONE,
} from '@/data-access/mock/fixtures/customers'
import { personaFixtures } from '@/data-access/mock/fixtures/personas'
import { SessionContext } from '@/session/context'
import { deriveSessionScope, type Role, type Session } from '@/session/session'
import { ChangeGatesForTest, describeChangeGate } from '@/test/change-gates'

import { businessDay, rankWords, seenWords, todayBusinessDate, whenWords } from './customer-stats'
import { filterSummary } from './customers-list'
import { CustomersSurface } from './customers-surface'

/**
 * The Customers list (the-customer-list-sorts-filters-and-picks, #86) behind
 * `customer-list-sorts-and-picks`, against the demo adapters.
 */

const MOUMITA = customerIdForPhone(DEMO_REGULAR_CUSTOMER_PHONE)
const RITIKA = customerIdForPhone(DEMO_RETURNING_CUSTOMER_PHONE)
const ARJUN = customerIdForPhone(DEMO_MEMBER_CUSTOMER_PHONE)

beforeAll(() => {
  class Immediate {
    constructor(private readonly run: IntersectionObserverCallback) {}
    observe(target: Element) {
      this.run(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    }
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
    readonly root = null
    readonly rootMargin = ''
    readonly thresholds: readonly number[] = []
  }
  globalThis.IntersectionObserver ??= Immediate as unknown as typeof IntersectionObserver
  class Sized {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver ??= Sized as unknown as typeof ResizeObserver
})

function sessionFor(role: Role): Session {
  const persona = personaFixtures[role]
  return {
    mode: 'demo',
    userId: persona.profile.id,
    assignments: persona.assignments,
    ...deriveSessionScope(persona.assignments),
    displayName: persona.profile.full_name,
    persona,
  }
}

/** Where New campaign would be: it prints the audience it was handed. */
function CampaignArrival() {
  const location = useLocation()
  return <pre data-testid="arrived">{JSON.stringify(location.state)}</pre>
}

function renderPage(
  on: boolean,
  role: Role = 'super_admin',
  adapters: DataAdapters = createMockAdapters(role),
) {
  render(
    <MemoryRouter initialEntries={['/owner/customers']}>
      <SessionContext.Provider value={sessionFor(role)}>
        <AdaptersContext.Provider value={adapters}>
          <ChangeGatesForTest on={{ 'customer-list-sorts-and-picks': on }}>
            <Routes>
              <Route path="/owner/customers" element={<CustomersSurface />} />
              <Route path="/owner/campaigns/new" element={<CampaignArrival />} />
            </Routes>
          </ChangeGatesForTest>
        </AdaptersContext.Provider>
      </SessionContext.Provider>
    </MemoryRouter>,
  )
  return { adapters, user: userEvent.setup() }
}

describeChangeGate('customer-list-sorts-and-picks', (on) => {
  it(
    on ? 'is one list with a search, a Filter and the range it counts' : 'is the tabs and the card',
    async () => {
      renderPage(on)
      if (on) {
        expect(await screen.findByTestId('customer-count')).toHaveTextContent(
          /customers · figures for last 30 days/,
        )
        expect(screen.getByTestId('customer-filter')).toBeInTheDocument()
        expect(screen.queryByTestId('tab-regulars')).not.toBeInTheDocument()
      } else {
        expect(await screen.findByTestId('tab-regulars')).toHaveAttribute('aria-pressed', 'true')
        expect(screen.queryByTestId('customer-filter')).not.toBeInTheDocument()
      }
    },
  )
})

describe('the Customers list', () => {
  it('shows Points and Spent on a row, and what it is sorted by under them', async () => {
    renderPage(true)
    const row = await screen.findByTestId(`customer-${RITIKA}`)
    expect(row).toHaveTextContent(/Points\s*\d+/)
    expect(row).toHaveTextContent(/Spent\s*₹/)
    expect(row).toHaveTextContent(/Seen (today|yesterday|\d+ days ago|\d+ \w+)/)
  })

  it('narrows to gold, offers Gold since only then, and flips a sort with a second tap', async () => {
    const { user } = renderPage(true)
    await screen.findByTestId('customer-count')
    await user.click(screen.getByTestId('customer-filter'))
    const sheet = screen.getByTestId('customer-filter-sheet')
    expect(within(sheet).queryByRole('radio', { name: 'Gold since' })).not.toBeInTheDocument()

    await user.click(
      within(within(sheet).getByRole('region', { name: 'Members' })).getByRole('radio', {
        name: 'Gold',
      }),
    )
    expect(within(sheet).getByRole('radio', { name: 'Gold since' })).toBeInTheDocument()

    await user.click(within(sheet).getByRole('radio', { name: 'Spent' }))
    expect(within(sheet).getByRole('radio', { name: 'Spent, highest first' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('radio', { name: 'Spent, highest first' }))
    expect(within(sheet).getByRole('radio', { name: 'Spent, lowest first' })).toBeInTheDocument()
    await user.click(screen.getByTestId('customer-filter-done'))

    expect(screen.getByTestId('customer-filter-summary')).toHaveTextContent('Gold · Spent, lowest')
    await waitFor(() => {
      expect(screen.getByTestId(`customer-${ARJUN}`)).toBeInTheDocument()
      expect(screen.queryByTestId(`customer-${MOUMITA}`)).not.toBeInTheDocument()
    })
  })

  it('opens a row onto its rank, dishes and bill days, and a dot reads only that day', async () => {
    const { user } = renderPage(true)
    const row = await screen.findByTestId(`customer-${MOUMITA}`)
    await user.click(within(row).getByRole('button', { expanded: false }))
    const opened = await within(row).findByTestId('customer-opened')
    await waitFor(() =>
      expect(within(opened).getAllByText(/^#\d$|^Top \d+%$/).length).toBeGreaterThan(0),
    )
    expect(within(opened).getAllByText(/×\d+/).length).toBeGreaterThan(0)
    const dots = await within(opened).findAllByTestId(/^bill-dot-/)
    await user.click(dots.at(-1)!)
    const day = await within(opened).findByTestId('bill-timeline-open')
    expect(await within(day).findAllByTestId('customer-card-bill')).not.toHaveLength(0)
  })

  it('corrects the name in the header, not in a second copy of it', async () => {
    const { user } = renderPage(true)
    const row = await screen.findByTestId(`customer-${MOUMITA}`)
    await user.click(within(row).getByRole('button', { expanded: false }))
    await user.click(await within(row).findByTestId('customer-edit-name'))
    const box = within(row).getByTestId('customer-rename-input')
    await user.clear(box)
    await user.type(box, 'Moumita Ghosh{Enter}')
    await waitFor(() => expect(row).toHaveTextContent('Moumita Ghosh'))
    expect(within(row).getAllByText('Moumita Ghosh')).toHaveLength(1)
  })

  it('says who gave the gold before it is taken away', async () => {
    const { user } = renderPage(true)
    const row = await screen.findByTestId(`customer-${ARJUN}`)
    await user.click(within(row).getByRole('button', { expanded: false }))
    await user.click(await within(row).findByTestId('customer-revoke'))
    expect(
      await screen.findByText(/Given (at the counter )?by .+\. Gold here ends now/),
    ).toBeInTheDocument()
  })

  it('lets the owner pick customers and hands exactly them to a new campaign', async () => {
    const { user } = renderPage(true)
    await screen.findByTestId('customer-count')
    await user.click(screen.getByTestId('customer-select'))
    const bar = screen.getByTestId('customer-selection-bar')
    expect(within(bar).getByTestId('customer-start-campaign')).toBeDisabled()
    await user.click(within(screen.getByTestId(`customer-${RITIKA}`)).getByRole('checkbox'))
    await user.click(within(screen.getByTestId(`customer-${MOUMITA}`)).getByRole('checkbox'))
    expect(within(bar).getByRole('status')).toHaveTextContent(/^2 of \d+$/)
    await user.click(within(bar).getByTestId('customer-start-campaign'))

    const arrived = JSON.parse((await screen.findByTestId('arrived')).textContent ?? 'null') as {
      audience: { picked: { kind: string; ids: string[] } }
    }
    expect(arrived.audience.picked.kind).toBe('only')
    expect([...arrived.audience.picked.ids].sort()).toEqual([MOUMITA, RITIKA].sort())
  })

  it('offers a manager no picking and no campaign filter', async () => {
    const { user } = renderPage(true, 'franchise_admin')
    await screen.findByTestId('customer-count')
    expect(screen.queryByTestId('customer-select')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('customer-filter'))
    expect(
      within(screen.getByTestId('customer-filter-sheet')).queryByRole('region', {
        name: 'Sent a campaign',
      }),
    ).not.toBeInTheDocument()
  })
})

describe('the words', () => {
  it('says a rank by place in the top nine, then by step, and nothing below half', () => {
    expect(rankWords(1, 300)).toEqual({ words: '#1', top: true })
    expect(rankWords(9, 300)).toEqual({ words: '#9', top: true })
    expect(rankWords(12, 300)).toEqual({ words: 'Top 5%', top: true })
    expect(rankWords(25, 300)).toEqual({ words: 'Top 10%', top: true })
    expect(rankWords(40, 300)).toEqual({ words: 'Top 25%', top: false })
    expect(rankWords(150, 300)).toEqual({ words: 'Top 50%', top: false })
    expect(rankWords(151, 300)).toBeNull()
    expect(rankWords(5, 6)).toEqual({ words: '#5', top: false })
  })

  it('counts "seen" in business days, never hours or calendar days', () => {
    // 01:30 IST on 30 Nov is still the 29th's business day, as the timeline says.
    const oneThirty = new Date('2026-11-29T20:00:00Z')
    const elevenLastNight = '2026-11-29T17:30:00Z'
    expect(whenWords(elevenLastNight, oneThirty)).toBe('Today')
    expect(seenWords(elevenLastNight, oneThirty)).toBe('Seen today')
    expect(todayBusinessDate(oneThirty)).toBe('2026-11-29')
    // After the 04:00 cutover the same visit is yesterday's.
    const fiveAm = new Date('2026-11-29T23:30:00Z')
    expect(whenWords(elevenLastNight, fiveAm)).toBe('Yesterday')
    // Before the cutover a visit still belongs to the day before.
    expect(whenWords('2026-11-26T21:00:00Z', fiveAm)).toBe('4 days ago')
    expect(whenWords('2026-11-19T18:00:00Z', fiveAm)).toBe('19 Nov')
    expect(seenWords(null)).toBe('Not seen yet')
  })

  it('dates a first visit by its business day', () => {
    // 00:30 IST on 14 Nov is the 13th's business day.
    expect(businessDay('2026-11-13T19:00:00Z')).toBe('13 Nov')
    expect(businessDay('2026-11-14T06:00:00Z')).toBe('14 Nov')
    expect(businessDay(null)).toBe('–')
  })

  it('summarises filters as Billing does, the sort last', () => {
    expect(
      filterSummary({
        range: { kind: 'all' },
        sort: 'spent',
        descending: false,
        lastVisit: { kind: 'not_within', days: 30 },
        spentAtLeastPaise: 100_000,
        visits: { kind: 'at_least', count: 5 },
        points: 'has',
        gold: 'gold',
        campaigns: { kind: 'never' },
      }),
    ).toBe(
      'Figures: All time · Visited: Not for 30 days · Spent ₹1,000 or more · 5+ visits · Has points · Gold · Never sent a campaign · Spent, lowest',
    )
  })
})
