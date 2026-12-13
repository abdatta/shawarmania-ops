import type { APIRequestContext, Page } from '@playwright/test'

import { expect, test } from './test'
import { OUTLET_KALYANI, PASSWORD, SUPABASE_URL, serviceRoleKey } from './tills'

/**
 * A Zomato sign-in coming due, over the real transport (#88,
 * zomato-sign-in-is-renewed-before-it-ends).
 *
 * The local stack has no aggregator data, so the spec sets up a configured,
 * reading Zomato at Kalyani whose last accepted code is 28 days old, with
 * Hyperpure signed in beside it, and removes all of it afterwards. Then, as
 * the owner: Overview says the sign-in ends soon, the Delivery entry shows 1,
 * and the Zomato page offers Sign in again with two days left. A fresh
 * sign-in clears all three.
 *
 * The early sign-in itself is not dispatched here: the local stack has no
 * GitHub dispatch, and the request's body is pinned by the adapter's unit test.
 */

const DAY = 24 * 60 * 60_000

function headers(extra: Record<string, string> = {}) {
  const key = serviceRoleKey()
  return { apikey: key, authorization: `Bearer ${key}`, ...extra }
}

async function rest(
  request: APIRequestContext,
  method: 'post' | 'delete',
  path: string,
  data?: unknown,
) {
  const response = await request[method](`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: headers({ 'content-type': 'application/json', prefer: 'return=minimal' }),
    ...(data === undefined ? {} : { data }),
  })
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true)
}

async function signInAt(request: APIRequestContext, at: number) {
  await rest(request, 'post', 'aggregator_auth_requests', {
    channel: 'zomato',
    requested_at: new Date(at - 60_000).toISOString(),
    expires_at: new Date(at + 240_000).toISOString(),
    closed_at: new Date(at).toISOString(),
    outcome: 'signed_in',
  })
}

async function setUp(request: APIRequestContext) {
  const later = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10)
  await rest(request, 'post', 'outlet_channel_sync', {
    outlet_id: OUTLET_KALYANI,
    channel: 'zomato',
    synced_from: later,
  })
  const anHourAgo = new Date(Date.now() - 60 * 60_000).toISOString()
  await rest(request, 'post', 'aggregator_sync_runs', {
    outlet_id: OUTLET_KALYANI,
    channel: 'zomato',
    started_at: anHourAgo,
    finished_at: anHourAgo,
    outcome: 'ok',
  })
  for (const channel of ['zomato', 'hyperpure']) {
    await rest(request, 'post', 'rpc/save_aggregator_session', {
      p_channel: channel,
      p_session: `e2e-${channel}-session`,
      p_expires_at: new Date(Date.now() + DAY).toISOString(),
    })
  }
  await signInAt(request, Date.now() - 28 * DAY)
}

async function tearDown(request: APIRequestContext) {
  await rest(request, 'delete', 'aggregator_auth_requests?channel=eq.zomato')
  await rest(request, 'delete', `aggregator_sync_runs?outlet_id=eq.${OUTLET_KALYANI}`)
  await rest(request, 'delete', `outlet_channel_sync?outlet_id=eq.${OUTLET_KALYANI}`)
  for (const channel of ['zomato', 'hyperpure']) {
    await rest(request, 'post', 'rpc/forget_aggregator_session', { p_channel: channel })
  }
}

async function signIn(page: Page) {
  await page.goto('sign-in')
  await page.getByLabel('Username or email', { exact: true }).fill('owner')
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/\/sign-in$/)
}

/**
 * Point the page at Kalyani. Other specs in the same shard may have added
 * outlets, and the page then opens on whichever it picks first (Staging,
 * 13 Dec 2026); with one outlet the switcher is not drawn at all.
 */
async function chooseKalyani(page: Page) {
  await expect(page.getByText('What has happened')).toBeVisible()
  const chip = page.getByTestId(`surface-outlet-${OUTLET_KALYANI}`)
  if ((await chip.count()) === 0 || (await chip.isDisabled())) return
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
}

test.describe('a Zomato sign-in coming due', () => {
  test.beforeEach(async ({ request }) => setUp(request))
  test.afterEach(async ({ request }) => tearDown(request))

  test(
    'is one amber alert on Overview, one on Delivery, and a card on the Zomato page',
    { tag: '@cg-on:zomato-sign-in-due' },
    async ({ page, request }) => {
      await signIn(page)

      await page.goto('owner')
      // What, and how soon, at the medium level (attention-alerts-say-what-and-how-urgent).
      const row = page.getByTestId('overview-attention-delivery-needs-you')
      await expect(row.getByTestId('attention-text')).toHaveText('Zomato sign-in ends in 2 days')
      await expect(row).toHaveAttribute('data-level', 'medium')

      await page.goto('owner/ledger/delivery/zomato')
      await chooseKalyani(page)
      await expect(
        page.getByTestId('nav-badge-delivery-needs-you').filter({ visible: true }).first(),
        // The count, then its spoken label ("Delivery: 1 item needs you").
      ).toHaveText(/^1(?!\d)/)
      const card = page.getByTestId('sign-in-due-zomato')
      await expect(card).toBeVisible()
      await expect(page.getByText('Zomato signs you out in 2 days')).toBeVisible()

      // A fresh sign-in starts a new thirty days: everything clears on the next read.
      await signInAt(request, Date.now() - 60_000)
      await page.reload()
      await expect(page.getByText('What has happened')).toBeVisible()
      await chooseKalyani(page)
      await expect(card).toHaveCount(0)
      await page.goto('owner')
      await expect(page.getByTestId('overview-attention-delivery-needs-you')).toHaveCount(0)
    },
  )
})
