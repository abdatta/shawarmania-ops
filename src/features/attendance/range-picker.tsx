import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/cn'

import { monthRange, shiftMonthRange, type DateRange } from './attendance-range'

const MONTH = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
})

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const pad = (value: number) => String(value).padStart(2, '0')

function monthLabel(range: DateRange): string {
  return MONTH.format(new Date(`${range.from}T00:00:00Z`))
}

/**
 * Which month to read.
 *
 * **A month, and nothing else.** This control used to carry the arrows *and* a
 * pair of date inputs, so the surface held two definitions of "the period". The
 * loose one is the one that had to go, for three reasons that all point the same
 * way: the tally underneath counts days so somebody can work out pay by hand and
 * pay is monthly; every derived absence in the list is computed from the range's
 * bounds, so an arbitrary span produces an arbitrary absence count that reads
 * exactly like a meaningful one; and on the phone this is held on, two date
 * inputs were half the control's height for the rarer use.
 *
 * `DateRange` is unchanged — the type still describes a span and the assembler
 * still walks one. What went is the control that could produce a span that is
 * not a month, so restoring a free range later is re-adding two inputs rather
 * than re-deriving a model.
 *
 * The same control serves the manager's by-staff view and a person's own
 * history, because those two must never disagree about a day.
 *
 * **Two optional props, both By staff's with `staff-months` on**
 * (by-staff-follows-the-month, design D4). `stepTo` says where each arrow goes,
 * or null to grey it out, so the arrows can follow one person and skip the
 * months they did not work. `months` turns the whole month name into a button
 * that opens a year of months at a time: a year with arrows either side, and
 * its twelve months in a grid, the ones not in `months` greyed out. A year
 * holds the same twelve cells however far back the history runs, which a
 * scrolling list of every month did not. Without either prop, this is exactly
 * the control it was: one month a step, forward stopping at this month. My
 * attendance passes neither.
 */
export function RangePicker({
  range,
  today,
  onChange,
  stepTo,
  months,
}: {
  range: DateRange
  /** The outlet's own today, so the month cannot be walked into the future. */
  today: string
  onChange: (range: DateRange) => void
  /** Where an arrow goes from here, or null where it goes nowhere. */
  stepTo?: ((direction: -1 | 1) => DateRange | null) | undefined
  /** The months that may be picked, in any order; every other one is greyed out. */
  months?: readonly DateRange[] | undefined
}) {
  const [picking, setPicking] = useState<number | null>(null)
  const thisMonth = monthRange(today)
  const label = monthLabel(range)
  const shownYear = Number(range.from.slice(0, 4))

  const previous = stepTo ? stepTo(-1) : shiftMonthRange(range, -1)
  const next = stepTo ? stepTo(1) : range.to >= thisMonth.to ? null : shiftMonthRange(range, 1)

  // The years the picker walks: every year holding a month that may be picked,
  // and the one on screen.
  const open = new Set((months ?? []).map((month) => month.from))
  const years = [...(months ?? []).map((month) => Number(month.from.slice(0, 4))), shownYear]
  const firstYear = Math.min(...years)
  const lastYear = Math.max(...years)
  const year = picking ?? shownYear

  return (
    <div
      data-testid="range-picker"
      className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-2"
    >
      <Button
        variant="ghost"
        size="phone"
        aria-label="Previous month"
        disabled={previous === null}
        onClick={() => previous && onChange(previous)}
      >
        <ChevronLeft aria-hidden size={18} />
      </Button>
      {months ? (
        <Button
          variant="ghost"
          size="phone"
          aria-haspopup="dialog"
          aria-label={`${label}, choose a month`}
          data-testid="range-label"
          className="flex-1 text-sm font-semibold text-content"
          onClick={() => setPicking(shownYear)}
        >
          {label}
        </Button>
      ) : (
        <span data-testid="range-label" className="text-sm font-semibold text-content">
          {label}
        </span>
      )}
      <Button
        variant="ghost"
        size="phone"
        aria-label="Next month"
        disabled={next === null}
        onClick={() => next && onChange(next)}
      >
        <ChevronRight aria-hidden size={18} />
      </Button>

      {months && (
        <Modal
          open={picking !== null}
          onClose={() => setPicking(null)}
          aria-label="Choose a month"
          className="m-auto w-[calc(100%-2rem)] max-w-xs rounded-xl p-3"
        >
          <div data-testid="month-picker">
            <div className="mb-2 flex items-center justify-between">
              <Button
                variant="ghost"
                size="phone"
                aria-label="Previous year"
                disabled={year <= firstYear}
                onClick={() => setPicking(year - 1)}
              >
                <ChevronLeft aria-hidden size={18} />
              </Button>
              <span data-testid="picker-year" className="text-sm font-semibold text-content">
                {year}
              </span>
              <Button
                variant="ghost"
                size="phone"
                aria-label="Next year"
                disabled={year >= lastYear}
                onClick={() => setPicking(year + 1)}
              >
                <ChevronRight aria-hidden size={18} />
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {SHORT_MONTHS.map((short, index) => {
                const month = monthRange(`${year}-${pad(index + 1)}-01`)
                const current = month.from === range.from
                const allowed = open.has(month.from)
                return (
                  <button
                    key={month.from}
                    type="button"
                    aria-label={monthLabel(month)}
                    aria-current={current ? 'true' : undefined}
                    data-autofocus={current ? '' : undefined}
                    disabled={!allowed && !current}
                    onClick={() => {
                      setPicking(null)
                      if (!current) onChange(month)
                    }}
                    className={cn(
                      'h-[var(--size-control-phone)] rounded-lg text-sm focus-visible:focus-ring',
                      current
                        ? 'bg-primary font-semibold text-on-primary'
                        : allowed
                          ? 'text-content hover:bg-surface-raised'
                          : 'cursor-not-allowed text-content-muted opacity-40',
                    )}
                  >
                    {short}
                  </button>
                )
              })}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
