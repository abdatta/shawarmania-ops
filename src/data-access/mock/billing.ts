import { emptyDishWorkflow, readyQuantity, workflowLines } from './dish-workflow'
import {
  DELIVERY_TAKE_BACK_MS,
  applyHandover,
  applyTakeBack,
  deliveryDayStats,
  deliveryHistory,
  demoDelivery,
  isDeliveryOrder,
  shiftHandovers,
} from './delivery'
import {
  AWAITING_ORDER_NUMBER,
  isAwaitingOrderNumber,
  UNSENT_ORDER_REFERENCE,
  billTotals,
  businessDayEnd,
  classifySync,
  resolveBusinessDate,
  isPackagingLine,
  lineTotalPaise,
  isTableNumber,
  ticketEditDeadlineMs,
} from '@/domain'
// The filter's one definition, which the server's list is held to (billing-history-reads-what-it-shows).
import { applyBillFilter, dayTablets, sortKey } from '@/features/billing/bill-filter'
import { demoReceiptToken, receiptLink } from '@/lib/receipt-link'
import { gstIncludedSplit } from '@/domain/gst-split'

import {
  BillingActionError,
  type AppRole,
  CUSTOMER_BILLS_PAGE_SIZE,
  MANAGER_BILL_ROWS_PAGE_SIZE,
  ROUTINE_COMMAND_RESULTS,
  BILLING_PAYMENT_METHODS,
  type BillDraft,
  type BillDiscountDraft,
  type BillLineDraft,
  type BillingAdapter,
  type BillingAttentionItem,
  type BillingAttributionOutcome,
  type BillingAttributionReview,
  type BillingBill,
  type BillingDayStats,
  type BillingOrder,
  type CounterBiller,
  type CounterShift,
  type CounterState,
  type CustomerTier,
  type PaymentAllocation,
  type QueuedBill,
  type SaveOrderInput,
  type ServiceFacts,
} from '../adapters'
import type { Tables } from '../database.types'
import { liveAssignments } from '../adapters'
import { accountFixtures, assignmentFixtures } from './fixtures/accounts'

/**
 * Can this person hold a shift at this counter? A live `biller` assignment at
 * this outlet, which since multi-outlet-people is the question the database
 * asks too — `app_profile_has(biller_profile_id, 'biller', outlet_id)`.
 */
const DEMO_GST_REGISTRATION = {
  gstin: '19ABAFD3896L1ZV',
  legalName: 'De & Datta LLP',
  address: 'A-10/399, Kalyani, Nadia, West Bengal 741235',
  stateName: 'West Bengal',
  stateCode: '19',
  sac: '996331',
  rateBp: 500,
  cgstRateBp: 250,
  sgstRateBp: 250,
} as const

function billsAt(personId: string, outletId: string): boolean {
  return liveAssignments(assignmentFixtures[personId] ?? []).some(
    (assignment) => assignment.role === 'biller' && assignment.outletId === outletId,
  )
}
import { DEMO_BILLER_ID, DEMO_COUNTER_DEVICE_ID } from './fixtures/billing'
import { outletFixtures } from './fixtures/outlets'
import type { DemoLoyaltyHooks } from './customers'
import { DEMO_BILL_NUMBER_BASE, DEMO_OUTLET_ID, type DemoStore } from './store'

/**
 * The mock counter: an in-memory command queue that behaves the way the real
 * outbox is specified to, and is honest about being none of its durability.
 *
 * **Every tablet command queues uniformly** — save, revise, cancel, prepare,
 * un-pay, cancel-after-paid, pay-order and the direct bill alike — because that
 * is what the live adapter does at the IndexedDB boundary: the command becomes
 * durable locally, the screen sees its own effect immediately through a
 * projection over the queue, and the simulated ~400ms send is the only thing
 * that mints permanent rows and numbers.
 *
 * Four clauses of `openspec/specs/counter-billing/spec.md` are mirrored here on
 * purpose, each beside the sentence it comes from:
 *
 *  - a command's identity is its **client-generated UUID**, and the same id
 *    twice is refused rather than applied twice;
 *  - **numbers are assigned on delivery**, per outlet, sequentially — never by
 *    the accepting screen;
 *  - a **cancelled** order or bill consumes no number, so the sequence has no
 *    gap;
 *  - a settled bill is **append-only** apart from the two reasoned counter-kind
 *    unwinds, which stamp their structured kind at delivery exactly as the
 *    database does.
 *
 * Guards run at acceptance against the **projected** state — store rows plus
 * every not-yet-delivered command — so the demo cannot walk into a refusal
 * production enforces, even while a matching command is still in flight.
 */

/** How long a command takes to "reach the server" after local acceptance. */
const SEND_LATENCY_MS = 400

/** How often the state is re-emitted while anything waits, for the age-based escalation. */
const TICK_MS = 1000

function nameOf(profileId: string): string {
  return accountFixtures.find((account) => account.id === profileId)?.full_name ?? 'Unknown biller'
}

function toShift(row: Tables<'counter_shifts'>): CounterShift {
  return {
    id: row.id,
    outletId: row.outlet_id,
    billerProfileId: row.person_id,
    billerName: nameOf(row.person_id),
    businessDate: row.business_date,
    openedAt: row.opened_at,
  }
}

/**
 * One accepted-but-undelivered tablet command: everything needed both to show
 * its effect before delivery and to apply it to the store once the simulated
 * send lands.
 */
interface PendingCommand {
  commandId: string
  type:
    | 'create_order'
    | 'revise_order'
    | 'cancel_order'
    | 'pay_order'
    | 'pay_now'
    | 'set_order_preparation'
    | 'void_order_payment'
    | 'cancel_paid_order'
    | 'hand_over_delivery'
    | 'take_back_delivery_handover'
  /** When the counter accepted it — drives ordering, windows and escalation. */
  acceptedAtMs: number
  /** Mutate the store. Runs once, at delivery. Numbers are spent here only. */
  apply: () => void
}

export interface MockBillingContext {
  role: AppRole
  userId: string
  outletIds: readonly string[]
}

/** Mirrors the live adapter: a refusal names its order, or it does not. */
function mockRefusedOrderNumber(result: unknown): number | null {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return null
  const named = (result as { orderNumber?: unknown }).orderNumber
  return typeof named === 'number' && Number.isFinite(named) ? named : null
}

/**
 * An order's lines as its bill holds them: without the order-item identity,
 * which belongs to the order. A bill read from the server never carries one, so
 * the bill shown before delivery matches the one shown after.
 */
function asBillLines(lines: readonly BillLineDraft[]): BillLineDraft[] {
  return lines.map(({ orderLineId: _orderLineId, ...line }) => line)
}

