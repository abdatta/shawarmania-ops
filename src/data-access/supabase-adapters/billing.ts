import { liveQuery, type Subscription } from 'dexie'
import type { SupabaseClient } from '@supabase/supabase-js'

import {
  createBillingCommand,
  type BillingCommand,
  type BillingDiscountSnapshot,
  type BillingLineSnapshot,
  type BillingPaymentAllocation,
  type BillingServiceFacts,
  type OrderContentPayload,
} from '../../../shared/billing-command'
import {
  BILLING_PAYMENT_METHODS,
  BillingActionError,
  CUSTOMER_BILLS_PAGE_SIZE,
  MANAGER_BILL_ROWS_PAGE_SIZE,
  type BillingBillRow,
  type BillingBillSummary,
  type BillTaxInvoice,
  type BillDraft,
  type BillDiscountDraft,
  type BillLineDraft,
  type BillingAdapter,
  type BillingAttentionItem,
  type BillingAttributionOutcome,
  type BillingAttributionReview,
  type BillingBill,
  type BillingCommandAdapter,
  type BillingDayStats,
  type BillingOrder,
  DELIVERY_TAKE_BACK_MS,
  type DeliveryDayStats,
  type DeliveryHandover,
  type DeliveryHistoryOrder,
  type CounterState,
  type CustomerTier,
  type PaymentAllocation,
  type SaveOrderInput,
  type ServiceFacts,
  type ShiftBillingHistory,
} from '../adapters'
import type { Database, Json, Tables } from '../database.types'
import {
  AWAITING_ORDER_NUMBER,
  billTotals,
  classifySync,
  lineTotalPaise,
  ticketEditDeadlineMs,
  type TicketEditFacts,
} from '@/domain'
import { receiptLink } from '@/lib/receipt-link'
import { newUuid } from '@/lib/uuid'
import { normalizeIndianPhone } from '../../../shared/phone'
import {
  BillingDeliveryDatabase,
  BillingDeliveryStore,
  BillingDeliveryStoreError,
  BillingDrainCoordinator,
  BillingUnsentReporter,
  counterResumeStopAt,
  drainCounterExpenses,
  forgetRememberedCustomers,
  listCounterExpenses,
  type BillingDeliveryEnvelopeRecord,
  type BillingLockManager,
  type CounterResumeCoordinator,
} from '@/outbox'
import type { CounterDeviceSession } from '@/session/counter-session'

import { createSupabaseBillingCommandAdapter } from './billing-command'

/**
 * The order number a refusal names, if it names one. Rows written before the
 * naming migration carry none, so this is a widening read and never a schema
 * assumption.
 */
function refusedOrderNumber(result: unknown): number | null {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return null
  const named = (result as { orderNumber?: unknown }).orderNumber
  return typeof named === 'number' && Number.isFinite(named) ? named : null
}

type OrderReadRow = Tables<'orders'> & {
  order_items: (Tables<'order_items'> & {
    /** Embedded only by the dish ticks' read (each-dish-is-ticked-off, design D8). */
    order_line_preparations?: { quantity: number } | { quantity: number }[] | null
    /** Embedded only by the dish ticks' read: an edit's addition (design R12). */
    order_line_additions?: { added_at: string } | { added_at: string }[] | null
  })[]
  /** Embedded only by the dish ticks' read; a label lives in its own table (R8). */
  order_labels?: { label: string } | { label: string }[] | null
  /** Embedded only with `delivery-orders` on: present exactly on a delivery order. */
  delivery_orders?: { handed_over_at: string | null } | { handed_over_at: string | null }[] | null
  order_discounts: Tables<'order_discounts'>[]
  creator: { full_name: string } | { full_name: string }[] | null
  canceller: { full_name: string } | { full_name: string }[] | null
}

/**
 * An order with its lines, discounts and people, as the counter reads one, with
 * each line's tick and the order's label embedded: one request, with two to-one
 * embeds (each-dish-is-ticked-off, design D8, R8).
 */
const ORDER_SELECT =
  '*, order_items(*, order_line_preparations(quantity), order_line_additions(added_at)), order_labels(label), order_discounts(*), creator:profiles!orders_created_by_fkey(full_name), canceller:profiles!orders_cancelled_by_fkey(full_name)'

/** A shift's handover as `readShiftHandovers` reads it. */
interface HandoverReadRow {
  order_id: string
  handed_over_at: string | null
  order: HandoverOrderRow | HandoverOrderRow[] | null
}
interface HandoverOrderRow {
  order_number: number
  ordered_at: string
  order_items: Pick<Tables<'order_items'>, 'id' | 'item_name' | 'quantity' | 'kind' | 'note'>[]
  order_labels?: { label: string } | { label: string }[] | null
  kept_order_labels?: { label: string } | { label: string }[] | null
}

/** A bill as the counter and the manager read one. */
const BILL_SELECT =
  '*, bill_items(*), bill_discounts(*), bill_public_links(token, revoked_at), bill_receipt_deliveries(state, failure_code), bill_payments(*), order:orders!bills_order_id_fkey(order_number, prepared_at), biller:profiles!bills_biller_profile_id_fkey(full_name), enterer:profiles!bills_entered_by_fkey(full_name), voider:profiles!bills_voided_by_fkey(id, full_name), attribution_reviews:billing_attribution_reviews(*, resolved_operator:profiles!billing_attribution_reviews_resolved_operator_id_fkey(full_name), reviewer:profiles!billing_attribution_reviews_reviewed_by_fkey(full_name))'

/** Each bill's order brings the label it carried (delivery-orders-are-made-not-billed, D6). */
const BILL_SELECT_LABELS = BILL_SELECT.replace(
  'order:orders!bills_order_id_fkey(order_number, prepared_at)',
  'order:orders!bills_order_id_fkey(order_number, prepared_at, order_labels(label), kept_order_labels(label))',
)

function billSelect(): typeof BILL_SELECT {
  return BILL_SELECT_LABELS as typeof BILL_SELECT
}

/** The same read with each order's delivery row. */
const ORDER_SELECT_DELIVERY = `${ORDER_SELECT}, delivery_orders(handed_over_at)` as const

/** Which order read this page makes (delivery-orders-are-made-not-billed, D6). */
function orderSelect(): typeof ORDER_SELECT {
  return ORDER_SELECT_DELIVERY as typeof ORDER_SELECT
}
type BillReadRow = Tables<'bills'> & {
  bill_items: Tables<'bill_items'>[]
  bill_discounts: Tables<'bill_discounts'>[]
  // A **to-one** embed, because `bill_public_links.bill_id` is its primary key
  // referencing `bills`. PostgREST returns one object rather than an array for
  // that shape, so this goes through `joined()` like every other to-one here —
  // typed both ways because the client's own types describe it as either.
  bill_public_links: PublicLinkReadRow | PublicLinkReadRow[] | null
  bill_receipt_deliveries?:
    | Pick<Tables<'bill_receipt_deliveries'>, 'state' | 'failure_code'>
    | Pick<Tables<'bill_receipt_deliveries'>, 'state' | 'failure_code'>[]
    | null
  bill_payments: Tables<'bill_payments'>[]
  // `prepared_at` rides along because the bill's edit window is derived from
  // it as well as from `paid_at` (#55).
  order:
    | {
        order_number: number
        prepared_at: string | null
        /** Read only with `delivery-orders` on: the label it carried, kept. */
        order_labels?: { label: string } | { label: string }[] | null
        kept_order_labels?: { label: string } | { label: string }[] | null
      }
    | {
        order_number: number
        prepared_at: string | null
        order_labels?: { label: string } | { label: string }[] | null
        kept_order_labels?: { label: string } | { label: string }[] | null
      }[]
    | null
  biller: { full_name: string } | { full_name: string }[] | null
  // Who entered a paper bill (a-sale-taken-on-paper-says-so); null on a counter bill.
  enterer?: { full_name: string } | { full_name: string }[] | null
  voider: { id: string; full_name: string } | { id: string; full_name: string }[] | null
  attribution_reviews: ReviewReadRow[] | ReviewReadRow | null
}

/**
 * The ticket's edit window as a bill carries it (#55).
 *
 * `paymentEditableUntil` is null while the window has not started, which is the
 * unprepared order's case and not the same thing as "not editable" —
 * `paymentEditable` is the field that answers that. Both come from the one
 * domain function, which computes the expression `billing_edit_window_end`
 * computes in the database: a screen that disagrees with the server is how a
 * refusal arrives with no warning.
 */
function editWindowOf(facts: TicketEditFacts): { paymentEditableUntil: string | null } {
  const deadline = ticketEditDeadlineMs(facts)
  return { paymentEditableUntil: deadline === null ? null : new Date(deadline).toISOString() }
}

type PublicLinkReadRow = { token: string; revoked_at: string | null }

type ReviewReadRow = Tables<'billing_attribution_reviews'> & {
  resolved_operator: { full_name: string } | { full_name: string }[] | null
  reviewer: { full_name: string } | { full_name: string }[] | null
}

type EffectivePaymentRow = {
  bill_id: string
  outlet_id: string
  method: PaymentAllocation['method']
  amount_paise: number
  revision: number
}

/** A row of `billing_history_bills` (billing-history-reads-what-it-shows, design D1). */
type BillRowRead = {
  id: string
  bill_number: number
  status: BillingBill['status']
  void_kind: string | null
  paid_at: string
  ordered_at: string
  total_paise: number
  tender: BillingBill['paymentMethod']
  payments: EffectivePaymentRow[]
  payment_revision: number
  biller_name: string | null
  till_label: string | null
  entry_source: string
  recorded_after_shift_end: boolean
  cursor: { k: number; n: number }
}

/** `billing_day_numbers`, as it answers (design D2). */
type DayNumbersRead = {
  cashPaise: number
  upiPaise: number
  settledBills: number
  bills: number
  stats: BillingDayStats
  refusals: {
    id: string
    command_type: string
    result_category: string
    received_at: string
    order_number: number | null
  }[]
  newestCommandAt: string | null
  openOrders: number
  unpaidPaise: number
  tablets: string[]
}

function billRowView(row: BillRowRead): BillingBillRow {
  return {
    id: row.id,
    billNumber: row.bill_number,
    status: row.status,
    voidKind: row.void_kind,
    recordedAfterShiftEnd: row.recorded_after_shift_end,
    paymentMethod: row.tender,
    paidAt: row.paid_at,
    orderedAt: row.ordered_at,
    // As a bill's detail names a missing biller (`billView`).
    billerName: row.biller_name ?? 'Counter operator',
    tillLabel: row.till_label,
    entrySource: row.entry_source === 'paper' ? 'paper' : 'counter',
    totalPaise: row.total_paise,
    payments: row.payments.map((payment) => ({
      method: payment.method,
      amountPaise: payment.amount_paise,
    })),
    paymentRevision: row.payment_revision,
    cursor: row.cursor,
  }
}

function allDishesTicked(lines: readonly BillLineDraft[]): boolean {
  return lines
    .filter((line) => line.kind !== 'packaging')
    .every((line) => (line.preparedQuantity ?? 0) >= line.quantity)
}

function reviseDishLines(
  previous: readonly BillLineDraft[],
  next: BillLineDraft[],
  /** When the edit was made: a line it adds is marked with it (design R12). */
  at: string,
): BillLineDraft[] {
  return next.map((line) => {
    const old = previous.find((candidate) => candidate.orderLineId === line.orderLineId)
    const addedAt = old ? old.addedAt : line.kind === 'packaging' ? undefined : at
    return {
      ...line,
      ...(addedAt ? { addedAt } : {}),
      preparedQuantity: old?.preparedQuantity ?? 0,
      readyQuantity: old?.readyQuantity ?? 0,
      note:
        old && ((old.preparedQuantity ?? 0) > 0 || (old.readyQuantity ?? 0) > 0)
          ? (old.note ?? null)
          : (line.note ?? null),
    }
  })
}

export function applyDishTicks(
  order: BillingOrder,
  changes: readonly { id: string; prepared: boolean }[],
  at: string,
): BillingOrder {
  const lines = order.lines.map((line) => {
    const change = changes.find((change) => change.id === line.orderLineId)
    return change && line.kind !== 'packaging'
      ? { ...line, preparedQuantity: change.prepared ? line.quantity : 0 }
      : line
  })
  const preparedAt = allDishesTicked(lines)
    ? (order.preparedAt ?? at)
    : order.status === 'open'
      ? null
      : order.preparedAt
  return {
    ...order,
    lines,
    preparedAt,
    label: order.status === 'paid' && preparedAt ? null : (order.label ?? null),
  }
}

function joined<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function lineView(row: Tables<'order_items'> | Tables<'bill_items'>): BillLineDraft {
  return {
    menuItemId: row.menu_item_id ?? '',
    itemName: row.item_name,
    unitPricePaise: row.unit_price_paise,
    quantity: row.quantity,
    // Without these three a line read back from the server has no discount, so
    // the bill detail shows none and reopening an order for edit loses it.
    discountPaise: row.discount_paise,
    discountPercentBp: row.discount_percent_bp,
    categoryName: row.category_name,
    kind: row.kind,
  }
}

/**
 * A stored order line, under its own identity. A revision that sends it back
 * under that identity is compared with what the server holds and keeps its
 * captured price; under any other it is a new line, checked against today's
 * menu, and refused once the price has moved (design D8 of
 * `each-outlet-chooses-how-it-serves`).
 *
 * Its own function rather than a guess inside `lineView` from which columns
 * came back: a read that stopped selecting `order_id` would otherwise drop
 * every identity without a type error, and the refusal would return.
 */
function orderLineView(row: Tables<'order_items'>): BillLineDraft {
  return { orderLineId: row.id, ...lineView(row) }
}

/**
 * An order's lines as its bill holds them: without the order-item identity,
 * which belongs to the order. A bill read from the server never carries one, so
 * the bill shown before delivery matches the one shown after.
 */
function asBillLines(lines: readonly BillLineDraft[]): BillLineDraft[] {
  return lines.map(
    ({
      orderLineId: _orderLineId,
      workflowLineId: _workflowLineId,
      note: _note,
      preparedQuantity: _preparedQuantity,
      readyQuantity: _readyQuantity,
      ...line
    }) => line,
  )
}

