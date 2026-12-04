/**
 * REST-level isolation probes — the roadmap gate stated literally: a valid,
 * really-signed-in session issuing hand-crafted PostgREST requests for the
 * other outlet's rows, and getting nothing.
 *
 * The pgTAP suite (supabase/tests/*.sql) proves the policies exhaustively
 * with simulated claims; this layer proves the deployed stack injects those
 * claims into real tokens and enforces them over HTTP. Requires the local
 * stack: `npm run db:start && npm run db:reset`, then `npm run test:rls`.
 *
 * Every write attempted here is a DENIED one — the probes never mutate the
 * seeded database, so they can run repeatedly against the same reset.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'

import type { Database } from '../../../src/data-access/database.types'
import { resolveBusinessDate } from '../../../src/domain/datetime'

const SUPABASE_URL = process.env['SUPABASE_URL'] ?? 'http://127.0.0.1:54321'
// The Supabase CLI's well-known local demo anon key — public by design,
// identical in every local stack, useless anywhere else.
const SUPABASE_ANON_KEY =
  process.env['SUPABASE_ANON_KEY'] ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

const PASSWORD = 'shawarmania-local'

const OUTLETS = {
  kalyani: '00000000-0000-4000-a000-000000000001',
  kanchrapara: '00000000-0000-4000-a000-000000000002',
} as const

const PERSONAS = {
  superAdmin: {
    email: 'owner@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000001',
  },
  faKalyani: {
    email: 'admin.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000002',
  },
  faKanchrapara: {
    email: 'admin.kanchrapara@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000003',
  },
  deviceKalyani: {
    email: 'tablet.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000004',
  },
  employeeKalyani: {
    email: 'staff.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000006',
  },
  deactivatedFa: {
    email: 'deactivated.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000008',
  },
  removedDevice: {
    email: 'revoked.tablet.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000009',
  },
  // One login, live assignments at BOTH outlets — the case that did not exist
  // before multi-outlet-people.
  twoOutlets: {
    email: 'two.outlets@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-00000000000e',
  },
  billerKalyani: {
    email: 'biller.kalyani@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-00000000000a',
  },
  deviceKanchrapara: {
    email: 'tablet.kanchrapara@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-000000000005',
  },
  // Kalyani's second counter. Two tablets at one outlet is what
  // multiple-billing-devices exists for, and the sibling-label read below is
  // the one boundary it widened.
  deviceKalyaniTwo: {
    email: 'tablet.kalyani.two@login.shawarmania.invalid',
    sub: '10000000-0000-4000-a000-00000000000f',
  },
} as const

/** The seeded customer with a bill at each outlet — the shared identity. */
const SHARED_CUSTOMER = {
  id: '80000000-0000-4000-a000-000000000001',
  phone: '+919000000001',
} as const

/** In the directory, and served at no outlet by the seed: nobody's outlet customer. */
const UNSERVED_CUSTOMER_ID = '80000000-0000-4000-a000-000000000002'

// The Customers list's query as it opens, over all time.
const EVERYBODY_ALL_TIME = {
  range: { kind: 'all' },
  sort: 'last_visit',
  descending: true,
  lastVisit: { kind: 'any' },
  spentAtLeastPaise: null,
  visits: { kind: 'any' },
  points: 'any',
  gold: 'any',
  campaigns: { kind: 'any' },
  search: '',
}

type Client = SupabaseClient<Database>

function anonClient(): Client {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function signIn(email: string): Promise<{ client: Client; accessToken: string }> {
  const client = anonClient()
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD })
  if (error || !data.session) {
    throw new Error(`sign-in failed for ${email}: ${error?.message ?? 'no session'}`)
  }
  return { client, accessToken: data.session.access_token }
}

/**
 * One sign-in per persona for the whole file.
 *
 * GoTrue rate-limits password grants, and this suite is dominated by probes
 * that need a session rather than by probes that need a FRESH session. Signing
 * in per test spends that budget on nothing and makes the whole file fail with
 * 429s once it grows — which it did, the moment the customer probes were added.
 * Tests that are genuinely about signing in call `signIn` directly.
 */
const sessions = new Map<string, Promise<{ client: Client; accessToken: string }>>()

function session(email: string): Promise<{ client: Client; accessToken: string }> {
  const existing = sessions.get(email)
  if (existing) return existing

  const opened = signIn(email)
  sessions.set(email, opened)
  return opened
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const payload = token.split('.')[1]
  if (!payload) throw new Error('malformed JWT')
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>
}

describe('token claims', () => {
  // Since multi-outlet-people nothing about authority is in the token, and this
  // is the probe that says so against a real GoTrue sign-in rather than against
  // the migration set. A token that carried a role again would be a regression
  // nothing else here would notice — every policy would keep passing, because
  // they stopped reading it.
  it('a real GoTrue sign-in carries no authority claim at all', async () => {
    const { accessToken } = await signIn(PERSONAS.faKalyani.email)
    const claims = decodeJwtPayload(accessToken)
    expect(claims['app_role']).toBeUndefined()
    expect(claims['app_outlet_id']).toBeUndefined()
    expect(claims['sub']).toBe(PERSONAS.faKalyani.sub)
  })

  it('so authority is resolved from assignments, not from the session', async () => {
    const { client } = await signIn(PERSONAS.faKalyani.email)
    const { data, error } = await client
      .from('assignments')
      .select('role, outlet_id')
      .eq('person_id', PERSONAS.faKalyani.sub)
      .is('ended_on', null)
    expect(error).toBeNull()
    expect(data).toEqual([{ role: 'franchise_admin', outlet_id: OUTLETS.kalyani }])
  })
})

