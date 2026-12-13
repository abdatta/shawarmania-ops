import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { MemoryRouter, Route, Routes } from 'react-router'

import type { AggregatorSyncHealth } from '@/data-access/adapters'
import { AdaptersContext } from '@/data-access/adapters-context'
import { createMockAdapters } from '@/data-access/mock'
import { OUTLET_KALYANI_ID } from '@/data-access/mock/fixtures/outlets'
import { SessionContext } from '@/session/context'
import { ChangeGatesForTest, describeChangeGate } from '@/test/change-gates'
import { chooseOutlet } from '@/test/outlet-scope'
import { demoSessionFor } from '@/test/session'

import { DeliverySyncSurface } from './delivery-sync-surface'

/**
 * The Zomato page's sign-in-due card (#88, design D5).
 *
 * Kalyani is the demo's healthy outlet, so nothing else asks for the owner
 * there. Its health is patched to a sign-in of a chosen age, Hyperpure to a
 * healthy session, and the card is looked for with the gate off and on.
 */

const DAY = 24 * 60 * 60_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString()

async function renderWith(on: boolean, patch: Partial<AggregatorSyncHealth>) {
  const adapters = createMockAdapters('super_admin')
  const real = adapters.aggregatorSync.getHealth
  const getHealth = vi.fn(
    async (outletId: string, _options?: { signInDue?: boolean }) =>
      ({
        ...(await real(outletId)),
        lastOutcome: 'ok',
        running: false,
        hasSession: true,
        signIn: null,
        awaitingOneTimePassword: null,
        ...patch,
      }) as AggregatorSyncHealth,
  )
  adapters.aggregatorSync.getHealth = getHealth
  const countNeedsOwner = vi.spyOn(adapters.aggregatorSync, 'countNeedsOwner')
  const swiggyCount = vi.spyOn(adapters.swiggySync, 'countNeedsOwner')
  adapters.aggregatorSync.listEvents = async () => []
  adapters.aggregatorSync.getHyperpureHealth = async () => ({
    lastRunAt: daysAgo(0.1),
    lastOutcome: 'ok',
    running: false,
    hasSession: true,
    sessionExpiresAt: daysAgo(-1),
    readsPerDay: 4,
  })
  const requestReconnect = vi
    .spyOn(adapters.aggregatorSync, 'requestReconnect')
    .mockResolvedValue({ outcome: 'dispatched' })
  render(
    <MemoryRouter initialEntries={['/demo/owner/ledger/delivery/zomato']}>
      <ChangeGatesForTest on={{ 'zomato-sign-in-due': on }}>
        <SessionContext.Provider value={demoSessionFor('super_admin')}>
          <AdaptersContext.Provider value={adapters}>
            <Routes>
              <Route
                path="/demo/owner/ledger/delivery/:channel"
                element={<DeliverySyncSurface />}
              />
            </Routes>
          </AdaptersContext.Provider>
        </SessionContext.Provider>
      </ChangeGatesForTest>
    </MemoryRouter>,
  )
  await chooseOutlet(OUTLET_KALYANI_ID)
  await screen.findByText(/what has happened/i)
  return { getHealth, requestReconnect, countNeedsOwner, swiggyCount }
}

describeChangeGate('zomato-sign-in-due', (on) => {
  it(
    on ? 'asks for the health with the sign-in date' : 'asks for the health as before',
    async () => {
      const { getHealth } = await renderWith(on, { signedInAt: daysAgo(10) })
      await waitFor(() => expect(getHealth).toHaveBeenCalled())
      for (const call of getHealth.mock.calls) {
        if (on) expect(call[1]).toEqual({ signInDue: true })
        else expect(call).toHaveLength(1)
      }
    },
  )

  it(on ? 'shows the card five days before the end' : 'shows no card at any age', async () => {
    await renderWith(on, { signedInAt: daysAgo(25.01) })
    if (on) {
      const card = await screen.findByTestId('sign-in-due-zomato')
      expect(card).toHaveTextContent('Sign in again')
      expect(screen.getByText(/^Zomato signs you out in [45] days$/)).toBeInTheDocument()
    } else {
      expect(screen.queryByTestId('sign-in-due-zomato')).not.toBeInTheDocument()
    }
  })

  it(
    on ? 'counts Zomato’s badge with the sign-in rule' : 'counts the badge as before',
    async () => {
      const { countNeedsOwner, swiggyCount } = await renderWith(on, { signedInAt: daysAgo(10) })
      await waitFor(() => expect(countNeedsOwner).toHaveBeenCalled())
      for (const call of countNeedsOwner.mock.calls) {
        if (on) expect(call).toEqual([{ signInDue: true }])
        else expect(call).toEqual([])
      }
      // Swiggy's count never carries it.
      for (const call of swiggyCount.mock.calls) expect(call).toEqual([])
    },
  )

  it('shows nothing ten days in', async () => {
    await renderWith(on, { signedInAt: daysAgo(10) })
    expect(screen.queryByTestId('sign-in-due-zomato')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /needs you/i })).not.toBeInTheDocument()
  })
})

it('counts down to today in the owner’s words', async () => {
  await renderWith(true, { signedInAt: daysAgo(29.99) })
  expect(await screen.findByText(/^Zomato signs you out (today|tomorrow)$/)).toBeInTheDocument()
})

it('steps aside for the lapsed card', async () => {
  await renderWith(true, { signedInAt: daysAgo(29), lastOutcome: 'session_lapsed' })
  expect(await screen.findByTestId(/needs-reconnect-/)).toBeInTheDocument()
  expect(screen.queryByTestId('sign-in-due-zomato')).not.toBeInTheDocument()
})

it('steps aside while a sign-in is under way', async () => {
  await renderWith(true, {
    signedInAt: daysAgo(28),
    signIn: { stage: 'signing_in', at: new Date(Date.now() - 5_000).toISOString() },
  })
  const lock = await screen.findByTestId('zomato-sign-in-lock')
  expect(within(lock).getByTestId('zomato-sign-in')).toHaveAttribute('data-sign-in-state', 'live')
  expect(screen.queryByTestId('sign-in-due-zomato')).not.toBeInTheDocument()
})

it('Sign in again asks for an early Zomato sign-in and shows the first stage', async () => {
  const { requestReconnect } = await renderWith(true, { signedInAt: daysAgo(28) })
  let answer: (value: { outcome: 'dispatched' }) => void = () => undefined
  requestReconnect.mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = resolve
      }),
  )

  await userEvent.click(await screen.findByTestId('sign-in-due-zomato'))
  expect(requestReconnect).toHaveBeenCalledWith(OUTLET_KALYANI_ID, 'zomato', { early: true })
  const lock = screen.getByTestId('zomato-sign-in-lock')
  expect(within(lock).getByText('Starting the sign-in').closest('[data-step]')).toHaveAttribute(
    'data-step-state',
    'current',
  )
  answer({ outcome: 'dispatched' })
})
