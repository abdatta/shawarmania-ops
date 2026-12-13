/** The words the fixed-cost screens share for months and days. */

import type { FixedCostsUnpaid } from '@/data-access/fixed-costs'
import { addMonths, monthOf, type FixedCostCategory } from '@/domain/fixed-costs'
import { formatPaise } from '@/domain/money'
import { ALERT_TEXT_MAX, type AttentionAlert } from '@/features/attention/alerts'
import type { AttentionTone } from '@/features/attention/tone'

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' })
const SHORT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
})

/** `2026-10-01` (or any date in it) → `October`. */
export function monthName(month: string): string {
  if (!month) return ''
  return MONTH.format(new Date(`${month.slice(0, 7)}-15T12:00:00+05:30`))
}

const SHORT_MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })

/** `2026-09-01` → `Sep`; several joined with commas. */
export function shortMonths(months: readonly string[]): string {
  return months
    .map((month) => SHORT_MONTH.format(new Date(`${month.slice(0, 7)}-15T12:00:00+05:30`)))
    .join(', ')
}

/** `2026-11-02` → `2 Nov`. */
export function shortDate(date: string): string {
  return SHORT.format(new Date(`${date}T12:00:00+05:30`))
}

const CATEGORY_WORDS: Record<FixedCostCategory, [string, string]> = {
  salary: ['salary', 'salaries'],
  rent: ['rent', 'rents'],
  utility: ['utility', 'utilities'],
  other: ['other cost', 'other costs'],
}

/**
 * Needs attention's line for fixed costs left unpaid, money first (owner,
 * 2026-10-20): *₹27,300 overdue · 3 salaries, 1 rent · from September*. The
 * categories say what kind of money is owed, each with its count.
 */
export function overdueWords(
  unpaid: Pick<FixedCostsUnpaid, 'paise' | 'categories' | 'months' | 'count'>,
): string {
  const kinds = (Object.keys(CATEGORY_WORDS) as FixedCostCategory[])
    .filter((category) => (unpaid.categories[category] ?? 0) > 0)
    .map((category) => {
      const n = unpaid.categories[category]!
      const [one, many] = CATEGORY_WORDS[category]
      return `${n} ${n === 1 ? one : many}`
    })
  const what = kinds.length > 0 ? kinds.join(', ') : `${unpaid.count} unpaid`
  // Whole rupees, as everything on Overview reads; the Fixed tab keeps the paise.
  const rupees = unpaid.paise - (unpaid.paise % 100)
  const first = unpaid.paise > 0 ? `${formatPaise(rupees)} overdue · ` : ''
  return `${first}${what} · from ${monthWords(unpaid.months)}`
}

/**
 * Needs attention's row for fixed costs left unpaid
 * (attention-alerts-say-what-and-how-urgent, design D5): money first, then
 * *due* or *overdue*, then each kind with its count, in one line:
 * *₹27,300 overdue · 3 salaries, 1 rent*. The level is the tone the owner chose
 * (2026-10-20): amber (medium) in the days last month is normally paid in, the
 * app's orange (high) after. The months stay in the spoken label and on the
 * Fixed tab; when the kinds do not fit, they become a count of costs.
 */
export function overdueAlert(
  unpaid: Pick<FixedCostsUnpaid, 'paise' | 'categories' | 'months' | 'count' | 'today'>,
): AttentionAlert {
  const level = overdueTone(unpaid) === 'late' ? 'high' : 'medium'
  const kinds = (Object.keys(CATEGORY_WORDS) as FixedCostCategory[])
    .filter((category) => (unpaid.categories[category] ?? 0) > 0)
    .map((category) => {
      const n = unpaid.categories[category]!
      const [one, many] = CATEGORY_WORDS[category]
      return `${n} ${n === 1 ? one : many}`
    })
  const costs = `${unpaid.count} ${unpaid.count === 1 ? 'cost' : 'costs'}`
  if (unpaid.paise <= 0) {
    const full = `${kinds.length > 0 ? kinds.join(', ') : costs} unpaid`
    return { level, text: full.length <= ALERT_TEXT_MAX ? full : `${costs} unpaid` }
  }
  // Whole rupees, as everything on Overview reads; the Fixed tab keeps the paise.
  const amount = `${formatPaise(unpaid.paise - (unpaid.paise % 100))} ${level === 'high' ? 'overdue' : 'due'}`
  const full = kinds.length > 0 ? `${amount} · ${kinds.join(', ')}` : `${amount} · ${costs}`
  return { level, text: full.length <= ALERT_TEXT_MAX ? full : `${amount} · ${costs}` }
}

/** The last day of the month's first stretch, when last month's salaries are paid. */
export const PAY_DAYS_END = 5

/**
 * `due` (amber) in the days last month is normally paid in, the 1st to the 5th; `late` (the app's orange) from
 * the 6th, or as soon as anything older than last month is still owed (owner,
 * 2026-10-20). An alert that is loud on the 1st cries wolf on every payday.
 */
export function overdueTone(unpaid: Pick<FixedCostsUnpaid, 'months' | 'today'>): AttentionTone {
  if (!unpaid.today) return 'due'
  const last = addMonths(monthOf(unpaid.today), -1)
  if (unpaid.months.some((month) => month < last)) return 'late'
  return Number(unpaid.today.slice(8, 10)) > PAY_DAYS_END ? 'late' : 'due'
}

/** Months named, joined with "and": `September and October`. */
export function monthWords(months: readonly string[]): string {
  const names = months.map(monthName)
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
