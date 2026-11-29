import { IndianRupee, ReceiptText, Scale, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Shimmer } from '@/components/ui/loading'
import type { DirectoryBrowseRow, DirectoryOpened, DirectoryRange } from '@/data-access/adapters'
import { formatBusinessDateShort, formatPaise, resolveBusinessDate } from '@/domain'
import { cn } from '@/lib/cn'

/**
 * One customer's figures in an opened row of the Customers list
 * (the-customer-list-sorts-filters-and-picks, design D8, D9).
 *
 * The range and all time sit side by side as plain numbers [owner,
 * 2026-11-26]: nothing compares one with the other, because all time only
 * grows. The freed space holds:
 *
 * - **Rank** — where they stand among this outlet's customers. Context for a
 *   number: is ₹3,612 a lot here? Who to make gold.
 * - **Favourites** — what they order most. What to say in a message to them.
 * - **Points** as a figure of its own, as loud as Spent [owner, 2026-11-26].
 *
 * Tried and dropped the same day: a "vs before" pace column (it compared with
 * a stretch the reader could not see), and a visit-rhythm line ("due in 2
 * days"), because people do not visit a food counter on a schedule.
 */

const DAY_MS = 86_400_000

const shortDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
})

/**
 * The business day this page counts in, turning at 04:00 as the outlets' does.
 * Every day the page names comes from it: the range, the timeline's dots and
 * "Today", when a customer was last seen and since when.
 */
const CUTOVER = '04:00'

export function todayBusinessDate(now: Date = new Date()): string {
  return resolveBusinessDate(now, CUTOVER)
}

export function rangeLabel(range: DirectoryRange): string {
  if (range.kind === 'all') return 'All time'
  if (range.kind === 'last') return `Last ${range.days} days`
  return range.from === range.to
    ? formatBusinessDateShort(range.from)
    : `${formatBusinessDateShort(range.from)} – ${formatBusinessDateShort(range.to)}`
}

const businessDayShort = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/**
 * `Today`, `Yesterday`, `3 days ago`, then `12 Oct`, counted in business days,
 * never in hours: last night at eleven is still today at one in the morning,
 * as the timeline beneath it says. Counting calendar days had called that visit
 * yesterday while the timeline's last dot read Today [owner, 2026-11-30, in
 * production between midnight and the cutover]; counting hours had called it
 * "1 days ago".
 */
export function whenWords(instant: string | null, now: Date = new Date()): string {
  if (instant === null) return 'Not yet'
  const then = resolveBusinessDate(instant, CUTOVER)
  const today = todayBusinessDate(now)
  const days = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${then}T00:00:00Z`)) / DAY_MS,
  )
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days < 7 ? `${days} days ago` : businessDay(instant)
}

/**
 * When they were last in, said as a visit [owner, 2026-11-26: a bare "Today"
 * did not say what happened today]: `Seen today`, `Seen 3 days ago`,
 * `Seen 12 Oct`.
 */
export function seenWords(instant: string | null, now: Date = new Date()): string {
  if (instant === null) return 'Not seen yet'
  const words = whenWords(instant, now)
  return /^\d/.test(words) && !words.endsWith('ago')
    ? `Seen ${words}`
    : `Seen ${words.toLowerCase()}`
}

/** The business day a visit fell on, `13 Nov`: a first visit at half past midnight is the night before's. */
export function businessDay(instant: string | null): string {
  return instant
    ? businessDayShort.format(new Date(`${resolveBusinessDate(instant, CUTOVER)}T00:00:00Z`))
    : '–'
}

/** A calendar day in Kolkata, for gold's dates, which are not visits. */
export function day(instant: string | null): string {
  return instant ? shortDate.format(new Date(instant)) : '–'
}

/** Whole rupees: an average to the paisa reads as more precise than it is. */
function average(spent: number, visits: number): number | null {
  return visits > 0 ? Math.round(spent / visits / 100) * 100 : null
}

function money(paise: number | null): string {
  return paise === null ? '–' : formatPaise(paise)
}

// ── Favourites ──────────────────────────────────────────────────────────────

function FavouritesLine({ favourites }: { favourites: DirectoryOpened['favourites'] }) {
  return (
    <div data-testid="insight-favourites">
      <Line icon={UtensilsCrossed} label="Orders most">
        {favourites.length === 0 ? (
          <span className="text-xs font-semibold text-content-muted">Nothing yet</span>
        ) : (
          <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {favourites.map((dish) => (
              <span
                key={dish.name}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-content-muted/15 px-2 py-0.5 text-[0.7rem] font-bold text-content"
              >
                <span className="truncate">{dish.name}</span>
                <span className="shrink-0 tabular-nums text-accent-text">×{dish.count}</span>
              </span>
            ))}
          </span>
        )}
      </Line>
    </div>
  )
}

/** A line led by an icon badge, the same badge the figures wear. */
function Line({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-2" aria-label={label}>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15">
        <Icon aria-hidden size={15} className="text-accent-text" />
      </span>
      {children}
    </div>
  )
}

// ── Rank ────────────────────────────────────────────────────────────────────

/** The steps a rank below the ninth is rounded up into: no "Top 13%" beside "Top 14%". */
const TOP_STEPS = [5, 10, 25, 50] as const

/**
 * Where they stand, said the way it means something [owner, 2026-11-28]:
 * the place itself in the top nine, where a number is news ("#3"); below
 * that the smallest step of 5, 10, 25 or 50 % they fall within, because
 * a place two hundred and something among hundreds tells nobody anything; and nothing in the lower half,
 * where "Top 80%" reads oddly and "Bottom 20%" reads harshly.
 */
export function rankWords(rank: number, of: number): { words: string; top: boolean } | null {
  const share = (rank / Math.max(1, of)) * 100
  if (rank <= 9) return { words: `#${rank}`, top: share <= 10 || rank === 1 }
  const step = TOP_STEPS.find((percent) => share <= percent)
  return step === undefined ? null : { words: `Top ${step}%`, top: step <= 10 }
}

