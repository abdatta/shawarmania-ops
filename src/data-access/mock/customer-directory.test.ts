import { describe, expect, it } from 'vitest'

import {
  CUSTOMER_BILLS_PAGE_SIZE,
  CustomerActionError,
  type AppRole,
  type DirectoryBrowseQuery,
} from '../adapters'
import { withGoldSwitched } from '@/domain'

import { createDemoCustomers, createMockCustomersAdapter } from './customers'
import { createDemoStore } from './store'
import { createDemoData, createMockAdapters } from './index'
import { DEMO_OPEN_SHIFT_ID } from './fixtures/billing'
import { OUTLET_KALYANI_ID, OUTLET_KANCHRAPARA_ID } from './fixtures/outlets'
import { personaFixtures } from './fixtures/personas'
import {
  customerIdForPhone,
  DEMO_LAPSED_CUSTOMER_PHONE,
  DEMO_MEMBER_CUSTOMER_PHONE,
  DEMO_REGULAR_CUSTOMER_PHONE,
  DEMO_RETURNING_CUSTOMER_PHONE,
  DEMO_UNNAMED_CUSTOMER_PHONE,
} from './fixtures/customers'

/**
 * The owner's customer path over the demo directory (a-gold-member-is-a-label).
 *
 * The mock has to refuse everything the database will refuse and derive every
 * figure the way the database will derive it — a mock laxer than the real
 * boundary teaches a screen to expect access it will not be given.
 */

function session(role: AppRole = 'super_admin') {
  const data = createDemoData()
  return { data, adapters: createMockAdapters(role, data) }
}

const K = OUTLET_KALYANI_ID
const N = OUTLET_KANCHRAPARA_ID

/** Put a visit at an outlet on a test customer, so that outlet has served them. */
function servedAt(data: ReturnType<typeof createDemoData>, customerId: string, outletId = K) {
  data.customers.olderVisits.push({
    customerId,
    outletId,
    businessDate: data.store.businessDate(40),
    paidAt: '2026-08-01T08:00:00.000Z',
    totalPaise: 19900,
    voided: false,
  })
}
const RITIKA = customerIdForPhone(DEMO_RETURNING_CUSTOMER_PHONE)
const ARJUN = customerIdForPhone(DEMO_MEMBER_CUSTOMER_PHONE)
const MOUMITA = customerIdForPhone(DEMO_REGULAR_CUSTOMER_PHONE)
const SOURAV = customerIdForPhone(DEMO_LAPSED_CUSTOMER_PHONE)

