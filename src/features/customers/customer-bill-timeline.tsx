import { ChevronLeft, ChevronRight, GitCommitHorizontal, List } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Shimmer } from '@/components/ui/loading'
import { useAdapters } from '@/data-access'
import type { BillingBillSummary, DirectoryBillDay, DirectoryRange } from '@/data-access/adapters'
import { formatPaise, shiftBusinessDate } from '@/domain'
import { cn } from '@/lib/cn'

import { BillList } from './customer-bills'
import { todayBusinessDate } from './customer-stats'

/**
 * A customer's bills here as a timeline, in place of the card's *See bills*
 * (the-customer-list-sorts-filters-and-picks, design D10) [owner, 2026-11-26].
 *
 * - One dot per business day they were billed, sized by what they paid that
 *   day, hollow red where every bill that day was cancelled.
 * - The axis runs from their first billed day to today, grey, and orange across
 *   the range the page's figures are for, capped where it stops short.
 * - The strip scrolls sideways and opens on that range, so the last 30 days by
 *   default fill the width and older days are a scroll to the left.
 * - A tapped dot reads that day's bills, and only them, beneath the strip as
 *   Billing's own rows, with steps to the visit before and after.
 * - One toggle swaps the strip for the plain list.
 *
 * The days come with the opened row's one read; nothing about a bill is read
 * until its day is tapped, the card's "nothing until asked" kept.
 */
export function CustomerBillsView({
  outletId,
  customerId,
  range,
  days,
}: {
  outletId: string
  customerId: string
  range: DirectoryRange
  /** Every day they were billed here, from the opened row's read; null while it lands. */
  days: DirectoryBillDay[] | null
}) {
  const [view, setView] = useState<'timeline' | 'list'>('timeline')
  const count = days?.reduce((sum, entry) => sum + entry.bills, 0) ?? null
  return (
    <section
      className="mt-3 border-t border-border pt-2.5"
      aria-label="Bills here"
      data-testid="customer-bills-view"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[0.7rem] font-bold uppercase tracking-wide text-content-muted">
          Bills{count === null ? '' : ` · ${count}`}
        </p>
        <div
          role="group"
          aria-label="Show bills as"
          className="flex gap-0.5 rounded-lg border border-border bg-surface p-0.5"
        >
          {(
            [
              ['timeline', GitCommitHorizontal, 'Timeline'],
              ['list', List, 'List'],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              aria-label={label}
              data-testid={`bills-view-${value}`}
              onClick={() => setView(value)}
              className={cn(
                'flex h-7 w-9 items-center justify-center rounded-md focus-visible:focus-ring',
                view === value
                  ? 'bg-primary text-on-primary'
                  : 'text-content-muted hover:bg-surface-raised hover:text-content',
              )}
            >
              <Icon aria-hidden size={16} />
            </button>
          ))}
        </div>
      </div>
      {view === 'list' ? (
        <BillList outletId={outletId} customerId={customerId} hidden={false} />
      ) : days === null ? (
        <Shimmer className="h-14 w-full rounded-lg" />
      ) : days.length === 0 ? (
        <p className="py-2 text-sm text-content-muted">No bills here yet.</p>
      ) : (
        <Timeline outletId={outletId} customerId={customerId} days={days} range={range} />
      )}
    </section>
  )
}

/** One day's bills, read when its dot is tapped, as Billing's own rows. */
function DayBills({
  outletId,
  customerId,
  date,
}: {
  outletId: string
  customerId: string
  date: string
}) {
  const { billing } = useAdapters()
  const [answer, setAnswer] = useState<BillingBillSummary[] | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    billing
      .listCustomerBillsOn(outletId, customerId, date)
      .then((bills) => {
        if (active) setAnswer(bills)
      })
      .catch(() => {
        if (active) setAnswer('failed')
      })
    return () => {
      active = false
    }
  }, [billing, outletId, customerId, date, attempt])

  if (answer === null) return <Shimmer className="h-20 w-full rounded-xl" />
  if (answer === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3 py-2">
        <p role="alert" className="text-sm font-semibold text-danger">
          This day's bills could not be loaded.
        </p>
        <Button
          variant="secondary"
          size="phone"
          onClick={() => {
            setAnswer(null)
            setAttempt((value) => value + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )
  }
  return <BillList outletId={outletId} customerId={customerId} hidden={false} given={answer} />
}

const DAY_MS = 86_400_000
/** Room at each end so an end dot is never cut in half. */
const PAD = 14
/** The fewest pixels between two date labels. */
const LABEL_GAP = 58
const STEPS = [1, 2, 7, 14, 30, 61, 91, 182, 365] as const

const dayMonth = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const weekdayDayMonth = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const monthYear = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
})

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