function RankChip({ rank, of }: { rank: number | null; of: number }) {
  const said = rank === null ? null : rankWords(rank, of)
  if (said === null) {
    return <span className={cn(RANK_CHIP, 'bg-content-muted/10 text-content-muted')}>–</span>
  }
  return (
    <span
      className={cn(
        RANK_CHIP,
        said.top ? 'bg-primary text-on-primary' : 'bg-content-muted/15 text-content',
      )}
      aria-label={`Number ${rank} of ${of}`}
    >
      {said.words}
    </span>
  )
}

const RANK_CHIP =
  'justify-self-center whitespace-nowrap rounded-full px-2 py-0.5 text-[0.7rem] font-black tabular-nums'

// ── The block ───────────────────────────────────────────────────────────────

const HEAD = 'whitespace-nowrap text-[0.65rem] font-bold uppercase tracking-wide'
const LOUD = 'font-black text-content'
const QUIET = 'text-sm font-semibold text-content-muted'

export function CustomerStats({
  row,
  range,
  opened,
}: {
  row: DirectoryBrowseRow
  range: DirectoryRange
  /** The opened row's read, for the ranks and the dishes; null while it lands. */
  opened: DirectoryOpened | null
}) {
  const rank = opened?.rank ?? null
  const allChosen = range.kind === 'all'
  const narrowLabel = allChosen ? 'Last 30 days' : rangeLabel(range)
  const narrow = allChosen
    ? { spent: row.spend30dPaise, visits: row.visits30d }
    : { spent: row.spendInRangePaise, visits: row.visitsInRange }
  // All time is everything since their first visit, so the column says so.
  const sinceLabel = row.firstSeenAt ? `Since ${businessDay(row.firstSeenAt)}` : 'All time'

  const lines: readonly [LucideIcon, string, string, string, number | null][] = [
    [
      IndianRupee,
      'Spent',
      formatPaise(narrow.spent),
      formatPaise(row.spendAllPaise),
      rank?.spent ?? null,
    ],
    [ReceiptText, 'Visits', String(narrow.visits), String(row.visitsAll), rank?.visits ?? null],
    [
      Scale,
      'Avg bill',
      money(average(narrow.spent, narrow.visits)),
      money(average(row.spendAllPaise, row.visitsAll)),
      rank?.average ?? null,
    ],
  ]

  return (
    <div className="space-y-3" data-testid="customer-stats">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-2.5 gap-y-2">
        <span />
        <span
          className={cn(HEAD, 'text-center text-content-muted')}
          title="Where they stand among the customers who came here in these dates: #1 to #9, then the top 5, 10, 25 or 50%"
        >
          Rank
        </span>
        {/* The column for the range the page is set to leads; the other is for reference. */}
        <span
          className={cn(HEAD, 'text-right', allChosen ? 'text-content-muted' : 'text-accent-text')}
        >
          {narrowLabel}
        </span>
        <span
          className={cn(HEAD, 'text-right', allChosen ? 'text-accent-text' : 'text-content-muted')}
        >
          {sinceLabel}
        </span>
        {lines.map(([Icon, label, mine, whole, place]) => (
          <div key={label} className="contents">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15">
                <Icon aria-hidden size={15} className="text-accent-text" />
              </span>
              <span className="truncate text-xs font-semibold text-content-muted">{label}</span>
            </span>
            {opened ? (
              <RankChip rank={place} of={opened.rank.of} />
            ) : (
              <Shimmer className="h-5 w-12 justify-self-center rounded-full" />
            )}
            <span className={cn('text-right tabular-nums', allChosen ? QUIET : LOUD)}>{mine}</span>
            <span className={cn('text-right tabular-nums', allChosen ? LOUD : QUIET)}>{whole}</span>
          </div>
        ))}
        {/*
          No Points row: a balance has no "last 30 days" [owner, 2026-11-26].
          It is on the row's top line, beside Spent.
        */}
      </div>

      {opened ? (
        <FavouritesLine favourites={opened.favourites} />
      ) : (
        <Shimmer className="h-7 w-2/3 rounded-full" />
      )}
    </div>
  )
}

/** A small fact with an icon: the row's status line uses it. */
export function Fact({
  icon: Icon,
  label,
  children,
  gold = false,
  danger = false,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
  gold?: boolean
  danger?: boolean
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" title={label}>
      <Icon
        aria-hidden
        size={14}
        className={gold ? 'text-member' : 'text-accent-text'}
        {...(gold ? { fill: 'currentColor' } : {})}
      />
      <span className="sr-only">{label}: </span>
      <span
        className={cn('text-xs font-bold tabular-nums', danger ? 'text-danger' : 'text-content')}
      >
        {children}
      </span>
    </span>
  )
}