// The Customers list as it opens: everybody, most recently seen first.
const EVERYBODY: DirectoryBrowseQuery = {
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

describe('the owner customer path — who may use it', () => {
  it.each(['biller', 'employee'] as AppRole[])('refuses %s on every method', async (role) => {
    const { customerDirectory } = session(role).adapters
    const calls = [
      () => customerDirectory.browse(K, EVERYBODY, 0),
      () => customerDirectory.browse(K, { ...EVERYBODY, search: 'ritika' }, 0),
      () => customerDirectory.card(K, RITIKA),
      () => customerDirectory.rename(K, RITIKA, 'Somebody'),
      () => customerDirectory.grantMembership(K, MOUMITA),
      () => customerDirectory.revokeMembership(K, RITIKA),
    ]
    for (const call of calls) {
      await expect(call()).rejects.toBeInstanceOf(CustomerActionError)
      await expect(call()).rejects.toMatchObject({ code: 'not_permitted' })
    }
  })

  it('keeps the two boundaries apart: the owner is refused the till’s lookup', async () => {
    const { customers } = session('super_admin').adapters
    await expect(customers.lookupByPhone(DEMO_RETURNING_CUSTOMER_PHONE)).rejects.toMatchObject({
      code: 'not_permitted',
    })
  })

  it('writes nothing when a refused grant is attempted', async () => {
    const { data, adapters } = session('biller')
    const before = data.customers.memberships.length
    await expect(adapters.customerDirectory.grantMembership(K, MOUMITA)).rejects.toThrow()
    expect(data.customers.memberships.length).toBe(before)
  })
})

describe('a manager’s directory — their own outlets only', () => {
  // The demo manager runs Kalyani. Ritika, Moumita and Imran have bought at
  // both outlets; Arjun only at Kalyani; Sourav only at Kanchrapara.

  it('finds only customers the outlet has served, and reads no other outlet', async () => {
    const { customerDirectory } = session('franchise_admin').adapters
    const everyone = (await customerDirectory.browse(K, EVERYBODY, 0)).rows.map((row) => row.id)
    expect(everyone).toEqual(expect.arrayContaining([RITIKA, ARJUN, MOUMITA]))
    expect(everyone).not.toContain(SOURAV)
    const pal = await customerDirectory.browse(K, { ...EVERYBODY, search: 'pal' }, 0)
    expect(pal.rows).toEqual([])
    // Kanchrapara is not theirs: asked about, it is refused outright.
    await expect(customerDirectory.browse(N, EVERYBODY, 0)).rejects.toMatchObject({
      code: 'not_permitted',
    })
  })

  it('answers a customer of another outlet exactly as it answers nobody', async () => {
    const { customerDirectory } = session('franchise_admin').adapters
    await expect(customerDirectory.card(K, SOURAV)).rejects.toMatchObject({ code: 'not_found' })
    await expect(customerDirectory.card(K, 'not-a-customer')).rejects.toMatchObject({
      code: 'not_found',
    })
  })

  it('reads the same outlet the owner reads, figure for figure', async () => {
    const { data, adapters } = session('franchise_admin')
    const owner = await createMockAdapters('super_admin', data).customerDirectory.card(K, RITIKA)
    const manager = await adapters.customerDirectory.card(K, RITIKA)
    expect(manager.visits30d).toBe(owner.visits30d)
    expect(manager.spend30dPaise).toBe(owner.spend30dPaise)
    expect(manager.customerSince).toBe(owner.customerSince)
  })

  it('changes gold for any customer their outlet served, recorded against them', async () => {
    const { data, adapters } = session('franchise_admin')
    // Ritika also buys at Kanchrapara; her gold here is still this outlet's.
    await adapters.customerDirectory.revokeMembership(K, RITIKA)
    const spell = data.customers.memberships.find(
      (entry) =>
        entry.customerId === RITIKA && entry.revokedAt !== null && entry.revokedBy !== null,
    )
    expect(spell).toBeDefined()
    const ended = data.customers.memberships.filter(
      (entry) =>
        entry.customerId === RITIKA &&
        entry.revokedBy === personaFixtures.franchise_admin.profile.id,
    )
    expect(ended).toHaveLength(1)

    const granted = await adapters.customerDirectory.grantMembership(K, MOUMITA)
    expect(granted.memberUntil).not.toBeNull()
    expect(granted.grantedVia).toBe('management')
  })

  it('renames only a customer who has bought nowhere else', async () => {
    const { data, adapters } = session('franchise_admin')
    expect((await adapters.customerDirectory.card(K, ARJUN)).editable).toBe(true)
    await adapters.customerDirectory.rename(K, ARJUN, 'Arjun K. Das')

    expect((await adapters.customerDirectory.card(K, RITIKA)).editable).toBe(false)
    await expect(adapters.customerDirectory.rename(K, RITIKA, 'Somebody')).rejects.toMatchObject({
      code: 'not_permitted',
    })
    expect(data.customers.byPhone.get(DEMO_RETURNING_CUSTOMER_PHONE)?.name).toBe('Ritika Sen')
  })

  it('loses the rename the moment the customer buys at another outlet, and keeps gold', async () => {
    const { data, adapters } = session('franchise_admin')
    expect((await adapters.customerDirectory.card(K, ARJUN)).editable).toBe(true)

    // Arjun is served at Kanchrapara for the first time.
    data.customers.olderVisits.push({
      customerId: ARJUN,
      outletId: OUTLET_KANCHRAPARA_ID,
      businessDate: data.store.businessDate(0),
      paidAt: new Date().toISOString(),
      totalPaise: 19900,
      voided: false,
    })

    expect((await adapters.customerDirectory.card(K, ARJUN)).editable).toBe(false)
    await expect(adapters.customerDirectory.rename(K, ARJUN, 'Somebody')).rejects.toMatchObject({
      code: 'not_permitted',
    })
    await expect(adapters.customerDirectory.revokeMembership(K, ARJUN)).resolves.toMatchObject({
      memberSince: null,
    })
  })

  it('leaves the owner free to change anybody', async () => {
    const { adapters } = session('super_admin')
    const card = await adapters.customerDirectory.card(K, RITIKA)
    expect(card).toMatchObject({ scope: 'business', editable: true })
  })
})

describe('the owner customer path — the card and its figures', () => {
  it('reports thirty days of visits and spend at the outlet, one bill a visit, voids as nothing', async () => {
    const { data, adapters } = session()
    const card = await adapters.customerDirectory.card(K, RITIKA)

    // Her Kalyani visits inside the window, and the store's own Kalyani bills.
    // The voided bill thirteen days back counts for neither; Kanchrapara's bills
    // are that outlet's.
    const inWindowOlder = data.customers.olderVisits.filter(
      (visit) =>
        visit.customerId === RITIKA &&
        visit.outletId === K &&
        !visit.voided &&
        visit.businessDate >= data.store.businessDate(29),
    )
    const storeBills = data.store.bills.filter(
      (bill) => bill.customer_id === RITIKA && bill.status === 'settled' && bill.outlet_id === K,
    )
    expect(card.visits30d).toBe(inWindowOlder.length + storeBills.length)
    expect(card.spend30dPaise).toBe(
      [
        ...inWindowOlder.map((visit) => visit.totalPaise),
        ...storeBills.map((b) => b.total_paise),
      ].reduce((sum, paise) => sum + paise, 0),
    )
    const elsewhere = await adapters.customerDirectory.card(N, RITIKA)
    expect(elsewhere.visits30d).toBeGreaterThan(0)
    expect(elsewhere.memberSince).toBeNull()
  })

  it('still says when a lapsed customer was last seen, with nothing in the window', async () => {
    const { customerDirectory } = session().adapters
    const card = await customerDirectory.card(N, SOURAV)
    expect(card).toMatchObject({ visits30d: 0, spend30dPaise: 0, memberSince: null })
    expect(card.lastSeenAt).not.toBeNull()
    expect(card.customerSince).toBeTruthy()
  })

  it('stores no figure on the customer: reading the card changes no profile', async () => {
    const { data, adapters } = session()
    const before = JSON.stringify([...data.customers.byPhone.values()])
    await adapters.customerDirectory.card(K, RITIKA)
    await adapters.customerDirectory.browse(K, EVERYBODY, 0)
    expect(JSON.stringify([...data.customers.byPhone.values()])).toBe(before)
    for (const profile of data.customers.byPhone.values()) {
      expect(Object.keys(profile).sort()).toEqual(['createdAt', 'id', 'name', 'phone'])
    }
  })
})

describe('a customer’s bills on their card (the-card-lists-every-bill)', () => {
  const SUMMARY_KEYS = [
    'billNumber',
    'billerName',
    'id',
    'paidAt',
    'paymentMethod',
    'recordedAfterShiftEnd',
    'status',
    'tillLabel',
    'totalPaise',
    'voidKind',
  ]

  it('lists every bill at the outlet as a summary, newest first, a cancelled one marked', async () => {
    const { data, adapters } = session()
    const page = await adapters.billing.listCustomerBills(K, RITIKA, 0)

    const older = data.customers.olderVisits.filter(
      (visit) => visit.customerId === RITIKA && visit.outletId === K,
    )
    const rung = data.store.bills.filter(
      (bill) => bill.customer_id === RITIKA && bill.outlet_id === K,
    )
    expect(page.bills).toHaveLength(Math.min(older.length + rung.length, CUSTOMER_BILLS_PAGE_SIZE))
    const times = page.bills.map((bill) => bill.paidAt)
    expect(times).toEqual([...times].sort().reverse())
    expect(page.bills.some((bill) => bill.status === 'void')).toBe(true)
    // What the row prints, and none of the detail.
    for (const bill of page.bills) expect(Object.keys(bill).sort()).toEqual(SUMMARY_KEYS)
  })

  it('walks a long history a page at a time, no bill twice and none missed', async () => {
    const { data, adapters } = session()
    for (let n = 0; n < 25; n += 1) servedAt(data, ARJUN)
    const seen: string[] = []
    let offset: number | null = 0
    while (offset !== null) {
      const page: Awaited<ReturnType<typeof adapters.billing.listCustomerBills>> =
        await adapters.billing.listCustomerBills(K, ARJUN, offset)
      expect(page.bills.length).toBeLessThanOrEqual(CUSTOMER_BILLS_PAGE_SIZE)
      seen.push(...page.bills.map((bill) => bill.id))
      offset = page.next
    }
    expect(new Set(seen).size).toBe(seen.length)
    expect(seen.length).toBeGreaterThan(25)
  })

  it('opens an older bill in full, its lines adding up to what the figures count', async () => {
    const { adapters } = session()
    const page = await adapters.billing.listCustomerBills(K, RITIKA, 0)
    // Below the store's own sequence: one of the visits before the demo's days.
    const older = page.bills.find((bill) => bill.billNumber <= 1000)!
    const bill = (await adapters.billing.getBill(older.id))!
    expect(bill.totalPaise).toBe(older.totalPaise)
    expect(bill.lines.reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0)).toBe(
      bill.totalPaise,
    )
    expect(bill.customerPhone).toBe(DEMO_RETURNING_CUSTOMER_PHONE)
  })

  it('gives a manager their own outlet’s bills, and refuses everybody else', async () => {
    const manager = session('franchise_admin').adapters.billing
    await expect(manager.listCustomerBills(K, RITIKA, 0)).resolves.toBeTruthy()
    await expect(manager.listCustomerBills(N, RITIKA, 0)).rejects.toMatchObject({
      code: 'not_permitted',
    })
    const biller = session('biller').adapters.billing
    await expect(biller.listCustomerBills(K, RITIKA, 0)).rejects.toMatchObject({
      code: 'not_permitted',
    })
  })
})