/**
 * A queued command's lines, drawn as the tablet's own view of them before the
 * server has answered. Every fact the line carries comes across — its discount
 * and its kind included — so an order drawn from the queue reads exactly as it
 * will once the server has it.
 */
function lineDrafts(lines: readonly BillingLineSnapshot[]): BillLineDraft[] {
  return lines.map((line) => ({
    orderLineId: line.id,
    menuItemId: line.menuItemId ?? '',
    itemName: line.itemName,
    unitPricePaise: line.unitPricePaise,
    quantity: line.quantity,
    discountPaise: line.discountPaise,
    discountPercentBp: line.discountPercentBp,
    categoryName: line.categoryName,
    // Absent on a command queued before #60, which knew only items.
    kind: line.kind ?? 'item',
    // Only a dish ticks' command carries a note key (each-dish-is-ticked-off).
    ...('note' in line ? { note: line.note ?? null } : {}),
  }))
}

/**
 * An order as the server holds it (each-dish-is-ticked-off, design D8, R4, R8):
 * each line's note and how much of it the counter has ticked — every item line
 * of an order already prepared, which a whole-order tick and the day change
 * record on the order alone — and the label from its own table.
 */
function orderView(row: OrderReadRow, historicalDeviceLabel: string | null): BillingOrder {
  return {
    id: row.id,
    outletId: row.outlet_id,
    deviceId: row.device_id,
    orderNumber: row.order_number,
    businessDate: row.business_date,
    orderedAt: row.ordered_at,
    preparedAt: row.prepared_at,
    label: joined(row.order_labels ?? null)?.label ?? null,
    status: row.status,
    creatorId: row.created_by,
    creatorName: joined(row.creator)?.full_name ?? 'Counter operator',
    deviceLabel: historicalDeviceLabel,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    // The server's snapshot, written from the membership history at the moment
    // of sale. Never recomputed here.
    customerTier: row.customer_tier,
    serviceType: row.service_type,
    tableNumber: row.table_number,
    lines: row.order_items.map((item) => ({
      ...orderLineView(item),
      note: item.note ?? null,
      preparedQuantity:
        row.prepared_at !== null && item.kind === 'item'
          ? item.quantity
          : (joined(item.order_line_preparations ?? null)?.quantity ?? 0),
      ...(joined(item.order_line_additions ?? null)
        ? { addedAt: joined(item.order_line_additions ?? null)!.added_at }
        : {}),
    })),
    discounts: (row.order_discounts ?? []).map((discount) => ({
      source: discount.source,
      basis: discount.basis,
      valueBp: discount.value_bp,
      valuePaise: discount.value_paise,
      amountPaise: discount.amount_paise,
    })),
    roundingPaise: row.rounding_paise,
    totalPaise: row.total_paise,
    cancelReason: row.cancel_reason,
    cancelledAt: row.cancelled_at,
    cancelledByName: joined(row.canceller)?.full_name ?? null,
    paidAt: row.paid_at,
    // A delivery order, where the read asked (delivery-orders-are-made-not-billed).
    ...(joined(row.delivery_orders ?? null)
      ? {
          delivery: true,
          handedOverAt: joined(row.delivery_orders ?? null)!.handed_over_at,
        }
      : {}),
    billId: row.bill_id,
  }
}

/**
 * The same refusal the database gives for an order this tablet does not own,
 * given in place and before a command exists.
 *
 * Ownership has always been the database's to enforce, and it still is. What
 * changes with several tablets at one outlet is **when** the operator finds
 * out. The pipeline is outlet-wide, so a neighbouring tablet's order has always
 * been on screen; while an outlet had one tablet there was no neighbour, and
 * once there is, a refusal that only arrives from the server arrives late --
 * and offline it does not arrive at all until the queue drains, by which time
 * the operator has moved on and the command is waiting to fail.
 *
 * So the refusal is local, and it captures nothing. That is the whole of what
 * `offline-billing-resumption` requires of a resumed tablet: it is handed a
 * remembered pipeline holding work it may not touch, with no server to ask.
 *
 * It names the till where it can, because "this order is not yours" is not
 * actionable and "it was taken on the takeaway counter" is.
 */
function requireOwnOrder(order: BillingOrder, deviceId: string): void {
  if (order.deviceId === deviceId) return
  throw new BillingActionError(
    'not_this_tablet',
    `That order was taken on ${order.deviceLabel ?? 'another counter'}, so it can only be changed there.`,
  )
}

function billView(
  row: BillReadRow,
  effective: readonly EffectivePaymentRow[],
  paymentEditable: boolean,
  historicalDeviceLabel: string | null,
): BillingBill {
  const voider = joined(row.voider)
  const review = joined(row.attribution_reviews)
  const publicLink = joined(row.bill_public_links)
  const delivery = joined(row.bill_receipt_deliveries ?? null)
  const effectiveForBill = effective.filter((payment) => payment.bill_id === row.id)
  const payments =
    effectiveForBill.length > 0
      ? effectiveForBill.map((payment) => ({
          method: payment.method,
          amountPaise: payment.amount_paise,
        }))
      : row.bill_payments.length > 0
        ? row.bill_payments.map((payment) => ({
            method: payment.method,
            amountPaise: payment.amount_paise,
          }))
        : row.payment_method
          ? [{ method: row.payment_method, amountPaise: row.total_paise }]
          : []
  if (payments.length === 0) {
    throw new BillingActionError(
      'invalid_bill_data',
      'This bill has no payment allocation and cannot be shown as Cash or UPI.',
    )
  }
  return {
    id: row.id,
    outletId: row.outlet_id,
    billNumber: row.bill_number,
    orderId: row.order_id,
    orderNumber: joined(row.order)?.order_number ?? null,
    businessDate: row.business_date,
    orderedAt: row.ordered_at,
    paidAt: row.paid_at,
    paymentBusinessDate: row.payment_business_date,
    payments,
    paymentRevision: Math.max(0, ...effectiveForBill.map((payment) => payment.revision)),
    paymentEditable,
    ...editWindowOf({
      paidAt: row.paid_at,
      preparedAt: joined(row.order)?.prepared_at ?? null,
      // Nullable, and the null is the direct sale rather than an unprepared
      // order. Reading it the other way would hand every direct bill an
      // unbounded window.
      settlesAnOrder: row.order_id !== null,
    }),
    paymentMethod: payments.length > 1 ? 'mixed' : payments[0]!.method,
    status: row.status,
    billerName: joined(row.biller)?.full_name ?? 'Counter operator',
    tillLabel: historicalDeviceLabel,
    entrySource: row.entry_source === 'paper' ? 'paper' : 'counter',
    enteredByName: joined(row.enterer ?? null)?.full_name ?? null,
    enteredAt: row.entered_at,
    // A paper bill has no biller, so the field is absent rather than undefined.
    ...(row.biller_profile_id ? { billerId: row.biller_profile_id } : {}),
    recordedAfterShiftEnd: row.recorded_after_shift_end,
    attributionShiftEndedAt: row.attribution_shift_ended_at,
    attributionReview: review
      ? {
          id: review.id,
          outcome: review.outcome as BillingAttributionOutcome,
          resolvedOperatorId: review.resolved_operator_id,
          resolvedOperatorName: joined(review.resolved_operator)?.full_name ?? null,
          reason: review.reason,
          reviewedBy: review.reviewed_by,
          reviewedByName: joined(review.reviewer)?.full_name ?? 'Manager',
          reviewedAt: review.reviewed_at,
        }
      : null,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerTier: row.customer_tier,
    serviceType: row.service_type,
    tableNumber: row.table_number,
    lines: row.bill_items.map(lineView),
    discounts: (row.bill_discounts ?? []).map((discount) => ({
      source: discount.source,
      basis: discount.basis,
      valueBp: discount.value_bp,
      valuePaise: discount.value_paise,
      amountPaise: discount.amount_paise,
    })),
    roundingPaise: row.rounding_paise,
    totalPaise: row.total_paise,
    voidKind: row.void_kind,
    voidReason: row.void_reason,
    voidedAt: row.voided_at,
    voidedBy: voider ? { id: voider.id, name: voider.full_name } : null,
    // A revoked link is not offered for sharing again. It resolves for nobody,
    // and re-sending a killed URL would be handing out a refusal.
    receiptUrl: receiptLink(publicLink && publicLink.revoked_at === null ? publicLink.token : null),
    receiptDelivery: delivery
      ? {
          state: delivery.state as NonNullable<BillingBill['receiptDelivery']>['state'],
          failureCode: delivery.failure_code,
        }
      : null,
  }
}

function requirePayments(
  payments: readonly PaymentAllocation[],
  totalPaise: number,
): BillingPaymentAllocation[] {
  const seen = new Set<string>()
  const valid = payments.every(
    (payment) =>
      BILLING_PAYMENT_METHODS.includes(payment.method) &&
      Number.isInteger(payment.amountPaise) &&
      payment.amountPaise > 0 &&
      !seen.has(payment.method) &&
      Boolean(seen.add(payment.method)),
  )
  if (!valid || payments.reduce((sum, payment) => sum + payment.amountPaise, 0) !== totalPaise) {
    throw new BillingActionError(
      'invalid_payment',
      'Use one or more exact Cash or UPI amounts that add up to the bill total.',
    )
  }
  return payments.map(({ method, amountPaise }) => ({ method, amountPaise }))
}

/**
 * The discount a set of lines and bill-level records comes to, together.
 *
 * Every discount is already resolved to paise against the gross base of its own
 * scope by the time it reaches here, so this only adds them up. The cap at the
 * subtotal is `billTotals`', because the cap belongs with the identity it
 * protects rather than with the summing.
 */
function discountTotalPaise(
  lines: readonly BillLineDraft[],
  discounts: readonly BillDiscountDraft[],
): number {
  return (
    lines.reduce((sum, line) => sum + (line.discountPaise ?? 0), 0) +
    discounts.reduce((sum, discount) => sum + discount.amountPaise, 0)
  )
}

/**
 * A shift's bills with the cash and UPI they took, in integer paise. One
 * function for the read and the peek, so the two can never total differently
 * (the-counter-shows-what-it-saved, design D1).
 */
function shiftHistoryOf(bills: BillingBill[]): ShiftBillingHistory {
  return {
    bills,
    totals: BILLING_PAYMENT_METHODS.map((method) => ({
      method,
      totalPaise: bills
        .filter((bill) => bill.status === 'settled')
        .flatMap((bill) => bill.payments)
        .filter((payment) => payment.method === method)
        .reduce((sum, payment) => sum + payment.amountPaise, 0),
    })),
  }
}

/**
 * Each line as the command carries it, its kind included (#60). An order
 * command's line (`dishes`) also carries its note, under the identity the
 * composer gave it (each-dish-is-ticked-off); a direct payment's line is
 * exactly what it was, key for key, because its hash is computed over it.
 */
function lineSnapshots(lines: readonly BillLineDraft[], dishes = false): BillingLineSnapshot[] {
  return lines.map((line) => ({
    id: (dishes ? (line.orderLineId ?? line.workflowLineId) : line.orderLineId) ?? newUuid(),
    menuItemId: line.menuItemId || null,
    itemName: line.itemName,
    unitPricePaise: line.unitPricePaise,
    quantity: line.quantity,
    lineTotalPaise: lineTotalPaise(line.unitPricePaise, line.quantity),
    discountPaise: line.discountPaise ?? 0,
    discountPercentBp: line.discountPercentBp ?? null,
    categoryName: line.categoryName ?? null,
    kind: line.kind ?? 'item',
    ...(dishes && line.kind !== 'packaging' ? { note: line.note?.trim() || null } : {}),
  }))
}

/**
 * Each bill-level discount as a version-4 command carries it: with its source
 * stated, always (a-regular-earns-points-and-gold, D9). A key left undefined
 * would not survive canonical JSON, so the biller's is written, not implied.
 */
function discountSnapshots(discounts: readonly BillDiscountDraft[]): BillingDiscountSnapshot[] {
  return discounts.map((discount) => ({
    source: discount.source ?? 'biller',
    basis: discount.basis,
    valueBp: discount.valueBp,
    valuePaise: discount.valuePaise,
    amountPaise: discount.amountPaise,
  }))
}

/** How the order was served, with a table only ever on dine-in. */
function serviceFacts(facts: ServiceFacts): BillingServiceFacts {
  const serviceType = facts.serviceType ?? null
  return {
    serviceType,
    tableNumber: serviceType === 'dine_in' ? (facts.tableNumber ?? null) : null,
  }
}

/**
 * An order's whole content, as a create or a revision states it.
 *
 * Takes the input whole rather than piece by piece. Until #60 the bill-level
 * discounts were a trailing parameter both callers left out, so every saved
 * order reached the server at full price while the tablet showed it discounted.
 */
function orderPayload(
  orderId: string,
  businessDate: string,
  input: Pick<
    SaveOrderInput,
    | 'lines'
    | 'discounts'
    | 'customerId'
    | 'customerName'
    | 'customerPhone'
    | 'serviceType'
    | 'tableNumber'
    | 'label'
  >,
): OrderContentPayload {
  const { lines } = input
  const discounts = input.discounts ?? []
  const totals = billTotals(lines, { discountPaise: discountTotalPaise(lines, discounts) })
  return {
    orderId,
    // A label key and each line's note (each-dish-is-ticked-off).
    label: input.label?.trim() || null,
    businessDate,
    customerId: input.customerId ?? null,
    customerName: input.customerName?.trim() || null,
    customerPhone: input.customerPhone?.trim() || null,
    ...totals,
    pricingMode: 'no_tax',
    lines: lineSnapshots(lines, true),
    discounts: discountSnapshots(discounts),
    ...serviceFacts(input),
  }
}

function actionError(cause: unknown, fallback: string): BillingActionError {
  if (cause instanceof BillingActionError) return cause
  if (cause instanceof BillingDeliveryStoreError) {
    return new BillingActionError(cause.code, cause.message)
  }
  return new BillingActionError('failed', fallback)
}

