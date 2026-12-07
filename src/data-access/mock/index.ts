import { emptyDishWorkflow, seedDishWorkflow } from './dish-workflow'
import { seedDeliveryOrders } from './delivery'
import type { AppRole, AttendanceAdapter, DataAdapters } from '../adapters'
import { createMockAnalyticsAdapter } from './analytics'
import { assignedOutlets, outletsForRole } from '../adapters'
import { createMockAddressLookupAdapter } from './address-lookup'
import { createMockAggregatorSyncAdapter } from './aggregator-sync'
import { DEMO_OUTLET_ID, DEMO_SECOND_OUTLET_ID } from './store'
import { createDemoAccounts, createMockAccountsAdapter } from './accounts'
import { createMockAttendanceAdapter } from './attendance'
import { staffMonthsWalkthrough } from './fixtures/staff-months'
import { createMockBillingAdapter } from './billing'
import { createDemoCampaigns, createMockCampaignsAdapter, type DemoCampaigns } from './campaigns'
import { createMockCashDrawerAdapter } from './cash-drawer'
import { createDemoCounter, createMockCounterAdapter, type DemoCounter } from './counter'
import {
  createDemoCustomers,
  createDemoLoyaltyHooks,
  createMockCustomersAdapter,
  createMockCustomerDirectoryAdapter,
} from './customers'
import { createMockExpensesAdapter } from './expenses'
import { createMockExpenseCategoriesAdapter } from './expense-categories'
import { createMockFixedCostsAdapter, seedDemoFixedCosts } from './fixed-costs'
import { createMockInsightsAdapter } from './insights'
import { createDemoKitchen, createMockKitchenAdapter, type DemoKitchen } from './kitchen'
import { createMockOverviewAdapter } from './overview'
import { createMockLedgerStatementAdapter } from './ledger-statement'
import { createMockMenuAdapter } from './menu'
import { createMockOutletsAdapter } from './outlets'
import {
  createDemoChangeGates,
  createMockChangeGatesAdapter,
  type DemoChangeGates,
} from './change-gates'
import { personaFixtures } from './fixtures/personas'
import { createDemoStore } from './store'

/**
 * Everything one demo *session* holds, independent of who is currently looking
 * at it.
 *
 * **This is separate from the adapters on purpose.** Several mocks are built
 * per role — the menu refuses a Biller's write, alerts and insights enforce the
 * cross-outlet boundary — so switching roles rebuilds the adapters. If the data
 * were built with them, every role switch would start a fresh demo, and
 * *"raise an alert as the manager, flip roles, answer it as the owner"* — the
 * demonstration this whole change exists for — would show the owner an empty
 * inbox. The same applies to an employee checking in and flipping to the
 * manager to have it approved.
 *
 * So the data outlives the role, and only a reset replaces it
 * (ui-owner-console-and-demo, design D10).
 */
export interface DemoData {
  /** The one list of people — staff are accounts, and every surface reads it. */
  accounts: ReturnType<typeof createDemoAccounts>
  /**
   * One trading day described from several angles. Figures that contradict each
   * other two screens apart are how a demo stops being believed.
   */
  store: ReturnType<typeof createDemoStore>
  /** Holds its own state, so it belongs to the session rather than to a role. */
  attendance: ReturnType<typeof createMockAttendanceAdapter>
  /**
   * The global customer directory. Session-scoped rather than role-scoped for
   * the same reason as the rest: a customer saved at the counter must still be
   * there after a role switch, since one identity for the whole business is
   * exactly the thing being demonstrated.
   */
  customers: ReturnType<typeof createDemoCustomers>
  /**
   * The tablets, the pending requests and the live shifts. Session-scoped for
   * the reason everything here is: asking for a shift as the tablet and then
   * flipping to the phone to approve it is the walkthrough this feature exists
   * for, and role-scoped state would lose the request in between.
   */
  counter: DemoCounter
  /** The demo kitchen tablet's filter and acknowledgements (#70). */
  kitchen: DemoKitchen
  /**
   * The demo's change gates, every one on until the walkthrough turns it off
   * (a-release-can-be-switched-off). Session-scoped so a gate turned as the
   * owner stays turned at the counter.
   */
  changeGates: DemoChangeGates
  /**
   * The campaigns, their recipients, the stopped list and what the demo says
   * the sender is doing (a-campaign-goes-out-on-whatsapp). Session-scoped, so a
   * campaign scheduled in a walkthrough is still there after a role switch and
   * back.
   */
  campaigns: DemoCampaigns
}