describe('membership', () => {
  it('reads as a member since the NEWEST grant after a revoke and a re-grant', async () => {
    const { data, adapters } = session()
    const spells = data.customers.memberships.filter((spell) => spell.customerId === RITIKA)
    const newest = spells.find((spell) => spell.revokedAt === null)
    expect(spells).toHaveLength(2)

    const card = await adapters.customerDirectory.card(K, RITIKA)
    expect(card.memberSince).toBe(newest?.grantedAt)
  })

  it('keeps a revoked spell as a record rather than deleting it', async () => {
    const { data, adapters } = session()
    const before = data.customers.memberships.length

    const card = await adapters.customerDirectory.revokeMembership(K, ARJUN)

    expect(card.memberSince).toBeNull()
    expect(data.customers.memberships).toHaveLength(before)
    const ended = data.customers.memberships.find((spell) => spell.customerId === ARJUN)
    expect(ended?.revokedAt).not.toBeNull()
    expect(ended?.revokedBy).toBeTruthy()
  })

  it('adds a new spell on a re-grant, and a second tap grants nothing twice', async () => {
    const { data, adapters } = session()
    await adapters.customerDirectory.revokeMembership(K, ARJUN)
    await adapters.customerDirectory.grantMembership(K, ARJUN)
    await adapters.customerDirectory.grantMembership(K, ARJUN)

    const spells = data.customers.memberships.filter((spell) => spell.customerId === ARJUN)
    expect(spells).toHaveLength(2)
    expect(spells.filter((spell) => spell.revokedAt === null)).toHaveLength(1)
  })

  it('tells the till the state here, the balance here and eligibility, and nothing else', async () => {
    const data = createDemoData()
    const owner = createMockAdapters('super_admin', data)
    const till = createMockAdapters('biller', data)

    const member = await till.customers.lookupByPhone(DEMO_RETURNING_CUSTOMER_PHONE)
    expect(Object.keys(member ?? {}).sort()).toEqual(
      ['goldEligible', 'id', 'name', 'phone', 'pointsBalance', 'tier'].sort(),
    )
    expect(member).toMatchObject({ id: RITIKA, name: 'Ritika Sen', tier: 'gold' })
    expect(member?.pointsBalance).toBeGreaterThan(0)

    await owner.customerDirectory.grantMembership(K, MOUMITA)
    await expect(till.customers.lookupByPhone(DEMO_REGULAR_CUSTOMER_PHONE)).resolves.toMatchObject({
      tier: 'gold',
      goldEligible: false,
    })
    await owner.customerDirectory.revokeMembership(K, MOUMITA)
    await expect(till.customers.lookupByPhone(DEMO_REGULAR_CUSTOMER_PHONE)).resolves.toMatchObject({
      tier: null,
      goldEligible: true,
    })
  })

  it('is gold at one outlet only', async () => {
    const data = createDemoData()
    const owner = createMockAdapters('super_admin', data)
    data.store.loyaltySettings.set(N, withGoldSwitched(data.store.loyaltySettings.get(K)!, true))
    await owner.customerDirectory.grantMembership(N, customerIdForPhone('+919000000107'))
    const till = createMockAdapters('biller', data)
    // The demo till stands at Kalyani, where Imran is not gold.
    await expect(till.customers.lookupByPhone('+919000000107')).resolves.toMatchObject({
      tier: null,
    })
  })

  it('carries the mark on the partial-number suggestion too', async () => {
    const store = createDemoStore()
    const customers = createDemoCustomers(store.today)
    const till = createMockCustomersAdapter(customers, 'biller', store)
    const suggested = await till.suggestByPartialPhone('9000')
    expect(suggested?.customer).toMatchObject({ id: RITIKA, tier: 'gold' })
  })

  it('leaves a bill rung for a member marked after the membership is revoked', async () => {
    const data = createDemoData()
    const owner = createMockAdapters('super_admin', data)
    const till = createMockAdapters('biller', data)

    const before = await till.billing.listShiftHistory(DEMO_OPEN_SHIFT_ID)
    const hers = before.bills.find((bill) => bill.customerPhone === DEMO_RETURNING_CUSTOMER_PHONE)
    expect(hers?.customerTier).toBe('gold')

    await owner.customerDirectory.revokeMembership(K, RITIKA)

    const after = await till.billing.listShiftHistory(DEMO_OPEN_SHIFT_ID)
    expect(after.bills.find((bill) => bill.id === hers?.id)?.customerTier).toBe('gold')
  })
})