async function requireAccepted(
  commands: BillingCommandAdapter,
  command: BillingCommand,
  fallback: string,
) {
  try {
    const result = await commands.execute(command)
    if (result.status === 'accepted' || result.status === 'replay') return result
    throw new BillingActionError(result.status, fallback)
  } catch (cause) {
    if (cause instanceof BillingActionError) throw cause
    throw new BillingActionError('unavailable', fallback)
  }
}

/**
 * How many pending order ids the pipeline read will name before it gives up on
 * narrowing and asks for everything.
 *
 * A uuid costs 37 characters inside `id.in.(…)`, and a request past the
 * gateway's URI limit comes back 414 — the rail simply stops loading. A tablet
 * that has been offline long enough to queue this many orders therefore pays
 * the old unbounded read, which is slow and correct, rather than a cheap one
 * that fails outright.
 */
export const ENVELOPE_ID_QUERY_LIMIT = 100

/**
 * The order an undelivered command is about, when it is about one. A bill-only
 * command — `pay_now`, `correct_bill_payment`, `void_bill` — and the end-of-day
 * confirmation name no order.
 */
function envelopeOrderId(command: BillingCommand): string | null {
  switch (command.type) {
    case 'create_order':
    case 'revise_order':
    case 'cancel_order':
    case 'manager_cancel_order':
    case 'pay_order':
    case 'set_order_preparation':
    case 'prepare_order_lines':
    case 'void_order_payment':
    case 'cancel_paid_order':
    case 'hand_over_delivery':
    case 'take_back_delivery_handover':
      return command.payload.orderId
    default:
      return null
  }
}

/**
 * What the rail holds, asked of the server instead of asked of the rows it
 * already sent.
 *
 * `counter-billing` keeps an order on the rail until it is BOTH prepared and
 * paid, which is exactly the predicate `inPipeline` applies after the read — so
 * asking for it here changes nothing on screen. What it changes is the wire:
 * `paid` is terminal, so without this the read carries every order the outlet
 * has ever sold, and grows for as long as the outlet trades.
 *
 * **The envelope ids are the correctness half, not an optimisation.**
 * `projectOrders` only overlays rows the query returned, so an order that is
 * paid AND prepared — off the rail, and therefore outside the predicate — would
 * never be fetched for an undelivered `void_order_payment` or reprepare to
 * reopen. The overlay's `if (current)` guard would drop the unwind silently and
 * the card would never come back. Naming those ids is what keeps that visible.
 *
 * Returns null when there is nothing safe to narrow to, and the caller sends
 * the unnarrowed read.
 */
function pipelineFilter(envelopes: readonly BillingDeliveryEnvelopeRecord[] | null): string | null {
  const touched = [
    ...new Set(
      (envelopes ?? [])
        .map((envelope) => envelopeOrderId(envelope.command))
        .filter((id): id is string => id !== null),
    ),
  ]
  if (touched.length > ENVELOPE_ID_QUERY_LIMIT) return null
  const clauses = ['status.eq.open', 'and(status.eq.paid,prepared_at.is.null)']
  if (touched.length > 0) clauses.push(`id.in.(${touched.join(',')})`)
  return clauses.join(',')
}

/**
 * Billing's live adapter. Tablet writes cross the IndexedDB commit boundary and
 * return immediately; the one drain leader delivers them later. Manager writes
 * are online personal-device commands and never create a second local outbox.
 */
