import { type APIRequestContext } from '@playwright/test'
import { expect, test } from './test'

import { SUPABASE_URL, TILL_ONE, openTill, serviceRoleKey } from './tills'

/**
 * The logs keep each tablet's minute (the-logs-keep-each-tablets-minute): with
 * `tablet-minute-log` on, a real counter's health report becomes the line the
 * database raises for the logs, naming the till, its build code with TM in it,
 * and its counts. Only the database reads the gate, so this is the one place a
 * tablet's own report can be followed into the line.
 */

/** The seeded Kalyani counter tablet's device id, which its health row is keyed by. */
const TILL_ONE_DEVICE = '10000000-0000-4000-a000-000000000004'

function serviceHeaders() {
  const key = serviceRoleKey()
  return { apikey: key, authorization: `Bearer ${key}` }
}

async function reported(request: APIRequestContext): Promise<boolean> {
  const response = await request.get(`${SUPABASE_URL}/rest/v1/device_health`, {
    headers: serviceHeaders(),
    params: { device_id: `eq.${TILL_ONE_DEVICE}`, reported_at: `gt.${since}`, select: 'device_id' },
  })
  expect(response.ok(), 'could not read device_health').toBe(true)
  return ((await response.json()) as unknown[]).length > 0
}

let since = ''

test(
  "a counter's report becomes the minute's line in the logs",
  { tag: '@cg-on:tablet-minute-log' },
  async ({ browser, request }) => {
    since = new Date().toISOString()
    const { context, page } = await openTill(browser, request, TILL_ONE)
    await expect(page.getByTestId('build-version')).toHaveAttribute(
      'data-build-code',
      /^[0-9a-f]+·(\w\w-)*TM(-\w\w)*$/,
    )
    // A page reports as soon as it boots.
    await expect.poll(() => reported(request), { timeout: 20_000 }).toBe(true)

    // What the scheduled job runs each minute, run once now.
    const response = await request.post(`${SUPABASE_URL}/rest/v1/rpc/log_tablet_minute`, {
      headers: { ...serviceHeaders(), 'content-type': 'application/json' },
      data: {},
    })
    expect(response.ok(), 'the line is raised as an error').toBe(false)
    const error = (await response.json()) as { code?: string; message?: string }
    expect(error.code).toBe('TM001')
    const line = error.message ?? ''
    expect(line).toMatch(/^tablet-minute: /)
    expect(line).toMatch(
      new RegExp(
        `/${TILL_ONE.label} [^ ·]+·(\\w\\w-)*TM(-\\w\\w)* \\d+ req \\d+ failed slowest \\d+ ms \\d+ s ago`,
      ),
    )
    // Counts and durations only, as in the report itself.
    expect(line).not.toMatch(/\?|=|eq\.|rest\/v1|phone/)
    expect(line.length).toBeLessThanOrEqual(2000)
    await context.close()
  },
)