export function createDemoData(
  options: {
    matureHistory?: boolean
    /**
     * Seed the dish walkthrough (each-dish-is-ticked-off): a labelled order,
     * noted dishes, a Ready side and a ticket after it. It reshapes some fixture
     * orders and adds four, so the demo asks for it and a test only when it
     * reads them; every other test starts with empty dish records.
     */
    dishWalkthrough?: boolean
    /**
     * Seed the demo outlet's fixed costs (fixed-costs-are-spread-over-the-month).
     * Their payments are expenses, so the demo asks for them and a test only
     * when it reads them; every other test's figures stay what they were.
     */
    fixedCosts?: boolean
    /**
     * Seed the delivery walkthrough (delivery-orders-are-made-not-billed): Kalyani
     * offers Delivery and carries delivery orders. They take order numbers, so
     * the demo asks for it and a test only when it reads them.
     */
    deliveryWalkthrough?: boolean
    /**
     * Add the crowd of customers last seen a while ago (#85), so choosing a
     * campaign's customers has a list to scroll. Only the demo root asks; a
     * test that does not reads the seven named customers alone.
     */
    customerCrowd?: boolean
    /**
     * Add the staff-months walkthrough (by-staff-follows-the-month, design D8):
     * one Kalyani employee per case the owner tries on By staff, their breaks
     * and their days, and a short break on the Staff persona. Only the demo root
     * asks; a test that does not keeps the people and months it always had.
     */
    staffMonthsWalkthrough?: boolean
  } = {},
): DemoData {
  const {
    dishWalkthrough = false,
    fixedCosts = false,
    deliveryWalkthrough = false,
    customerCrowd = false,
    staffMonthsWalkthrough: walkthrough = false,
    ...storeOptions
  } = options
  const store = createDemoStore({ billingLifecycle: true, ...storeOptions })
  const changeGates = createDemoChangeGates()
  if (dishWalkthrough) {
    seedDishWorkflow(store)
    if (deliveryWalkthrough) seedDeliveryOrders(store)
  } else emptyDishWorkflow(store)
  if (fixedCosts) seedDemoFixedCosts(store)
  return {
    accounts: createDemoAccounts({ staffMonthsWalkthrough: walkthrough }),
    store,
    attendance: createMockAttendanceAdapter({
      attendanceRules: store.attendanceRules,
      ...(walkthrough ? { walkthrough: (today: string) => staffMonthsWalkthrough(today) } : {}),
    }),
    // Measured against the store's own today, so the customers' thirty days
    // and the bills they are counted from agree about which day it is.
    customers: createDemoCustomers(store.today, { crowd: customerCrowd }),
    counter: createDemoCounter(),
    kitchen: createDemoKitchen(),
    changeGates,
    campaigns: createDemoCampaigns(),
  }
}

/**
 * The one attendance read that spans outlets, cut down to the ones the caller
 * can reach.
 *
 * In the real adapter this costs nothing: `countWaitingByOutlet` is a plain
 * filtered select and the RLS policies scope it. The mock holds a single store
 * shared by every role — that is deliberate, so a check-in survives a role
 * switch — so the boundary the policies draw has to be drawn here instead, as
 * the alerts and insights mocks already do. Without it a manager's navigation
 * badge would count arrivals at an outlet they cannot open, which is the one
 * thing a badge must never do (notification-badges, attention-badges spec).
 */
function withReachableWaiting(
  adapter: AttendanceAdapter,
  reach: readonly string[],
): AttendanceAdapter {
  return {
    ...adapter,
    async countWaitingByOutlet() {
      const counts = await adapter.countWaitingByOutlet()
      return counts.filter((count) => reach.includes(count.outletId))
    },
  }
}