export function createMockBillingAdapter(
  store: DemoStore,
  context: MockBillingContext = {
    role: 'biller',
    userId: DEMO_BILLER_ID,
    outletIds: [store.shifts.find((shift) => shift.ended_at === null)?.outlet_id ?? ''],
  },
  /**
   * Where a settled or voided bill's points go (a-regular-earns-points-and-gold).
   * The real database does this in triggers on `bills`; a test of billing alone
   * leaves it out and nothing is earned.
   */
  loyalty?: DemoLoyaltyHooks,
  /**
   * The demo kitchens' acknowledgements, for the Stats tab's Seen
   * (billing-day-at-a-glance). They live with the demo kitchen, not the store;
   * a test of billing alone has none.
   */
  kitchenAcks: () => readonly { orderId: string }[] = () => [],
): BillingAdapter {
  /**
   * The dish records (each-dish-is-ticked-off). A store that was never seeded
   * with the walkthrough starts with none, and gets an empty set here so every
   * read and revision has somewhere to look.
   */
  const dish = () => {
    if (!store.dishWorkflow) emptyDishWorkflow(store)
    return store.dishWorkflow!
  }
  const listeners = new Set<() => void>()
  const paymentCorrections = new Map<string, PaymentAllocation[][]>()
  const attributionReviews = new Map<string, BillingAttributionReview>()
  /** When this tablet accepted a payment — the grace windows measure from here. */
  const acceptedPaymentTimes = new Map<string, number>()
  /** Undelivered commands by client id — the mock's stand-in for the outbox. */
  const pending = new Map<string, PendingCommand>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  let tick: ReturnType<typeof setInterval> | null = null
  let paymentClockOffsetMs = 0
  const paymentNow = () => Date.now() + paymentClockOffsetMs

  /** Side-data the projections and deliveries need, keyed by command id. */
  const pendingPayNowDrafts = new Map<string, BillDraft>()
  const pendingOrderInputs = new Map<string, SaveOrderInput>()
  const pendingRevisions = new Map<
    string,
    { orderId: string; shiftId: string; input: SaveOrderInput }
  >()
  const pendingCancellations = new Map<
    string,
    { orderId: string; shiftId: string; reason: string }
  >()
  const pendingPreparations = new Map<string, { orderId: string; prepared: boolean }>()
  const pendingOrderPayments = new Map<
    string,
    {
      orderId: string
      shiftId: string
      billId: string
      payments: PaymentAllocation[]
      paidAt: string
      paymentBusinessDate: string
    }
  >()
  const pendingUnwinds = new Map<
    string,
    { orderId: string; billId: string | null; shiftId: string; reason: string }
  >()
  /** Queued handovers and take-backs, by command id (delivery-orders-are-made-not-billed). */
  const pendingDelivery = new Map<string, { orderId: string; at: string }>()

  const sortedPending = () => [...pending.values()].sort((a, b) => a.acceptedAtMs - b.acceptedAtMs)

  function compareShiftBills(left: BillingBill, right: BillingBill) {
    const leftAcceptedAt = acceptedPaymentTimes.get(left.id)
    const rightAcceptedAt = acceptedPaymentTimes.get(right.id)
    if (leftAcceptedAt !== undefined || rightAcceptedAt !== undefined) {
      if (leftAcceptedAt === undefined) return 1
      if (rightAcceptedAt === undefined) return -1
      if (leftAcceptedAt !== rightAcceptedAt) return rightAcceptedAt - leftAcceptedAt
    }
    return right.paidAt.localeCompare(left.paidAt)
  }

  if (context.role === 'biller') {
    for (const seedDraft of store.billingQueueSeeds) {
      const draftCopy = structuredClone(seedDraft)
      // Seeded thirty seconds old: the queue a walkthrough arrives to find has
      // been waiting, and its indicator says so honestly. Deliberately **not**
      // registered in `acceptedPaymentTimes`: that map records payments this
      // session accepted, and a pre-session bill must not hold the day's
      // close-shift gate hostage to a window the walkthrough never opened.
      pending.set(draftCopy.clientId, {
        commandId: draftCopy.clientId,
        type: 'pay_now',
        acceptedAtMs: Date.now() - 30_000,
        apply: () => applyPayNow(draftCopy),
      })
      pendingPayNowDrafts.set(draftCopy.clientId, draftCopy)
    }
  }

  /**
   * The shift this counter is running, scoped to the outlets the caller reaches.
   *
   * Unscoped it returned *any* open shift in the store, which was correct only
   * while exactly one could exist. A walkthrough can now end a shift, hand over
   * and open another, and both outlets carry shift rows — so an unscoped read
   * would let Kanchrapara's counter answer for Kalyani's, which is the one
   * question outlet isolation exists to refuse.
   */
  function openShiftRow(): Tables<'counter_shifts'> | undefined {
    return store.shifts.find(
      (row) => row.ended_at === null && context.outletIds.includes(row.outlet_id),
    )
  }

  function buildSnapshot(): CounterState {
    // The queue holds what has **not** gone. A delivered command leaves it,
    // because by then its effect is a row in the store and an outbox that never
    // empties is not an outbox — it is a log with a misleading name.
    const waiting = sortedPending()
    // The chrome's queue card is about money waiting to land; other commands
    // count toward `pending` without pretending to be bills.
    const queuedBills: QueuedBill[] = waiting
      .filter((command) => command.type === 'pay_now')
      .map((command) => {
        const draft = pendingPayNowDrafts.get(command.commandId)
        return {
          clientId: command.commandId,
          totalPaise: draft
            ? billTotals(
                draft.lines.map((line) => ({
                  unitPricePaise: line.unitPricePaise,
                  quantity: line.quantity,
                })),
              ).totalPaise
            : 0,
          businessDate: draft?.businessDate ?? store.today,
          queuedAt: command.acceptedAtMs,
        }
      })
      .sort((a, b) => a.queuedAt - b.queuedAt)
    const row = openShiftRow()

    return {
      shift: row ? toShift(row) : null,
      queued: queuedBills,
      sync: {
        pending: waiting.length,
        kind: classifySync({
          pending: waiting.length,
          oldestQueuedAt: waiting[0]?.acceptedAtMs ?? null,
          now: Date.now(),
        }),
      },
    }
  }

  function emit() {
    snapshot = buildSnapshot()
    for (const listener of listeners) listener()
  }

  /**
   * Keep re-emitting while commands wait, so the indicator can escalate on age
   * as well as on count — a single command stuck for two minutes is the case a
   * count-only rule would never notice.
   *
   * Only while something is actually watching. An interval that outlived the
   * screen it feeds would tick for the life of the tab, holding the whole queue
   * alive behind it.
   */
  function syncTicker() {
    const waiting = pending.size > 0 && listeners.size > 0
    if (waiting && tick === null) {
      tick = setInterval(emit, TICK_MS)
    } else if (!waiting && tick !== null) {
      clearInterval(tick)
      tick = null
    }
  }

  /**
   * Connectivity is watched only while somebody is subscribed, and the handlers
   * come off again when the last of them leaves. A demo session that is
   * navigated away from must not leave listeners on `window` — four role
   * switches would otherwise accumulate eight.
   */
  const onOnline = () => {
    drain()
    emit()
  }
  const onOffline = () => {
    // Whatever had not gone stops trying. The counter carries on regardless;
    // that is the entire point of the queue.
    for (const [commandId, timer] of timers) {
      clearTimeout(timer)
      timers.delete(commandId)
    }
    emit()
    syncTicker()
  }

  /**
   * The demo indicator's own connectivity, unsubscribed with everything else.
   * Held here rather than inside `watchConnectivity` so the same on/off pairing
   * governs it: a demo navigated away from must leave nothing behind on the
   * store either.
   */
  let unwatchStore: (() => void) | null = null

  function watchConnectivity(on: boolean) {
    if (on) {
      // Routed through the same two handlers the browser's events use, so
      // reconnecting from the indicator is the ordinary reconnection rather
      // than a second delivery path that could settle work twice.
      unwatchStore ??= store.connectivity.subscribe(() =>
        store.connectivity.isOnline() ? onOnline() : onOffline(),
      )
    } else {
      unwatchStore?.()
      unwatchStore = null
    }
    if (typeof window === 'undefined') return
    if (on) {
      window.addEventListener('online', onOnline)
      window.addEventListener('offline', onOffline)
    } else {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }

  function isOnline(): boolean {
    // Two sources, and offline if either says so.
    //
    // `navigator.onLine` reports link state rather than reachability, which is
    // a weak signal — and exactly the right strength for a mock whose only job
    // is to reach three visual states the way a real tablet reaches them. The
    // demo's own flag is what a demonstrator sets deliberately; keeping the
    // browser's answer beside it means a venue whose wifi actually dies shows
    // the honest thing rather than a control still claiming to be online.
    const browserOnline = typeof navigator === 'undefined' || navigator.onLine !== false
    return store.connectivity.isOnline() && browserOnline
  }

  function actorName(id: string | null): string | null {
    if (!id) return null
    return accountFixtures.find((account) => account.id === id)?.full_name ?? 'Former team member'
  }

  function deviceLabelAt(deviceId: string, instant: string): string | null {
    return (
      store.counterDeviceHistory
        .filter(
          (history) =>
            history.device_id === deviceId &&
            history.valid_from <= instant &&
            (history.valid_to === null || instant < history.valid_to),
        )
        .sort((left, right) => right.valid_from.localeCompare(left.valid_from))[0]?.label ?? null
    )
  }

  /**
   * The day change, projected at read time because the demo has no scheduler:
   * a paid order nobody ticked reads prepared at the cutover ending its
   * payment's business day once that has passed, as the live sweep stamps it
   * (#69). Nothing is written.
   */
  function preparedAtOf(row: Tables<'orders'>): string | null {
    if (row.prepared_at !== null || row.status !== 'paid') return row.prepared_at
    const cutover = outletFixtures.find(
      (outlet) => outlet.id === row.outlet_id,
    )?.business_day_cutover
    if (!cutover) return null
    // The demo holds an upfront payment beside its order until preparation, and
    // only then writes the bill; either one says which day the money landed on.
    const bill = row.bill_id ? store.bills.find((candidate) => candidate.id === row.bill_id) : null
    const held = store.orderPayments.get(row.id)
    const paymentDate =
      bill?.payment_business_date ?? (held ? resolveBusinessDate(held.paidAt, cutover) : null)
    if (paymentDate === null) return null
    const end = businessDayEnd(paymentDate, cutover)
    return Date.parse(end) <= paymentNow() ? end : null
  }

  function orderView(row: Tables<'orders'>): BillingOrder {
    return {
      id: row.id,
      label:
        row.status === 'cancelled' || (row.status === 'paid' && preparedAtOf(row))
          ? null
          : (dish().labels[row.id] ?? null),
      outletId: row.outlet_id,
      deviceId: row.device_id,
      orderNumber: row.order_number,
      // Delivered orders carry their permanent number; only queued ones speak
      // of a local reference — matching the live adapter exactly.
      businessDate: row.business_date,
      orderedAt: row.ordered_at,
      preparedAt: preparedAtOf(row),
      status: row.status,
      creatorId: row.created_by,
      creatorName: actorName(row.created_by) ?? 'Unknown operator',
      // The tablet that took it, so the demo pipeline explains a refusal the
      // same way the live one does.
      deviceLabel: deviceLabelAt(row.device_id, row.ordered_at),
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      // The snapshot, never the live membership: a revocation tonight does not
      // take the mark off an order rung at lunch.
      customerTier: row.customer_tier,
      serviceType: row.service_type,
      tableNumber: row.table_number,
      lines: workflowLines(
        store,
        store.orderItems.filter((line) => line.order_id === row.id).map(lineView),
      ),
      discounts: (store.orderDiscounts.get(row.id) ?? []).map((discount) => ({ ...discount })),
      roundingPaise: row.rounding_paise,
      totalPaise: row.total_paise,
      cancelReason: row.cancel_reason,
      cancelledAt: row.cancelled_at,
      cancelledByName: actorName(row.cancelled_by),
      paidAt: row.paid_at,
      billId: row.bill_id,
      ...(isDeliveryOrder(store, row.id)
        ? {
            delivery: true,
            handedOverAt: store.dishWorkflow?.delivery?.orders[row.id]?.handedOverAt ?? null,
          }
        : {}),
    }
  }

  /**
   * The ticket's edit window over the mock's own payment clock, as an ISO
   * instant or null while it has not started.
   *
   * `acceptedAtMs` is epoch milliseconds on the demo clock; the domain function
   * speaks ISO, so the two are bridged here rather than in two copies of the
   * rule.
   */
  function mockEditDeadline(
    acceptedAtMs: number | undefined,
    preparedAt: string | null,
    settlesAnOrder: boolean,
  ): string | null {
    if (acceptedAtMs === undefined) return null
    const deadline = ticketEditDeadlineMs({
      paidAt: new Date(acceptedAtMs).toISOString(),
      preparedAt,
      settlesAnOrder,
    })
    return deadline === null ? null : new Date(deadline).toISOString()
  }

  function billView(row: Tables<'bills'>): BillingBill {
    return billViewOf(row)
  }

  /** `items` stands in for the store's lines on a bill the store does not hold. */
  function billViewOf(row: Tables<'bills'>, items?: Tables<'bill_items'>[]): BillingBill {
    const order = row.order_id
      ? store.orders.find((candidate) => candidate.id === row.order_id)
      : null
    const payments =
      paymentCorrections.get(row.id)?.at(-1) ??
      store.billPayments.get(row.id) ??
      (row.payment_method ? [{ method: row.payment_method, amountPaise: row.total_paise }] : [])
    if (payments.length === 0) throw new Error(`Bill ${row.id} has no payment allocations.`)
    const acceptedAt = acceptedPaymentTimes.get(row.id)
    return {
      id: row.id,
      outletId: row.outlet_id,
      billNumber: row.bill_number,
      orderId: row.order_id,
      orderNumber: order?.order_number ?? null,
      businessDate: row.business_date,
      orderedAt: row.ordered_at,
      paidAt: row.paid_at,
      paymentBusinessDate: row.payment_business_date,
      payments,
      paymentRevision: paymentCorrections.get(row.id)?.length ?? 0,
      /*
        The same derived window the live database computes (#55): five minutes
        past the later of payment and preparation, and no deadline at all while
        an order's food is still owed. Demo mode has to answer exactly as the
        live adapter does or the walkthrough teaches the wrong rule.

        The mock's clock for a payment is the moment it was accepted here rather
        than the row's stored `paid_at`, because the demo advances it.
      */
      paymentEditable:
        acceptedAt !== undefined &&
        context.role === 'biller' &&
        row.status === 'settled' &&
        openShiftRow()?.device_id === row.counter_device_id,
      paymentEditableUntil: mockEditDeadline(
        acceptedAt,
        // Projected, so a preparation accepted here and not yet delivered still
        // starts the clock. The tablet must never be more permissive than the
        // server about when a window closes.
        (row.order_id
          ? projectedOrders(row.outlet_id).find((candidate) => candidate.id === row.order_id)
              ?.preparedAt
          : null) ??
          order?.prepared_at ??
          null,
        row.order_id !== null,
      ),
      paymentMethod: payments.length === 1 ? payments[0]!.method : 'mixed',
      status: row.status,
      billerName: actorName(row.biller_profile_id) ?? 'Counter operator',
      tillLabel: row.counter_device_id ? deviceLabelAt(row.counter_device_id, row.paid_at) : null,
      entrySource: row.entry_source === 'paper' ? 'paper' : 'counter',
      enteredByName: actorName(row.entered_by),
      enteredAt: row.entered_at,
      ...(row.biller_profile_id ? { billerId: row.biller_profile_id } : {}),
      recordedAfterShiftEnd: row.recorded_after_shift_end,
      attributionShiftEndedAt: row.attribution_shift_ended_at,
      attributionReview: attributionReviews.get(row.id) ?? null,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      customerTier: row.customer_tier,
      serviceType: row.service_type,
      tableNumber: row.table_number,
      lines: (items ?? store.billItems.filter((line) => line.bill_id === row.id)).map(lineView),
      discounts: (store.billDiscounts.get(row.id) ?? []).map((discount) => ({ ...discount })),
      roundingPaise: row.rounding_paise,
      totalPaise: row.total_paise,
      voidKind: row.void_kind,
      voidReason: row.void_reason,
      voidedAt: row.voided_at,
      voidedBy: row.voided_by ? { id: row.voided_by, name: actorName(row.voided_by) } : null,
      // A demonstration walks the whole receipt story, share sheet included, so
      // the link is present and operable. It is built never to resolve: minted
      // tokens are base64url and carry no `~`, so `demo~` cannot name a real
      // bill by construction rather than by luck. A demo that hands out a live
      // URL over fixture data is a demo that leaks.
      receiptUrl: receiptLink(demoReceiptToken(row.bill_number)),
      // Fixture status only: demo never calls a provider or creates a real job.
      receiptDelivery:
        row.customer_phone && row.status === 'settled'
          ? {
              state: row.bill_number % 5 === 0 ? 'failed' : 'delivered',
              failureCode: row.bill_number % 5 === 0 ? 'provider_failed' : null,
            }
          : null,
    }
  }

  function referenceLabel(order: Pick<BillingOrder, 'orderNumber'>): string {
    return isAwaitingOrderNumber(order.orderNumber)
      ? UNSENT_ORDER_REFERENCE
      : `#${order.orderNumber}`
  }

  function requireOpenShift() {
    const shift = openShiftRow()
    if (!shift) throw new BillingActionError('no_shift', 'No shift is open on this tablet.')
    return shift
  }

  function requireReason(reason: string) {
    const clean = reason.trim()
    if (!clean) throw new BillingActionError('reason_required', 'Add a reason before continuing.')
    return clean
  }

  function requireExactPayments(
    payments: PaymentAllocation[],
    totalPaise: number,
  ): PaymentAllocation[] {
    const clean = structuredClone(payments)
    if (
      clean.length === 0 ||
      new Set(clean.map((payment) => payment.method)).size !== clean.length ||
      clean.some(
        (payment) => !Number.isSafeInteger(payment.amountPaise) || payment.amountPaise <= 0,
      ) ||
      clean.reduce((sum, payment) => sum + payment.amountPaise, 0) !== totalPaise
    ) {
      throw new BillingActionError(
        'payment_mismatch',
        'The payment split must exactly match the bill total.',
      )
    }
    return clean
  }

  function requireManager(outletId: string) {
    if (
      !['super_admin', 'franchise_admin'].includes(context.role) ||
      (context.role !== 'super_admin' && !context.outletIds.includes(outletId))
    ) {
      throw new BillingActionError('not_permitted', 'You cannot manage billing at this outlet.')
    }
  }

  function requireTabletOperator() {
    if (context.role !== 'biller') {
      throw new BillingActionError(
        'not_permitted',
        'Only the originating tablet can resolve this item.',
      )
    }
    return requireOpenShift()
  }

  /**
   * Each line under its order-item identity: a line already on the order keeps
   * its own, and a line the biller added is given one now, when the command is
   * accepted. Minted here rather than when the command is applied, as the live
   * adapter does, so an order still in the queue reads back under the
   * identities it will be stored with, and a revision queued behind its create
   * names the same lines.
   */
  function identifiedLines(lines: readonly BillLineDraft[]): BillLineDraft[] {
    return lines.map((line) => ({
      ...line,
      orderLineId: line.orderLineId ?? line.workflowLineId ?? crypto.randomUUID(),
    }))
  }

  function replaceOrderLines(
    orderId: string,
    lines: BillLineDraft[],
    discounts: readonly BillDiscountDraft[] = [],
  ) {
    const oldLines = store.orderItems.filter((line) => line.order_id === orderId)
    const records = dish()
    for (const line of lines) {
      const id = line.orderLineId ?? line.workflowLineId
      if (!id) continue
      const old = oldLines.find((item) => item.id === id)
      const locked =
        (records.preparations[id] ?? 0) > 0 || (old && readyQuantity(store, id, old.quantity) > 0)
      if (!locked) records.notes[id] = line.note?.trim() || null
      // A line this edit adds is marked, as the database's trigger does.
      if (!old && line.kind !== 'packaging') {
        records.additions ??= {}
        records.additions[id] = new Date().toISOString()
      }
    }
    for (const old of oldLines)
      if (!lines.some((line) => (line.orderLineId ?? line.workflowLineId) === old.id)) {
        delete records.notes[old.id]
        delete records.preparations[old.id]
      }
    store.orderItems = store.orderItems.filter((line) => line.order_id !== orderId)
    lines.forEach((line) => {
      store.orderItems.push({
        // Only the dish ticks' composer writes a note; every other line has none.
        note: line.note?.trim() || null,
        // Positional identities collided: drop the first line, add another, and
        // the new one took the identity the survivor already held.
        id: line.orderLineId ?? crypto.randomUUID(),
        order_id: orderId,
        menu_item_id: line.menuItemId || null,
        item_name: line.itemName,
        unit_price_paise: line.unitPricePaise,
        quantity: line.quantity,
        line_total_paise: lineTotalPaise(line.unitPricePaise, line.quantity),
        // Written from the line, not as nought. Hardcoding these threw away the
        // menu discount the counter had already captured, so the order read
        // back at its list price and the bill detail showed no discount at all.
        discount_paise: line.discountPaise ?? 0,
        discount_percent_bp: line.discountPercentBp ?? null,
        category_name: line.categoryName ?? null,
        kind: line.kind ?? 'item',
      })
    })
    // A revision restates the whole order, so its discounts are replaced rather
    // than merged — the same rule the real `revise_order` command follows.
    store.orderDiscounts.set(
      orderId,
      discounts.map((discount) => ({ ...discount })),
    )
  }

  /**
   * What an order comes to, discounts and rounding included.
   *
   * The discounts are not optional decoration here: this figure is what the
   * tender is validated against, so computing it gross rejects the exact
   * payment a biller just allocated against the discounted total the panel
   * showed them.
   */
  function totalsOf(lines: BillLineDraft[], discounts: readonly BillDiscountDraft[] = []) {
    return billTotals(
      lines.map((line) => ({ unitPricePaise: line.unitPricePaise, quantity: line.quantity })),
      {
        discountPaise:
          lines.reduce((sum, line) => sum + (line.discountPaise ?? 0), 0) +
          discounts.reduce((sum, discount) => sum + discount.amountPaise, 0),
      },
    )
  }

  /**
   * How an order or bill was served, as stored beside its row. A record from
   * before these choices existed has none, which reads as neither, no table.
   */
  function serviceOf(facts: ServiceFacts | undefined): Required<ServiceFacts> {
    const serviceType = facts?.serviceType ?? null
    return {
      serviceType,
      // A table only ever travels with dine-in, as the database's check will say.
      tableNumber: serviceType === 'dine_in' ? (facts?.tableNumber ?? null) : null,
    }
  }

  /**
   * The database's `orders_mark_shared_table`, done here: whenever an order is
   * left open at a table another open order holds, every one of them is marked,
   * and nothing ever unmarks it (design D11). Never a refusal.
   */
  function markSharedTable(row: Tables<'orders'>) {
    if (row.status !== 'open' || row.table_number === null) return
    const atTable = store.orders.filter(
      (order) =>
        order.outlet_id === row.outlet_id &&
        order.table_number === row.table_number &&
        order.status === 'open',
    )
    if (atTable.length < 2) return
    for (const order of atTable) order.table_shared = true
  }

  /** A stored line read back, with the packaging line marked as what it is. */
  function lineView(line: Tables<'order_items'> | Tables<'bill_items'>): BillLineDraft {
    const packaging = line.kind === 'packaging'
    return {
      ...('order_id' in line ? { orderLineId: line.id } : {}),
      menuItemId: packaging ? '' : (line.menu_item_id ?? line.id),
      itemName: line.item_name,
      unitPricePaise: line.unit_price_paise,
      quantity: line.quantity,
      discountPaise: line.discount_paise,
      discountPercentBp: line.discount_percent_bp,
      categoryName: line.category_name,
      ...(packaging ? { kind: 'packaging' as const } : {}),
    }
  }

  /**
   * The shape the command boundary will check (design D8), refused here first
   * so a demo cannot accept what the database will not: a table only with
   * dine-in and in range, at most one packaging line, and a packaging line with
   * no menu item, no category and a discount of nothing or all of it.
   *
   * **Never** against the outlet's current choices: an offline tablet may have
   * rung the order before the owner changed them.
   */
  /**
   * A points discount's shape, as the boundary checks it (a-regular-earns-
   * points-and-gold, design D8): an amount in whole rupees, at most one, only on
   * an order with a customer, and never the last rupee. **Not** the balance and
   * not the cap: a biller may already take any amount off by hand, and refusing
   * a paid sale would strand its money. The ledger records what happened.
   */
  function refuseMalformedPoints(input: {
    lines: BillLineDraft[]
    discounts?: readonly BillDiscountDraft[] | undefined
    customerPhone?: string | null | undefined
  }) {
    const malformed = () =>
      new BillingActionError('malformed', 'This order could not be read. Nothing was saved.')
    const points = (input.discounts ?? []).filter((discount) => discount.source === 'points')
    if (points.length === 0) return
    if (points.length > 1 || !input.customerPhone?.trim()) throw malformed()
    const [row] = points
    if (
      row!.basis !== 'amount' ||
      row!.valuePaise !== row!.amountPaise ||
      row!.amountPaise <= 0 ||
      row!.amountPaise % 100 !== 0
    ) {
      throw malformed()
    }
    const others = (input.discounts ?? []).filter((discount) => discount.source !== 'points')
    const net =
      input.lines.reduce(
        (sum, line) =>
          sum + lineTotalPaise(line.unitPricePaise, line.quantity) - (line.discountPaise ?? 0),
        0,
      ) - others.reduce((sum, discount) => sum + discount.amountPaise, 0)
    if (row!.amountPaise > net - 100) throw malformed()
  }

  /** What a bill's points discount came to, from its stored bill-level rows. */
  function pointsPaiseOf(billId: string): number {
    return (store.billDiscounts.get(billId) ?? [])
      .filter((discount) => discount.source === 'points')
      .reduce((sum, discount) => sum + discount.amountPaise, 0)
  }

  function refuseMalformedService(input: ServiceFacts & { lines: BillLineDraft[] }) {
    const malformed = () =>
      new BillingActionError('malformed', 'This order could not be read. Nothing was saved.')
    const { tableNumber, serviceType } = input
    if (tableNumber != null) {
      if (serviceType !== 'dine_in') throw malformed()
      if (!isTableNumber(tableNumber)) throw malformed()
    }
    const packaging = input.lines.filter(isPackagingLine)
    if (packaging.length > 1) throw malformed()
    for (const line of packaging) {
      const total = lineTotalPaise(line.unitPricePaise, line.quantity)
      const discount = line.discountPaise ?? 0
      if (line.menuItemId !== '' || line.categoryName) throw malformed()
      if (discount !== 0 && discount !== total) throw malformed()
    }
  }

  // ── Delivery effects ────────────────────────────────────────────────────────
  //
  // Each mutates the store exactly once, at simulated delivery. This is the
  // only place rows are created and numbers are spent — so a command cancelled
  // before delivery never existed and left no gap in the outlet's sequences.

  function applyPayNow(draft: BillDraft) {
    const shift = store.shifts.find((row) => row.id === draft.shiftId)
    if (!shift) throw new Error(`Queued bill ${draft.clientId} has no shift to attribute to.`)

    const totals = totalsOf(draft.lines, draft.discounts ?? [])
    const payments = requireExactPayments(draft.payments, totals.totalPaise)
    const acceptedAt = new Date(
      acceptedPaymentTimes.get(draft.clientId) ?? Date.now(),
    ).toISOString()

    const next = (store.billNumbers.get(draft.outletId) ?? DEMO_BILL_NUMBER_BASE) + 1
    store.billNumbers.set(draft.outletId, next)

    store.bills.push({
      id: draft.clientId,
      outlet_id: draft.outletId,
      bill_number: next,
      biller_profile_id: shift.person_id,
      counter_device_id: shift.device_id,
      shift_id: null,
      counter_shift_id: draft.shiftId,
      order_id: null,
      business_date: draft.businessDate,
      created_at: acceptedAt,
      ordered_at: acceptedAt,
      paid_at: acceptedAt,
      payment_business_date: draft.businessDate,
      recorded_after_shift_end: false,
      attribution_shift_ended_at: null,
      entry_source: 'counter',
      entered_by: null,
      entered_at: null,
      entry_payload_hash: null,
      synced_at: new Date().toISOString(),
      customer_id: null,
      customer_name: draft.customerName?.trim() || null,
      customer_phone: draft.customerPhone?.trim() || null,
      // The real server reads this from the membership history at the moment
      // of sale; the demo takes what the counter was told at that moment, which
      // is the same answer everywhere a walkthrough can reach.
      customer_tier: draft.customerTier ?? null,
      service_type: serviceOf(draft).serviceType,
      table_number: serviceOf(draft).tableNumber,
      payment_method: payments.length === 1 ? payments[0]!.method : null,
      pricing_mode: 'no_tax',
      status: 'settled',
      subtotal_paise: totals.subtotalPaise,
      discount_paise: totals.discountPaise,
      tax_paise: totals.taxPaise,
      rounding_paise: totals.roundingPaise,
      total_paise: totals.totalPaise,
      void_kind: null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
    })
    store.billPayments.set(
      draft.clientId,
      paymentCorrections.get(draft.clientId)?.at(-1) ?? payments,
    )
    // The bill's own discount rows, beside it as `bill_discounts` holds them.
    store.billDiscounts.set(
      draft.clientId,
      (draft.discounts ?? []).map((discount) => ({ ...discount })),
    )

    for (const [index, line] of draft.lines.entries()) {
      store.billItems.push({
        id: `${draft.clientId}-${index}`,
        bill_id: draft.clientId,
        menu_item_id: line.menuItemId || null,
        // The snapshot the counter took when the line was created, carried
        // through untouched — never re-read from the live menu.
        item_name: line.itemName,
        unit_price_paise: line.unitPricePaise,
        quantity: line.quantity,
        line_total_paise: lineTotalPaise(line.unitPricePaise, line.quantity),
        // The line's own discount, as `replaceOrderLines` writes it. Noughts
        // here dropped a direct sale's menu discount and a gold member's
        // packaging waiver from the bill's lines while its total kept them.
        discount_paise: line.discountPaise ?? 0,
        discount_percent_bp: line.discountPercentBp ?? null,
        category_name: line.categoryName ?? null,
        kind: line.kind ?? 'item',
      })
    }
    pendingPayNowDrafts.delete(draft.clientId)
    const landed = store.bills.find((bill) => bill.id === draft.clientId)
    if (landed) loyalty?.billSettled(landed, pointsPaiseOf(landed.id))
  }

  function applyCreateOrder(input: SaveOrderInput) {
    const shift = store.shifts.find((row) => row.id === input.shiftId)
    if (!shift) throw new Error(`Queued order ${input.clientId} has no shift to attribute to.`)
    const totals = totalsOf(input.lines, input.discounts ?? [])
    const counterKey = `${input.outletId}:${input.businessDate}`
    // The number is minted here and nowhere else.
    const orderNumber = (store.orderNumbers.get(counterKey) ?? 0) + 1
    store.orderNumbers.set(counterKey, orderNumber)
    const orderedAt = new Date(acceptedPaymentTimes.get(input.clientId) ?? Date.now()).toISOString()
    const row: Tables<'orders'> = {
      // Only the dish ticks' composer sends a label. The demo keeps it on the
      // order row; the real database keeps it in `order_labels` (design R8).
      label: input.label?.trim() || null,
      id: input.clientId,
      outlet_id: input.outletId,
      device_id: shift.device_id,
      order_number: orderNumber,
      business_date: input.businessDate,
      ordered_at: orderedAt,
      created_at: orderedAt,
      created_by: shift.person_id,
      created_shift_id: shift.id,
      changed_at: null,
      changed_by: null,
      changed_shift_id: null,
      customer_id: input.customerId ?? null,
      customer_name: input.customerName?.trim() || null,
      customer_phone: input.customerPhone?.trim() || null,
      customer_tier: input.customerTier ?? null,
      pricing_mode: 'no_tax',
      subtotal_paise: totals.subtotalPaise,
      // Read off the totals rather than written as nought. The identity
      // `total = subtotal - discount + tax + rounding` is a database check
      // constraint, so a mock that hardcodes two of its terms while copying the
      // total is a fixture the database would refuse.
      discount_paise: totals.discountPaise,
      tax_paise: totals.taxPaise,
      rounding_paise: totals.roundingPaise,
      total_paise: totals.totalPaise,
      prepared_at: null,
      prepared_source: null,
      status: 'open',
      bill_id: null,
      paid_at: null,
      paid_by: null,
      paid_shift_id: null,
      cancel_reason: null,
      cancelled_at: null,
      cancelled_by: null,
      cancelled_device_id: null,
      cancelled_shift_id: null,
      service_type: serviceOf(input).serviceType,
      table_number: serviceOf(input).tableNumber,
      table_shared: false,
    }
    store.orders.push(row)
    if (store.dishWorkflow) store.dishWorkflow.labels[row.id] = input.label?.trim() || null
    if (input.delivery)
      demoDelivery(store).orders[row.id] = {
        markedAt: orderedAt,
        handedOverAt: null,
        handedOverBy: null,
        handedOverShiftId: null,
        priorTicks: null,
      }
    replaceOrderLines(row.id, input.lines, input.discounts ?? [])
    markSharedTable(row)
  }

  function applyReviseOrder(record: { orderId: string; shiftId: string; input: SaveOrderInput }) {
    const row = store.orders.find((candidate) => candidate.id === record.orderId)
    if (!row || row.status !== 'open') return
    const actor = store.shifts.find((candidate) => candidate.id === record.shiftId)
    const totals = totalsOf(record.input.lines, record.input.discounts ?? [])
    if (store.dishWorkflow && 'label' in record.input)
      store.dishWorkflow.labels[row.id] = record.input.label?.trim() || null
    row.changed_at = new Date().toISOString()
    row.changed_by = actor?.person_id ?? row.created_by
    row.changed_shift_id = actor?.id ?? row.created_shift_id
    // As the database's snapshot trigger does: a revision naming the same
    // customer keeps the tier the order was rung under, so a revocation between
    // two edits does not take the mark off a card mid-preparation; a revision
    // naming somebody else takes theirs.
    const phone = record.input.customerPhone?.trim() || null
    if (phone !== row.customer_phone) row.customer_tier = record.input.customerTier ?? null
    row.customer_id = record.input.customerId ?? null
    row.customer_name = record.input.customerName?.trim() || null
    row.customer_phone = phone
    // Every term of the identity from the totals, as the create path writes
    // them. Noughts here, with the rounding left as it was, stored a revised
    // order whose discount and rounding no longer added up to its total.
    row.subtotal_paise = totals.subtotalPaise
    row.discount_paise = totals.discountPaise
    row.tax_paise = totals.taxPaise
    row.rounding_paise = totals.roundingPaise
    row.total_paise = totals.totalPaise
    // Both may change while the order is open, and are fixed once it is paid:
    // this path is reached only for an open order.
    const service = serviceOf(record.input)
    row.service_type = service.serviceType
    row.table_number = service.tableNumber
    if ('delivery' in record.input) {
      const delivery = demoDelivery(store)
      if (record.input.delivery)
        delivery.orders[row.id] ??= {
          markedAt: row.changed_at,
          handedOverAt: null,
          handedOverBy: null,
          handedOverShiftId: null,
          priorTicks: null,
        }
      else delete delivery.orders[row.id]
    }
    replaceOrderLines(row.id, record.input.lines, record.input.discounts ?? [])
    // A revision unprepares an order left with an unticked dish (D6).
    const ticks = dish()
    if (
      record.input.lines.some(
        (line) =>
          line.kind !== 'packaging' &&
          (ticks.preparations[line.orderLineId ?? line.workflowLineId ?? ''] ?? 0) < line.quantity,
      )
    ) {
      row.prepared_at = null
      row.prepared_source = null
    }
    markSharedTable(row)
  }

  function applyCancelOrder(record: { orderId: string; shiftId: string; reason: string }) {
    const row = store.orders.find((candidate) => candidate.id === record.orderId)
    if (!row || row.status !== 'open') return
    const actor = store.shifts.find((candidate) => candidate.id === record.shiftId)
    row.status = 'cancelled'
    if (store.dishWorkflow) store.dishWorkflow.labels[row.id] = null
    row.cancel_reason = record.reason
    row.cancelled_at = new Date().toISOString()
    row.cancelled_by = actor?.person_id ?? row.created_by
    row.cancelled_device_id = actor?.device_id ?? row.device_id
    row.cancelled_shift_id = actor?.id ?? null
  }

  /**
   * `preparedAt` is the **command's** time, not delivery's, exactly as
   * `prepare_billing_order` stamps `p_created_at` in the live database. It has
   * to be: the ticket's edit window is derived from it (#55), so stamping it at
   * delivery would push a deadline the tablet had already drawn minutes into
   * the future the moment the queue drained.
   */
  function applySetOrderPreparation(
    orderId: string,
    prepared: boolean,
    atMs: number,
    preserveDishFacts = false,
  ) {
    const row = store.orders.find((candidate) => candidate.id === orderId)
    if (!row || (row.status !== 'open' && !(row.status === 'paid' && prepared))) return
    row.prepared_at = prepared ? new Date(atMs).toISOString() : null
    row.prepared_source = prepared ? 'counter' : null
    if (store.dishWorkflow) {
      for (const line of store.orderItems.filter(
        (item) => item.order_id === row.id && item.kind === 'item',
      )) {
        if (!preserveDishFacts) {
          if (prepared) store.dishWorkflow.preparations[line.id] = line.quantity
          else delete store.dishWorkflow.preparations[line.id]
        }
      }
      if (prepared && row.status === 'paid') store.dishWorkflow.labels[row.id] = null
    }
    // Settling the upfront payer: money is already held against this order,
    // and preparation was the last thing its bill waited for.
    if (prepared && row.status === 'paid') {
      const held = store.orderPayments.get(row.id)
      if (held) {
        store.orderPayments.delete(row.id)
        materialiseBill(row, held.payments, held.paidAt, held.shiftId)
      }
    }
  }

  /** Create the settled bill a fully-prepared-and-paid order has earned. */
  function materialiseBill(
    row: Tables<'orders'>,
    payments: PaymentAllocation[],
    paidAt: string,
    shiftId: string,
    billId: string = crypto.randomUUID(),
  ) {
    const shift = store.shifts.find((candidate) => candidate.id === shiftId)
    if (!shift) throw new Error(`Settling order ${row.id} has no shift to attribute to.`)
    const nextNumber = (store.billNumbers.get(row.outlet_id) ?? DEMO_BILL_NUMBER_BASE) + 1
    store.billNumbers.set(row.outlet_id, nextNumber)
    const bill: Tables<'bills'> = {
      id: billId,
      outlet_id: row.outlet_id,
      bill_number: nextNumber,
      biller_profile_id: row.paid_by ?? shift.person_id,
      counter_device_id: shift.device_id,
      shift_id: null,
      counter_shift_id: shift.id,
      order_id: row.id,
      business_date: row.business_date,
      created_at: paidAt,
      ordered_at: row.ordered_at,
      paid_at: paidAt,
      payment_business_date: shift.business_date,
      recorded_after_shift_end: false,
      attribution_shift_ended_at: null,
      entry_source: 'counter',
      entered_by: null,
      entered_at: null,
      entry_payload_hash: null,
      synced_at: new Date().toISOString(),
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      customer_phone: row.customer_phone,
      // Carried from the order, and final from here: a bill is append-only.
      customer_tier: row.customer_tier,
      service_type: row.service_type,
      table_number: row.table_number,
      payment_method: payments.length === 1 ? payments[0]!.method : null,
      pricing_mode: 'no_tax',
      status: 'settled',
      // Carried from the order, never recomputed: paying an order settles it at
      // the figures it was saved at, discount and rounding included.
      subtotal_paise: row.subtotal_paise,
      discount_paise: row.discount_paise,
      tax_paise: row.tax_paise,
      rounding_paise: row.rounding_paise,
      total_paise: row.total_paise,
      void_kind: null,
      void_reason: null,
      voided_at: null,
      voided_by: null,
    }
    store.bills.push(bill)
    store.billPayments.set(billId, payments)
    // The order's bill-level discounts become the bill's, points included.
    store.billDiscounts.set(
      billId,
      (store.orderDiscounts.get(row.id) ?? []).map((discount) => ({ ...discount })),
    )
    // The edit window runs from the money's own clock — for an upfront payer
    // that is when they handed the cash over, not when the kitchen finished.
    acceptedPaymentTimes.set(billId, Date.parse(paidAt))
    store.orderItems
      .filter((line) => line.order_id === row.id)
      .forEach((line, index) => {
        store.billItems.push({
          id: `${billId}-${index}`,
          bill_id: billId,
          menu_item_id: line.menu_item_id,
          item_name: line.item_name,
          unit_price_paise: line.unit_price_paise,
          quantity: line.quantity,
          line_total_paise: line.line_total_paise,
          discount_paise: line.discount_paise,
          discount_percent_bp: line.discount_percent_bp,
          category_name: line.category_name,
          kind: line.kind,
        })
      })
    row.bill_id = billId
    // The points it used and earned, once the bill exists (#62, D6).
    loyalty?.billSettled(bill, pointsPaiseOf(billId))
    return billId
  }

  function applyPayOrder(payment: {
    orderId: string
    shiftId: string
    billId: string
    payments: PaymentAllocation[]
    paidAt: string
    paymentBusinessDate: string
  }) {
    const row = store.orders.find((candidate) => candidate.id === payment.orderId)
    if (!row || row.status !== 'open') return
    const shift = store.shifts.find((candidate) => candidate.id === payment.shiftId)
    if (!shift) throw new Error(`Queued payment ${payment.billId} has no shift to attribute to.`)
    row.status = 'paid'
    if (store.dishWorkflow && row.prepared_at) store.dishWorkflow.labels[row.id] = null
    row.paid_at = payment.paidAt
    row.paid_by = shift.person_id
    row.paid_shift_id = shift.id
    if (row.prepared_at !== null) {
      // Prepared already: the order crosses into Bills at once, keeping the
      // id the provisional view was built from.
      materialiseBill(row, payment.payments, payment.paidAt, shift.id, payment.billId)
    } else {
      // The upfront payer: hold the money against the order. No bill exists
      // until preparation lands — Bills holds only prepared-and-paid work.
      store.orderPayments.set(row.id, {
        payments: payment.payments,
        paidAt: payment.paidAt,
        shiftId: shift.id,
      })
    }
  }

  /** The shared spine of both unwinds: void the bill with its structured kind and reason. */
  function voidBillRow(
    billId: string,
    kind: 'counter_unpay' | 'cancelled_after_paid',
    reason: string,
  ) {
    const bill = store.bills.find((candidate) => candidate.id === billId)
    if (!bill || bill.status !== 'settled') return
    bill.status = 'void'
    // Stamped at write time, never inferred at read time — the same rule the
    // database applies.
    bill.void_kind = kind
    bill.void_reason = reason
    bill.voided_at = new Date().toISOString()
    // Command-context voids stamp the acting shift operator, exactly as the
    // database stamps the person behind the tablet's device session.
    bill.voided_by = openShiftRow()?.person_id ?? bill.biller_profile_id
    // Takes back what it earned and returns what it used (#62, D11).
    loyalty?.billVoided(bill)
  }

  function reopenPaidOrder(orderId: string) {
    const row = store.orders.find((candidate) => candidate.id === orderId)
    if (!row || row.status !== 'paid') return
    row.status = 'open'
    row.bill_id = null
    row.paid_at = null
    row.paid_by = null
    row.paid_shift_id = null
    // `prepared_at` untouched: the card returns to whichever section it came from.
    // Open again, so it may now share its table with an order seated since.
    markSharedTable(row)
  }

  function cancelPaidOrderRow(orderId: string, shiftId: string, reason: string) {
    const row = store.orders.find((candidate) => candidate.id === orderId)
    if (!row || row.status !== 'paid') return
    const actor = store.shifts.find((candidate) => candidate.id === shiftId)
    row.status = 'cancelled'
    if (store.dishWorkflow) store.dishWorkflow.labels[row.id] = null
    row.bill_id = null
    row.paid_at = null
    row.paid_by = null
    row.paid_shift_id = null
    row.cancel_reason = reason
    row.cancelled_at = new Date().toISOString()
    row.cancelled_by = actor?.person_id ?? row.created_by
    row.cancelled_device_id = actor?.device_id ?? row.device_id
    row.cancelled_shift_id = actor?.id ?? null
  }

  // ── Projection ──────────────────────────────────────────────────────────────

  /**
   * Is this order still on the counter's pipeline? Open orders always are; a
   * **paid but not yet prepared** order is too — it stays in Preparing wearing
   * its Paid marker until preparation lands it in Bills.
   */
  function inPipeline(order: Pick<BillingOrder, 'status' | 'preparedAt'>): boolean {
    return order.status === 'open' || (order.status === 'paid' && order.preparedAt === null)
  }

  /**
   * Store rows plus every undelivered command, replayed in acceptance order.
   * Deliberately **unfiltered**: guard messages need to see a cancelled order
   * by name, so the pipeline filter belongs to the listing call sites.
   * Reads never see a half-applied compound: between an accepted un-pay and its
   * delivery there is one open order, not a paid ghost and an open double.
   */
  function projectedOrders(outletId: string): BillingOrder[] {
    const overlaid = new Map<string, BillingOrder>()
    for (const row of store.orders) {
      if (row.outlet_id === outletId) overlaid.set(row.id, orderView(row))
    }
    for (const command of sortedPending()) {
      switch (command.type) {
        case 'create_order': {
          const input = pendingOrderInputs.get(command.commandId)
          if (!input || input.outletId !== outletId) break
          const creatorShift =
            store.shifts.find((row) => row.id === input.shiftId) ?? openShiftRow()
          overlaid.set(input.clientId, {
            id: input.clientId,
            outletId: input.outletId,
            deviceId: creatorShift?.device_id ?? DEMO_COUNTER_DEVICE_ID,
            orderNumber: AWAITING_ORDER_NUMBER,
            businessDate: input.businessDate,
            orderedAt: new Date(command.acceptedAtMs).toISOString(),
            preparedAt: null,
            status: 'open',
            creatorId: creatorShift?.person_id ?? '',
            creatorName: actorName(creatorShift?.person_id ?? null) ?? 'Counter operator',
            deviceLabel: null,
            label: input.label?.trim() || null,
            customerName: input.customerName?.trim() || null,
            customerPhone: input.customerPhone?.trim() || null,
            customerTier: input.customerTier ?? null,
            ...serviceOf(input),
            lines: structuredClone(input.lines),
            discounts: structuredClone(input.discounts ?? []),
            roundingPaise: totalsOf(input.lines, input.discounts ?? []).roundingPaise,
            totalPaise: totalsOf(input.lines, input.discounts ?? []).totalPaise,
            cancelReason: null,
            cancelledAt: null,
            cancelledByName: null,
            paidAt: null,
            billId: null,
            ...(input.delivery ? { delivery: true, handedOverAt: null } : {}),
          })
          break
        }
        case 'revise_order': {
          const record = pendingRevisions.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (!current || !record) break
          overlaid.set(record.orderId, {
            ...current,
            label: record.input.label ?? current.label ?? null,
            customerName: record.input.customerName?.trim() || null,
            customerPhone: record.input.customerPhone?.trim() || null,
            customerTier: record.input.customerTier ?? null,
            ...serviceOf(record.input),
            lines: structuredClone(record.input.lines),
            // A revision restates the whole order, discounts included, so the
            // projection has to carry them or an edit reads as having dropped
            // them until it is delivered.
            discounts: structuredClone(record.input.discounts ?? []),
            roundingPaise: totalsOf(record.input.lines, record.input.discounts ?? []).roundingPaise,
            totalPaise: totalsOf(record.input.lines, record.input.discounts ?? []).totalPaise,
            ...('delivery' in record.input ? { delivery: Boolean(record.input.delivery) } : {}),
          })
          break
        }
        case 'hand_over_delivery':
        case 'take_back_delivery_handover': {
          const record = pendingDelivery.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            const handing = command.type === 'hand_over_delivery'
            overlaid.set(record.orderId, {
              ...current,
              status: handing ? 'handed_over' : 'open',
              handedOverAt: handing ? record.at : null,
              preparedAt: handing ? (current.preparedAt ?? record.at) : current.preparedAt,
            })
          }
          break
        }
        case 'set_order_preparation': {
          const record = pendingPreparations.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            overlaid.set(record.orderId, {
              ...current,
              preparedAt: record.prepared ? new Date(command.acceptedAtMs).toISOString() : null,
            })
          }
          break
        }
        case 'pay_order': {
          const record = pendingOrderPayments.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            overlaid.set(record.orderId, {
              ...current,
              status: 'paid',
              // When the money was taken, carried on the projected order itself.
              // Without it a payment accepted here and not yet delivered would
              // look to the card like an order that is paid at no time at all,
              // and the take-back it is entitled to would be withheld until the
              // queue drained — which offline is exactly when it is needed.
              paidAt: record.paidAt,
              // A bill exists only when the order was already prepared; the
              // upfront payer holds its money without one until preparation
              // settles it at delivery. Once delivered the command leaves the
              // pending set and the row's own truth shows through.
              billId: current.preparedAt !== null ? record.billId : null,
            })
          }
          break
        }
        case 'void_order_payment': {
          const record = pendingUnwinds.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            overlaid.set(record.orderId, {
              ...current,
              status: 'open',
              billId: null,
              cancelReason: null,
              cancelledAt: null,
              cancelledByName: null,
            })
          }
          break
        }
        case 'cancel_paid_order': {
          const record = pendingUnwinds.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            overlaid.set(record.orderId, {
              ...current,
              status: 'cancelled',
              billId: null,
              cancelReason: record.reason,
            })
          }
          break
        }
        case 'cancel_order': {
          const record = pendingCancellations.get(command.commandId)
          const current = record ? overlaid.get(record.orderId) : undefined
          if (current && record) {
            overlaid.set(record.orderId, {
              ...current,
              status: 'cancelled',
              cancelReason: record.reason,
            })
          }
          break
        }
        default:
          break
      }
    }
    // Newest first, which is what the live adapter's `.order('ordered_at',
    // { ascending: false })` returns. They disagreed until #55, and a demo that
    // hands back a different order from the server teaches the wrong rail.
    return [...overlaid.values()]
      .map((order) => ({ ...order, lines: workflowLines(store, order.lines) }))
      .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
  }

  /**
   * When this tablet took a given payment, for the grace-window guards. The
   * five-minute clock measures from acceptance — the moment the money changed
   * hands — never from any rendered timer or delivery event.
   */
  function paidAtOf(billId: string): number | null {
    const orderPayment = pendingOrderPayments.get(billId)
    if (orderPayment) return Date.parse(orderPayment.paidAt)
    const direct = pending.get(billId)
    if (direct && direct.type === 'pay_now') return direct.acceptedAtMs
    const row = store.bills.find((bill) => bill.id === billId)
    if (!row) return null
    return acceptedPaymentTimes.get(billId) ?? Date.parse(row.paid_at)
  }

  /** Accept a command onto the queue and start its simulated send. */
  function accept(command: PendingCommand) {
    pending.set(command.commandId, command)
    drain()
    emit()
    syncTicker()
  }

  /**
   * Deliver one accepted command: apply it, spend whatever numbers it spends,
   * and leave the queue. Runs once — a command that has gone cannot go again.
   */
  function send(commandId: string) {
    timers.delete(commandId)
    const command = pending.get(commandId)
    if (!command || !isOnline()) return
    pending.delete(commandId)
    command.apply()
    emit()
    syncTicker()
  }

  /** Try to send everything still waiting — what reconnecting does. */
  function drain() {
    if (!isOnline()) return
    for (const [commandId] of pending) {
      if (timers.has(commandId)) continue
      timers.set(
        commandId,
        setTimeout(() => send(commandId), SEND_LATENCY_MS),
      )
    }
  }

  // Rebuilt only when something actually changes, so `useSyncExternalStore`
  // sees a stable snapshot and does not loop.
  let snapshot: CounterState = buildSnapshot()
  const attention = new Map<string, BillingAttentionItem>(
    store.billingCommands
      .filter((command) => command.result_category === 'permanent_refusal' && command.device_id)
      .map((command) => [
        command.id,
        {
          reference: command.id,
          commandType: command.command_type,
          resultCategory: command.result_category,
          receivedAt: command.received_at,
          ageMs: Math.max(0, Date.now() - new Date(command.received_at).getTime()),
          deviceId: command.device_id!,
          // `pay_now` settles a walk-up without ever creating an order, so null
          // here is the truthful answer rather than a gap in the demo.
          orderNumber: mockRefusedOrderNumber(command.result),
          refusedTrace:
            'The server refused this payment. Check the details, then correct or discard it.',
          state: 'needs_attention' as const,
          linkedCorrectionId: null,
          resolvedAt: null,
          resolvedBy: null,
          discardReason: null,
        },
      ]),
  )

  /** A provisional bill view for an accepted-but-undelivered payment. */
  function provisionalBillView(
    billId: string,
    content: {
      outletId: string
      businessDate: string
      paymentBusinessDate: string
      paidAt: string
      orderedAt: string | null
      payments: PaymentAllocation[]
      customerName: string | null
      customerPhone: string | null
      customerTier: CustomerTier | null
      service: ServiceFacts | undefined
      lines: BillLineDraft[]
      totalPaise: number
      orderId: string | null
      orderNumber: number | null
      billerName: string
    },
  ): BillingBill {
    const revisions = paymentCorrections.get(billId)
    const payments = revisions?.at(-1) ?? content.payments
    return {
      // No link, matching the live adapter: this bill has only been accepted
      // locally, and the token is minted when the row reaches Postgres.
      receiptUrl: null,
      id: billId,
      outletId: content.outletId,
      billNumber: 0,
      orderId: content.orderId,
      orderNumber: content.orderNumber,
      businessDate: content.businessDate,
      orderedAt: content.orderedAt ?? content.paidAt,
      paidAt: content.paidAt,
      paymentBusinessDate: content.paymentBusinessDate,
      payments,
      paymentRevision: revisions?.length ?? 0,
      paymentEditable: true,
      ...(() => {
        /*
          The **projected** order, not the stored row: a preparation accepted a
          moment ago on this tablet has not been delivered yet, and reading past
          it would leave this bill drawing no countdown when its ticket is in
          fact finished. Offline, projection is all there is.
        */
        const order = content.orderId
          ? projectedOrders(content.outletId).find((candidate) => candidate.id === content.orderId)
          : null
        return {
          paymentEditableUntil: mockEditDeadline(
            Date.parse(content.paidAt),
            order?.preparedAt ?? null,
            content.orderId !== null,
          ),
        }
      })(),
      paymentMethod: payments.length > 1 ? 'mixed' : payments[0]!.method,
      status: 'settled',
      billerName: content.billerName,
      // Locally projected, so there is no server read to name the till yet.
      // The history names it once the bill has landed.
      tillLabel: null,
      customerName: content.customerName,
      customerPhone: content.customerPhone,
      customerTier: content.customerTier,
      ...serviceOf(content.service),
      // Normalised to the shape a delivered bill reads back as. A draft line
      // may omit the discount facts because they are optional on the way in;
      // a line read from `bill_items` never can. Passing the draft through
      // unchanged made one bill describe its own lines two different ways
      // either side of delivery.
      lines: content.lines.map((line) => ({
        ...line,
        discountPaise: line.discountPaise ?? 0,
        discountPercentBp: line.discountPercentBp ?? null,
        categoryName: line.categoryName ?? null,
      })),
      discounts: [],
      roundingPaise: 0,
      totalPaise: content.totalPaise,
      voidKind: null,
      voidReason: null,
      voidedAt: null,
      voidedBy: null,
    }
  }

  /** One outlet-day's bills as the demo shows them, newest payment first. */
  function dayBills(outletId: string, businessDate: string): BillingBill[] {
    return store.bills
      .filter((bill) => bill.outlet_id === outletId && bill.business_date === businessDate)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
      .map(billView)
  }
  // The database's definitions (design D3) over the demo's own rows. The demo
  // keeps no log of revisions, so an order it changed stands for one revised.
  function dayStats(outletId: string, businessDate: string): BillingDayStats {
    // Stats → Counter leaves delivery orders out.
    const orders = store.orders.filter(
      (order) =>
        order.outlet_id === outletId &&
        order.business_date === businessDate &&
        !isDeliveryOrder(store, order.id),
    )
    const ids = new Set(orders.map((order) => order.id))
    const lastReady = new Map<string, number>()
    for (const ready of store.dishWorkflow?.readies ?? []) {
      if (ready.undone || !ids.has(ready.orderId)) continue
      const at = Date.parse(ready.at)
      lastReady.set(ready.orderId, Math.max(at, lastReady.get(ready.orderId) ?? at))
    }
    const toReady: number[] = []
    const handover: number[] = []
    for (const order of orders) {
      const at = lastReady.get(order.id)
      if (at === undefined || order.prepared_source === 'day_change') continue
      const ordered = Date.parse(order.ordered_at)
      if (at >= ordered) toReady.push((at - ordered) / 1000)
      if (order.prepared_source === 'counter' && order.prepared_at) {
        const prepared = Date.parse(order.prepared_at)
        if (prepared >= at) handover.push((prepared - at) / 1000)
      }
    }
    const mean = (values: number[]) =>
      values.length === 0
        ? null
        : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    const bills = store.bills.filter(
      (bill) => bill.outlet_id === outletId && bill.business_date === businessDate,
    )
    return {
      placed: orders.length,
      updated: orders.filter((order) => order.changed_at !== null).length,
      cancelled: orders.filter((order) => order.status === 'cancelled').length,
      paid: orders.filter((order) => order.status === 'paid').length,
      seen: new Set(
        kitchenAcks()
          .map((ack) => ack.orderId)
          .filter((id) => ids.has(id)),
      ).size,
      ready: lastReady.size,
      toReadySeconds: mean(toReady),
      handoverSeconds: mean(handover),
      billsCancelled: bills.filter(
        (bill) => bill.status === 'void' && (bill.void_kind ?? 'manager_void') === 'manager_void',
      ).length,
      cancelledAfterPaid: bills.filter((bill) => bill.void_kind === 'cancelled_after_paid').length,
      paymentUndone: bills.filter((bill) => bill.void_kind === 'counter_unpay').length,
      paymentChanged: bills.filter((bill) => (paymentCorrections.get(bill.id)?.length ?? 0) > 0)
        .length,
    }
  }

  const adapter: BillingAdapter = {
    advanceDemoPaymentClock(milliseconds) {
      paymentClockOffsetMs += Math.max(0, milliseconds)
      emit()
    },
    getCounterState() {
      return snapshot
    },

    subscribeCounter(listener: () => void) {
      listeners.add(listener)
      if (listeners.size === 1) {
        watchConnectivity(true)
        // Draining here, not on a network event, is what lets a freshly opened
        // counter finish work that was already waiting — including the seeded
        // pending bill, which delivers without anything pretending to reconnect.
        drain()
      }
      syncTicker()

      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          watchConnectivity(false)
          syncTicker()
        }
      }
    },

    async listBillers(outletId: string): Promise<CounterBiller[]> {
      return accountFixtures
        .filter((account) => account.is_active && billsAt(account.id, outletId))
        .map((account) => ({ profileId: account.id, fullName: account.full_name }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
    },

    async inspectFinishDay(shiftId: string) {
      const row = store.shifts.find((candidate) => candidate.id === shiftId)
      if (!row || row.ended_at !== null) {
        throw new BillingActionError('no_shift', 'That shift is not open.')
      }
      drain()
      const needsAttentionCount = [...attention.values()].filter(
        (item) => item.state === 'needs_attention',
      ).length
      const unsentCount = pending.size
      const projected = projectedOrders(row.outlet_id)
      const openOrderCount = projected.filter((order) => order.status === 'open').length
      // A customer who has paid and may still be waiting for food. An advisory
      // since #69, exactly as the live sheet reads it: the day change finishes
      // the order at the cutover if nobody ticks it first.
      const foodOwedCount = projected.filter(
        (order) => order.status === 'paid' && order.preparedAt === null,
      ).length
      // Payments whose window has not passed — including those whose window has
      // not started, because the order behind them is not prepared yet.
      const editablePaymentCount = [...acceptedPaymentTimes.entries()].filter(
        ([billId, acceptedAt]) => {
          const bill = store.bills.find((candidate) => candidate.id === billId)
          const order = bill?.order_id
            ? store.orders.find((candidate) => candidate.id === bill.order_id)
            : null
          const deadline = ticketEditDeadlineMs({
            paidAt: new Date(acceptedAt).toISOString(),
            preparedAt: order?.prepared_at ?? null,
            settlesAnOrder: Boolean(bill?.order_id),
          })
          return deadline === null || deadline > paymentNow()
        },
      ).length
      return {
        unsentCount,
        needsAttentionCount,
        openOrderCount,
        foodOwedCount,
        foodOwedFinishesAt: row.expires_at,
        editablePaymentCount,
        serverReachable: isOnline(),
        attributionExceptionCount: store.bills.filter(
          (bill) => bill.recorded_after_shift_end && bill.business_date === row.business_date,
        ).length,
        canFinish:
          isOnline() && unsentCount === 0 && needsAttentionCount === 0 && openOrderCount === 0,
      }
    },

    async closeShift(shiftId: string) {
      const row = store.shifts.find((candidate) => candidate.id === shiftId)
      if (!row || row.ended_at !== null) {
        throw new BillingActionError('no_shift', 'That shift is not open.')
      }
      if (pending.size > 0) {
        throw new BillingActionError(
          'unresolved_operations',
          `${pending.size} billing action${pending.size === 1 ? ' is' : 's are'} still unresolved on this tablet.`,
        )
      }
      // `day_finished` rather than `operator`: the tablet deliberately completed
      // its trading date, which is a different fact from the person walking away
      // — and since #50 it is the one that refuses later work outright.
      row.ended_at = new Date().toISOString()
      row.ended_reason = 'day_finished'
      emit()
    },

    async settleBill(draft: BillDraft) {
      const shift = store.shifts.find((row) => row.id === draft.shiftId && row.ended_at === null)
      if (!shift) {
        throw new BillingActionError(
          'no_shift',
          'No shift is open, so there is nobody to attribute this bill to.',
        )
      }
      if (draft.lines.length === 0) {
        throw new BillingActionError('empty_bill', 'There is nothing on this bill.')
      }

      // Idempotent by client identity: the same id twice stores one bill, and
      // the second attempt is reported as a duplicate rather than creating a
      // second row (spec: counter writes are idempotent by client identity).
      if (pending.has(draft.clientId) || store.bills.some((row) => row.id === draft.clientId)) {
        throw new BillingActionError('duplicate', 'That bill has already been recorded.')
      }

      refuseMalformedPoints(draft)
      requireExactPayments(draft.payments, totalsOf(draft.lines, draft.discounts ?? []).totalPaise)

      const draftCopy = structuredClone(draft)
      pendingPayNowDrafts.set(draft.clientId, draftCopy)
      acceptedPaymentTimes.set(draft.clientId, paymentNow())
      accept({
        commandId: draft.clientId,
        type: 'pay_now',
        acceptedAtMs: paymentNow(),
        apply: () => applyPayNow(draftCopy),
      })
    },

    async correctBillPayment(billId, expectedRevision, paymentsInput) {
      requireTabletOperator()
      const pendingCommand = pending.get(billId)
      const row = store.bills.find((bill) => bill.id === billId)
      const paidAt = pendingCommand
        ? pendingCommand.acceptedAtMs
        : row
          ? Date.parse(row.paid_at)
          : Number.NaN
      const directDraft = pendingPayNowDrafts.get(billId)
      const orderPayment = pendingOrderPayments.get(billId)
      const totalPaise = directDraft
        ? totalsOf(directDraft.lines, directDraft.discounts ?? []).totalPaise
        : orderPayment
          ? (projectedOrders(openShiftRow()?.outlet_id ?? '').find(
              (order) => order.id === orderPayment.orderId,
            )?.totalPaise ??
            store.orders.find((order) => order.id === orderPayment.orderId)?.total_paise)
          : row?.total_paise
      if (!Number.isFinite(paidAt) || totalPaise === undefined) {
        throw new BillingActionError('not_found', 'That bill was not found on this tablet.')
      }
      const correctionOrderId = orderPayment?.orderId ?? row?.order_id ?? null
      const correctionDeadline = ticketEditDeadlineMs({
        paidAt: new Date(paidAt).toISOString(),
        preparedAt: correctionOrderId
          ? (store.orders.find((order) => order.id === correctionOrderId)?.prepared_at ?? null)
          : null,
        settlesAnOrder: correctionOrderId !== null,
      })
      if (correctionDeadline !== null && correctionDeadline <= paymentNow()) {
        throw new BillingActionError(
          'payment_edit_expired',
          'That payment can no longer be edited.',
        )
      }
      const revisions = paymentCorrections.get(billId) ?? []
      if (revisions.length !== expectedRevision) {
        throw new BillingActionError(
          'stale_revision',
          'That payment changed; reopen it and try again.',
        )
      }
      const payments = requireExactPayments(paymentsInput, totalPaise)
      revisions.push(payments)
      paymentCorrections.set(billId, revisions)
      if (row) store.billPayments.set(billId, payments)
      emit()
      if (row) return billView(row)
      const source = directDraft
      const order = orderPayment
        ? projectedOrders(openShiftRow()?.outlet_id ?? '').find(
            (candidate) => candidate.id === orderPayment.orderId,
          )
        : null
      return provisionalBillView(billId, {
        outletId: source?.outletId ?? order?.outletId ?? DEMO_OUTLET_ID,
        businessDate: source?.businessDate ?? order?.businessDate ?? store.today,
        paymentBusinessDate: source?.businessDate ?? order?.businessDate ?? store.today,
        paidAt: new Date(paidAt).toISOString(),
        orderedAt: order?.orderedAt ?? null,
        payments,
        customerName: source?.customerName?.trim() || order?.customerName || null,
        customerPhone: source?.customerPhone?.trim() || order?.customerPhone || null,
        customerTier: source ? (source.customerTier ?? null) : (order?.customerTier ?? null),
        service: source ?? order ?? undefined,
        lines: source?.lines ?? order?.lines ?? [],
        totalPaise,
        orderId: orderPayment?.orderId ?? null,
        orderNumber: order?.orderNumber ?? null,
        billerName: actorName(openShiftRow()?.person_id ?? null) ?? 'Counter operator',
      })
    },

    async saveOrder(input) {
      const shift = requireOpenShift()
      if (shift.id !== input.shiftId || shift.outlet_id !== input.outletId) {
        throw new BillingActionError('no_shift', 'This order does not belong to the open shift.')
      }
      if (input.lines.length === 0) {
        throw new BillingActionError('empty_order', 'There is nothing on this order.')
      }
      refuseMalformedService(input)
      refuseMalformedPoints(input)
      if (
        pending.has(input.clientId) ||
        store.orders.some((order) => order.id === input.clientId)
      ) {
        throw new BillingActionError('duplicate', 'That order has already been saved.')
      }
      const inputCopy = structuredClone({ ...input, lines: identifiedLines(input.lines) })
      const acceptedAtMs = Date.now()
      pendingOrderInputs.set(input.clientId, inputCopy)
      accept({
        commandId: input.clientId,
        type: 'create_order',
        acceptedAtMs,
        apply: () => applyCreateOrder(inputCopy),
      })
      // The provisional shape the live adapter returns: no number yet, a local
      // reference instead — the wording matches production exactly.
      return {
        id: input.clientId,
        outletId: input.outletId,
        deviceId: shift.device_id,
        orderNumber: AWAITING_ORDER_NUMBER,
        businessDate: input.businessDate,
        orderedAt: new Date(acceptedAtMs).toISOString(),
        preparedAt: null,
        status: 'open',
        creatorId: shift.person_id,
        creatorName: actorName(shift.person_id) ?? 'Counter operator',
        deviceLabel: null,
        label: input.label?.trim() || null,
        customerName: input.customerName?.trim() || null,
        customerPhone: input.customerPhone?.trim() || null,
        customerTier: input.customerTier ?? null,
        ...serviceOf(input),
        lines: structuredClone(inputCopy.lines),
        discounts: structuredClone(input.discounts ?? []),
        roundingPaise: totalsOf(input.lines, input.discounts ?? []).roundingPaise,
        totalPaise: totalsOf(input.lines, input.discounts ?? []).totalPaise,
        cancelReason: null,
        cancelledAt: null,
        cancelledByName: null,
        paidAt: null,
        billId: null,
        ...(input.delivery ? { delivery: true, handedOverAt: null } : {}),
      }
    },

    async reviseOrder(orderId, input) {
      const shift = requireOpenShift()
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected) {
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      }
      // Ownership is per tablet, and the refusal names the till rather than
      // claiming the order does not exist: it is visible on the outlet
      // pipeline, so "not found" would be a sentence the screen contradicts.
      if (projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_this_tablet',
          `That order was taken on ${
            store.counterDevices.find((device) => device.id === projected.deviceId)?.label ??
            'another counter'
          }, so it can only be changed there.`,
        )
      }
      if (projected.status !== 'open') {
        const by = projected.cancelledByName
        throw new BillingActionError(
          'order_cancelled',
          projected.status === 'cancelled'
            ? `Order ${referenceLabel(projected)} was cancelled${by ? ` by ${by}` : ''}.`
            : `Order ${referenceLabel(projected)} is no longer open.`,
        )
      }
      if (input.lines.length === 0)
        throw new BillingActionError('empty_order', 'There is nothing on this order.')
      refuseMalformedService(input)
      refuseMalformedPoints(input)
      const commandId = crypto.randomUUID()
      const inputCopy = structuredClone({
        ...input,
        lines: identifiedLines(input.lines),
        clientId: orderId,
        outletId: projected.outletId,
        shiftId: shift.id,
        businessDate: projected.businessDate,
      })
      pendingRevisions.set(commandId, { orderId, shiftId: shift.id, input: inputCopy })
      accept({
        commandId,
        type: 'revise_order',
        acceptedAtMs: Date.now(),
        apply: () => applyReviseOrder({ orderId, shiftId: shift.id, input: inputCopy }),
      })
      return {
        ...projected,
        label: input.label?.trim() || null,
        customerName: input.customerName?.trim() || null,
        customerPhone: input.customerPhone?.trim() || null,
        customerTier: input.customerTier ?? null,
        ...serviceOf(input),
        lines: structuredClone(inputCopy.lines),
        totalPaise: totalsOf(input.lines, input.discounts ?? []).totalPaise,
        ...('delivery' in input ? { delivery: Boolean(input.delivery) } : {}),
      }
    },

    async listOpenOrders(outletId) {
      const shift = requireOpenShift()
      if (shift.outlet_id !== outletId) return []
      // Whole-outlet scope, like the live adapters have always served: another
      // tablet's pipeline work is this counter's work too.
      return projectedOrders(outletId).filter(inPipeline)
    },

    // The demo asks no network, so what it lists is already what the tablet
    // holds (the-counter-shows-what-it-saved, D1). Null rather than a refusal
    // without an open shift: a peek then has nothing to draw.
    async peekOpenOrders(outletId) {
      return adapter.listOpenOrders(outletId).catch(() => null)
    },

    async peekShiftHistory(shiftId) {
      return adapter.listShiftHistory(shiftId).catch(() => null)
    },

    async markOrderLinesPrepared(id, orderId, changes) {
      const shift = requireOpenShift()
      const workflow = store.dishWorkflow
      if (!workflow) throw new Error('Dish review is not enabled.')
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected || projected.deviceId !== shift.device_id)
        throw new BillingActionError(
          'not_this_tablet',
          'Only the owning tablet can tick this dish.',
        )
      if (projected.status === 'cancelled' || (projected.status === 'paid' && projected.preparedAt))
        throw new BillingActionError('order_cancelled', 'That ticket is finished.')
      if (workflow.commands.includes(id)) return projected
      // This review-only command uses the demo queue and the same acceptance projection.
      for (const change of changes) {
        const line = projected.lines.find(
          (line) => line.orderLineId === change.id && line.kind !== 'packaging',
        )
        if (!line) continue
        if (change.prepared) workflow.preparations[change.id] = line.quantity
        else delete workflow.preparations[change.id]
      }
      workflow.commands.push(id)
      const prepared = projected.lines
        .filter((line) => line.kind !== 'packaging')
        .every((line) => (workflow.preparations[line.orderLineId ?? ''] ?? 0) >= line.quantity)
      const preparedAtMs = Date.now()
      pendingPreparations.set(id, { orderId, prepared })
      accept({
        commandId: id,
        type: 'set_order_preparation',
        acceptedAtMs: preparedAtMs,
        apply: () => applySetOrderPreparation(orderId, prepared, preparedAtMs, true),
      })
      return {
        ...projected,
        preparedAt: prepared ? new Date(preparedAtMs).toISOString() : null,
        lines: workflowLines(store, projected.lines),
      }
    },

    async markOrderPrepared(orderId, prepared) {
      const shift = requireOpenShift()
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected) {
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      }
      // Ownership is per tablet, and the refusal names the till rather than
      // claiming the order does not exist: it is visible on the outlet
      // pipeline, so "not found" would be a sentence the screen contradicts.
      if (projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_this_tablet',
          `That order was taken on ${
            store.counterDevices.find((device) => device.id === projected.deviceId)?.label ??
            'another counter'
          }, so it can only be changed there.`,
        )
      }
      // The same guards the database applies at delivery, evaluated against the
      // projected state: only an open order moves, and a paid order may still
      // be marked prepared — but never reprepared, because the bills border is
      // terminal in that direction.
      if (projected.status === 'paid' && !prepared) {
        throw new BillingActionError(
          'not_open',
          'This order is paid, so it cannot go back to preparing. Take the payment back first.',
        )
      }
      if (projected.status === 'cancelled') {
        const by = projected.cancelledByName
        throw new BillingActionError(
          'not_open',
          `Order ${referenceLabel(projected)} was cancelled${by ? ` by ${by}` : ''}.`,
        )
      }
      if (projected.status !== 'open' && !(projected.status === 'paid' && prepared)) {
        throw new BillingActionError('not_open', `Order ${referenceLabel(projected)} is not open.`)
      }
      const commandId = crypto.randomUUID()
      const preparedAtMs = Date.now()
      pendingPreparations.set(commandId, { orderId, prepared })
      accept({
        commandId,
        type: 'set_order_preparation',
        acceptedAtMs: preparedAtMs,
        apply: () => applySetOrderPreparation(orderId, prepared, preparedAtMs),
      })
      return {
        ...projected,
        preparedAt: prepared ? new Date(preparedAtMs).toISOString() : null,
      }
    },

    async unpayOrder(orderId, billId, reason) {
      const shift = requireOpenShift()
      const cleanReason = requireReason(reason)
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected || projected.deviceId !== shift.device_id || projected.billId !== billId) {
        throw new BillingActionError('not_found', 'That payment is not on this tablet.')
      }
      const paidAtMs = billId !== null ? paidAtOf(billId) : Date.parse(projected.paidAt ?? '')
      if (!Number.isFinite(paidAtMs) || paidAtMs === null || Number.isNaN(paidAtMs)) {
        throw new BillingActionError('not_found', 'That payment is not on this tablet.')
      }
      // The ticket's window, not the money's: while the food is still owed the
      // ticket is not finished and the payment stays reversible (#55).
      const unwindDeadline = ticketEditDeadlineMs({
        paidAt: new Date(paidAtMs).toISOString(),
        preparedAt: projected.preparedAt,
        settlesAnOrder: true,
      })
      if (unwindDeadline !== null && unwindDeadline <= paymentNow()) {
        throw new BillingActionError(
          'window_expired',
          'That payment can no longer be taken back. Ask the manager to void it.',
        )
      }
      const commandId = crypto.randomUUID()
      pendingUnwinds.set(commandId, { orderId, billId, shiftId: shift.id, reason: cleanReason })
      if (billId !== null) acceptedPaymentTimes.delete(billId)
      accept({
        commandId,
        type: 'void_order_payment',
        acceptedAtMs: Date.now(),
        apply: () => {
          if (billId !== null) voidBillRow(billId, 'counter_unpay', cleanReason)
          store.orderPayments.delete(orderId)
          reopenPaidOrder(orderId)
        },
      })
      return {
        ...projected,
        status: 'open',
        paidAt: null,
        billId: null,
        cancelReason: null,
        cancelledAt: null,
        cancelledByName: null,
      }
    },

    async cancelPaidOrder(orderId, reason) {
      const shift = requireOpenShift()
      const cleanReason = requireReason(reason)
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected || projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_found',
          'That paid order is not one this tablet can cancel.',
        )
      }
      const billId = projected.billId
      const paidAtMs = billId !== null ? paidAtOf(billId) : Date.parse(projected.paidAt ?? '')
      if (paidAtMs === null || Number.isNaN(paidAtMs)) {
        throw new BillingActionError('not_found', 'That payment is not on this tablet.')
      }
      const cancelDeadline = ticketEditDeadlineMs({
        paidAt: new Date(paidAtMs).toISOString(),
        preparedAt: projected.preparedAt,
        settlesAnOrder: true,
      })
      if (cancelDeadline !== null && cancelDeadline <= paymentNow()) {
        throw new BillingActionError(
          'window_expired',
          'That payment can no longer be undone. Ask the manager to void it.',
        )
      }
      const commandId = crypto.randomUUID()
      pendingUnwinds.set(commandId, { orderId, billId, shiftId: shift.id, reason: cleanReason })
      if (billId !== null) acceptedPaymentTimes.delete(billId)
      accept({
        commandId,
        type: 'cancel_paid_order',
        acceptedAtMs: Date.now(),
        apply: () => {
          if (billId !== null) voidBillRow(billId, 'cancelled_after_paid', cleanReason)
          store.orderPayments.delete(orderId)
          cancelPaidOrderRow(orderId, shift.id, cleanReason)
        },
      })
      return {
        ...projected,
        status: 'cancelled',
        billId: null,
        cancelReason: cleanReason,
        cancelledAt: new Date().toISOString(),
        cancelledByName: actorName(shift.person_id),
      }
    },

    async payOrder(orderId, paymentsInput) {
      const shift = requireOpenShift()
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected) {
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      }
      // `orders_delivery_is_not_paid`: refused while the gate is on.
      if (projected.delivery) {
        throw new BillingActionError(
          'delivery_not_paid',
          'A delivery order is handed over, not paid.',
        )
      }
      // Ownership is per tablet, and the refusal names the till rather than
      // claiming the order does not exist: it is visible on the outlet
      // pipeline, so "not found" would be a sentence the screen contradicts.
      if (projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_this_tablet',
          `That order was taken on ${
            store.counterDevices.find((device) => device.id === projected.deviceId)?.label ??
            'another counter'
          }, so it can only be changed there.`,
        )
      }
      if (projected.status === 'cancelled') {
        const by = projected.cancelledByName
        throw new BillingActionError(
          'order_cancelled',
          `Order ${referenceLabel(projected)} was cancelled${by ? ` by ${by}` : ''}.`,
        )
      }
      if (projected.status !== 'open')
        throw new BillingActionError(
          'order_closed',
          `Order ${referenceLabel(projected)} is already paid.`,
        )
      const payments = requireExactPayments(paymentsInput, projected.totalPaise)
      const billId = crypto.randomUUID()
      const paidAt = new Date(paymentNow()).toISOString()
      const record = {
        orderId,
        shiftId: shift.id,
        billId,
        payments,
        paidAt,
        paymentBusinessDate: shift.business_date,
      }
      pendingOrderPayments.set(billId, record)
      if (projected.preparedAt !== null) acceptedPaymentTimes.set(billId, paymentNow())
      accept({
        commandId: billId,
        type: 'pay_order',
        acceptedAtMs: paymentNow(),
        apply: () => applyPayOrder(record),
      })
      // An unprepared order has no bill yet — its money is held until
      // preparation settles it. The surface reads the null and lets the card
      // keep wearing its Paid marker in Preparing instead of flying left.
      if (projected.preparedAt === null) return null
      return provisionalBillView(billId, {
        outletId: projected.outletId,
        businessDate: projected.businessDate,
        paymentBusinessDate: record.paymentBusinessDate,
        paidAt,
        orderedAt: projected.orderedAt,
        payments,
        customerName: projected.customerName,
        customerPhone: projected.customerPhone,
        customerTier: projected.customerTier ?? null,
        service: projected,
        lines: asBillLines(projected.lines),
        totalPaise: projected.totalPaise,
        orderId: projected.id,
        orderNumber: projected.orderNumber,
        billerName: projected.creatorName,
      })
    },

    async cancelOrder(orderId, reason) {
      const shift = requireOpenShift()
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected) {
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      }
      // Ownership is per tablet, and the refusal names the till rather than
      // claiming the order does not exist: it is visible on the outlet
      // pipeline, so "not found" would be a sentence the screen contradicts.
      if (projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_this_tablet',
          `That order was taken on ${
            store.counterDevices.find((device) => device.id === projected.deviceId)?.label ??
            'another counter'
          }, so it can only be changed there.`,
        )
      }
      if (projected.status !== 'open')
        throw new BillingActionError(
          'order_closed',
          `Order ${referenceLabel(projected)} is no longer open.`,
        )
      const cleanReason = requireReason(reason)
      const commandId = crypto.randomUUID()
      pendingCancellations.set(commandId, { orderId, shiftId: shift.id, reason: cleanReason })
      accept({
        commandId,
        type: 'cancel_order',
        acceptedAtMs: Date.now(),
        apply: () => applyCancelOrder({ orderId, shiftId: shift.id, reason: cleanReason }),
      })
      return {
        ...projected,
        status: 'cancelled',
        cancelReason: cleanReason,
        cancelledAt: new Date().toISOString(),
        cancelledByName: actorName(shift.person_id),
      }
    },

    async handOverOrder(orderId) {
      const shift = requireOpenShift()
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected || projected.deviceId !== shift.device_id) {
        throw new BillingActionError(
          'not_this_tablet',
          'Only the tablet that took it can hand it over.',
        )
      }
      if (!projected.delivery) {
        throw new BillingActionError('not_delivery', 'Only a delivery order is handed over.')
      }
      if (projected.status !== 'open') {
        throw new BillingActionError(
          'order_cancelled',
          `Order ${referenceLabel(projected)} is no longer open.`,
        )
      }
      const commandId = crypto.randomUUID()
      const at = new Date(paymentNow()).toISOString()
      pendingDelivery.set(commandId, { orderId, at })
      accept({
        commandId,
        type: 'hand_over_delivery',
        acceptedAtMs: Date.now(),
        apply: () => applyHandover(store, orderId, shift, at),
      })
      return {
        ...projected,
        status: 'handed_over',
        handedOverAt: at,
        preparedAt: projected.preparedAt ?? at,
      }
    },

    async takeBackHandover(orderId, reason) {
      const shift = requireOpenShift()
      const cleanReason = requireReason(reason)
      const projected = projectedOrders(shift.outlet_id).find((order) => order.id === orderId)
      if (!projected || projected.deviceId !== shift.device_id || !projected.delivery) {
        throw new BillingActionError('not_found', 'That handover is not on this tablet.')
      }
      if (projected.status !== 'handed_over' || !projected.handedOverAt) {
        throw new BillingActionError('order_cancelled', 'That order is not handed over.')
      }
      if (Date.parse(projected.handedOverAt) + DELIVERY_TAKE_BACK_MS <= paymentNow()) {
        throw new BillingActionError('window_expired', 'That handover can no longer be taken back.')
      }
      const commandId = crypto.randomUUID()
      const at = new Date(paymentNow()).toISOString()
      pendingDelivery.set(commandId, { orderId, at })
      accept({
        commandId,
        type: 'take_back_delivery_handover',
        acceptedAtMs: Date.now(),
        apply: () => applyTakeBack(store, orderId, shift.person_id, cleanReason, at),
      })
      return { ...projected, status: 'open', handedOverAt: null }
    },

    async listDeliveryHistory(outletId, businessDate) {
      requireManager(outletId)
      return deliveryHistory(store, outletId, businessDate, actorName)
    },

    async listShiftHistory(shiftId) {
      const shift = store.shifts.find((candidate) => candidate.id === shiftId)
      const unwoundBillIds = new Set(
        sortedPending()
          .filter(
            (command) =>
              command.type === 'void_order_payment' || command.type === 'cancel_paid_order',
          )
          .flatMap((command) => {
            const record = pendingUnwinds.get(command.commandId)
            return record ? [record.billId] : []
          }),
      )
      const serverBills = store.bills
        .filter(
          (bill) =>
            bill.counter_shift_id === shiftId &&
            !unwoundBillIds.has(bill.id) &&
            (!shift || bill.business_date === shift.business_date) &&
            (!shift || bill.counter_device_id === shift.device_id),
        )
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
        .map(billView)
      const queuedBills: BillingBill[] = sortedPending()
        .filter(
          (command) =>
            (command.type === 'pay_now' &&
              pendingPayNowDrafts.get(command.commandId)?.shiftId === shiftId) ||
            (command.type === 'pay_order' &&
              pendingOrderPayments.get(command.commandId)?.shiftId === shiftId),
        )
        .map((command) => {
          if (command.type === 'pay_now') {
            const draft = pendingPayNowDrafts.get(command.commandId)!
            return provisionalBillView(command.commandId, {
              outletId: draft.outletId,
              businessDate: draft.businessDate,
              paymentBusinessDate: draft.businessDate,
              paidAt: new Date(command.acceptedAtMs).toISOString(),
              orderedAt: null,
              payments: draft.payments,
              customerName: draft.customerName?.trim() || null,
              customerPhone: draft.customerPhone?.trim() || null,
              customerTier: draft.customerTier ?? null,
              service: draft,
              lines: draft.lines,
              totalPaise: totalsOf(draft.lines, draft.discounts ?? []).totalPaise,
              orderId: null,
              orderNumber: null,
              billerName: actorName(openShiftRow()?.person_id ?? null) ?? 'Counter operator',
            })
          }
          const record = pendingOrderPayments.get(command.commandId)!
          const order = projectedOrders(shift?.outlet_id ?? '').find(
            (candidate) => candidate.id === record.orderId,
          )
          return provisionalBillView(command.commandId, {
            outletId: order?.outletId ?? shift?.outlet_id ?? '',
            businessDate: order?.businessDate ?? shift?.business_date ?? store.today,
            paymentBusinessDate: record.paymentBusinessDate,
            paidAt: record.paidAt,
            orderedAt: order?.orderedAt ?? null,
            payments: record.payments,
            customerName: order?.customerName ?? null,
            customerPhone: order?.customerPhone ?? null,
            customerTier: order?.customerTier ?? null,
            service: order,
            lines: order?.lines ?? [],
            totalPaise: order?.totalPaise ?? 0,
            orderId: record.orderId,
            orderNumber: order?.orderNumber ?? null,
            billerName: order?.creatorName ?? 'Counter operator',
          })
        })
      const billsById = new Map(serverBills.map((bill) => [bill.id, bill]))
      for (const bill of queuedBills) billsById.set(bill.id, bill)
      // The fabricated scenario spans a full trading day, including times later
      // than the viewer's real clock. Keep payments accepted during this demo
      // session first so the bill and its five-minute edit action appear where
      // the operator just acted, then preserve normal paid-at ordering.
      const bills = [...billsById.values()].sort(compareShiftBills)
      const totals = BILLING_PAYMENT_METHODS.map((method) => ({
        method,
        totalPaise: bills
          .filter((bill) => bill.status === 'settled')
          .flatMap((bill) => bill.payments)
          .filter((payment) => payment.method === method)
          .reduce((sum, payment) => sum + payment.amountPaise, 0),
      }))
      // Handovers queued and not yet delivered are this shift's too.
      const deliveries = shiftHandovers(store, shiftId, paymentNow())
      for (const command of sortedPending()) {
        const record = pendingDelivery.get(command.commandId)
        if (!record) continue
        const index = deliveries.findIndex((delivery) => delivery.orderId === record.orderId)
        if (command.type === 'take_back_delivery_handover') {
          if (index >= 0) deliveries.splice(index, 1)
          continue
        }
        if (index >= 0) continue
        const order = projectedOrders(shift?.outlet_id ?? '').find(
          (candidate) => candidate.id === record.orderId,
        )
        if (!order || order.status !== 'handed_over') continue
        const until = Date.parse(record.at) + DELIVERY_TAKE_BACK_MS
        deliveries.unshift({
          orderId: order.id,
          orderNumber: order.orderNumber,
          label: order.label ?? null,
          orderedAt: order.orderedAt,
          handedOverAt: record.at,
          takeBackUntil: until > paymentNow() ? new Date(until).toISOString() : null,
          lines: order.lines
            .filter((line) => line.kind !== 'packaging')
            .map((line) => ({
              id: line.orderLineId ?? line.workflowLineId ?? line.itemName,
              itemName: line.itemName,
              quantity: line.quantity,
              note: line.note ?? null,
            })),
        })
      }
      return {
        bills: bills.map((bill) => ({
          ...bill,
          orderLabel: bill.orderId ? (store.dishWorkflow?.labels[bill.orderId] ?? null) : null,
        })),
        totals,
        deliveries,
      }
    },

    // `billing_history_bills`'s answer over the demo's own bills
    // (billing-history-reads-what-it-shows, design D12): the filter as
    // `bill-filter.ts` defines it, then the cursor.
    async listManagerBillRows(outletId, businessDate, filter, options) {
      requireManager(outletId)
      const matching = applyBillFilter(dayBills(outletId, businessDate), filter)
      const after = options?.after ?? null
      const sign = filter.descending ? -1 : 1
      const start =
        after === null
          ? 0
          : matching.findIndex(
              (bill) =>
                sign * (sortKey(bill, filter.sort) - after.k) > 0 ||
                (sortKey(bill, filter.sort) === after.k && sign * (bill.billNumber - after.n) > 0),
            )
      const limit = Math.min(Math.max(options?.limit ?? MANAGER_BILL_ROWS_PAGE_SIZE, 1), 100)
      return {
        rows:
          start < 0
            ? []
            : matching.slice(start, start + limit).map((bill) => ({
                id: bill.id,
                billNumber: bill.billNumber,
                status: bill.status,
                voidKind: bill.voidKind,
                recordedAfterShiftEnd: bill.recordedAfterShiftEnd ?? false,
                paymentMethod: bill.paymentMethod,
                paidAt: bill.paidAt,
                orderedAt: bill.orderedAt,
                billerName: bill.billerName,
                tillLabel: bill.tillLabel,
                entrySource: bill.entrySource ?? 'counter',
                totalPaise: bill.totalPaise,
                payments: bill.payments,
                paymentRevision: bill.paymentRevision,
                orderLabel: bill.orderId
                  ? (store.dishWorkflow?.labels[bill.orderId] ?? null)
                  : null,
                cursor: { k: sortKey(bill, filter.sort), n: bill.billNumber },
              })),
        matching: matching.length,
      }
    },

    async readManagerBillDetail(row) {
      return adapter.getBill(row.id)
    },

    // `billing_day_numbers` over the demo's rows (design D12): cash and UPI as
    // `revenue_figures` counts them — settled bills, each tender's per-bill sum
    // floored at zero — and the refusals of the outlet-day the command arrived on.
    async readDayNumbers(outletId, businessDate) {
      requireManager(outletId)
      const bills = dayBills(outletId, businessDate)
      const settled = bills.filter((bill) => bill.status === 'settled')
      const tender = (method: PaymentAllocation['method']) =>
        settled.reduce(
          (sum, bill) =>
            sum +
            Math.max(
              0,
              bill.payments
                .filter((payment) => payment.method === method)
                .reduce((total, payment) => total + payment.amountPaise, 0),
            ),
          0,
        )
      const cutover =
        outletFixtures.find((outlet) => outlet.id === outletId)?.business_day_cutover ?? '04:00'
      const commands = store.billingCommands.filter((command) => command.outlet_id === outletId)
      const orders = projectedOrders(outletId)
        .filter(inPipeline)
        .filter((order) => order.businessDate === businessDate)
        .filter((order) => !order.delivery)
      const now = Date.now()
      const seen = new Set(kitchenAcks().map((ack) => ack.orderId))
      return {
        deliveryStats: deliveryDayStats(store, outletId, businessDate, seen),
        cashPaise: tender('cash'),
        upiPaise: tender('upi'),
        settledBills: settled.length,
        bills: bills.length,
        stats: dayStats(outletId, businessDate),
        refusals: commands
          .filter(
            (command) =>
              !ROUTINE_COMMAND_RESULTS.has(command.result_category) &&
              resolveBusinessDate(command.received_at, cutover) === businessDate,
          )
          .sort((left, right) => right.received_at.localeCompare(left.received_at))
          .map((command) => ({
            reference: command.id,
            commandType: command.command_type,
            resultCategory: command.result_category,
            receivedAt: command.received_at,
            ageMs: Math.max(0, now - Date.parse(command.received_at)),
            orderNumber: mockRefusedOrderNumber(command.result),
          })),
        newestCommandAt: commands.reduce<string | null>(
          (latest, command) =>
            latest === null || command.received_at > latest ? command.received_at : latest,
          null,
        ),
        openOrders: orders.length,
        unpaidPaise: orders
          .filter((order) => order.status === 'open')
          .reduce((sum, order) => sum + order.totalPaise, 0),
        tablets: dayTablets(bills),
      }
    },

    async listCustomerBills(outletId, customerId, offset) {
      requireManager(outletId)
      // The store's bills linked to them — by id, or by the phone a sale the
      // demo counter rang without one carries — and, from the customer
      // directory, the bills of their visits before the store's days.
      const history = loyalty?.customerHistory?.(outletId, customerId)
      const bills = [
        ...store.bills
          .filter(
            (bill) =>
              bill.outlet_id === outletId &&
              (bill.customer_id === customerId ||
                (bill.customer_id === null &&
                  history?.phone != null &&
                  bill.customer_phone === history.phone)),
          )
          .map((row) => billView(row)),
        ...(history?.older ?? []).map(({ bill, items }) => billViewOf(bill, items)),
      ].sort(
        (left, right) => right.paidAt.localeCompare(left.paidAt) || right.id.localeCompare(left.id),
      )
      const start = Math.max(0, Math.trunc(offset))
      const end = start + CUSTOMER_BILLS_PAGE_SIZE
      return {
        // Summaries, as the live read answers: the detail is `getBill`'s.
        bills: bills.slice(start, end).map((bill) => ({
          id: bill.id,
          billNumber: bill.billNumber,
          status: bill.status,
          voidKind: bill.voidKind,
          recordedAfterShiftEnd: bill.recordedAfterShiftEnd ?? false,
          paymentMethod: bill.paymentMethod,
          paidAt: bill.paidAt,
          billerName: bill.billerName,
          tillLabel: bill.tillLabel,
          totalPaise: bill.totalPaise,
        })),
        next: end < bills.length ? end : null,
      }
    },

    async listCustomerBillsOn(outletId, customerId, businessDate) {
      requireManager(outletId)
      // The same bills `listCustomerBills` pages, narrowed to one business day:
      // what a tapped dot on the customer's bill timeline opens
      // (the-customer-list-sorts-filters-and-picks, D10).
      const history = loyalty?.customerHistory?.(outletId, customerId)
      return [
        ...store.bills
          .filter(
            (bill) =>
              bill.outlet_id === outletId &&
              bill.business_date === businessDate &&
              (bill.customer_id === customerId ||
                (bill.customer_id === null &&
                  history?.phone != null &&
                  bill.customer_phone === history.phone)),
          )
          .map((row) => billView(row)),
        ...(history?.older ?? [])
          .filter(({ bill }) => bill.business_date === businessDate)
          .map(({ bill, items }) => billViewOf(bill, items)),
      ]
        .sort(
          (left, right) =>
            right.paidAt.localeCompare(left.paidAt) || right.id.localeCompare(left.id),
        )
        .map((bill) => ({
          id: bill.id,
          billNumber: bill.billNumber,
          status: bill.status,
          voidKind: bill.voidKind,
          recordedAfterShiftEnd: bill.recordedAfterShiftEnd ?? false,
          paymentMethod: bill.paymentMethod,
          paidAt: bill.paidAt,
          billerName: bill.billerName,
          tillLabel: bill.tillLabel,
          totalPaise: bill.totalPaise,
        }))
    },

    async getBill(billId) {
      const row = store.bills.find((bill) => bill.id === billId)
      if (!row) {
        // A bill from a customer's older history, which the store does not hold.
        const older = loyalty?.historyBill?.(billId)
        if (!older) return null
        requireManager(older.bill.outlet_id)
        return billViewOf(older.bill, older.items)
      }
      if (context.role !== 'biller') requireManager(row.outlet_id)
      return billView(row)
    },

    // Every demo outlet is registered under the LLP at 5%, so the demo's bill
    // detail says what a registered outlet's would (the-receipt-is-a-tax-invoice,
    // D7). The figures are the database's rule, by its tested twin.
    async billTaxInvoice(billId) {
      const bill = await adapter.getBill(billId)
      if (!bill) return null
      return {
        ...DEMO_GST_REGISTRATION,
        split: bill.status === 'void' ? null : gstIncludedSplit(bill.totalPaise, 500),
      }
    },

    async voidBill(billId, reason) {
      const row = store.bills.find((bill) => bill.id === billId)
      if (!row) throw new BillingActionError('not_found', 'That bill was not found.')
      requireManager(row.outlet_id)
      if (row.status === 'void') return billView(row)
      row.status = 'void'
      row.void_kind = 'manager_void'
      row.void_reason = requireReason(reason)
      row.voided_at = new Date().toISOString()
      row.voided_by = context.userId
      loyalty?.billVoided(row)
      emit()
      return billView(row)
    },

    async listManagerOpenOrders(outletId, businessDate) {
      requireManager(outletId)
      return projectedOrders(outletId)
        .filter(inPipeline)
        .filter((order) => order.businessDate === businessDate)
    },

    async managerCancelOrder(orderId, reason) {
      const row = store.orders.find((order) => order.id === orderId)
      if (!row) throw new BillingActionError('not_found', 'That order was not found.')
      requireManager(row.outlet_id)
      if (row.status !== 'open')
        throw new BillingActionError('order_closed', `Order ${row.order_number} is no longer open.`)
      row.status = 'cancelled'
      if (store.dishWorkflow) store.dishWorkflow.labels[row.id] = null
      row.cancel_reason = requireReason(reason)
      row.cancelled_at = new Date().toISOString()
      row.cancelled_by = context.userId
      row.cancelled_device_id = null
      row.cancelled_shift_id = null
      emit()
      return orderView(row)
    },

    async reviewAttribution(
      billId: string,
      outcome: BillingAttributionOutcome,
      resolvedOperatorId?: string | null,
      reason?: string | null,
    ) {
      const bill = store.bills.find((candidate) => candidate.id === billId)
      if (!bill?.recorded_after_shift_end) {
        throw new BillingActionError('not_found', 'That attribution exception is not available.')
      }
      requireManager(bill.outlet_id)
      if (attributionReviews.has(billId)) {
        throw new BillingActionError('already_reviewed', 'This attribution was already reviewed.')
      }
      const resolved =
        outcome === 'confirmed_original' ? bill.biller_profile_id : (resolvedOperatorId ?? null)
      const cleanReason = outcome === 'operator_unknown' ? reason?.trim() || null : null
      if (outcome === 'operator_unknown' && !cleanReason) {
        throw new BillingActionError('reason_required', 'Say why the operator is unknown.')
      }
      const review: BillingAttributionReview = {
        id: `review-${billId}`,
        outcome,
        resolvedOperatorId: resolved,
        resolvedOperatorName: resolved ? actorName(resolved) : null,
        reason: cleanReason,
        reviewedBy: context.userId,
        reviewedByName: actorName(context.userId) ?? 'Manager',
        reviewedAt: new Date().toISOString(),
      }
      attributionReviews.set(billId, review)
      emit()
      return review
    },

    async listAttention() {
      const shift = requireTabletOperator()
      return [...attention.values()].filter((item) => item.deviceId === shift.device_id)
    },

    async correctAttention(reference, correctionId) {
      const shift = requireTabletOperator()
      const item = attention.get(reference)
      if (!item || item.deviceId !== shift.device_id)
        throw new BillingActionError('not_found', 'That item is not on this tablet.')
      if (item.state !== 'needs_attention')
        throw new BillingActionError('resolved', 'That item is already resolved.')
      const updated = {
        ...item,
        state: 'corrected' as const,
        linkedCorrectionId: correctionId,
        resolvedAt: new Date().toISOString(),
        resolvedBy: shift.person_id,
      }
      attention.set(reference, updated)
      return updated
    },

    async discardAttention(reference, reason) {
      const shift = requireTabletOperator()
      const item = attention.get(reference)
      if (!item || item.deviceId !== shift.device_id)
        throw new BillingActionError('not_found', 'That item is not on this tablet.')
      if (item.state !== 'needs_attention')
        throw new BillingActionError('resolved', 'That item is already resolved.')
      const updated = {
        ...item,
        state: 'discarded' as const,
        discardReason: requireReason(reason),
        resolvedAt: new Date().toISOString(),
        resolvedBy: shift.person_id,
      }
      attention.set(reference, updated)
      return updated
    },
  }
  return adapter
}