function Timeline({
  outletId,
  customerId,
  days,
  range,
}: {
  outletId: string
  customerId: string
  /** Oldest first. */
  days: DirectoryBillDay[]
  range: DirectoryRange
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [scrolled, setScrolled] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const placed = useRef(false)

  const today = todayBusinessDate()

  const [from, to] =
    range.kind === 'between'
      ? [range.from, range.to]
      : range.kind === 'last'
        ? [shiftBusinessDate(today, -(range.days - 1)), today]
        : [days[0]?.date ?? today, today]
  const origin = [days[0]?.date ?? from, from].sort()[0]!
  const totalDays = daysBetween(origin, today) + 1
  const shownDays = daysBetween(from, to) + 1
  const perDay = width > 0 ? (width - 2 * PAD) / shownDays : 0
  const inner = Math.max(width, totalDays * perDay + 2 * PAD)
  const x = (date: string) => PAD + (daysBetween(origin, date) + 0.5) * perDay
  const biggest = Math.max(1, ...days.map((day) => day.paise))
  const step = STEPS.find((candidate) => candidate * perDay >= LABEL_GAP) ?? 365
  const ticks =
    perDay > 0
      ? Array.from({ length: Math.floor((totalDays - 1) / step) + 1 }, (_, index) =>
          shiftBusinessDate(today, -index * step),
        )
      : []

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Opens on the range: its first day at the left edge.
  useLayoutEffect(() => {
    const node = scroller.current
    if (!node || perDay === 0 || placed.current) return
    placed.current = true
    node.scrollLeft = Math.max(0, x(from) - perDay / 2 - PAD)
  })

  const openIndex = days.findIndex((day) => day.date === chosen)
  const open = openIndex >= 0 ? days[openIndex]! : null

  /** Moves to the visit before or after, and brings its dot into view. */
  function stepVisit(by: -1 | 1) {
    const target = days[openIndex + by]
    if (!target) return
    setChosen(target.date)
    const node = scroller.current
    if (!node) return
    const at = x(target.date)
    if (at < node.scrollLeft + PAD || at > node.scrollLeft + node.clientWidth - PAD) {
      node.scrollTo({ left: Math.max(0, at - node.clientWidth / 2), behavior: 'smooth' })
    }
  }

  return (
    <div data-testid="bill-timeline">
      <div className="relative">
        <div
          ref={scroller}
          onScroll={(event) => setScrolled(event.currentTarget.scrollLeft > 4)}
          className="no-scrollbar overflow-x-auto overscroll-x-contain"
        >
          <div className="relative h-14" style={{ width: inner }}>
            {/*
              The axis runs exactly from their first day here to today, grey,
              and orange across the range [owner, 2026-11-26: a band behind
              the dots overlapped the end dots and the line ran past it].
              Where the range stops short of either end, a small cap marks
              the edge.
            */}
            <span
              aria-hidden
              className="absolute top-[1.375rem] h-0.5 -translate-y-1/2 bg-content-muted/25"
              style={{ left: PAD, right: PAD }}
            />
            <span
              aria-hidden
              data-testid="bill-timeline-range"
              className="absolute top-[1.375rem] h-[3px] -translate-y-1/2 bg-primary"
              style={{ left: x(from) - perDay / 2, width: shownDays * perDay }}
            />
            {from > origin && (
              <span
                aria-hidden
                className="absolute top-[1.375rem] h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-primary"
                style={{ left: x(from) - perDay / 2 }}
              />
            )}
            {to < today && (
              <span
                aria-hidden
                className="absolute top-[1.375rem] h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-primary"
                style={{ left: x(to) + perDay / 2 }}
              />
            )}
            {ticks.map((date) => (
              <span
                key={date}
                aria-hidden
                className="absolute top-9 -translate-x-1/2 whitespace-nowrap text-[0.65rem] font-semibold text-content-muted"
                style={{ left: x(date) }}
              >
                {date === today
                  ? 'Today'
                  : step >= 61
                    ? monthYear.format(new Date(`${date}T00:00:00Z`))
                    : dayMonth.format(new Date(`${date}T00:00:00Z`))}
              </span>
            ))}
            {days.map((day) => {
              const most = Math.max(10, Math.min(18, perDay * 1.3))
              const size = Math.round(8 + (most - 8) * Math.sqrt(day.paise / biggest))
              const hit = Math.max(14, Math.min(28, perDay))
              const selected = day.date === chosen
              const inRange = day.date >= from && day.date <= to
              return (
                <button
                  key={day.date}
                  type="button"
                  data-testid={`bill-dot-${day.date}`}
                  aria-pressed={selected}
                  aria-label={`${dayMonth.format(new Date(`${day.date}T00:00:00Z`))}: ${day.bills} ${day.bills === 1 ? 'bill' : 'bills'}, ${formatPaise(day.paise)}`}
                  onClick={() => setChosen(selected ? null : day.date)}
                  className="absolute top-[1.375rem] flex h-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:focus-ring"
                  style={{ left: x(day.date), width: hit }}
                >
                  <span
                    className={cn(
                      'block rounded-full transition-transform',
                      day.allCancelled
                        ? 'border-2 border-danger bg-surface-raised'
                        : inRange
                          ? 'bg-primary'
                          : 'bg-primary/45',
                      selected &&
                        'scale-125 ring-2 ring-content ring-offset-2 ring-offset-surface-raised',
                    )}
                    style={{ width: size, height: size }}
                  />
                  {day.bills > 1 && (
                    <span className="absolute -right-0.5 -top-1 rounded-full bg-content px-1 text-[0.6rem] font-black leading-tight text-surface">
                      {day.bills}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
        {scrolled && (
          // Older days lie off to the left: a fade says so.
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-surface-raised to-transparent"
          />
        )}
      </div>

      {open ? (
        <div className="mt-1" data-testid="bill-timeline-open">
          {/*
            Step to the visit before or after, so a crowded stretch never needs
            a precise tap [the dots of two days in a row touch].
          */}
          <div className="mb-1 flex items-center gap-1">
            <button
              type="button"
              aria-label="The visit before"
              data-testid="bill-timeline-previous"
              disabled={openIndex <= 0}
              onClick={() => stepVisit(-1)}
              className="flex size-9 items-center justify-center rounded-lg text-content hover:bg-surface focus-visible:focus-ring disabled:opacity-30"
            >
              <ChevronLeft aria-hidden size={18} />
            </button>
            <p className="min-w-0 flex-1 text-center text-xs font-bold text-content">
              {weekdayDayMonth.format(new Date(`${open.date}T00:00:00Z`))}
              <span className="font-semibold text-content-muted">
                {' '}
                · {open.bills} {open.bills === 1 ? 'bill' : 'bills'} · {openIndex + 1} of{' '}
                {days.length}
              </span>
            </p>
            <button
              type="button"
              aria-label="The visit after"
              data-testid="bill-timeline-next"
              disabled={openIndex >= days.length - 1}
              onClick={() => stepVisit(1)}
              className="flex size-9 items-center justify-center rounded-lg text-content hover:bg-surface focus-visible:focus-ring disabled:opacity-30"
            >
              <ChevronRight aria-hidden size={18} />
            </button>
          </div>
          <DayBills key={open.date} outletId={outletId} customerId={customerId} date={open.date} />
        </div>
      ) : (
        <p className="mt-0.5 text-right text-[0.65rem] font-semibold text-content-muted">
          {from > origin ? '← Older · ' : ''}
          {to < today ? 'Newer → · ' : ''}Tap a dot for its bill
        </p>
      )}
    </div>
  )
}