/**
 * Everything the demo tree needs, and the only factory it may import.
 * Nothing under src/data-access/mock/ may import the Supabase client or the
 * real adapters — eslint enforces it (design D4, layer 1).
 *
 * `data` defaults to a fresh session, which is what a test wants; the demo tree
 * passes the same one across role switches.
 */
export function createMockAdapters(
  role: AppRole = 'super_admin',
  data: DemoData = createDemoData(),
): DataAdapters {
  const { accounts, store, attendance } = data

  // Who the mocks think is asking. Derived from the same persona the demo tree
  // builds its session from, so an adapter's idea of the caller cannot drift
  // from the session's — the alerts and insights mocks both enforce the
  // cross-outlet boundary from it.
  const persona = personaFixtures[role]
  const session = {
    userId: persona.profile.id,
    // The persona's single outlet, which is what every mock that scopes by
    // outlet wants. The owner has none of their own; their Kalyani manager
    // assignment is authority over that outlet rather than a home in it.
    outletId: persona.outlet?.id ?? null,
  }

  return {
    // Financial Overview is available only to owners and assigned managers.
    analytics: createMockAnalyticsAdapter(
      store,
      role === 'super_admin'
        ? null
        : role === 'franchise_admin'
          ? outletsForRole(persona.assignments, 'franchise_admin')
          : [],
    ),
    overview: createMockOverviewAdapter(
      store,
      data.counter,
      persona.profile.id,
      role === 'super_admin'
        ? null
        : role === 'franchise_admin'
          ? assignedOutlets(persona.assignments)
          : [],
    ),
    // `outlets_select`: everybody else reads the outlets their assignments name.
    outlets: createMockOutletsAdapter(
      role === 'super_admin'
        ? null
        : persona.assignments.filter((a) => a.endedOn === null).map((a) => a.outletId ?? ''),
      // How an outlet serves is written by the owner anywhere and by a manager
      // at the outlets they manage [owner, 2026-09-27]; nobody else writes it.
      {
        settings: store.serviceSettings,
        loyalty: store.loyaltySettings,
        attendanceRules: store.attendanceRules,
        writable:
          role === 'super_admin'
            ? null
            : role === 'franchise_admin'
              ? outletsForRole(persona.assignments, 'franchise_admin')
              : [],
      },
    ),
    // The persona's role and id reach the accounts mock so it refuses a
    // manager assigning themselves exactly where the database will.
    accounts: createMockAccountsAdapter(accounts, role, persona.profile.id),
    // Only the Super Admin reads waiting counts across outlets; everybody else
    // sees their own assignments' worth, exactly as the policies will answer.
    attendance:
      role === 'super_admin'
        ? attendance
        : withReachableWaiting(attendance, assignedOutlets(persona.assignments)),
    // The persona's role reaches the menu mock so it refuses a Biller's write
    // where `menu_items_write` will refuse it.
    menu: createMockMenuAdapter(
      store,
      role,
      role === 'super_admin' ? null : assignedOutlets(persona.assignments),
    ),
    billing: createMockBillingAdapter(
      store,
      {
        role,
        userId: persona.profile.id,
        outletIds: assignedOutlets(persona.assignments),
      },
      // The demo's stand-in for the ledger triggers on `bills` (#62, D6, D11).
      createDemoLoyaltyHooks(data.customers, store),
      () => [...data.kitchen.acks, ...Object.values(data.kitchen.stationAcks ?? {}).flat()],
    ),
    // The role scopes the tablet list as `counter_devices_select` will, and the
    // persona's name stands in for the username the tablet types — demo mode has
    // no usernames, and a handshake with nobody to name is not a handshake.
    kitchen: createMockKitchenAdapter(store, data.kitchen),
    changeGates: createMockChangeGatesAdapter(data.changeGates, role),
    counter: createMockCounterAdapter(
      data.counter,
      store,
      accounts,
      role,
      persona.profile.id,
      persona.profile.full_name,
      assignedOutlets(persona.assignments),
    ),
    // The role reaches the customer mock so it refuses everybody the database
    // refuses: only a billing context may resolve a phone at all.
    // With the store and the counter's own outlet, since #62: gold, the points
    // balance and eligibility are each answered for that outlet alone.
    customers: createMockCustomersAdapter(
      data.customers,
      role,
      store,
      session.outletId ?? DEMO_OUTLET_ID,
      persona.profile.id,
    ),
    // The owner's path over the same directory, and a separate adapter with its
    // own refusal: the till's widening can never widen this, nor the reverse.
    customerDirectory: createMockCustomerDirectoryAdapter(
      data.customers,
      store,
      role,
      assignedOutlets(persona.assignments),
      persona.profile.id,
      data.campaigns,
    ),
    expenses: createMockExpensesAdapter(
      store,
      role,
      persona.profile.id,
      assignedOutlets(persona.assignments),
    ),
    expenseCategories: createMockExpenseCategoriesAdapter(store, role),
    fixedCosts: createMockFixedCostsAdapter(
      store,
      role,
      persona.profile.id,
      role === 'super_admin' ? null : outletsForRole(persona.assignments, 'franchise_admin'),
    ),
    // Owners only, refused here for everybody the database will refuse. It
    // reads the same customers and bills the Customers surface does, so an
    // audience count is a count of people that surface can show.
    campaigns: createMockCampaignsAdapter(
      data.campaigns,
      data.customers,
      store,
      role,
      persona.profile.id,
    ),
    // Both enforce the boundary the RLS policies will: only the Super Admin
    // reads across outlets, and asking for somebody else's returns nothing.
    insights: createMockInsightsAdapter(store, attendance, role, session),
    // Both outlets, because the sync is a cross-outlet surface and the owner is
    // its only reader: the same reach the policies grant.
    aggregatorSync: createMockAggregatorSyncAdapter(store, role, [
      DEMO_OUTLET_ID,
      DEMO_SECOND_OUTLET_ID,
    ]),
    // Swiggy's own instance of the same seam, with its own story: an
    // independent session and mailbox mean its states are seeded separately,
    // including Kanchrapara never having been connected at all.
    swiggySync: createMockAggregatorSyncAdapter(
      store,
      role,
      [DEMO_OUTLET_ID, DEMO_SECOND_OUTLET_ID],
      { channel: 'swiggy' },
    ),
    // The drawer and the derived statement (#11). Both take the persona's id
    // rather than a role: the DATABASE decides who may reach a drawer, and both
    // of these are reached only by a Super Admin or an assigned Franchise Admin,
    // so a role branch here would be a second copy of a rule that already lives
    // in `app_may_reach_drawer()` — and the two could disagree.
    //
    // What the id IS for is attribution: a count records who took it, and an
    // edit records who last corrected it, which is how a count the owner
    // recorded and a manager later fixed avoids reading as the owner's.
    cashDrawer: createMockCashDrawerAdapter(store, persona.profile.id),
    ledgerStatement: createMockLedgerStatementAdapter(store, persona.profile.id),
    addressLookup: createMockAddressLookupAdapter(),
  }
}