describe('hand-crafted attendance commands', () => {
  it('returns attendance context only for outlets each real session may read', async () => {
    const [employee, manager, owner] = await Promise.all([
      session(PERSONAS.employeeKalyani.email),
      session(PERSONAS.faKalyani.email),
      session(PERSONAS.superAdmin.email),
    ])
    const requested = [OUTLETS.kalyani, OUTLETS.kanchrapara]
    const [employeeContext, managerContext, ownerContext] = await Promise.all([
      employee.client.rpc('attendance_current_context', { p_outlet_ids: requested }),
      manager.client.rpc('attendance_current_context', { p_outlet_ids: requested }),
      owner.client.rpc('attendance_current_context', { p_outlet_ids: requested }),
    ])

    expect(employeeContext.error).toBeNull()
    expect(managerContext.error).toBeNull()
    expect(ownerContext.error).toBeNull()
    // Naming Kanchrapara from a Kalyani-only session reveals no context there;
    // the security-invoker read follows the ordinary outlet policy.
    expect(employeeContext.data?.map((row) => row.outlet_id)).toEqual([OUTLETS.kalyani])
    expect(managerContext.data?.map((row) => row.outlet_id)).toEqual([OUTLETS.kalyani])
    expect(new Set(ownerContext.data?.map((row) => row.outlet_id))).toEqual(
      new Set([OUTLETS.kalyani, OUTLETS.kanchrapara]),
    )
    expect(new Set(ownerContext.data?.map((row) => row.server_at)).size).toBe(1)

    const { data: borrowedOnly, error: borrowedError } = await employee.client.rpc(
      'attendance_current_context',
      { p_outlet_ids: [OUTLETS.kanchrapara] },
    )
    expect(borrowedError).toBeNull()
    expect(borrowedOnly).toEqual([])
  })

  it('refuses an employee naming an outlet where they have no assignment', async () => {
    const { client } = await signIn(PERSONAS.employeeKalyani.email)
    const businessDate = resolveBusinessDate(new Date(), '04:00')
    const { error } = await client.rpc('attendance_submit_attempt', {
      p_attempt_id: crypto.randomUUID(),
      p_outlet_id: OUTLETS.kanchrapara,
      p_business_date: businessDate,
      p_attempted_at: new Date().toISOString(),
      p_lat: 22.94508,
      p_lng: 88.43312,
      p_accuracy_m: 12,
    })

    expect(error?.message).toMatch(/not assigned|not permitted/i)
  })

  it('refuses blank denial, stale state and cross-outlet manager authority', async () => {
    const { client: owner } = await signIn(PERSONAS.superAdmin.email)
    const { client: manager } = await signIn(PERSONAS.faKalyani.email)
    const { data: rows, error: readError } = await owner
      .from('attendance')
      .select('id, outlet_id, current_attempt_id, state_version')
      .not('current_attempt_id', 'is', null)

    expect(readError).toBeNull()
    const local = rows?.find((row) => row.outlet_id === OUTLETS.kalyani)
    const other = rows?.find((row) => row.outlet_id === OUTLETS.kanchrapara)
    expect(local?.current_attempt_id).toBeTruthy()
    expect(other?.current_attempt_id).toBeTruthy()

    const blank = await manager.rpc('attendance_decide_set', {
      p_command_id: crypto.randomUUID(),
      p_action: 'deny',
      p_items: [
        {
          attendance_id: local!.id,
          attempt_id: local!.current_attempt_id!,
          expected_version: local!.state_version,
          decision_id: crypto.randomUUID(),
        },
      ],
      p_reason: '   ',
      p_prevent_retry: false,
    })
    expect(blank.error?.message).toMatch(/reason/i)

    const stale = await manager.rpc('attendance_decide_set', {
      p_command_id: crypto.randomUUID(),
      p_action: 'deny',
      p_items: [
        {
          attendance_id: local!.id,
          attempt_id: local!.current_attempt_id!,
          expected_version: local!.state_version + 99,
          decision_id: crypto.randomUUID(),
        },
      ],
      p_reason: 'Hand-crafted stale request',
      p_prevent_retry: false,
    })
    expect(stale.error?.message).toMatch(/stale|changed/i)

    const crossOutlet = await manager.rpc('attendance_decide_set', {
      p_command_id: crypto.randomUUID(),
      p_action: 'deny',
      p_items: [
        {
          attendance_id: other!.id,
          attempt_id: other!.current_attempt_id!,
          expected_version: other!.state_version,
          decision_id: crypto.randomUUID(),
        },
      ],
      p_reason: 'Trying to decide another outlet',
      p_prevent_retry: false,
    })
    expect(crossOutlet.error?.message).toMatch(/not permitted|not found|authority|only a manager/i)
  })

  it('refuses a forged decision row and self-approval', async () => {
    const { client: employee } = await signIn(PERSONAS.employeeKalyani.email)
    const { client: owner } = await signIn(PERSONAS.superAdmin.email)
    const { data: current } = await owner
      .from('attendance')
      .select('id, person_id, outlet_id, business_date, current_attempt_id, state_version')
      .eq('outlet_id', OUTLETS.kalyani)
      .not('current_attempt_id', 'is', null)
      .limit(1)
      .single()

    expect(current).toBeTruthy()
    const forged = await employee.from('attendance_decisions').insert({
      id: crypto.randomUUID(),
      attendance_id: current!.id,
      attempt_id: current!.current_attempt_id,
      person_id: current!.person_id,
      outlet_id: current!.outlet_id,
      business_date: current!.business_date,
      kind: 'approve',
      actor_id: PERSONAS.faKalyani.sub,
      actor_name: 'Forged manager',
      previous_status: 'absent',
      new_status: 'present',
      prevents_retry: true,
      request_fingerprint: 'forged',
    })
    expect(forged.error).not.toBeNull()

    const selfApproval = await employee.rpc('attendance_decide_set', {
      p_command_id: crypto.randomUUID(),
      p_action: 'approve',
      p_items: [
        {
          attendance_id: current!.id,
          attempt_id: current!.current_attempt_id!,
          expected_version: current!.state_version,
          decision_id: crypto.randomUUID(),
        },
      ],
      p_reason: 'Forged self approval',
      p_prevent_retry: false,
      p_manager_lat: 22.97505,
      p_manager_lng: 88.4346,
      p_manager_accuracy_m: 12,
    })
    expect(selfApproval.error?.message).toMatch(/not permitted|manager|authority/i)
  })
})