export function createSupabaseBillingAdapter(
  client: SupabaseClient<Database>,
  counterSession: CounterDeviceSession | null = null,
  resumeCoordinator?: CounterResumeCoordinator,
): BillingAdapter {
  const commands = createSupabaseBillingCommandAdapter(client)
  const orderCache = new Map<string, BillingOrder>()
  /*
    When this tablet last wrote each order. A read that began
    before a write must not put its older rows back over it: the write's
    envelope may be delivered and gone by the time the read lands, and the next
    tick on that order is then projected from rows that never saw the first —
    which is how a ticked dish blinked off while the biller ticked the next.
  */
  let localWrites = 0
  const writtenLocally = new Map<string, number>()
  const wroteLocally = (orderId: string) => {
    writtenLocally.set(orderId, ++localWrites)
  }
  const localBillCache = new Map<string, BillingBill>()
  const database = counterSession ? new BillingDeliveryDatabase() : null
  const store = database ? new BillingDeliveryStore(database) : null
  const listeners = new Set<() => void>()
  let deliverySubscription: Subscription | null = null
  let drain: BillingDrainCoordinator | null = null
  let reporter: BillingUnsentReporter | null = null
  let deliveryReachable: boolean | null = null
  let oldestQueuedAt: number | null = null
  let tabletRemoved = false
  let state: CounterState = {
    shift: counterSession?.shift
      ? {
          id: counterSession.shift.id,
          outletId: counterSession.shift.outletId,
          billerProfileId: counterSession.shift.personId,
          billerName: 'Counter operator',
          businessDate: counterSession.shift.businessDate,
          openedAt: counterSession.shift.openedAt,
        }
      : null,
    queued: [],
    sync: { kind: 'synced', pending: 0 },
  }

  /*
    What a peek may start from (the-counter-shows-what-it-saved, design D1).
    An outlet's pipeline is held once a read of it has finished on this page,
    or a resume record seeded it; before that a peek has nothing to draw and
    says so. A shift's bills are held as last drawn, queued work included, so a
    payment delivered since is still in them though its envelope is gone.
  */
  const pipelineHeld = new Set<string>()
  const shiftBillsHeld = new Map<string, BillingBill[]>()
  /** A shift's handed-over delivery orders as last read, for a peek or an offline read. */
  const shiftHandoversHeld = new Map<string, DeliveryHandover[]>()

  /**
   * A shift's handed-over delivery orders, newest first
   * (delivery-orders-are-made-not-billed, D7), with this tablet's queued
   * handovers and take-backs laid over them. Offline, the last read.
   */
  async function readShiftHandovers(
    shiftId: string,
    known: readonly BillingDeliveryEnvelopeRecord[] | null,
  ): Promise<DeliveryHandover[]> {
    const { data, error } = await client
      .from('delivery_orders')
      .select(
        'order_id, handed_over_at, order:orders!delivery_orders_order_id_fkey(order_number, ordered_at, order_items(id, item_name, quantity, kind, note), order_labels(label), kept_order_labels(label))',
      )
      .eq('handed_over_shift_id', shiftId)
    let read = shiftHandoversHeld.get(shiftId) ?? []
    if (!error) {
      const rows = (data ?? []) as unknown as HandoverReadRow[]
      read = rows
        .filter((row) => row.handed_over_at !== null && joined(row.order) !== null)
        .map((row) => {
          const order = joined(row.order)!
          return {
            orderId: row.order_id,
            orderNumber: order.order_number,
            label:
              joined(order.order_labels ?? null)?.label ??
              joined(order.kept_order_labels ?? null)?.label ??
              null,
            orderedAt: order.ordered_at,
            handedOverAt: row.handed_over_at!,
            takeBackUntil: null,
            lines: (order.order_items ?? [])
              .filter((line) => line.kind === 'item')
              .map((line) => ({
                id: line.id,
                itemName: line.item_name,
                quantity: line.quantity,
                note: line.note ?? null,
              })),
          }
        })
      shiftHandoversHeld.set(shiftId, read)
    }
    return overlayHandovers(read, known)
  }

  /** Queued handovers join, queued take-backs leave, and each says how long it may be undone. */
  function overlayHandovers(
    read: readonly DeliveryHandover[],
    envelopes: readonly BillingDeliveryEnvelopeRecord[] | null,
  ): DeliveryHandover[] {
    const byOrder = new Map(read.map((delivery) => [delivery.orderId, delivery]))
    for (const envelope of envelopes ?? []) {
      if (envelope.command.type === 'hand_over_delivery') {
        const order = orderCache.get(envelope.command.payload.orderId)
        if (!order || byOrder.has(order.id)) continue
        byOrder.set(order.id, {
          orderId: order.id,
          orderNumber: order.orderNumber,
          label: order.label ?? null,
          orderedAt: order.orderedAt,
          handedOverAt: envelope.command.createdAt,
          takeBackUntil: null,
          lines: order.lines
            .filter((line) => line.kind !== 'packaging')
            .map((line) => ({
              id: line.orderLineId ?? line.itemName,
              itemName: line.itemName,
              quantity: line.quantity,
              note: line.note ?? null,
            })),
        })
      } else if (envelope.command.type === 'take_back_delivery_handover') {
        byOrder.delete(envelope.command.payload.orderId)
      }
    }
    const now = Date.now()
    return [...byOrder.values()]
      .map((delivery) => {
        const until = Date.parse(delivery.handedOverAt) + DELIVERY_TAKE_BACK_MS
        return { ...delivery, takeBackUntil: until > now ? new Date(until).toISOString() : null }
      })
      .sort((a, b) => b.handedOverAt.localeCompare(a.handedOverAt))
  }

  for (const order of counterSession?.offlineResume?.pipeline ?? []) {
    orderCache.set(order.id, structuredClone(order))
  }
  if (counterSession?.offlineResume) pipelineHeld.add(counterSession.device.outletId)

  /**
   * The star a sale still in the queue is drawn with: what this till was last
   * told about the customer (a-gold-member-is-a-label).
   *
   * The command carries no tier — the server writes one from the membership
   * history when the sale lands, and nothing a tablet sends can set it — so
   * until then the counter shows what it knows, from the customers it has
   * resolved itself. The server's snapshot replaces it on the next read.
   */
  const knownTier = (phone: string | null | undefined): CustomerTier | null => {
    const canonical = phone ? normalizeIndianPhone(phone) : null
    if (!canonical) return null
    return (
      resumeCoordinator?.rememberedTier(canonical) ??
      counterSession?.offlineResume?.rememberedCustomers[canonical]?.tier ??
      null
    )
  }

  const notify = () => {
    for (const listener of [...listeners]) listener()
  }

  /**
   * One temporal lookup for a whole page. The database checks each event's
   * authority before returning only the label effective at its own instant.
   */
  async function deviceLabelsFor(
    eventKind: 'bill' | 'order',
    eventIds: readonly string[],
  ): Promise<Map<string, string>> {
    if (eventIds.length === 0) return new Map()
    const { data, error } = await client.rpc('billing_event_device_labels', {
      p_event_kind: eventKind,
      p_event_ids: [...eventIds],
    })
    if (error) throw actionError(error, 'Could not load historical counter names.')
    return new Map((data ?? []).map((row) => [row.event_id, row.label]))
  }

  function requireTablet() {
    if (!counterSession || !store) {
      throw new BillingActionError('not_permitted', 'This action belongs on the counter tablet.')
    }
    if (!counterSession.shift) {
      throw new BillingActionError('no_shift', 'Open a shift before taking billing work.')
    }
    if (tabletRemoved) {
      throw new BillingActionError(
        'removed_tablet',
        'This tablet has been removed. Its unsent evidence remains here, but it cannot take more work.',
      )
    }
    if (
      state.shift === null ||
      state.shift.id !== counterSession.shift.id ||
      Math.min(
        Date.parse(counterSession.shift.expiresAt),
        counterSession.offlineResume
          ? counterResumeStopAt(counterSession.offlineResume)
          : Number.POSITIVE_INFINITY,
      ) <= Date.now()
    ) {
      throw new BillingActionError(
        'no_shift',
        'This shift has ended. Approve a fresh shift before taking more billing work.',
      )
    }
    return { session: counterSession, shift: counterSession.shift, store }
  }

  function requireCurrentScope(outletId: string, shiftId: string, businessDate: string) {
    const tablet = requireTablet()
    if (
      outletId !== tablet.session.device.outletId ||
      shiftId !== tablet.shift.id ||
      businessDate !== tablet.shift.businessDate
    ) {
      throw new BillingActionError(
        'not_permitted',
        'That work does not belong to this tablet’s live outlet and business date.',
      )
    }
    return tablet
  }

  function deliverySync(pending: number, hasAttention = false): CounterState['sync'] {
    return {
      pending,
      kind:
        pending > 0 && (deliveryReachable === false || hasAttention)
          ? 'stalled'
          : classifySync({ pending, oldestQueuedAt, now: Date.now() }),
    }
  }

  async function previousInChain(chainId: string): Promise<string[]> {
    if (!database) return []
    const rows = await database.envelopes
      .where('[chainId+createdAtMs]')
      .between([chainId, Number.MIN_SAFE_INTEGER], [chainId, Number.MAX_SAFE_INTEGER])
      .sortBy('createdAtMs')
    return rows.length > 0 ? [rows.at(-1)!.commandId] : []
  }

  async function accept(
    command: BillingCommand,
    outletId: string,
    businessDate: string,
    chainId: string,
    dependsOnCommandIds: readonly string[] = [],
  ): Promise<void> {
    const tablet = requireTablet()
    const nowMs = Date.now()
    await tablet.store.accept({
      command,
      tabletId: tablet.session.device.deviceId,
      outletId,
      businessDate,
      chainId,
      dependsOnCommandIds: [...(await previousInChain(chainId)), ...dependsOnCommandIds],
      eligibleAtMs: nowMs,
      nowMs,
    })
  }

  /**
   * Is this order still on the counter's pipeline? Open orders always are; a
   * **paid but not yet prepared** order is too — it stays in Preparing wearing
   * its Paid marker until preparation lands it in Bills. A paid and prepared
   * order is fully done, and a cancelled one never was pipeline work.
   */
  function inPipeline(order: Pick<BillingOrder, 'status' | 'preparedAt'>): boolean {
    return order.status === 'open' || (order.status === 'paid' && order.preparedAt === null)
  }

  /**
   * What this tablet believes about its orders: the server's rows with every
   * locally accepted-but-not-yet-delivered command replayed over them.
   *
   * Named, and taking both sides as arguments, because the payment guard has to
   * reach the same verdict as the screen. While this lived inside `readOrders`,
   * `payOrder` validated against a bare server row instead, and two readers of
   * the same order believing different things is what let a paid order be paid
   * again.
   */
  function projectOrders(
    serverOrders: readonly BillingOrder[],
    envelopes: readonly BillingDeliveryEnvelopeRecord[],
  ): BillingOrder[] {
    const overlaid = new Map(serverOrders.map((order) => [order.id, order]))
    for (const envelope of envelopes) {
      switch (envelope.command.type) {
        case 'create_order': {
          const payload = envelope.command.payload
          overlaid.set(payload.orderId, {
            id: payload.orderId,
            outletId: envelope.outletId,
            deviceId: envelope.tabletId,
            orderNumber: AWAITING_ORDER_NUMBER,
            businessDate: payload.businessDate,
            orderedAt: envelope.command.createdAt,
            preparedAt: null,
            ...(envelope.command.variant === 'dishes' || envelope.command.variant === 'delivery'
              ? { label: payload.label ?? null }
              : {}),
            ...(payload.delivery ? { delivery: true, handedOverAt: null } : {}),
            status: 'open',
            creatorId: counterSession?.shift?.personId ?? '',
            creatorName: 'Counter operator',
            // Locally created, so it is this tablet's by construction. The
            // pipeline names only a tablet that is NOT this one, so there is
            // nothing to say here; the label arrives on the first server read.
            deviceLabel: null,
            customerName: payload.customerName,
            customerPhone: payload.customerPhone,
            customerTier: knownTier(payload.customerPhone),
            serviceType: payload.serviceType ?? null,
            tableNumber: payload.tableNumber ?? null,
            lines: lineDrafts(payload.lines),
            discounts: payload.discounts.map((discount) => ({ ...discount })),
            roundingPaise: payload.roundingPaise,
            totalPaise: payload.totalPaise,
            cancelReason: null,
            cancelledAt: null,
            cancelledByName: null,
            paidAt: null,
            billId: null,
          })
          break
        }
        case 'revise_order': {
          const payload = envelope.command.payload
          const current = overlaid.get(payload.orderId)
          if (
            current &&
            (envelope.command.variant === 'dishes' || envelope.command.variant === 'delivery')
          ) {
            // The dish ticks' revision (design D6): ticks and notes stay with
            // their lines, a locked line keeps its note, and an unticked dish
            // unprepares the order, as `revise_billing_order_v2` will.
            const lines = reviseDishLines(
              current.lines,
              lineDrafts(payload.lines),
              envelope.command.createdAt,
            )
            overlaid.set(payload.orderId, {
              ...current,
              customerName: payload.customerName,
              customerPhone: payload.customerPhone,
              customerTier:
                payload.customerPhone === current.customerPhone
                  ? (current.customerTier ?? null)
                  : knownTier(payload.customerPhone),
              ...(payload.serviceType !== undefined && {
                serviceType: payload.serviceType,
                tableNumber: payload.tableNumber,
              }),
              ...(payload.label !== undefined ? { label: payload.label } : {}),
              ...(payload.delivery !== undefined ? { delivery: payload.delivery } : {}),
              lines,
              preparedAt: allDishesTicked(lines) ? current.preparedAt : null,
              discounts: (payload.discounts ?? []).map((discount) => ({ ...discount })),
              roundingPaise: payload.roundingPaise ?? 0,
              totalPaise: payload.totalPaise,
            })
          } else if (current) {
            overlaid.set(payload.orderId, {
              ...current,
              customerName: payload.customerName,
              customerPhone: payload.customerPhone,
              // As the server does: the same customer keeps the tier the order
              // was rung under; a different one takes theirs.
              customerTier:
                payload.customerPhone === current.customerPhone
                  ? (current.customerTier ?? null)
                  : knownTier(payload.customerPhone),
              // A revision queued before #60 says nothing of type or table,
              // and the server leaves them as they were; so does this.
              ...(payload.serviceType !== undefined && {
                serviceType: payload.serviceType,
                tableNumber: payload.tableNumber,
              }),
              lines: lineDrafts(payload.lines),
              discounts: (payload.discounts ?? []).map((discount) => ({ ...discount })),
              roundingPaise: payload.roundingPaise ?? 0,
              totalPaise: payload.totalPaise,
            })
          }
          break
        }
        case 'set_order_preparation': {
          const payload = envelope.command.payload
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current) {
            overlaid.set(envelope.command.payload.orderId, {
              ...current,
              preparedAt: envelope.command.payload.prepared ? envelope.command.createdAt : null,
              // A prepared order's dishes read as ticked (R4).
              lines: current.lines.map((line) => ({
                ...line,
                preparedQuantity:
                  line.kind === 'packaging' ? 0 : payload.prepared ? line.quantity : 0,
              })),
            })
          }
          break
        }
        // A handover closes the order and its take-back reopens it
        // (delivery-orders-are-made-not-billed, D4): the rail reads either at once.
        case 'hand_over_delivery': {
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current)
            overlaid.set(current.id, {
              ...current,
              status: 'handed_over',
              handedOverAt: envelope.command.createdAt,
              preparedAt: current.preparedAt ?? envelope.command.createdAt,
            })
          break
        }
        case 'take_back_delivery_handover': {
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current) overlaid.set(current.id, { ...current, status: 'open', handedOverAt: null })
          break
        }
        case 'prepare_order_lines': {
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current)
            overlaid.set(
              current.id,
              applyDishTicks(current, envelope.command.payload.lines, envelope.command.createdAt),
            )
          break
        }
        case 'pay_order': {
          // Paid locally: the card leaves Unpaid Prepared Orders, but a paid
          // and still-unprepared order stays in Preparing under its PAID
          // marker rather than vanishing from the rail.
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current) {
            overlaid.set(envelope.command.payload.orderId, {
              ...current,
              status: 'paid',
              paidAt: envelope.command.payload.paidAt,
              billId: envelope.command.payload.billId,
            })
          }
          break
        }
        case 'void_order_payment': {
          // The unwind reopens the order before the server has seen either
          // half, so a read between them shows one open order — not a paid
          // ghost and an open double.
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current) {
            overlaid.set(envelope.command.payload.orderId, {
              ...current,
              status: 'open',
              paidAt: null,
              billId: null,
              cancelReason: null,
              cancelledAt: null,
              cancelledByName: null,
            })
          }
          break
        }
        case 'cancel_paid_order': {
          const current = overlaid.get(envelope.command.payload.orderId)
          if (current) {
            overlaid.set(envelope.command.payload.orderId, {
              ...current,
              status: 'cancelled',
              billId: null,
            })
          }
          break
        }
        case 'cancel_order':
          overlaid.delete(envelope.command.payload.orderId)
          break
        default:
          break
      }
    }
    return [...overlaid.values()]
  }

  /**
   * The envelopes a projection replays, oldest first. `needs_attention` stays
   * excluded: a refused command did not happen.
   */
  async function projectableEnvelopes(
    outletId: string,
  ): Promise<BillingDeliveryEnvelopeRecord[] | null> {
    if (!database || !counterSession) return null
    return (await database.envelopes.where('outletId').equals(outletId).toArray())
      .filter((envelope) => envelope.state !== 'needs_attention')
      .sort((left, right) => left.createdAtMs - right.createdAtMs)
  }

  /** A name for an order in a refusal, before the server has numbered it. */
  function orderLabel(order: BillingOrder): string {
    return order.orderNumber > 0 ? `Order ${order.orderNumber}` : 'That order'
  }

  /**
   * One order as this tablet believes it, not as the server last wrote it.
   *
   * `readOrder` returns the bare row. Guards built on it disagreed with the
   * screen beside them, which is how an order the counter had already paid
   * could be paid a second time. Envelopes are read first here for the same
   * reason `readOrders` reads them first.
   */
  async function projectOrder(orderId: string): Promise<BillingOrder | null> {
    const local = counterSession ? await projectableEnvelopes(counterSession.device.outletId) : null
    const base = orderCache.get(orderId) ?? (await readOrder(orderId))
    if (!base) return null
    if (!local) return base
    return projectOrders([base], local).find((order) => order.id === orderId) ?? null
  }

  async function readOrders(outletId: string, pipelineOnly: boolean): Promise<BillingOrder[]> {
    // The outbox is read BEFORE the server snapshot, and the order is the whole
    // point. Acceptance writes the server row and then deletes the envelope, so
    // reading the envelopes first means at least one of the two always holds a
    // just-accepted fact. Read the server first, as this did, and a command
    // accepted between the two reads is in neither: the snapshot predates it
    // and the envelope is already gone. That is how a paid order came back onto
    // the counter wearing a Pay button.
    const since = localWrites
    const local = await projectableEnvelopes(outletId)
    /** Written on this tablet after this read began: the cache is newer. */
    const newer = (orderId: string) => (writtenLocally.get(orderId) ?? 0) > since

    let query = client
      .from('orders')
      .select(orderSelect())
      .eq('outlet_id', outletId)
      .order('ordered_at', { ascending: false })
    // The server is asked for the rail, plus whatever a pending command is
    // about. `inPipeline` still decides below: a row fetched only because an
    // envelope named it must still leave if the overlay leaves it prepared and
    // paid.
    if (pipelineOnly) {
      const filter = pipelineFilter(local)
      // The fallback is the read this replaced, not an unfiltered one: a tablet
      // deep enough offline to reach the limit should pay yesterday's price,
      // not more than it.
      query = filter ? query.or(filter) : query.in('status', ['open', 'paid'])
    }
    const { data, error } = await query
    let orders: BillingOrder[]
    if (error) {
      if (!counterSession?.shift) throw actionError(error, 'Could not load open orders.')
      orders = heldOrders(outletId, pipelineOnly)
    } else {
      const rows = data as unknown as OrderReadRow[]
      const labels = await deviceLabelsFor(
        'order',
        rows.map((row) => row.id),
      )
      orders = rows.map((row) => orderView(row, labels.get(row.id) ?? null))
      if (pipelineOnly) resumeCoordinator?.notePipeline(outletId, orders)
      for (const [id, cached] of orderCache) {
        if (cached.outletId === outletId && !newer(id)) orderCache.delete(id)
      }
      for (const order of orders) if (!newer(order.id)) orderCache.set(order.id, order)
    }

    if (pipelineOnly) pipelineHeld.add(outletId)
    return overlayHeld(outletId, pipelineOnly, orders, local, newer)
  }

  /** The rows this tablet holds for an outlet: the last it read, and what it wrote since. */
  function heldOrders(outletId: string, pipelineOnly: boolean): BillingOrder[] {
    return [...orderCache.values()].filter(
      (order) => order.outletId === outletId && (!pipelineOnly || inPipeline(order)),
    )
  }

  /**
   * The half of `readOrders` that does not ask the server: the envelopes laid
   * over the rows it was given, a newer local write kept over an older row, and
   * the cache left holding the result. `peekOpenOrders` runs it over the held
   * rows, which is exactly what `readOrders` does when the server fails
   * (the-counter-shows-what-it-saved, design D1).
   */
  function overlayHeld(
    outletId: string,
    pipelineOnly: boolean,
    rows: BillingOrder[],
    local: readonly BillingDeliveryEnvelopeRecord[] | null,
    newer: (orderId: string) => boolean,
  ): BillingOrder[] {
    let orders = local ? projectOrders(rows, local) : rows

    orders = orders.map((order) => (newer(order.id) ? (orderCache.get(order.id) ?? order) : order))
    for (const [id, cached] of orderCache) {
      if (newer(id) && cached.outletId === outletId && !orders.some((order) => order.id === id))
        orders.push(cached)
    }

    for (const order of orders) orderCache.set(order.id, order)
    return orders.filter((order) => !pipelineOnly || inPipeline(order))
  }

  async function peekOrders(outletId: string): Promise<BillingOrder[] | null> {
    if (!pipelineHeld.has(outletId)) return null
    // Envelopes first, held rows second, as `readOrders` does. The held rows are
    // the cache itself, so a write landing between the two is already in them
    // and nothing can be newer than they are.
    const local = await projectableEnvelopes(outletId)
    return overlayHeld(outletId, true, heldOrders(outletId, true), local, () => false)
  }

  async function readOrder(orderId: string): Promise<BillingOrder | null> {
    const since = localWrites
    const { data, error } = await client
      .from('orders')
      .select(orderSelect())
      .eq('id', orderId)
      .maybeSingle()
    if (error) throw actionError(error, 'Could not load that order.')
    if (!data) return null
    const row = data as unknown as OrderReadRow
    const labels = await deviceLabelsFor('order', [row.id])
    const order = orderView(row, labels.get(row.id) ?? null)
    if ((writtenLocally.get(order.id) ?? 0) > since) return orderCache.get(order.id) ?? order
    orderCache.set(order.id, order)
    return order
  }

  async function readBills(filters: {
    id?: string
    outletId?: string
    counterShiftId?: string
    businessDate?: string
    status?: Tables<'bills'>['status']
    limit?: number
    /**
     * The day's effective payments and till labels, already asked for by outlet
     * and date (`billing_history_day_extras`), so this read need not wait for
     * bill ids before asking. Billing history only; every other caller reads
     * them by id as before.
     */
    dayExtras?: PromiseLike<{
      data: unknown
      error: { message: string } | null
    }>
  }): Promise<BillingBill[]> {
    let query = client.from('bills').select(billSelect())
    if (filters.id) query = query.eq('id', filters.id)
    if (filters.outletId) query = query.eq('outlet_id', filters.outletId)
    if (filters.counterShiftId) query = query.eq('counter_shift_id', filters.counterShiftId)
    if (filters.businessDate) {
      query = query.eq('business_date', filters.businessDate)
    }
    if (filters.status) query = query.eq('status', filters.status)
    if (filters.limit) query = query.limit(filters.limit)
    const { data, error } = await query.order('paid_at', { ascending: false })
    if (error) throw actionError(error, 'Could not load bills.')
    const rows = data as unknown as BillReadRow[]
    const ids = rows.map((row) => row.id)
    let effective: EffectivePaymentRow[] = []
    let deviceLabels = new Map<string, string>()
    if (filters.dayExtras) {
      const extras = await filters.dayExtras
      if (extras.error) throw actionError(extras.error, 'Could not load bill payments.')
      const day = extras.data as {
        payments: EffectivePaymentRow[]
        labels: { event_id: string; label: string }[]
      }
      effective = day.payments
      deviceLabels = new Map(day.labels.map((row) => [row.event_id, row.label]))
    } else if (ids.length > 0) {
      const [response, labels] = await Promise.all([
        client.from('effective_bill_payments').select('*').in('bill_id', ids),
        deviceLabelsFor('bill', ids),
      ])
      if (response.error) throw actionError(response.error, 'Could not load bill payments.')
      effective = response.data as EffectivePaymentRow[]
      deviceLabels = labels
    }
    const serverBills = rows.map((row) => {
      const bill = billView(
        row,
        effective,
        Boolean(
          counterSession?.shift &&
          row.counter_device_id === counterSession.device.deviceId &&
          row.counter_shift_id === counterSession.shift.id,
        ),
        deviceLabels.get(row.id) ?? null,
      )
      // The order's label, kept after it left the rail; never printed on the bill.
      const order = joined(row.order)
      return {
        ...bill,
        orderLabel:
          joined(order?.order_labels ?? null)?.label ??
          joined(order?.kept_order_labels ?? null)?.label ??
          null,
      }
    })
    if (filters.counterShiftId) resumeCoordinator?.noteBills(filters.counterShiftId, serverBills)
    const pendingBillIds = new Set(
      database
        ? (await database.envelopes.toArray()).flatMap((envelope) => {
            if (
              envelope.command.type === 'pay_now' ||
              envelope.command.type === 'pay_order' ||
              envelope.command.type === 'correct_bill_payment'
            ) {
              return [envelope.command.payload.billId]
            }
            return []
          })
        : [],
    )
    for (const bill of serverBills) {
      const local = localBillCache.get(bill.id)
      if (local && pendingBillIds.has(bill.id)) {
        localBillCache.set(bill.id, { ...local, billNumber: bill.billNumber })
      } else {
        localBillCache.delete(bill.id)
      }
    }
    return serverBills
  }

  /**
   * The envelopes a shift's bill projection replays, oldest first. Keyed by
   * tablet rather than outlet because a shift belongs to one device.
   */
  async function shiftEnvelopes(shiftId: string): Promise<BillingDeliveryEnvelopeRecord[] | null> {
    if (!database || !counterSession) return null
    return (
      await database.envelopes.where('tabletId').equals(counterSession.device.deviceId).toArray()
    )
      .filter((envelope) => envelope.shiftId === shiftId && envelope.state !== 'needs_attention')
      .sort((left, right) => left.createdAtMs - right.createdAtMs)
  }

  /**
   * Rebuild locally effective bills from the durable command log after reloads.
   *
   * `known` lets a caller hand in envelopes it read *before* its server bills,
   * which is the same ordering `readOrders` depends on: acceptance writes the
   * server row and then deletes the envelope, so a reader that takes the server
   * side first can land in the gap where a just-settled bill is in neither.
   * Callers that pass nothing read them here, which is safe for the two that
   * have no server read to race.
   */
  async function overlayDurableBills(
    shiftId: string,
    serverBills: readonly BillingBill[],
    known?: readonly BillingDeliveryEnvelopeRecord[] | null,
    /**
     * False for a peek, which asks no network: a queued payment for an order
     * this tablet does not hold is left for the next read rather than fetched.
     */
    network = true,
  ): Promise<BillingBill[]> {
    const bills = new Map(serverBills.map((bill) => [bill.id, bill]))
    if (!database || !counterSession) return [...bills.values()]

    const envelopes = known ?? (await shiftEnvelopes(shiftId)) ?? []
    const orderSnapshots = new Map<string, BillingOrder>()

    for (const envelope of envelopes) {
      const command = envelope.command
      if (command.type === 'create_order' || command.type === 'revise_order') {
        const previous =
          orderSnapshots.get(command.payload.orderId) ?? orderCache.get(command.payload.orderId)
        orderSnapshots.set(command.payload.orderId, {
          id: command.payload.orderId,
          outletId: envelope.outletId,
          deviceId: counterSession.device.deviceId,
          orderNumber: previous?.orderNumber ?? AWAITING_ORDER_NUMBER,
          businessDate: command.payload.businessDate,
          orderedAt: previous?.orderedAt ?? command.createdAt,
          preparedAt: null,
          status: 'open',
          creatorId: counterSession.shift?.personId ?? '',
          creatorName: previous?.creatorName ?? 'Counter operator',
          deviceLabel: previous?.deviceLabel ?? null,
          customerName: command.payload.customerName,
          customerPhone: command.payload.customerPhone,
          customerTier:
            previous && previous.customerPhone === command.payload.customerPhone
              ? (previous.customerTier ?? null)
              : knownTier(command.payload.customerPhone),
          ...(command.payload.serviceType !== undefined
            ? {
                serviceType: command.payload.serviceType,
                tableNumber: command.payload.tableNumber,
              }
            : {
                serviceType: previous?.serviceType ?? null,
                tableNumber: previous?.tableNumber ?? null,
              }),
          lines: lineDrafts(command.payload.lines),
          discounts: command.payload.discounts.map((discount) => ({ ...discount })),
          roundingPaise: command.payload.roundingPaise,
          totalPaise: command.payload.totalPaise,
          cancelReason: null,
          cancelledAt: null,
          cancelledByName: null,
          paidAt: null,
          billId: null,
        })
        continue
      }

      if (command.type === 'pay_now') {
        bills.set(command.payload.billId, {
          id: command.payload.billId,
          outletId: envelope.outletId,
          billNumber: bills.get(command.payload.billId)?.billNumber ?? 0,
          orderNumber: null,
          orderId: null,
          businessDate: command.payload.businessDate,
          discounts: command.payload.discounts.map((discount) => ({ ...discount })),
          roundingPaise: command.payload.roundingPaise,
          orderedAt: command.createdAt,
          paidAt: command.createdAt,
          paymentBusinessDate: command.payload.paymentBusinessDate,
          payments: [...command.payload.payments],
          paymentRevision: 0,
          paymentEditable: true,
          // A direct sale: no order, so the clock runs from its own payment.
          ...editWindowOf({
            paidAt: command.createdAt,
            preparedAt: null,
            settlesAnOrder: false,
          }),
          paymentMethod:
            command.payload.payments.length > 1 ? 'mixed' : command.payload.payments[0]!.method,
          status: 'settled',
          billerName: 'Counter operator',
          tillLabel: null,
          customerName: command.payload.customerName,
          customerPhone: command.payload.customerPhone,
          customerTier: knownTier(command.payload.customerPhone),
          serviceType: command.payload.serviceType ?? null,
          tableNumber: command.payload.tableNumber ?? null,
          lines: asBillLines(lineDrafts(command.payload.lines)),
          totalPaise: command.payload.totalPaise,
          voidKind: null,
          voidReason: null,
          voidedAt: null,
          voidedBy: null,
          // No link yet: the token is minted when the row reaches Postgres,
          // and this bill has only been accepted locally.
          receiptUrl: null,
        })
        continue
      }

      if (command.type === 'pay_order' && !bills.has(command.payload.billId)) {
        const order =
          orderSnapshots.get(command.payload.orderId) ??
          orderCache.get(command.payload.orderId) ??
          (network ? await readOrder(command.payload.orderId) : null)
        if (order) {
          bills.set(command.payload.billId, {
            id: command.payload.billId,
            outletId: order.outletId,
            billNumber: 0,
            orderNumber: order.orderNumber,
            orderId: command.payload.orderId,
            discounts: [],
            roundingPaise: 0,
            businessDate: order.businessDate,
            orderedAt: order.orderedAt,
            paidAt: command.payload.paidAt,
            paymentBusinessDate: command.payload.paymentBusinessDate,
            payments: [...command.payload.payments],
            paymentRevision: 0,
            paymentEditable: true,
            // Over the order the tablet already holds: while its preparation is
            // unrecorded this payment has no deadline, offline included.
            ...editWindowOf({
              paidAt: command.payload.paidAt,
              preparedAt: order.preparedAt,
              settlesAnOrder: true,
            }),
            paymentMethod:
              command.payload.payments.length > 1 ? 'mixed' : command.payload.payments[0]!.method,
            status: 'settled',
            billerName: order.creatorName,
            tillLabel: null,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            customerTier: order.customerTier ?? null,
            serviceType: order.serviceType ?? null,
            tableNumber: order.tableNumber ?? null,
            lines: asBillLines(order.lines),
            totalPaise: order.totalPaise,
            voidKind: null,
            voidReason: null,
            voidedAt: null,
            voidedBy: null,
            // No link yet: the token is minted when the row reaches Postgres,
            // and this bill has only been accepted locally.
            receiptUrl: null,
          })
        }
        continue
      }

      if (command.type === 'void_order_payment' || command.type === 'cancel_paid_order') {
        // The counter-kind void drops the bill from the shift before delivery,
        // so the totals this screen shows never count money the counter has
        // already taken back.
        bills.delete(command.payload.billId)
        continue
      }

      if (command.type === 'correct_bill_payment') {
        const bill = bills.get(command.payload.billId)
        if (bill && bill.paymentRevision === command.payload.expectedRevision) {
          bills.set(bill.id, {
            ...bill,
            payments: [...command.payload.payments],
            paymentRevision: command.payload.expectedRevision + 1,
            paymentMethod:
              command.payload.payments.length > 1 ? 'mixed' : command.payload.payments[0]!.method,
          })
        }
      }
    }

    localBillCache.clear()
    for (const bill of bills.values()) {
      if (bill.paymentEditableUntil) localBillCache.set(bill.id, bill)
    }
    return [...bills.values()]
  }

  /**
   * Send this tablet's queued expenses. The insert carries the envelope's own
   * id, so a lost response replays into `23505` and resolves as delivered
   * rather than as a second expense.
   */
  async function drainQueuedExpenses(database: BillingDeliveryDatabase): Promise<void> {
    if (!counterSession) return
    await drainCounterExpenses(database, counterSession.device.deviceId, async (entry) => {
      const { error } = await client.from('expenses').insert({
        id: entry.id,
        outlet_id: entry.input.outletId,
        business_date: entry.input.businessDate,
        category: entry.input.category,
        is_cash: entry.input.isCash,
        amount_paise: entry.input.amountPaise,
        description: entry.input.note?.trim() ? entry.input.note.trim() : null,
      })
      return { error: error ? { code: error.code, message: error.message } : null }
    })
  }

  async function startRuntime(): Promise<void> {
    if (!counterSession || !store || !database || deliverySubscription) return
    const tabletId = counterSession.device.deviceId
    deliverySubscription = liveQuery(async () => ({
      envelopes: await database.envelopes.where('tabletId').equals(tabletId).toArray(),
      expenses: await listCounterExpenses(database, tabletId),
    })).subscribe({
      next: ({ envelopes, expenses }) => {
        const queued = envelopes
          .filter((envelope) => envelope.type === 'pay_now')
          .map((envelope) => {
            const payload = envelope.command.type === 'pay_now' ? envelope.command.payload : null
            return {
              clientId: envelope.commandId,
              totalPaise: payload?.totalPaise ?? 0,
              businessDate: envelope.businessDate,
              queuedAt: envelope.createdAtMs,
            }
          })
          .sort((left, right) => left.queuedAt - right.queuedAt)
        oldestQueuedAt = envelopes.reduce<number | null>(
          (value, envelope) =>
            value === null ? envelope.createdAtMs : Math.min(value, envelope.createdAtMs),
          null,
        )
        state = {
          ...state,
          queued,
          sync: {
            // A refused expense is not "still sending". It counts as needing
            // attention, exactly as a refused command does, so the indicator
            // stops promising delivery that will never happen.
            ...deliverySync(
              envelopes.length + expenses.filter((row) => row.state === 'pending').length,
              envelopes.some((envelope) => envelope.state === 'needs_attention') ||
                expenses.some((row) => row.state === 'needs_attention'),
            ),
          },
        }
        notify()
      },
      error: () => undefined,
    })

    // Reconnection must resolve the tablet and shift before any ordinary
    // delivery. The session hook listens for `online`; its successful server
    // resolution replaces this adapter, and only that fresh adapter drains.
    if (counterSession.offlineResume) {
      deliveryReachable = false
      state = { ...state, sync: deliverySync(state.sync.pending) }
      notify()
      return
    }

    const lockManager: BillingLockManager | null =
      typeof navigator !== 'undefined' && navigator.locks
        ? (navigator.locks as unknown as BillingLockManager)
        : null
    drain = new BillingDrainCoordinator({
      store,
      tabletId,
      ownerId: newUuid(),
      locks: lockManager,
      execute: async (command) => {
        const result = await commands.execute(command)
        if (result.status === 'removed_tablet') {
          tabletRemoved = true
          void drain?.stop()
          /*
            The device has lost the right to hold customer PII, so it stops
            holding it. The resume record's other contents — the menu, the
            shift, the day's bills — are this outlet's own trade and stay; fifty
            names and phone numbers are not, and a tablet taken out of service
            should not still be carrying them.
          */
          void forgetRememberedCustomers(tabletId).catch(() => undefined)
        }
        return result
      },
      // This drain exists only because the tablet and its shift just resolved
      // against the server, so a retry delay an earlier page recorded is
      // stale. A reload never hears the `online` event that would clear it.
      wakeOnStart: true,
      onReachability: (reachable) => {
        deliveryReachable = reachable
        state = { ...state, sync: deliverySync(state.sync.pending) }
        notify()
      },
      // Queued expenses ride the command drain's tick and mutex rather than a
      // second scheduler — and rather than a surface happening to read a list,
      // which is what used to send them.
      secondary: () => drainQueuedExpenses(database),
    })
    reporter = new BillingUnsentReporter({
      store,
      tabletId,
      reportState: async ({ count, oldestCreatedAtMs }) => {
        const args =
          oldestCreatedAtMs === null
            ? { p_unsent: count }
            : {
                p_unresolved: count,
                p_oldest_unresolved_at: new Date(oldestCreatedAtMs).toISOString(),
              }
        const { error } = await client.rpc('report_counter_device_state', args)
        if (error) throw error
      },
    })
    drain.start()
    reporter.start()
  }

  async function stopRuntime(): Promise<void> {
    deliverySubscription?.unsubscribe()
    deliverySubscription = null
    await Promise.all([drain?.stop(), reporter?.stop()])
    drain = null
    reporter = null
  }

  return {
    getCounterState: () => state,
    subscribeCounter(listener) {
      listeners.add(listener)
      void startRuntime()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) void stopRuntime()
      }
    },
    async listBillers(outletId) {
      if (counterSession) return []
      const { data, error } = await client
        .from('assignments')
        .select('person_id, person:profiles!assignments_person_id_fkey(full_name)')
        .eq('outlet_id', outletId)
        .eq('role', 'biller')
        .is('ended_on', null)
      if (error) throw actionError(error, 'Could not load eligible billers.')
      return data
        .map((row) => ({
          profileId: row.person_id,
          fullName: joined(row.person)?.full_name ?? 'Former team member',
        }))
        .sort((left, right) => left.fullName.localeCompare(right.fullName))
    },
    async inspectFinishDay(shiftId) {
      const { session, shift, store } = requireTablet()
      if (shift.id !== shiftId) {
        throw new BillingActionError('not_permitted', 'That is not this tablet’s live shift.')
      }
      await startRuntime()
      // A negative browser signal is enough to avoid waiting for a doomed
      // request. A positive signal is never treated as proof: the drain and
      // authoritative reads below must still succeed before Finish Day clears.
      let serverReachable = typeof navigator === 'undefined' || navigator.onLine
      if (serverReachable) {
        try {
          await drain?.runOnce()
        } catch {
          serverReachable = false
        }
      }

      const envelopes = await store.database.envelopes
        .where('tabletId')
        .equals(session.device.deviceId)
        .filter((envelope) => envelope.businessDate === shift.businessDate)
        .toArray()
      const needsAttentionCount = envelopes.filter(
        (envelope) => envelope.state === 'needs_attention',
      ).length
      // Scoped to this shift's business date, like the envelopes above: an
      // expense filed against another date is not this day's blocker.
      const queuedExpenses = (
        await listCounterExpenses(store.database, session.device.deviceId)
      ).filter((row) => row.input.businessDate === shift.businessDate)
      const unsentCount =
        envelopes.length -
        needsAttentionCount +
        queuedExpenses.filter((row) => row.state === 'pending').length
      const attentionCount =
        needsAttentionCount + queuedExpenses.filter((row) => row.state === 'needs_attention').length

      let openOrderCount = 0
      let foodOwedCount = 0
      let editablePaymentCount = 0
      try {
        if (!serverReachable) throw new Error('offline')
        const [ordersResult, foodOwedResult, billsResult] = await Promise.all([
          client
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('device_id', session.device.deviceId)
            .eq('business_date', shift.businessDate)
            .eq('status', 'open'),
          // Paid and not prepared: a customer who has handed over money and may
          // still be waiting for food. An advisory since #69: the close goes
          // ahead and the day change finishes the order at the cutover.
          client
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('device_id', session.device.deviceId)
            .eq('business_date', shift.businessDate)
            .eq('status', 'paid')
            .is('prepared_at', null),
          // Every settled payment of this day; which of them are still editable
          // is the derived window's answer, not a `paid_at` cutoff's — a payment
          // on an unprepared order has no deadline at all.
          client
            .from('bills')
            .select('id, paid_at, order_id, order:orders!bills_order_id_fkey(prepared_at)')
            .eq('counter_device_id', session.device.deviceId)
            .eq('payment_business_date', shift.businessDate)
            .eq('status', 'settled'),
        ])
        if (ordersResult.error || foodOwedResult.error || billsResult.error) {
          throw ordersResult.error ?? foodOwedResult.error ?? billsResult.error
        }
        openOrderCount = ordersResult.count ?? 0
        foodOwedCount = foodOwedResult.count ?? 0
        const now = Date.now()
        editablePaymentCount = (
          billsResult.data as unknown as Array<{
            paid_at: string
            order_id: string | null
            order: { prepared_at: string | null } | { prepared_at: string | null }[] | null
          }>
        ).filter((row) => {
          const deadline = ticketEditDeadlineMs({
            paidAt: row.paid_at,
            preparedAt: joined(row.order)?.prepared_at ?? null,
            settlesAnOrder: row.order_id !== null,
          })
          return deadline === null || deadline > now
        }).length
      } catch {
        serverReachable = false
      }

      const localBills = await overlayDurableBills(shift.id, [])
      editablePaymentCount += localBills.filter(
        (bill) =>
          bill.paymentEditable &&
          (bill.paymentEditableUntil === null ||
            Date.parse(bill.paymentEditableUntil) > Date.now()),
      ).length

      return {
        unsentCount,
        needsAttentionCount: attentionCount,
        openOrderCount,
        foodOwedCount,
        foodOwedFinishesAt: shift.expiresAt,
        editablePaymentCount,
        serverReachable,
        attributionExceptionCount: 0,
        canFinish:
          serverReachable && unsentCount === 0 && attentionCount === 0 && openOrderCount === 0,
      }
    },
    async closeShift(shiftId: string): Promise<void> {
      const { session, shift, store } = requireTablet()
      if (shift.id !== shiftId) {
        throw new BillingActionError('not_permitted', 'That is not this tablet’s live shift.')
      }
      await startRuntime()
      await drain?.runOnce()
      const unresolved = await store.countUnresolved(session.device.deviceId)
      if (unresolved > 0) {
        throw new BillingActionError(
          'unresolved_operations',
          `${unresolved} billing action${unresolved === 1 ? ' is' : 's are'} still unresolved on this tablet.`,
        )
      }
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: null,
        type: 'confirm_end_of_day',
        createdAt: new Date().toISOString(),
        payload: {
          outletId: session.device.outletId,
          businessDate: shift.businessDate,
          unsentCount: 0,
          needsAttentionCount: 0,
        },
      })
      await requireAccepted(
        commands,
        command,
        'The day could not be finished. Clear every open order and try again online.',
      )
      state = { ...state, shift: null }
      notify()
    },

    async settleBill(draft: BillDraft): Promise<void> {
      const { session, shift } = requireCurrentScope(
        draft.outletId,
        draft.shiftId,
        draft.businessDate,
      )
      const totals = billTotals(draft.lines, {
        discountPaise: discountTotalPaise(draft.lines, draft.discounts ?? []),
      })
      const now = new Date().toISOString()
      const command = await createBillingCommand({
        commandId: draft.clientId,
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'pay_now',
        createdAt: now,
        payload: {
          billId: draft.clientId,
          businessDate: draft.businessDate,
          paymentBusinessDate: draft.businessDate,
          customerId: null,
          customerName: draft.customerName?.trim() || null,
          customerPhone: draft.customerPhone?.trim() || null,
          ...totals,
          pricingMode: 'no_tax',
          payments: requirePayments(draft.payments, totals.totalPaise),
          lines: lineSnapshots(draft.lines),
          discounts: discountSnapshots(draft.discounts ?? []),
          ...serviceFacts(draft),
        },
      })
      await accept(command, draft.outletId, draft.businessDate, draft.clientId)
      localBillCache.set(draft.clientId, {
        id: draft.clientId,
        outletId: draft.outletId,
        billNumber: 0,
        orderNumber: null,
        orderId: null,
        businessDate: draft.businessDate,
        discounts: command.payload.discounts.map((discount) => ({ ...discount })),
        roundingPaise: command.payload.roundingPaise,
        orderedAt: command.createdAt,
        paidAt: command.createdAt,
        paymentBusinessDate: draft.businessDate,
        payments: [...draft.payments],
        paymentRevision: 0,
        paymentEditable: true,
        ...editWindowOf({
          paidAt: command.createdAt,
          preparedAt: null,
          settlesAnOrder: false,
        }),
        paymentMethod: draft.payments.length > 1 ? 'mixed' : draft.payments[0]!.method,
        status: 'settled',
        billerName: 'Counter operator',
        tillLabel: null,
        customerName: draft.customerName?.trim() || null,
        customerPhone: draft.customerPhone?.trim() || null,
        customerTier: draft.customerTier ?? knownTier(draft.customerPhone),
        ...serviceFacts(draft),
        lines: asBillLines(draft.lines),
        totalPaise: totals.totalPaise,
        voidKind: null,
        voidReason: null,
        voidedAt: null,
        voidedBy: null,
        // No link yet: the token is minted when the row reaches Postgres,
        // and this bill has only been accepted locally.
        receiptUrl: null,
      })
    },

    async correctBillPayment(billId, expectedRevision, paymentsInput) {
      const { session, shift } = requireTablet()
      const local = localBillCache.get(billId)
      const bill =
        local ??
        (await overlayDurableBills(shift.id, await readBills({ id: billId, limit: 1 }))).find(
          (candidate) => candidate.id === billId,
        )
      if (
        !bill ||
        !bill.paymentEditable ||
        (bill.paymentEditableUntil !== null && Date.parse(bill.paymentEditableUntil) <= Date.now())
      ) {
        throw new BillingActionError(
          'payment_edit_expired',
          'That payment can no longer be edited.',
        )
      }
      if (expectedRevision !== bill.paymentRevision) {
        throw new BillingActionError(
          'stale_revision',
          'That payment changed; reopen it and try again.',
        )
      }
      const payments = requirePayments(paymentsInput, bill.totalPaise)
      const createdAt = new Date().toISOString()
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'correct_bill_payment',
        createdAt,
        payload: { billId, expectedRevision, payments },
      })
      const ancestors = database
        ? (await database.envelopes.toArray())
            .filter(
              (envelope) =>
                (envelope.command.type === 'pay_now' ||
                  envelope.command.type === 'pay_order' ||
                  envelope.command.type === 'correct_bill_payment') &&
                envelope.command.payload.billId === billId,
            )
            .map((envelope) => envelope.commandId)
        : []
      await accept(command, bill.outletId, bill.paymentBusinessDate, `payment:${billId}`, ancestors)
      const corrected: BillingBill = {
        ...bill,
        payments,
        paymentRevision: expectedRevision + 1,
        paymentMethod: payments.length > 1 ? 'mixed' : payments[0]!.method,
      }
      localBillCache.set(billId, corrected)
      return corrected
    },

    async saveOrder(input: SaveOrderInput): Promise<BillingOrder> {
      const { session, shift } = requireCurrentScope(
        input.outletId,
        input.shiftId,
        input.businessDate,
      )
      const command = await createBillingCommand({
        commandId: input.clientId,
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'create_order',
        createdAt: new Date().toISOString(),
        // To `create_billing_order_v3` however long it waits
        // (delivery-orders-are-made-not-billed, D9).
        payload: {
          ...orderPayload(input.clientId, input.businessDate, input),
          delivery: Boolean(input.delivery),
        },
        variant: 'delivery' as const,
      })
      await accept(command, input.outletId, input.businessDate, input.clientId)
      const localOrder: BillingOrder = {
        id: input.clientId,
        outletId: input.outletId,
        deviceId: session.device.deviceId,
        orderNumber: AWAITING_ORDER_NUMBER,
        businessDate: input.businessDate,
        orderedAt: command.createdAt,
        preparedAt: null,
        label: input.label?.trim() || null,
        status: 'open',
        creatorId: shift.personId,
        creatorName: 'Counter operator',
        deviceLabel: null,
        customerName: input.customerName?.trim() || null,
        customerPhone: input.customerPhone?.trim() || null,
        customerTier: input.customerTier ?? knownTier(input.customerPhone),
        ...serviceFacts(input),
        lines: lineDrafts(command.payload.lines),
        discounts: [...(input.discounts ?? [])],
        // Computed with the discounts, not without them. A local order that
        // reported its gross total showed the till one figure and charged
        // another the moment it was paid.
        roundingPaise: billTotals(input.lines, {
          discountPaise: discountTotalPaise(input.lines, input.discounts ?? []),
        }).roundingPaise,
        totalPaise: billTotals(input.lines, {
          discountPaise: discountTotalPaise(input.lines, input.discounts ?? []),
        }).totalPaise,
        cancelReason: null,
        cancelledAt: null,
        cancelledByName: null,
        paidAt: null,
        billId: null,
        ...(input.delivery ? { delivery: true, handedOverAt: null } : {}),
      }
      orderCache.set(input.clientId, localOrder)
      wroteLocally(input.clientId)
      return localOrder
    },

    async reviseOrder(orderId, input): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = orderCache.get(orderId) ?? (await readOrder(orderId))
      if (!existing) throw new BillingActionError('not_found', 'That order is no longer open.')
      requireOwnOrder(existing, session.device.deviceId)
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'revise_order',
        createdAt: new Date().toISOString(),
        payload: {
          ...orderPayload(orderId, existing.businessDate, input),
          delivery: Boolean(input.delivery),
        },
        variant: 'delivery' as const,
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const revisedTotals = billTotals(input.lines, {
        discountPaise: discountTotalPaise(input.lines, input.discounts ?? []),
      })
      const dishLines = reviseDishLines(
        existing.lines,
        lineDrafts(command.payload.lines),
        command.createdAt,
      )
      const revised = {
        ...existing,
        ...input,
        lines: dishLines,
        preparedAt: allDishesTicked(dishLines) ? existing.preparedAt : null,
        discounts: [...(input.discounts ?? [])],
        roundingPaise: revisedTotals.roundingPaise,
        totalPaise: revisedTotals.totalPaise,
        delivery: Boolean(input.delivery),
      }
      orderCache.set(orderId, revised)
      wroteLocally(orderId)
      return revised
    },

    listOpenOrders(outletId) {
      return readOrders(outletId, true)
    },

    peekOpenOrders(outletId) {
      return peekOrders(outletId)
    },

    async payOrder(orderId, payments): Promise<BillingBill | null> {
      const { session, shift } = requireTablet()
      const existing = await projectOrder(orderId)
      if (!existing) throw new BillingActionError('not_found', 'That order is no longer open.')
      requireOwnOrder(existing, session.device.deviceId)
      // The same refusal the database would give, given in place and before a
      // command exists. Keyed on the projected state and never on whether this
      // order has been paid before: taking a payment back reopens an order
      // precisely so it can be paid again, and a history-keyed guard would
      // break that while every test stayed green.
      if (existing.status === 'paid') {
        throw new BillingActionError(
          'already_paid',
          `${orderLabel(existing)} is already paid. Refresh the pipeline if it is still showing.`,
        )
      }
      if (existing.status === 'cancelled') {
        throw new BillingActionError('not_open', `${orderLabel(existing)} was cancelled.`)
      }
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'pay_order',
        createdAt: new Date().toISOString(),
        payload: {
          billId: newUuid(),
          orderId,
          payments: requirePayments(payments, existing.totalPaise),
          paidAt: new Date().toISOString(),
          paymentBusinessDate: shift.businessDate,
        },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      // Until the promoting change moves settlement to prepare-time, the live
      // database settles every payment at once — even for an unprepared order.
      // The mock already defers; this path returns the provisional bill so the
      // two adapters keep one interface.
      // Kept, not deleted: a paid-but-unprepared order is still pipeline work,
      // and marking it prepared must not depend on a fresh server read.
      const paidOrder: BillingOrder = {
        ...existing,
        status: 'paid',
        paidAt: command.payload.paidAt,
        billId: command.payload.billId,
      }
      orderCache.set(orderId, paidOrder)
      wroteLocally(orderId)
      const localBill: BillingBill = {
        id: command.payload.billId,
        outletId: existing.outletId,
        billNumber: 0,
        orderNumber: existing.orderNumber,
        orderId: orderId,
        businessDate: existing.businessDate,
        // Paying an order settles it at the figures it was saved with, so the
        // bill inherits them rather than recomputing anything.
        discounts: [],
        roundingPaise: 0,
        orderedAt: existing.orderedAt,
        paidAt: command.payload.paidAt,
        paymentBusinessDate: command.payload.paymentBusinessDate,
        payments: [...payments],
        paymentRevision: 0,
        paymentEditable: true,
        ...editWindowOf({
          paidAt: command.payload.paidAt,
          preparedAt: existing.preparedAt,
          settlesAnOrder: true,
        }),
        paymentMethod: payments.length > 1 ? 'mixed' : payments[0]!.method,
        status: 'settled',
        billerName: existing.creatorName,
        tillLabel: null,
        customerName: existing.customerName,
        customerPhone: existing.customerPhone,
        customerTier: existing.customerTier ?? null,
        serviceType: existing.serviceType ?? null,
        tableNumber: existing.tableNumber ?? null,
        lines: asBillLines(existing.lines),
        totalPaise: existing.totalPaise,
        voidKind: null,
        voidReason: null,
        voidedAt: null,
        voidedBy: null,
        // No link yet: the token is minted when the row reaches Postgres,
        // and this bill has only been accepted locally.
        receiptUrl: null,
      }
      localBillCache.set(localBill.id, localBill)
      return localBill
    },

    async cancelOrder(orderId, reason): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = orderCache.get(orderId) ?? (await readOrder(orderId))
      if (!existing) throw new BillingActionError('not_found', 'That order is no longer open.')
      // A stranded order is the outlet manager's to cancel, with a reason, from
      // their own device. The neighbouring tablet is not a recovery path and is
      // refused here as it is at the database.
      requireOwnOrder(existing, session.device.deviceId)
      if (!reason.trim())
        throw new BillingActionError('blank_reason', 'A cancellation needs a reason.')
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'cancel_order',
        createdAt: new Date().toISOString(),
        payload: { orderId, reason: reason.trim() },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const cancelled = { ...existing, status: 'cancelled' as const, cancelReason: reason.trim() }
      orderCache.set(orderId, cancelled)
      wroteLocally(orderId)
      return cancelled
    },

    async markOrderLinesPrepared(id, orderId, lines): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = await projectOrder(orderId)
      if (!existing)
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      requireOwnOrder(existing, session.device.deviceId)
      if (
        existing.status === 'cancelled' ||
        (existing.status === 'paid' &&
          (existing.preparedAt !== null || lines.some((line) => !line.prepared)))
      )
        throw new BillingActionError('not_open', 'That ticket cannot go back to preparing.')
      const command = await createBillingCommand({
        commandId: id,
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'prepare_order_lines',
        createdAt: new Date().toISOString(),
        payload: { orderId, lines },
        // Only the dish ticks tick a dish; to `prepare_order_lines_v2` (R3).
        variant: 'dishes',
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const updated = applyDishTicks(existing, lines, command.createdAt)
      orderCache.set(orderId, updated)
      wroteLocally(orderId)
      return updated
    },

    async markOrderPrepared(orderId, prepared): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = await projectOrder(orderId)
      if (!existing)
        throw new BillingActionError('not_found', 'That order is no longer on the pipeline.')
      requireOwnOrder(existing, session.device.deviceId)
      // Paid and already prepared is the one shape the database refuses on the
      // marking side, and it is reachable from the screen whenever a refresh
      // loses an accepted preparation. Refuse it here instead.
      if (prepared && existing.status === 'paid' && existing.preparedAt !== null) {
        throw new BillingActionError(
          'already_prepared',
          `${orderLabel(existing)} is already paid and prepared.`,
        )
      }
      // Mirrors the database's guard so a deterministic refusal never has to
      // travel: only an open order moves, and a paid order may still be marked
      // prepared — but never reprepared, because the bills border is terminal
      // in that direction.
      if (existing.status === 'paid' && !prepared) {
        throw new BillingActionError(
          'not_open',
          'This order is paid, so it cannot go back to preparing. Take the payment back first.',
        )
      }
      if (existing.status !== 'open' && !(existing.status === 'paid' && prepared)) {
        throw new BillingActionError('not_open', `Order ${existing.orderNumber} is not open.`)
      }
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'set_order_preparation',
        createdAt: new Date().toISOString(),
        payload: { orderId, prepared },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const updated: BillingOrder = {
        ...existing,
        preparedAt: prepared ? command.createdAt : null,
        // A prepared order's dishes read as ticked (design R4).
        lines: existing.lines.map((line) => ({
          ...line,
          preparedQuantity: line.kind === 'packaging' ? 0 : prepared ? line.quantity : 0,
        })),
      }
      orderCache.set(orderId, updated)
      wroteLocally(orderId)
      return updated
    },

    async unpayOrder(orderId, billId, reason): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      if (!reason.trim())
        throw new BillingActionError('blank_reason', 'Taking a payment back needs a reason.')
      const existing = orderCache.get(orderId) ?? (await readOrder(orderId))
      // Until the promoting change moves settlement to prepare-time, every
      // live payment settles immediately — so only a bill-backed unwind
      // exists here. A held payment without a bill is a mock-only state.
      if (!existing || billId === null || existing.billId !== billId) {
        throw new BillingActionError('not_found', 'That payment is not on this tablet.')
      }
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'void_order_payment',
        createdAt: new Date().toISOString(),
        payload: { orderId, billId, reason: reason.trim() },
      })
      // Same chain as the payment it reverses, so delivery can never overtake
      // the pay_order that created the money in the first place.
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const reopened: BillingOrder = {
        ...existing,
        status: 'open',
        paidAt: null,
        billId: null,
        cancelReason: null,
        cancelledAt: null,
        cancelledByName: null,
      }
      orderCache.set(orderId, reopened)
      wroteLocally(orderId)
      localBillCache.delete(billId)
      return reopened
    },

    async cancelPaidOrder(orderId, reason): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      if (!reason.trim())
        throw new BillingActionError('blank_reason', 'A cancellation needs a reason.')
      const existing = orderCache.get(orderId) ?? (await readOrder(orderId))
      if (!existing || !existing.billId) {
        throw new BillingActionError(
          'not_found',
          'That paid order is not one this tablet can cancel.',
        )
      }
      const billId = existing.billId
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'cancel_paid_order',
        createdAt: new Date().toISOString(),
        payload: { orderId, billId, reason: reason.trim() },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const cancelled: BillingOrder = {
        ...existing,
        status: 'cancelled',
        paidAt: null,
        billId: null,
        cancelReason: reason.trim(),
        cancelledAt: command.createdAt,
        cancelledByName: null,
      }
      orderCache.set(orderId, cancelled)
      wroteLocally(orderId)
      localBillCache.delete(billId)
      return cancelled
    },

    async listShiftHistory(shiftId) {
      // Envelopes first, server bills second. See `overlayDurableBills`.
      const known = await shiftEnvelopes(shiftId)
      let serverBills: BillingBill[]
      try {
        serverBills = await readBills({ counterShiftId: shiftId })
      } catch (cause) {
        // The counter's durable command log is sufficient to keep a newly
        // accepted payment editable while the backend is unreachable. Other
        // failures still surface instead of silently presenting partial data.
        if (
          !counterSession?.offlineResume &&
          (typeof navigator === 'undefined' || navigator.onLine)
        )
          throw cause
        serverBills = counterSession?.offlineResume?.bills
          ? structuredClone(counterSession.offlineResume.bills)
          : []
      }
      const bills = (await overlayDurableBills(shiftId, serverBills, known)).sort((a, b) =>
        b.paidAt.localeCompare(a.paidAt),
      )
      shiftBillsHeld.set(shiftId, bills)
      const deliveries = await readShiftHandovers(shiftId, known)
      return { ...shiftHistoryOf(bills), deliveries }
    },

    async peekShiftHistory(shiftId) {
      const resumed =
        counterSession?.offlineResume?.shift.id === shiftId
          ? counterSession.offlineResume.bills
          : null
      const held = shiftBillsHeld.get(shiftId) ?? (resumed ? structuredClone(resumed) : null)
      if (!held) return null
      const bills = (
        await overlayDurableBills(shiftId, held, await shiftEnvelopes(shiftId), false)
      ).sort((a, b) => b.paidAt.localeCompare(a.paidAt))
      shiftBillsHeld.set(shiftId, bills)
      return {
        ...shiftHistoryOf(bills),
        deliveries: overlayHandovers(
          shiftHandoversHeld.get(shiftId) ?? [],
          await shiftEnvelopes(shiftId),
        ),
      }
    },

    async listManagerBillRows(outletId, businessDate, filter, options) {
      // One page of what the folded cards print, sorted and filtered by the
      // server over the whole day (billing-history-reads-what-it-shows, D1).
      // `_v2`'s rows carry the order's label (delivery-orders-are-made-not-billed, D6).
      const { data, error } = await client.rpc('billing_history_bills_v2', {
        p_outlet_id: outletId,
        p_business_date: businessDate,
        p_filter: filter as unknown as Json,
        p_limit: options?.limit ?? MANAGER_BILL_ROWS_PAGE_SIZE,
        ...(options?.after ? { p_after: options.after as unknown as Json } : {}),
      })
      if (error) throw actionError(error, 'Could not load billing history.')
      const page = data as unknown as {
        rows: (BillRowRead & { order_label?: string | null })[]
        matching: number
      }
      return {
        rows: page.rows.map((row) => ({
          ...billRowView(row),
          orderLabel: row.order_label ?? null,
        })),
        matching: page.matching,
      }
    },

    async readManagerBillDetail(row) {
      // The row already holds the bill's effective payments and its tablet, so
      // the one request here is the bill's own read; `readBills` would otherwise
      // wait for it and then ask for both (design D3).
      const effective: EffectivePaymentRow[] = row.payments.map((payment) => ({
        bill_id: row.id,
        outlet_id: '',
        method: payment.method,
        amount_paise: payment.amountPaise,
        revision: row.paymentRevision,
      }))
      const labels = row.tillLabel ? [{ event_id: row.id, label: row.tillLabel }] : []
      return (
        (
          await readBills({
            id: row.id,
            limit: 1,
            dayExtras: Promise.resolve({ data: { payments: effective, labels }, error: null }),
          })
        )[0] ?? null
      )
    },

    async readDayNumbers(outletId, businessDate) {
      // `_v2`: Stats without delivery orders, and their own Stats beside
      // (delivery-orders-are-made-not-billed, D6).
      const { data, error } = await client.rpc('billing_day_numbers_v2', {
        p_outlet_id: outletId,
        p_business_date: businessDate,
      })
      if (error) throw actionError(error, 'Could not load the day’s figures.')
      const day = data as unknown as DayNumbersRead & { deliveryStats?: DeliveryDayStats }
      const now = Date.now()
      return {
        ...(day.deliveryStats ? { deliveryStats: day.deliveryStats } : {}),
        cashPaise: day.cashPaise,
        upiPaise: day.upiPaise,
        settledBills: day.settledBills,
        bills: day.bills,
        stats: day.stats,
        refusals: day.refusals.map((refusal) => ({
          reference: refusal.id,
          commandType: refusal.command_type,
          resultCategory: refusal.result_category,
          receivedAt: refusal.received_at,
          ageMs: Math.max(0, now - Date.parse(refusal.received_at)),
          orderNumber: refusal.order_number,
        })),
        newestCommandAt: day.newestCommandAt,
        openOrders: day.openOrders,
        unpaidPaise: day.unpaidPaise,
        tablets: day.tablets,
      }
    },

    async listCustomerBills(outletId, customerId, offset) {
      // What the row prints and nothing else (the-card-lists-every-bill): no
      // lines, discounts, customer, receipt or review, which `getBill` reads
      // when a row is opened. What this reader may see is already decided by
      // `bills_select`. A total order — paid at, then id — and one row past the
      // page to say there is another, so no count is asked for.
      const { data, error } = await client
        .from('bills')
        .select(
          'id, bill_number, status, void_kind, recorded_after_shift_end, paid_at, total_paise, payment_method, entry_source, bill_payments(method), biller:profiles!bills_biller_profile_id_fkey(full_name)',
        )
        .eq('outlet_id', outletId)
        .eq('customer_id', customerId)
        .order('paid_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + CUSTOMER_BILLS_PAGE_SIZE)
      if (error) throw actionError(error, 'Could not load bills.')
      const rows = (data ?? []).slice(0, CUSTOMER_BILLS_PAGE_SIZE)
      const ids = rows.map((row) => row.id)
      // A corrected tender is the method the row names, as on Billing; the
      // till's name as it was when the bill was rung. Both by id, both small.
      const [effective, labels] = await Promise.all([
        ids.length === 0
          ? Promise.resolve({ data: [], error: null })
          : client.from('effective_bill_payments').select('bill_id, method').in('bill_id', ids),
        deviceLabelsFor('bill', ids),
      ])
      if (effective.error) throw actionError(effective.error, 'Could not load bill payments.')
      const corrected = effective.data ?? []
      return {
        bills: rows.map((row): BillingBillSummary => {
          const fromCorrection = corrected.filter((payment) => payment.bill_id === row.id)
          const methods =
            fromCorrection.length > 0
              ? fromCorrection.map((payment) => payment.method)
              : row.bill_payments.length > 0
                ? row.bill_payments.map((payment) => payment.method)
                : row.payment_method
                  ? [row.payment_method]
                  : []
          return {
            id: row.id,
            billNumber: row.bill_number,
            status: row.status,
            voidKind: row.void_kind,
            recordedAfterShiftEnd: row.recorded_after_shift_end,
            paymentMethod: methods.length > 1 ? 'mixed' : (methods[0] ?? 'cash'),
            paidAt: row.paid_at,
            billerName: joined(row.biller)?.full_name ?? 'Counter operator',
            tillLabel: labels.get(row.id) ?? null,
            entrySource: row.entry_source === 'paper' ? 'paper' : 'counter',
            totalPaise: row.total_paise,
          }
        }),
        next:
          (data ?? []).length > CUSTOMER_BILLS_PAGE_SIZE ? offset + CUSTOMER_BILLS_PAGE_SIZE : null,
      }
    },

    async listCustomerBillsOn(outletId, customerId, businessDate) {
      // `listCustomerBills`' read, narrowed to one business day: the bills a
      // tapped dot on the customer's timeline opens, and only those
      // (the-customer-list-sorts-filters-and-picks, D10). Kept beside it rather
      // than folded into it, so the card's read stays exactly as it was while
      // the gate can still turn the new list off.
      const { data, error } = await client
        .from('bills')
        .select(
          'id, bill_number, status, void_kind, recorded_after_shift_end, paid_at, total_paise, payment_method, entry_source, bill_payments(method), biller:profiles!bills_biller_profile_id_fkey(full_name)',
        )
        .eq('outlet_id', outletId)
        .eq('customer_id', customerId)
        .eq('business_date', businessDate)
        .order('paid_at', { ascending: false })
        .order('id', { ascending: false })
      if (error) throw actionError(error, 'Could not load bills.')
      const rows = data ?? []
      const ids = rows.map((row) => row.id)
      const [effective, labels] = await Promise.all([
        ids.length === 0
          ? Promise.resolve({ data: [], error: null })
          : client.from('effective_bill_payments').select('bill_id, method').in('bill_id', ids),
        deviceLabelsFor('bill', ids),
      ])
      if (effective.error) throw actionError(effective.error, 'Could not load bill payments.')
      const corrected = effective.data ?? []
      return rows.map((row): BillingBillSummary => {
        const fromCorrection = corrected.filter((payment) => payment.bill_id === row.id)
        const methods =
          fromCorrection.length > 0
            ? fromCorrection.map((payment) => payment.method)
            : row.bill_payments.length > 0
              ? row.bill_payments.map((payment) => payment.method)
              : row.payment_method
                ? [row.payment_method]
                : []
        return {
          id: row.id,
          billNumber: row.bill_number,
          status: row.status,
          voidKind: row.void_kind,
          recordedAfterShiftEnd: row.recorded_after_shift_end,
          paymentMethod: methods.length > 1 ? 'mixed' : (methods[0] ?? 'cash'),
          paidAt: row.paid_at,
          billerName: joined(row.biller)?.full_name ?? 'Counter operator',
          tillLabel: labels.get(row.id) ?? null,
          entrySource: row.entry_source === 'paper' ? 'paper' : 'counter',
          totalPaise: row.total_paise,
        }
      })
    },

    async getBill(billId) {
      return (await readBills({ id: billId, limit: 1 }))[0] ?? null
    },

    // The receipt's own reader (the-receipt-is-a-tax-invoice, D3): null while
    // the gate is off, for a bill this caller cannot read, or with no
    // registration in force. Invoker, so another outlet's bill answers null.
    async billTaxInvoice(billId) {
      const { data, error } = await client.rpc('bill_tax_invoice', { p_bill_id: billId })
      if (error) throw actionError(error, "Could not load the bill's GST.")
      return taxInvoiceView(data)
    },

    async voidBill(billId, reason) {
      if (!reason.trim()) throw new BillingActionError('blank_reason', 'A void needs a reason.')
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: null,
        shiftId: null,
        type: 'void_bill',
        createdAt: new Date().toISOString(),
        payload: { billId, reason: reason.trim() },
      })
      await requireAccepted(commands, command, 'That bill could not be voided.')
      const bill = (await readBills({ id: billId, limit: 1 }))[0]
      if (!bill) throw new BillingActionError('not_found', 'That bill was not found.')
      return bill
    },

    // A delivery order handed to its rider, and taken back within five minutes
    // (delivery-orders-are-made-not-billed, D4). Queued like a payment, and
    // never refused here for the gate: the server takes it whatever the gate.
    async handOverOrder(orderId): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = await projectOrder(orderId)
      if (!existing) throw new BillingActionError('not_found', 'That order is no longer open.')
      requireOwnOrder(existing, session.device.deviceId)
      if (!existing.delivery)
        throw new BillingActionError('not_delivery', 'Only a delivery order is handed over.')
      if (existing.status !== 'open')
        throw new BillingActionError('not_open', `${orderLabel(existing)} is no longer open.`)
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'hand_over_delivery',
        createdAt: new Date().toISOString(),
        payload: { orderId },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const handed: BillingOrder = {
        ...existing,
        status: 'handed_over',
        handedOverAt: command.createdAt,
        preparedAt: existing.preparedAt ?? command.createdAt,
        lines: existing.lines.map((line) =>
          line.kind === 'packaging' ? line : { ...line, preparedQuantity: line.quantity },
        ),
      }
      orderCache.set(orderId, handed)
      wroteLocally(orderId)
      return handed
    },

    async takeBackHandover(orderId, reason): Promise<BillingOrder> {
      const { session, shift } = requireTablet()
      const existing = await projectOrder(orderId)
      if (!existing)
        throw new BillingActionError('not_found', 'That handover is not on this tablet.')
      requireOwnOrder(existing, session.device.deviceId)
      if (!reason.trim())
        throw new BillingActionError('blank_reason', 'A take-back needs a reason.')
      if (existing.status !== 'handed_over' || !existing.handedOverAt)
        throw new BillingActionError('not_open', `${orderLabel(existing)} is not handed over.`)
      // The window the server answers to: five minutes from the handover.
      if (Date.parse(existing.handedOverAt) + DELIVERY_TAKE_BACK_MS <= Date.now())
        throw new BillingActionError('window_expired', 'That handover can no longer be taken back.')
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: session.device.deviceId,
        shiftId: shift.id,
        type: 'take_back_delivery_handover',
        createdAt: new Date().toISOString(),
        payload: { orderId, reason: reason.trim() },
      })
      await accept(command, existing.outletId, existing.businessDate, orderId)
      const reopened: BillingOrder = { ...existing, status: 'open', handedOverAt: null }
      orderCache.set(orderId, reopened)
      wroteLocally(orderId)
      return reopened
    },

    async listDeliveryHistory(outletId, businessDate) {
      const { data, error } = await client.rpc('billing_history_delivery_orders', {
        p_outlet_id: outletId,
        p_business_date: businessDate,
      })
      if (error) throw actionError(error, 'Could not load delivery orders.')
      return (data ?? []) as unknown as DeliveryHistoryOrder[]
    },

    async listManagerOpenOrders(outletId, businessDate) {
      // A manager's own read, not the counter's `readOrders`: one outlet-day,
      // no outbox overlay (only a tablet has one), and no till names, which the
      // Orders card never shows — the round trip the tab used to wait for
      // after its orders (billing-history-reads-what-it-shows, design D5).
      const { data, error } = await client
        .from('orders')
        .select(orderSelect())
        .eq('outlet_id', outletId)
        .eq('business_date', businessDate)
        .or(pipelineFilter(null)!)
        .order('ordered_at', { ascending: false })
      if (error) throw actionError(error, 'Could not load open orders.')
      return (data as unknown as OrderReadRow[]).map((row) => orderView(row, null))
    },

    async managerCancelOrder(orderId, reason) {
      if (!reason.trim())
        throw new BillingActionError('blank_reason', 'A cancellation needs a reason.')
      const command = await createBillingCommand({
        commandId: newUuid(),
        tabletId: null,
        shiftId: null,
        type: 'manager_cancel_order',
        createdAt: new Date().toISOString(),
        payload: { orderId, reason: reason.trim() },
      })
      await requireAccepted(commands, command, 'That order could not be cancelled.')
      const order = await readOrder(orderId)
      if (!order) throw new BillingActionError('not_found', 'That order was not found.')
      return order
    },

    async reviewAttribution(
      billId: string,
      outcome: BillingAttributionOutcome,
      resolvedOperatorId?: string | null,
      reason?: string | null,
    ): Promise<BillingAttributionReview> {
      const { error } = await client.rpc('review_billing_attribution_v2', {
        p_bill_id: billId,
        p_outcome: outcome,
        ...(resolvedOperatorId ? { p_resolved_operator_id: resolvedOperatorId } : {}),
        ...(reason ? { p_reason: reason } : {}),
      })
      if (error) throw actionError(error, 'That attribution review could not be recorded.')
      const bill = (await readBills({ id: billId, limit: 1 }))[0]
      if (!bill?.attributionReview) {
        throw new BillingActionError('not_found', 'The attribution review could not be read back.')
      }
      return bill.attributionReview
    },

    async listAttention(): Promise<BillingAttentionItem[]> {
      if (!database || !counterSession) return []
      const envelopes = await database.envelopes
        .where('[tabletId+state]')
        .equals([counterSession.device.deviceId, 'needs_attention'])
        .toArray()
      const results = await database.results.bulkGet(envelopes.map((row) => row.commandId))
      return envelopes.flatMap((envelope, index) => {
        const result = results[index]
        if (!result?.refusedTrace) return []
        return [
          {
            reference: envelope.commandId,
            commandType: envelope.type,
            resultCategory: result.result.status,
            receivedAt: new Date(result.recordedAtMs).toISOString(),
            orderNumber: refusedOrderNumber(result.result),
            ageMs: Math.max(0, Date.now() - result.recordedAtMs),
            deviceId: envelope.tabletId,
            refusedTrace: result.refusedTrace,
            state: 'needs_attention' as const,
            linkedCorrectionId: null,
            resolvedAt: null,
            resolvedBy: null,
            discardReason: null,
          },
        ]
      })
    },

    async correctAttention(reference, correctionId) {
      const { session, shift, store } = requireTablet()
      const envelope = await store.database.envelopes.get(reference)
      if (!envelope) throw new BillingActionError('not_found', 'That delivery item was not found.')
      const replacement = {
        ...envelope.command,
        commandId: correctionId,
        // Preserve when the refused work was actually taken. Historical queue
        // delivery is authorised against that immutable shift timestamp; giving
        // a copied payload "now" while retaining its original shift would turn
        // a valid correction into a fresh historical-shift refusal.
      } as BillingCommand
      await store.correctAttention(
        {
          commandId: reference,
          tabletId: session.device.deviceId,
          shiftId: shift.id,
          actorId: shift.personId,
          nowMs: Date.now(),
        },
        {
          command: replacement,
          tabletId: session.device.deviceId,
          outletId: envelope.outletId,
          businessDate: envelope.businessDate,
          chainId: envelope.chainId,
          dependsOnCommandIds: [],
          eligibleAtMs: Date.now(),
          nowMs: Date.now(),
        },
      )
      return {
        reference,
        commandType: envelope.type,
        resultCategory: 'corrected',
        orderNumber: null,
        receivedAt: new Date(envelope.createdAtMs).toISOString(),
        ageMs: Math.max(0, Date.now() - envelope.createdAtMs),
        deviceId: envelope.tabletId,
        refusedTrace: (await store.database.results.get(reference))?.refusedTrace ?? '',
        state: 'corrected',
        linkedCorrectionId: correctionId,
        resolvedAt: new Date().toISOString(),
        resolvedBy: shift.personId,
        discardReason: null,
      }
    },

    async discardAttention(reference, reason) {
      const { session, shift, store } = requireTablet()
      const envelope = await store.database.envelopes.get(reference)
      if (!envelope) throw new BillingActionError('not_found', 'That delivery item was not found.')
      const result = await store.database.results.get(reference)
      await store.discardAttention(
        {
          commandId: reference,
          tabletId: session.device.deviceId,
          shiftId: shift.id,
          actorId: shift.personId,
          nowMs: Date.now(),
        },
        reason,
      )
      return {
        reference,
        commandType: envelope.type,
        resultCategory: result?.result.status ?? 'discarded',
        orderNumber: null,
        receivedAt: new Date(envelope.createdAtMs).toISOString(),
        ageMs: Math.max(0, Date.now() - envelope.createdAtMs),
        deviceId: envelope.tabletId,
        refusedTrace: result?.refusedTrace ?? '',
        state: 'discarded',
        linkedCorrectionId: null,
        resolvedAt: new Date().toISOString(),
        resolvedBy: shift.personId,
        discardReason: reason.trim(),
      }
    },
  }
}

interface TaxInvoiceRead {
  gstin: string
  legal_name: string
  address: string
  state_name: string
  state_code: string
  sac: string
  rate_bp: number
  cgst_rate_bp: number
  sgst_rate_bp: number
  split: {
    taxable_paise: number
    cgst_paise: number
    sgst_paise: number
    tax_paise: number
  } | null
}

function taxInvoiceView(data: Json | null): BillTaxInvoice | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null
  const read = data as unknown as TaxInvoiceRead
  return {
    gstin: read.gstin,
    legalName: read.legal_name,
    address: read.address,
    stateName: read.state_name,
    stateCode: read.state_code,
    sac: read.sac,
    rateBp: read.rate_bp,
    cgstRateBp: read.cgst_rate_bp,
    sgstRateBp: read.sgst_rate_bp,
    split: read.split
      ? {
          taxablePaise: read.split.taxable_paise,
          cgstPaise: read.split.cgst_paise,
          sgstPaise: read.split.sgst_paise,
          taxPaise: read.split.tax_paise,
        }
      : null,
  }
}