export { personaFixtures } from './fixtures/personas'
export {
  OUTLET_KALYANI_ID,
  OUTLET_KANCHRAPARA_ID,
  OUTLET_MISTAKE_ID,
  outletFixtures,
} from './fixtures/outlets'
export {
  accountFixtures,
  assignmentFixtures,
  DEMO_FORMER_ACCOUNT_ID,
  DEMO_GRILLER_ACCOUNT_ID,
  DEMO_HELPER_ACCOUNT_ID,
  DEMO_KANCHRAPARA_STAFF_ACCOUNT_ID,
  DEMO_PREP_COOK_ACCOUNT_ID,
  DEMO_RETURNER_ACCOUNT_ID,
  DEMO_RUNNER_ACCOUNT_ID,
  DEMO_TWO_OUTLETS_ACCOUNT_ID,
  PENDING_ACCOUNT_ID,
} from './fixtures/accounts'
export {
  MENU_ITEM_CLASSIC_ID,
  MENU_ITEM_MAYO_ID,
  MENU_ITEM_LEBANESE_ID,
  menuCategoryFixtures,
  menuItemFixtures,
} from './fixtures/menu'
export {
  createDemoStore,
  DEMO_OUTLET_ID,
  type DemoConnectivity,
  type DemoConnectivityState,
  type DemoStore,
} from './store'