describe('a person assigned to two outlets', () => {
  let split: Client

  beforeAll(async () => {
    split = (await signIn(PERSONAS.twoOutlets.email)).client
  })

  it('reads their own attendance at both outlets, from one login', async () => {
    const { data, error } = await split.from('attendance').select('outlet_id, person_id')
    expect(error).toBeNull()
    expect(new Set(data?.map((row) => row.outlet_id))).toEqual(
      new Set([OUTLETS.kalyani, OUTLETS.kanchrapara]),
    )
    expect(data?.every((row) => row.person_id === PERSONAS.twoOutlets.sub)).toBe(true)
  })

  it('sees both outlet rows, because the fence has to judge them at either', async () => {
    const { data, error } = await split.from('outlets').select('id')
    expect(error).toBeNull()
    expect(new Set(data?.map((row) => row.id))).toEqual(
      new Set([OUTLETS.kalyani, OUTLETS.kanchrapara]),
    )
  })

  it('sees both of their own assignments and nobody else’s', async () => {
    const { data, error } = await split.from('assignments').select('person_id, outlet_id')
    expect(error).toBeNull()
    expect(data).toHaveLength(2)
    expect(data?.every((row) => row.person_id === PERSONAS.twoOutlets.sub)).toBe(true)
  })

  it('gets the staff expense surface at both outlets but no manager inventory surface', async () => {
    // Staff read only what leaves the drawer (#65): the seed's three cash rows,
    // not the electricity bill or the owner's platform fee.
    const expenses = await split.from('expenses').select('id, is_cash')
    expect(expenses.error).toBeNull()
    expect(expenses.data).toHaveLength(3)
    expect(expenses.data?.every((row) => row.is_cash)).toBe(true)

    const inventory = await split.from('inventory_items').select('id')
    expect(inventory.error).toBeNull()
    expect(inventory.data).toEqual([])
  })

  it('reads no colleague’s attendance at either outlet', async () => {
    const { data, error } = await split
      .from('attendance')
      .select('id')
      .neq('person_id', PERSONAS.twoOutlets.sub)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

describe('a Franchise Admin session, hand-crafting requests for the other outlet', () => {
  let fa: Client

  beforeAll(async () => {
    fa = (await signIn(PERSONAS.faKalyani.email)).client
  })

  it.each(['bills', 'menu_items', 'expenses', 'assignments', 'attendance', 'shifts'] as const)(
    'an explicit other-outlet filter on %s returns zero rows',
    async (table) => {
      const { data, error } = await fa.from(table).select('id').eq('outlet_id', OUTLETS.kanchrapara)
      expect(error).toBeNull()
      expect(data).toEqual([])
    },
  )

  // fixed-costs-are-spread-over-the-month (#79): salaries are the owner's and
  // each outlet's manager's. A crafted read of the other outlet's fixed costs is
  // refused by the read itself, and its four tables answer nothing.
  it.each([
    'fixed_costs',
    'fixed_cost_amounts',
    'fixed_cost_settlements',
    'fixed_cost_payments',
  ] as const)('an explicit other-outlet filter on %s returns zero rows', async (table) => {
    const { data, error } = await fa.from(table).select('id').eq('outlet_id', OUTLETS.kanchrapara)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('a crafted fixed-costs list of the other outlet is refused', async () => {
    const { data, error } = await fa.rpc('fixed_costs_list', {
      p_outlet_id: OUTLETS.kanchrapara,
    })
    expect(data).toBeNull()
    expect(error?.code).toBe('42501')
  })

  it('an unfiltered bills read returns only own-outlet rows', async () => {
    const { data, error } = await fa.from('bills').select('outlet_id')
    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
    expect(data?.every((row) => row.outlet_id === OUTLETS.kalyani)).toBe(true)
  })

  // each-outlet-chooses-how-it-serves (#60): the new facts ride their rows'
  // policies. Each probe reads its own outlet first, so an empty answer about
  // the other outlet is isolation rather than a column that does not exist.
  it('reads how its own outlet serves, and nothing of the other outlet', async () => {
    const own = await fa
      .from('outlets')
      .select('dine_in_offered, takeaway_offered, table_numbers, packaging_mode')
      .eq('id', OUTLETS.kalyani)
    expect(own.error).toBeNull()
    expect(own.data).toHaveLength(1)

    const other = await fa
      .from('outlets')
      .select('dine_in_offered, packaging_price_paise, packaging_free_for_gold')
      .eq('id', OUTLETS.kanchrapara)
    expect(other.error).toBeNull()
    expect(other.data).toEqual([])
  })

  it('reads the type and table of its own bills and orders, and none of the other outlet', async () => {
    const own = await fa
      .from('bills')
      .select('service_type, table_number, bill_items(kind)')
      .eq('outlet_id', OUTLETS.kalyani)
    expect(own.error).toBeNull()
    expect(own.data?.length).toBeGreaterThan(0)

    for (const request of [
      fa
        .from('bills')
        .select('service_type, table_number, bill_items(kind)')
        .eq('outlet_id', OUTLETS.kanchrapara),
      fa
        .from('orders')
        .select('service_type, table_number, table_shared, order_items(kind)')
        .eq('outlet_id', OUTLETS.kanchrapara),
    ]) {
      const { data, error } = await request
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it('cannot change how its outlet serves by writing the row directly', async () => {
    const { data, error } = await fa
      .from('outlets')
      .update({ takeaway_offered: true })
      .eq('id', OUTLETS.kalyani)
      .select('id')
    // The owner's policy stands: a manager's only door is the narrow function.
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('reading a specific other-outlet row by id returns nothing', async () => {
    const { data, error } = await fa
      .from('menu_items')
      .select('*')
      .eq('id', '32000000-0000-4000-a000-000000000001')
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('an insert carrying the other outlet id is rejected by the database', async () => {
    const { error } = await fa.from('expenses').insert({
      outlet_id: OUTLETS.kanchrapara,
      business_date: resolveBusinessDate(new Date(), '04:00'),
      category: 'other',
      amount_paise: 1000,
      is_cash: true,
    })
    expect(error).not.toBeNull()
    expect(error?.code).toBe('42501')
  })

  it('an update aimed at the other outlet touches nothing', async () => {
    const { data, error } = await fa
      .from('menu_items')
      .update({ price_paise: 100 })
      .eq('outlet_id', OUTLETS.kanchrapara)
      .select()
    expect(error).toBeNull()
    expect(data).toEqual([])

    // Prove the target row is untouched, as its own admin.
    const kpa = (await signIn(PERSONAS.faKanchrapara.email)).client
    const { data: item } = await kpa
      .from('menu_items')
      .select('price_paise')
      .eq('id', '32000000-0000-4000-a000-000000000001')
      .single()
    expect(item?.price_paise).toBe(13900)
  })
})

describe('the Super Admin session', () => {
  it('reads across both outlets', async () => {
    const sa = (await signIn(PERSONAS.superAdmin.email)).client
    const { data, error } = await sa.from('bills').select('outlet_id')
    expect(error).toBeNull()
    const distinct = new Set(data?.map((row) => row.outlet_id))
    expect(distinct).toEqual(new Set([OUTLETS.kalyani, OUTLETS.kanchrapara]))
  })
})

describe('a deactivated account with a still-valid session', () => {
  let deactivated: Client

  beforeAll(async () => {
    deactivated = (await signIn(PERSONAS.deactivatedFa.email)).client
  })

  it('signs in (auth is valid) but reads nothing at all', async () => {
    for (const table of ['bills', 'menu_items', 'profiles', 'outlets'] as const) {
      const { data, error } = await deactivated.from(table).select('*')
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it('cannot write, even inside its own outlet', async () => {
    const { error } = await deactivated.from('expenses').insert({
      outlet_id: OUTLETS.kalyani,
      business_date: resolveBusinessDate(new Date(), '04:00'),
      category: 'other',
      amount_paise: 1000,
      is_cash: true,
    })
    expect(error?.code).toBe('42501')
  })
})

describe('a removed counter tablet with a still-valid session', () => {
  let revoked: Client

  beforeAll(async () => {
    revoked = (await signIn(PERSONAS.removedDevice.email)).client
  })

  it('reads nothing — menu, bills, shifts, even its own device row', async () => {
    for (const table of ['menu_items', 'bills', 'shifts', 'counter_devices'] as const) {
      const { data, error } = await revoked.from(table).select('*')
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it('cannot settle a bill', async () => {
    const { error } = await revoked.from('bills').insert({
      id: crypto.randomUUID(),
      outlet_id: OUTLETS.kalyani,
      business_date: resolveBusinessDate(new Date(), '04:00'),
      biller_profile_id: '10000000-0000-4000-a000-00000000000a',
      counter_device_id: PERSONAS.removedDevice.sub,
      shift_id: '40000000-0000-4000-a000-000000000002',
      subtotal_paise: 13900,
      total_paise: 13900,
      payment_method: 'cash',
    })
    expect(error?.code).toBe('42501')
  })
})

describe('an Employee session', () => {
  it('sees only their own attendance, and no billing surface', async () => {
    const employee = (await signIn(PERSONAS.employeeKalyani.email)).client

    // Staff are accounts: attendance keys on the person's own profile id.
    const { data: attendance, error } = await employee.from('attendance').select('person_id')
    expect(error).toBeNull()
    expect(attendance?.length).toBeGreaterThan(0)
    expect(attendance?.every((row) => row.person_id === PERSONAS.employeeKalyani.sub)).toBe(true)

    const { data: bills } = await employee.from('bills').select('*')
    expect(bills).toEqual([])
    const { data: menu } = await employee.from('menu_items').select('*')
    expect(menu).toEqual([])
  })

  /**
   * The geofence, attacked the way it would actually be attacked: a real token
   * and a hand-crafted PostgREST request, not the app. pgTAP proves the trigger
   * logic exhaustively; these prove it is reachable over HTTP and that the
   * three obvious laundering routes are all closed.
   */
  it('cannot rewrite the verdict on its own attendance row', async () => {
    const employee = (await signIn(PERSONAS.employeeKalyani.email)).client

    const { error } = await employee
      .from('attendance')
      .update({ status: 'half_day' })
      .eq('person_id', PERSONAS.employeeKalyani.sub)
    // The rule was always about who may ATTEST, not about which role you are:
    // the old wording named `employee` and so silently exempted a biller
    // updating their own row (multi-outlet-people).
    expect(error?.message).toContain('permission denied for table attendance')
  })

  it('cannot erase the evidence its verdict was derived from', async () => {
    const employee = (await signIn(PERSONAS.employeeKalyani.email)).client

    const { error } = await employee
      .from('attendance')
      .update({ check_in_lat: null, check_in_lng: null })
      .eq('person_id', PERSONAS.employeeKalyani.sub)
      .not('check_in_at', 'is', null)
    expect(error?.message).toContain('permission denied for table attendance')
  })

  it('cannot approve its own day over HTTP', async () => {
    const employee = (await signIn(PERSONAS.employeeKalyani.email)).client

    // Their own arrival on a day nothing else in any suite touches, so this
    // proves the guard rather than depending on which file ran first. Every
    // seeded day of theirs is already settled, and a settled day is refused by
    // the immutability rule — a different refusal from the one being proved.
    const at = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000)
    const businessDate = resolveBusinessDate(at, '04:00')
    await employee.from('attendance').insert({
      outlet_id: OUTLETS.kalyani,
      person_id: PERSONAS.employeeKalyani.sub,
      business_date: businessDate,
      status: 'present',
      check_in_at: at.toISOString(),
      check_in_source: 'phone',
    })

    const { error } = await employee
      .from('attendance')
      .update({
        approved_by: PERSONAS.employeeKalyani.sub,
        approval_reason: 'self-approved',
      })
      .eq('person_id', PERSONAS.employeeKalyani.sub)
      .eq('business_date', businessDate)
      .is('approved_by', null)
    expect(error?.message).toContain('permission denied for table attendance')
  })

  it('cannot fabricate a manual entry over HTTP', async () => {
    const employee = (await signIn(PERSONAS.employeeKalyani.email)).client

    // Today as the outlet reckons days: IST wall clock, 04:00 cutover.
    const businessDate = resolveBusinessDate(new Date(), '04:00')
    const { error } = await employee.from('attendance').insert({
      outlet_id: OUTLETS.kalyani,
      person_id: PERSONAS.employeeKalyani.sub,
      business_date: businessDate,
      status: 'present',
      check_in_at: new Date().toISOString(),
      check_in_source: 'manual',
    })
    expect(error?.message).toContain('permission denied for table attendance')
  })

  it('nor can the counter tablet', async () => {
    const device = (await signIn(PERSONAS.deviceKalyani.email)).client

    const businessDate = resolveBusinessDate(new Date(), '04:00')
    const { error } = await device.from('attendance').insert({
      outlet_id: OUTLETS.kalyani,
      person_id: '20000000-0000-4000-a000-000000000002',
      business_date: businessDate,
      status: 'present',
      check_in_at: new Date().toISOString(),
      check_in_source: 'manual',
    })
    expect(error?.message).toContain('permission denied for table attendance')
  })
})

describe('the geofence reference point', () => {
  /**
   * Moving the fence is not the same power as overriding a check-in, even
   * though the outcome can look alike. An override is recorded with who and
   * why; moving the fence is silent and applies to everyone from then on. Only
   * the Super Admin may do it (attendance, design D4).
   */
  it('cannot be moved by the Franchise Admin whose own staff it judges', async () => {
    const fa = (await signIn(PERSONAS.faKalyani.email)).client

    const { data, error } = await fa
      .from('outlets')
      .update({ latitude: 1, longitude: 1, geofence_radius_m: 5000 })
      .eq('id', OUTLETS.kalyani)
      .select('id')

    // RLS filters the row out rather than raising: nothing was touched.
    expect(error).toBeNull()
    expect(data).toEqual([])

    const { data: after } = await fa
      .from('outlets')
      .select('geofence_radius_m, latitude')
      .eq('id', OUTLETS.kalyani)
      .single()
    expect(after?.geofence_radius_m).toBe(150)
    expect(after?.latitude).toBeCloseTo(22.975, 3)
  })

  it('is invisible, let alone writable, across outlets', async () => {
    const fa = (await signIn(PERSONAS.faKalyani.email)).client

    const { data } = await fa
      .from('outlets')
      .select('id, latitude, geofence_radius_m')
      .eq('id', OUTLETS.kanchrapara)
    expect(data).toEqual([])
  })
})

describe('the anonymous role', () => {
  it('holds no privilege on any table', async () => {
    const anon = anonClient()
    const { error } = await anon.from('menu_items').select('*')
    expect(error).not.toBeNull()
    expect(error?.code).toBe('42501')
  })
})

describe('account invitations', () => {
  // Selected columns, never `select('*')`: code_hash is withheld by
  // column-level grant, so a whole-row read is refused on purpose.
  const SAFE_COLUMNS = 'id, profile_id, expires_at, consumed_at, attempts'

  it('a Franchise Admin sees the invite of a person they manage, and not the other’s', async () => {
    const fa = (await signIn(PERSONAS.faKalyani.email)).client
    const { data, error } = await fa.from('account_invites').select(SAFE_COLUMNS)
    expect(error).toBeNull()
    // A property, not a population count: the account-flows suite provisions
    // real Kalyani accounts against this same database.
    expect(data?.length).toBeGreaterThan(0)

    // Since multi-outlet-people an invite carries no outlet of its own — it is
    // about a person, so the scoping question is who may manage them. The other
    // outlet's pending staff member is the row that must not appear.
    const { data: other } = await fa
      .from('account_invites')
      .select(SAFE_COLUMNS)
      .eq('profile_id', '10000000-0000-4000-a000-00000000000d')
    expect(other).toEqual([])
  })

  it('the code hash is unreadable over REST, for every role', async () => {
    for (const persona of [PERSONAS.superAdmin, PERSONAS.faKalyani] as const) {
      const client = (await signIn(persona.email)).client
      const { error: named } = await client.from('account_invites').select('code_hash')
      expect(named?.code, persona.email).toBe('42501')
      const { error: star } = await client.from('account_invites').select('*')
      expect(star?.code, persona.email).toBe('42501')
    }
  })

  it('an Employee and a counter device see no invitations at all', async () => {
    for (const persona of [PERSONAS.employeeKalyani, PERSONAS.deviceKalyani] as const) {
      const client = (await signIn(persona.email)).client
      const { data, error } = await client.from('account_invites').select(SAFE_COLUMNS)
      expect(error, persona.email).toBeNull()
      expect(data, persona.email).toEqual([])
    }
  })

  it('no client can issue, extend, or delete an invitation', async () => {
    const fa = (await signIn(PERSONAS.faKalyani.email)).client

    const { error: inserted } = await fa.from('account_invites').insert({
      profile_id: PERSONAS.employeeKalyani.sub,
      code_hash: 'forged',
      issued_by: PERSONAS.faKalyani.sub,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    })
    expect(inserted?.code).toBe('42501')

    const { error: updated } = await fa
      .from('account_invites')
      .update({ expires_at: new Date(Date.now() + 99 * 86_400_000).toISOString() })
      .eq('profile_id', PERSONAS.employeeKalyani.sub)
    expect(updated?.code).toBe('42501')

    const { error: deleted } = await fa
      .from('account_invites')
      .delete()
      .eq('profile_id', PERSONAS.employeeKalyani.sub)
    expect(deleted?.code).toBe('42501')
  })
})

/**
 * The global customer directory, probed over HTTP.
 *
 * `customers` is the one table in this schema that belongs to no outlet, so it
 * is the one table where a mistake exposes the whole business at once. pgTAP
 * proves the boundary against simulated claims; this proves it against real
 * tokens hitting the real PostgREST — including the shapes a curious person
 * would actually try, which is `select=*` and a `like` filter.
 */
describe('the global customer directory', () => {
  it.each([
    ['a Franchise Admin', PERSONAS.faKalyani.email],
    ['a Biller', PERSONAS.billerKalyani.email],
    ['a counter device', PERSONAS.deviceKalyani.email],
    ['an Employee', PERSONAS.employeeKalyani.email],
    ['the Super Admin', PERSONAS.superAdmin.email],
  ])('%s cannot select the customer table at all', async (_who, email) => {
    const client = (await session(email)).client
    const { error } = await client.from('customers').select('*')
    expect(error?.code).toBe('42501')
  })

  it('a prefix filter is refused by the grant, before it is a search', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { error } = await biller.from('customers').select('id').like('phone', '+9190%')
    expect(error?.code).toBe('42501')
  })

  // "How many customers does this business have" is itself disclosure, and a
  // HEAD request is the cheapest way to ask it. Asserted on the status and the
  // count rather than on an error code: PostgREST answers a refused HEAD with
  // 403 and an empty body, so there is no code to match on — and the claim
  // being made here is precisely that no number came back.
  it('and so is asking only for a count', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const result = await fa.from('customers').select('id', { count: 'exact', head: true })
    expect(result.status).toBe(403)
    expect(result.count).toBeNull()
    expect(result.data).toBeNull()
  })

  it('a biller retrieves a returning customer by the complete phone, and nothing else', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { data, error } = await biller.rpc('customer_lookup_by_phone', {
      p_phone: '9000000001',
    })
    expect(error).toBeNull()
    expect(data).toEqual([
      {
        id: SHARED_CUSTOMER.id,
        phone: SHARED_CUSTOMER.phone,
        name: 'Test Customer (Synthetic)',
        is_member: false,
        points_balance: null,
        gold_eligible: false,
      },
    ])
    // The whole disclosure, restated as a shape: no outlet, no bill, no spend —
    // of membership, gold-or-not (a-gold-member-is-a-label); and for this
    // counter's outlet only, its balance and eligible-or-not, never the spend
    // behind it (a-regular-earns-points-and-gold).
    expect(Object.keys(data?.[0] ?? {}).sort()).toEqual([
      'gold_eligible',
      'id',
      'is_member',
      'name',
      'phone',
      'points_balance',
    ])
  })

  it('every way of writing that number reaches the same one identity', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    for (const typed of ['90000 00001', '919000000001', '+91-90000-00001']) {
      const { data, error } = await biller.rpc('customer_lookup_by_phone', { p_phone: typed })
      expect(error).toBeNull()
      expect(data?.[0]?.id).toBe(SHARED_CUSTOMER.id)
    }
  })

  it.each([
    ['a prefix', '900000'],
    ['a wildcard', '9000000%'],
    ['a SQL-ish pattern', "9000000001' or '1'='1"],
    ['nothing at all', ''],
  ])('%s is refused rather than matched loosely', async (_shape, input) => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { data, error } = await biller.rpc('customer_lookup_by_phone', { p_phone: input })
    expect(error?.code).toBe('22023')
    expect(data).toBeNull()
  })

  it.each([
    ['a Franchise Admin', PERSONAS.faKalyani.email],
    ['an Employee', PERSONAS.employeeKalyani.email],
    ['a revoked device', PERSONAS.removedDevice.email],
  ])('%s has no billing lookup at all', async (_who, email) => {
    const client = (await session(email)).client
    const { error } = await client.rpc('customer_lookup_by_phone', { p_phone: '9000000001' })
    expect(error?.code).toBe('42501')
  })

  it('nor can they create a customer through the billing path', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const { error } = await fa.rpc('customer_create_or_get', {
      p_phone: '9000000007',
      p_name: 'Invented',
    })
    expect(error?.code).toBe('42501')
  })

  it('the owner reads a customer an outlet served through the management path', async () => {
    const sa = (await session(PERSONAS.superAdmin.email)).client
    const { data, error } = await sa.rpc('customer_directory_card', {
      p_outlet: OUTLETS.kalyani,
      p_customer: SHARED_CUSTOMER.id,
    })
    expect(error).toBeNull()
    expect(data).toEqual([
      expect.objectContaining({ id: SHARED_CUSTOMER.id, scope: 'business', editable: true }),
    ])
  })

  // A manager's path is the same door with a narrower lock (#57), and since
  // #62 it names one outlet: only an outlet they manage, only the customers it
  // has served, and a customer another outlet also serves cannot be renamed by
  // them. Every claim below is a hand-crafted request with the manager's real
  // token — not an absent button.
  it('a manager reads a customer their outlet served, and cannot rename one another outlet also serves', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const { data, error } = await fa.rpc('customer_directory_card', {
      p_outlet: OUTLETS.kalyani,
      p_customer: SHARED_CUSTOMER.id,
    })
    expect(error).toBeNull()
    expect(data).toEqual([
      expect.objectContaining({ id: SHARED_CUSTOMER.id, scope: 'outlets', editable: false }),
    ])

    const rename = await fa.rpc('customer_rename', {
      p_outlet: OUTLETS.kalyani,
      p_customer: SHARED_CUSTOMER.id,
      p_name: 'Renamed By A Manager',
    })
    expect(rename.error?.code).toBe('42501')
  })

  it('a manager naming an outlet they do not manage is refused, not narrowed', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const card = await fa.rpc('customer_directory_card', {
      p_outlet: OUTLETS.kanchrapara,
      p_customer: SHARED_CUSTOMER.id,
    })
    expect(card.error?.code).toBe('42501')
    const grant = await fa.rpc('customer_membership_grant', {
      p_outlet: OUTLETS.kanchrapara,
      p_customer: SHARED_CUSTOMER.id,
    })
    expect(grant.error?.code).toBe('42501')
  })

  it('a manager cannot reach a customer their outlet has never served', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const card = await fa.rpc('customer_directory_card', {
      p_outlet: OUTLETS.kalyani,
      p_customer: UNSERVED_CUSTOMER_ID,
    })
    expect(card.error).toBeNull()
    expect(card.data).toEqual([])
    const grant = await fa.rpc('customer_membership_grant', {
      p_outlet: OUTLETS.kalyani,
      p_customer: UNSERVED_CUSTOMER_ID,
    })
    expect(grant.error?.code).toBe('P0002')
  })

  it.each([
    ['a Biller', PERSONAS.billerKalyani.email],
    ['a counter device', PERSONAS.deviceKalyani.email],
    ['an Employee', PERSONAS.employeeKalyani.email],
  ])('%s calling the management path is refused', async (_who, email) => {
    const client = (await session(email)).client
    for (const call of [
      client.rpc('customer_directory_browse', {
        p_outlet: OUTLETS.kalyani,
        p_query: EVERYBODY_ALL_TIME,
        p_offset: 0,
      }),
      client.rpc('customer_directory_browse', {
        p_outlet: OUTLETS.kalyani,
        p_query: { ...EVERYBODY_ALL_TIME, search: '9000' },
        p_offset: 0,
      }),
      client.rpc('customer_directory_card', {
        p_outlet: OUTLETS.kalyani,
        p_customer: SHARED_CUSTOMER.id,
      }),
      client.rpc('customer_membership_grant', {
        p_outlet: OUTLETS.kalyani,
        p_customer: SHARED_CUSTOMER.id,
      }),
    ]) {
      expect((await call).error?.code).toBe('42501')
    }
  })

  // Gold spells and the points ledger are an outlet's since #62: readable
  // through their select policies by the owner and that outlet's managers,
  // and writable by no client at all.
  it('no client writes the membership records or the points ledger directly', async () => {
    const sa = (await session(PERSONAS.superAdmin.email)).client
    const spell = await sa.from('customer_memberships').insert({
      customer_id: SHARED_CUSTOMER.id,
      outlet_id: OUTLETS.kalyani,
      granted_by: PERSONAS.superAdmin.sub,
      expires_at: '2099-01-01T00:00:00Z',
    })
    expect(spell.error?.code).toBe('42501')
    const entry = await sa.from('customer_points_entries').insert({
      outlet_id: OUTLETS.kalyani,
      customer_id: SHARED_CUSTOMER.id,
      bill_id: SHARED_CUSTOMER.id,
      kind: 'earned',
      points: 1,
      balance_after: 1,
    })
    expect(entry.error?.code).toBe('42501')
  })

  it.each([
    ['a counter device', PERSONAS.deviceKalyani.email],
    ['a Biller', PERSONAS.billerKalyani.email],
    ["the other outlet's manager", PERSONAS.faKanchrapara.email],
  ])("%s reads no gold spell and no points of Kalyani's", async (_who, email) => {
    const client = (await session(email)).client
    const spells = await client
      .from('customer_memberships')
      .select('id')
      .eq('outlet_id', OUTLETS.kalyani)
    expect(spells.data ?? []).toEqual([])
    const points = await client
      .from('customer_points_entries')
      .select('id')
      .eq('outlet_id', OUTLETS.kalyani)
    expect(points.data ?? []).toEqual([])
  })

  it("only the owner or that outlet's manager sets its points and gold", async () => {
    for (const email of [
      PERSONAS.faKanchrapara.email,
      PERSONAS.billerKalyani.email,
      PERSONAS.deviceKalyani.email,
    ]) {
      const client = (await session(email)).client
      const { error } = await client.rpc('set_outlet_loyalty_settings', {
        p_outlet: OUTLETS.kalyani,
        p_points_enabled: true,
        p_points_earn_per_block: 5,
        p_points_earn_block_paise: 20000,
        p_points_use_cap_bp: 1000,
        p_gold_enabled: false,
        p_gold_earn_multiplier_x100: 100,
        p_points_gold_use_cap_bp: null as unknown as number,
        p_gold_duration_months: 6,
        p_gold_counter_grant: false,
        p_gold_threshold_paise: null as unknown as number,
      })
      expect(error?.code).toBe('42501')
    }
  })

  it('and the pieces that take a scope as an argument are callable by nobody', async () => {
    const sa = (await session(PERSONAS.superAdmin.email)).client
    const { error } = await sa.rpc('customer_directory_activity', { p_outlet: OUTLETS.kalyani })
    expect(error?.code).toBe('42501')
  })

  it('the internal rate counter is callable by nobody', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { error } = await biller.rpc('customer_lookup_exceeded', {
      p_caller: PERSONAS.billerKalyani.sub,
    })
    expect(error?.code).toBe('42501')
  })

  // The question the whole change turns on: a global identity must be a key to
  // one door, not a master key.
  it('a customer id legitimately held opens no other outlet’s bills', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client

    const { data: own, error: ownError } = await fa
      .from('bills')
      .select('id, outlet_id')
      .eq('customer_id', SHARED_CUSTOMER.id)
    expect(ownError).toBeNull()
    expect(own).toHaveLength(1)
    expect(own?.[0]?.outlet_id).toBe(OUTLETS.kalyani)

    const { data: theirs, error: theirsError } = await fa
      .from('bills')
      .select('id')
      .eq('customer_id', SHARED_CUSTOMER.id)
      .eq('outlet_id', OUTLETS.kanchrapara)
    expect(theirsError).toBeNull()
    expect(theirs).toEqual([])
  })

  it('and the same holds from the other outlet’s device, in the other direction', async () => {
    const device = (await session(PERSONAS.deviceKanchrapara.email)).client
    const { data, error } = await device
      .from('bills')
      .select('id')
      .eq('customer_id', SHARED_CUSTOMER.id)
      .eq('outlet_id', OUTLETS.kalyani)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

/**
 * The two-device handshake over HTTP.
 *
 * The pgTAP file proves the functions and the policies exhaustively. What this
 * layer adds is what a real session can reach through PostgREST, and the claim
 * worth making at this level is a negative one: **the confirmation code exists
 * on the tablet's screen and nowhere a client can ask for it** — not for the
 * person it was generated for, not for their manager, not for the owner.
 *
 * These probes read; the one write each attempts is a denied one, so the seeded
 * database is left as it was.
 */
describe('the management counter snapshot over HTTP', () => {
  it('lets a Franchise Admin read only their assigned outlet', async () => {
    const manager = (await session(PERSONAS.faKalyani.email)).client

    const own = await manager.rpc('counter_operations_snapshot', {
      p_outlet_ids: [OUTLETS.kalyani],
    })
    expect(own.error).toBeNull()
    // The ordinary shop: one till per outlet, which is what the seed holds and
    // what the business runs. That a manager reads EVERY counter at a two-till
    // outlet is asserted in `46_multiple_billing_devices.sql`, which builds one.
    expect(own.data).toHaveLength(1)
    expect(own.data?.every((row) => row.outlet_id === OUTLETS.kalyani)).toBe(true)

    const foreign = await manager.rpc('counter_operations_snapshot', {
      p_outlet_ids: [OUTLETS.kanchrapara],
    })
    expect(foreign.data).toBeNull()
    expect(foreign.error?.code).toBe('42501')

    const mixed = await manager.rpc('counter_operations_snapshot', {
      p_outlet_ids: [OUTLETS.kalyani, OUTLETS.kanchrapara],
    })
    expect(mixed.data).toBeNull()
    expect(mixed.error?.code).toBe('42501')
  })

  it('refuses operators, employees, and counter tablets rather than trusting device-row visibility', async () => {
    for (const persona of [
      PERSONAS.billerKalyani,
      PERSONAS.employeeKalyani,
      PERSONAS.deviceKalyani,
    ]) {
      const client = (await session(persona.email)).client
      const { data, error } = await client.rpc('counter_operations_snapshot', {
        p_outlet_ids: [OUTLETS.kalyani],
      })
      expect(data).toBeNull()
      expect(error?.code).toBe('42501')
    }
  })
})

describe('the counter handshake over HTTP', () => {
  it('the tablet sees the shift it is holding, and its own outlet', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client

    const { data: shifts, error } = await tablet
      .from('counter_shifts')
      .select('device_id, outlet_id, person_id, ended_at')
    expect(error).toBeNull()
    expect(shifts).toHaveLength(1)
    expect(shifts?.[0]?.device_id).toBe(PERSONAS.deviceKalyani.sub)
    expect(shifts?.[0]?.outlet_id).toBe(OUTLETS.kalyani)
    expect(shifts?.[0]?.ended_at).toBeNull()

    const { data: outlets } = await tablet.from('outlets').select('id')
    expect(outlets?.map((row) => row.id)).toEqual([OUTLETS.kalyani])
  })

  it('reads how its own outlet serves, which is what it serves offline, and no other', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client
    const { data, error } = await tablet
      .from('outlets')
      .select('id, dine_in_offered, takeaway_offered, table_numbers, packaging_mode')
    expect(error).toBeNull()
    expect(data?.map((row) => row.id)).toEqual([OUTLETS.kalyani])

    const other = await tablet
      .from('outlets')
      .select('packaging_price_paise')
      .eq('id', OUTLETS.kanchrapara)
    expect(other.data).toEqual([])
  })

  it('and sees no other tablet shift', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client
    const { data } = await tablet
      .from('counter_shifts')
      .select('id')
      .eq('outlet_id', OUTLETS.kanchrapara)
    expect(data).toEqual([])
  })

  it('the operator sees the shift they hold, which is what the end button acts on', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { data, error } = await biller
      .from('counter_shifts')
      .select('person_id, device_id')
      .is('ended_at', null)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.person_id).toBe(PERSONAS.billerKalyani.sub)
  })

  it('a colleague at the same outlet sees none of it', async () => {
    const employee = (await session(PERSONAS.employeeKalyani.email)).client
    const { data } = await employee.from('counter_shifts').select('id')
    expect(data).toEqual([])
  })

  it('nobody can read a confirmation code, including the person it names', async () => {
    for (const persona of [
      PERSONAS.billerKalyani,
      PERSONAS.faKalyani,
      PERSONAS.superAdmin,
      PERSONAS.deviceKalyani,
    ]) {
      const client = (await session(persona.email)).client
      const { error } = await client.from('counter_shift_requests').select('code_hash' as 'id')
      expect(error?.code).toBe('42501')
    }
  })

  it('nor can anyone select * on the requests, because that expands to the code', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { error } = await biller.from('counter_shift_requests').select('*')
    expect(error?.code).toBe('42501')
  })

  it('the setup codes are closed to every client role', async () => {
    const sa = (await session(PERSONAS.superAdmin.email)).client
    const { error } = await sa.from('counter_device_setup_codes' as 'counter_devices').select('id')
    expect(error?.code).toBe('42501')
  })

  it('nobody hand-writes themselves a shift', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { error } = await biller.from('counter_shifts').insert({
      device_id: PERSONAS.deviceKalyani.sub,
      outlet_id: OUTLETS.kalyani,
      person_id: PERSONAS.billerKalyani.sub,
      business_date: resolveBusinessDate(new Date(), '04:00'),
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
    expect(error?.code).toBe('42501')
  })

  it('and the privileged handshake functions are not RPCs anybody may call', async () => {
    const biller = (await session(PERSONAS.billerKalyani.email)).client
    const { error } = await biller.rpc(
      'confirm_counter_shift' as 'app_business_date',
      {
        p_person_id: PERSONAS.billerKalyani.sub,
        p_request_id: crypto.randomUUID(),
        p_code_hash: 'whatever',
      } as never,
    )
    expect(error).not.toBeNull()
  })
})

describe('deliberately closed surfaces', () => {
  it('the bill number counters are invisible even to the Super Admin', async () => {
    const sa = (await signIn(PERSONAS.superAdmin.email)).client
    // Not in the generated types' public surface contractually, but craft the
    // request anyway — the point is that the table is closed over REST too.
    const { error } = await sa.from('bill_number_counters' as 'bills').select('*')
    expect(error).not.toBeNull()
    expect(error?.code).toBe('42501')
  })
})

describe('the promoted expense record over HTTP', () => {
  for (const persona of [PERSONAS.billerKalyani, PERSONAS.employeeKalyani]) {
    it(`${persona.email} reads only the assigned outlet's expenses`, async () => {
      const client = (await session(persona.email)).client
      const mine = await client.from('expenses').select('*').eq('outlet_id', OUTLETS.kalyani)
      expect(mine.error).toBeNull()
      const theirs = await client.from('expenses').select('*').eq('outlet_id', OUTLETS.kanchrapara)
      expect(theirs.error).toBeNull()
      expect(theirs.data).toEqual([])
    })

    it(`${persona.email} reads the drawer's expenses and no other`, async () => {
      const client = (await session(persona.email)).client
      const mine = await client
        .from('expenses')
        .select('id, is_cash')
        .eq('outlet_id', OUTLETS.kalyani)
      expect(mine.error).toBeNull()
      expect(mine.data?.length).toBeGreaterThan(0)
      expect(mine.data?.every((row) => row.is_cash)).toBe(true)

      // Asked for by name, the seed's UPI electricity bill is still not there.
      const upi = await client.from('expenses').select('id').eq('is_cash', false)
      expect(upi.error).toBeNull()
      expect(upi.data).toEqual([])
    })

    it(`${persona.email} is refused a non-cash expense at their own outlet`, async () => {
      const client = (await session(persona.email)).client
      const result = await client.from('expenses').insert({
        outlet_id: OUTLETS.kalyani,
        business_date: resolveBusinessDate(new Date(), '04:00'),
        category: 'Other',
        is_cash: false,
        amount_paise: 100,
      })
      expect(result.error?.code).toBe('42501')
      expect(result.error?.message).toBe(
        'staff record only what leaves the drawer; a manager or the owner records the rest',
      )
    })

    it(`${persona.email} cannot record at another outlet`, async () => {
      const client = (await session(persona.email)).client
      const result = await client.from('expenses').insert({
        outlet_id: OUTLETS.kanchrapara,
        business_date: resolveBusinessDate(new Date(), '04:00'),
        category: 'Other',
        is_cash: false,
        amount_paise: 100,
      })
      expect(result.error?.code).toBe('42501')
    })
  }

  it('a tablet holding a live shift reads the drawer’s expenses and no other', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client
    const result = await tablet.from('expenses').select('id, is_cash')
    expect(result.error).toBeNull()
    expect(result.data?.length).toBeGreaterThan(0)
    expect(result.data?.every((row) => row.is_cash)).toBe(true)
  })

  it('a manager still reads the non-cash expenses at their outlet', async () => {
    const fa = (await session(PERSONAS.faKalyani.email)).client
    const result = await fa.from('expenses').select('id').eq('is_cash', false)
    expect(result.error).toBeNull()
    expect(result.data?.length).toBeGreaterThan(0)
  })

  it('an owner may read both outlets', async () => {
    const owner = (await session(PERSONAS.superAdmin.email)).client
    for (const outlet of [OUTLETS.kalyani, OUTLETS.kanchrapara]) {
      const result = await owner.from('expenses').select('*').eq('outlet_id', outlet)
      expect(result.error).toBeNull()
    }
  })

  it('the archive is absent from the generated client contract and closed over REST', async () => {
    const owner = (await session(PERSONAS.superAdmin.email)).client
    const result = await owner.from('archived_manual_ledger_days' as 'expenses').select('*')
    expect(result.error?.code).toBe('42501')
  })
})

/**
 * A tablet may name the other till at its own outlet, and no further.
 *
 * `a-counter-can-name-the-other-till` widened `counter_devices_select` so the
 * outlet-wide pipeline can say which tablet took an order -- the only fact that
 * predicts a refusal once one person may hold a shift on two tablets. A label is
 * explicitly not a security identifier, but the widening is still a widening, so
 * the boundary it must not cross is asserted here by hand-crafted request rather
 * than inferred from a screen that does not offer one.
 */
describe('a tablet reading the other tills at its outlet', () => {
  it('reads its own outlet tablets, including one already removed', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client

    const { data, error } = await tablet
      .from('counter_devices')
      .select('id, label, outlet_id')
      .order('label')

    expect(error).toBeNull()
    // Both live counters and the retired one: an order taken on a tablet since
    // removed still sits on the pipeline, and a card that cannot name the till
    // it came from is the confusion this widening exists to remove.
    expect(data?.map((row) => row.label)).toEqual([
      'Kalyani counter tablet',
      'Kalyani old tablet (removed)',
      'Kalyani second counter',
    ])
    expect(data?.every((row) => row.outlet_id === OUTLETS.kalyani)).toBe(true)
  })

  it('reads nothing of the other outlet, asked for by name', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client

    const { data, error } = await tablet
      .from('counter_devices')
      .select('id, label')
      .eq('outlet_id', OUTLETS.kanchrapara)

    // Filtered, not refused: RLS removes the rows, which is what makes naming
    // the other outlet explicitly worth no more than not naming it.
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('cannot reach the other outlet tablet by its own id', async () => {
    const tablet = (await session(PERSONAS.deviceKalyaniTwo.email)).client

    const { data } = await tablet
      .from('counter_devices')
      .select('id, label')
      .eq('id', PERSONAS.deviceKanchrapara.sub)

    expect(data).toEqual([])
  })

  it('still writes nothing to any tablet row, its own included', async () => {
    const tablet = (await session(PERSONAS.deviceKalyani.email)).client

    const { error } = await tablet
      .from('counter_devices')
      .update({ label: 'Renamed by the hardware' })
      .eq('id', PERSONAS.deviceKalyani.sub)

    // Reading a label is not holding one. Renaming stays an admin act through
    // `rename_counter_device`, and the table grants the counter no write at all.
    expect(error).not.toBeNull()
  })
})

/**
 * fixed-costs-are-spread-over-the-month (#79): staff and the counter read no
 * salary and pay none. Each probe is refused before anything is written, so it
 * leaves the seed as it found it.
 */
describe('fixed costs, for staff and the counter', () => {
  it.each([
    ['a Biller', PERSONAS.billerKalyani.email],
    ['a counter device', PERSONAS.deviceKalyani.email],
    ['an Employee', PERSONAS.employeeKalyani.email],
  ])('%s is refused its own outlet’s fixed costs and cannot pay one', async (_who, email) => {
    const client = (await session(email)).client
    const list = await client.rpc('fixed_costs_list', { p_outlet_id: OUTLETS.kalyani })
    expect(list.error?.code).toBe('42501')
    const pay = await client.rpc('record_fixed_cost_payment', {
      p_id: crypto.randomUUID(),
      p_fixed_cost_id: crypto.randomUUID(),
      p_amount_paise: 100,
      p_paid_on: '2026-10-01',
      p_counts_in: '2026-10-01',
      p_is_cash: true,
    })
    expect(pay.error?.code).toBe('42501')
    const unpaid = await client.rpc('fixed_costs_unpaid')
    expect(unpaid.error).toBeNull()
    // Nothing owed and nothing named: no amount, no category, no outlet's date.
    expect(unpaid.data).toEqual({ count: 0, months: [], paise: 0, categories: {}, today: null })
  })
})