describe('correcting a name', () => {
  it('changes the profile and leaves every bill with the name it snapshotted', async () => {
    const { data, adapters } = session()
    const snapshotted = data.store.bills
      .filter((bill) => bill.customer_id === MOUMITA)
      .map((bill) => bill.customer_name)
    expect(snapshotted.length).toBeGreaterThan(0)

    const card = await adapters.customerDirectory.rename(K, MOUMITA, '  Moumita Ghosh  ')

    expect(card.name).toBe('Moumita Ghosh')
    expect(
      data.store.bills.filter((bill) => bill.customer_id === MOUMITA).map((b) => b.customer_name),
    ).toEqual(snapshotted)
  })

  it('refuses to erase a name', async () => {
    const { data, adapters } = session()
    await expect(adapters.customerDirectory.rename(K, MOUMITA, '   ')).rejects.toMatchObject({
      code: 'name_required',
    })
    expect(data.customers.byPhone.get(DEMO_REGULAR_CUSTOMER_PHONE)?.name).toBe('Moumta Ghosh')
  })

  it('names a customer who never gave one', async () => {
    const { customerDirectory } = session().adapters
    const unnamed = customerIdForPhone(DEMO_UNNAMED_CUSTOMER_PHONE)
    await expect(customerDirectory.rename(K, unnamed, 'Tanmoy')).resolves.toMatchObject({
      name: 'Tanmoy',
    })
  })
})
