import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronDown,
  Contact,
  Megaphone,
  Pencil,
  Search,
  SlidersHorizontal,
  Star,
  StarOff,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { ConfirmDialog } from '@/components/layout/confirm-dialog'
import { EmptyState } from '@/components/layout/empty-state'
import { FormSheet } from '@/components/layout/form-sheet'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingList, Shimmer } from '@/components/ui/loading'
import { MemberMark } from '@/components/ui/member-mark'
import { Switch } from '@/components/ui/switch'
import { useAdapters } from '@/data-access'
import {
  DataActionError,
  type DirectoryBrowseQuery,
  type DirectoryBrowseRow,
  type DirectoryCustomerCard,
  type DirectoryOpened,
  type DirectoryRange,
  type DirectorySort,
} from '@/data-access/adapters'
import { nobodyAt } from '@/data-access/campaigns'
import {
  formatBusinessDateShort,
  formatPaise,
  highlightName,
  highlightPhone,
  parseCustomerQuery,
  shiftBusinessDate,
  type CustomerQuery,
  type MatchSegment,
} from '@/domain'
import { BillDetailTransition } from '@/features/billing/manager-bill-row'
import { Group, Option } from '@/features/billing/bill-filter-sheet'
import { useOutletScope } from '@/features/outlet-scope'
import { cn } from '@/lib/cn'
import { useSession } from '@/session/context'
import { formatIndianPhone } from '../../../shared/phone'

import { CustomerBillsView } from './customer-bill-timeline'
import {
  CustomerStats,
  Fact,
  businessDay,
  day,
  rangeLabel,
  seenWords,
  todayBusinessDate,
} from './customer-stats'
import { useGoldOffered, usePointsShown } from './loyalty-offered'
import { visitsLabel } from './visits-label'

/**
 * The owner's customers as one list they sort, filter and pick from
 * (the-customer-list-sorts-filters-and-picks, #86), behind
 * `customer-list-sorts-and-picks`. Every decision is in that change's
 * `design.md`, D1–D14, each with the owner's date; the ones most often got
 * backwards are named at the top of its `tasks.md`.
 *
 * Billing's Filter button and sheet over a superset of Campaigns' narrowings,
 * a date range for the figures (last 30 days unless changed), Points and Spent
 * on every row, rows that open in place onto everything about the customer,
 * and picking customers to start a campaign. One outlet at a time, as the page
 * always was; a manager's page is the same over their own outlets, without
 * campaigns.
 */
export function CustomersList() {
  const { outletId, selector } = useOutletScope()
  const goldOffered = useGoldOffered(outletId)
  const pointsShown = usePointsShown(outletId)
  // Campaigns are the owner's alone (#85).
  const mayCampaign = useSession().role === 'super_admin'
  /**
   * What an opened row changed (a name, gold), laid over every row already on
   * screen rather than reloading the list and losing the place scrolled to.
   */
  const [patches, setPatches] = useState<ReadonlyMap<string, Patch>>(new Map())

  function changed(card: DirectoryCustomerCard) {
    setPatches((current) =>
      new Map(current).set(card.id, {
        name: card.name,
        tier: card.memberSince === null ? null : 'gold',
        memberSince: card.memberSince,
        memberUntil: card.memberUntil,
      }),
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Customers" scope={selector} />
      {outletId === null ? (
        <LoadingList label="customers" rows={6} blockHeight="h-16" />
      ) : (
        <CustomersBrowse
          key={outletId}
          outletId={outletId}
          goldOffered={goldOffered}
          pointsShown={pointsShown}
          mayCampaign={mayCampaign}
          patches={patches}
          onChanged={changed}
        />
      )}
    </div>
  )
}

// ── The filter and its words ────────────────────────────────────────────────

type Filters = Omit<DirectoryBrowseQuery, 'search'>

/** Last visit, newest first, over the last 30 days (design D2, D3). */
const DEFAULT_FILTERS: Filters = {
  range: { kind: 'last', days: 30 },
  sort: 'last_visit',
  descending: true,
  lastVisit: { kind: 'any' },
  spentAtLeastPaise: null,
  visits: { kind: 'any' },
  points: 'any',
  gold: 'any',
  campaigns: { kind: 'any' },
}

const SORT_LABELS: Record<DirectorySort, string> = {
  last_visit: 'Last visit',
  visits: 'Visits',
  spent: 'Spent',
  points: 'Points',
  average: 'Avg bill',
  first_visit: 'First visit',
  gold_since: 'Gold since',
}

/** Each sort's two directions in its own words: [descending, ascending]. */
const ORDER_WORDS: Record<DirectorySort, readonly [string, string]> = {
  last_visit: ['Newest first', 'Oldest first'],
  visits: ['Most first', 'Fewest first'],
  spent: ['Highest first', 'Lowest first'],
  points: ['Most first', 'Fewest first'],
  average: ['Highest first', 'Lowest first'],
  first_visit: ['Newest first', 'Oldest first'],
  gold_since: ['Newest first', 'Oldest first'],
}

interface Choice<T> {
  value: T
  label: string
}

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)
const labelOf = <T,>(choices: readonly Choice<T>[], value: T) =>
  choices.find((choice) => same(choice.value, value))?.label ?? ''

/** The kind alone, so Between dates stays chosen while its dates move. */
const kindOf = (value: unknown) => (value as { kind?: string } | null)?.kind

const RANGES: readonly Choice<DirectoryRange>[] = [
  ...[7, 30, 90].map((days) => ({
    value: { kind: 'last' as const, days },
    label: `Last ${days} days`,
  })),
  { value: { kind: 'all' }, label: 'All time' },
]

/** Campaigns' "Last ordered" choices (D4). */
const LAST_VISIT: readonly Choice<Filters['lastVisit']>[] = [
  { value: { kind: 'any' }, label: 'Any time' },
  ...[7, 30, 90].map((days) => ({
    value: { kind: 'within' as const, days },
    label: `Last ${days} days`,
  })),
  ...[30, 90].map((days) => ({
    value: { kind: 'not_within' as const, days },
    label: `Not for ${days} days`,
  })),
]

const SPENT: readonly Choice<number | null>[] = [
  { value: null, label: 'Any amount' },
  ...[50_000, 100_000, 200_000, 500_000].map((paise) => ({
    value: paise,
    label: `${formatPaise(paise)} or more`,
  })),
]

const VISITS: readonly Choice<Filters['visits']>[] = [
  { value: { kind: 'any' }, label: 'Any number' },
  ...[2, 5, 10].map((count) => ({
    value: { kind: 'at_least' as const, count },
    label: `${count} or more`,
  })),
  { value: { kind: 'at_most', count: 1 }, label: 'Only 1' },
]

const POINTS: readonly Choice<Filters['points']>[] = [
  { value: 'any', label: 'Any' },
  { value: 'has', label: 'Has points' },
  { value: 'none', label: 'No points' },
]

const GOLD: readonly Choice<Filters['gold']>[] = [
  { value: 'any', label: 'Everyone' },
  { value: 'gold', label: 'Gold' },
  { value: 'not_gold', label: 'Not gold' },
]

const CAMPAIGNS: readonly Choice<Filters['campaigns']>[] = [
  { value: { kind: 'any' }, label: 'Either way' },
  { value: { kind: 'never' }, label: 'Never' },
  ...[30, 90].map((days) => ({
    value: { kind: 'not_within' as const, days },
    label: `Not for ${days} days`,
  })),
]

function lastVisitWords(lastVisit: Filters['lastVisit']): string | null {
  if (lastVisit.kind === 'any') return null
  if (lastVisit.kind !== 'between') return `Visited: ${labelOf(LAST_VISIT, lastVisit)}`
  const stretch = `Visited ${formatBusinessDateShort(lastVisit.from)} – ${formatBusinessDateShort(lastVisit.to)}`
  return lastVisit.notSince ? `${stretch}, not since` : stretch
}

/** What is in force, as Billing's Filter says it: the filters, then the sort when it is not the default. */
export function filterSummary(filters: Filters): string | null {
  const parts = [
    same(filters.range, DEFAULT_FILTERS.range) ? null : `Figures: ${rangeLabel(filters.range)}`,
    lastVisitWords(filters.lastVisit),
    filters.spentAtLeastPaise === null
      ? null
      : `Spent ${labelOf(SPENT, filters.spentAtLeastPaise)}`,
    filters.visits.kind === 'any'
      ? null
      : filters.visits.kind === 'at_most'
        ? 'Only 1 visit'
        : `${filters.visits.count}+ visits`,
    filters.points === 'any' ? null : labelOf(POINTS, filters.points),
    filters.gold === 'any' ? null : labelOf(GOLD, filters.gold),
    filters.campaigns.kind === 'never'
      ? 'Never sent a campaign'
      : filters.campaigns.kind === 'not_within'
        ? `No campaign for ${filters.campaigns.days} days`
        : null,
  ].filter((part): part is string => Boolean(part))
  if (filters.sort !== DEFAULT_FILTERS.sort || filters.descending !== DEFAULT_FILTERS.descending) {
    const [first, second] = ORDER_WORDS[filters.sort]
    const direction = (filters.descending ? first : second).replace(/ first$/, '').toLowerCase()
    parts.push(`${SORT_LABELS[filters.sort]}, ${direction}`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

/** `last 30 days` and `all time` mid-sentence; dates keep their capitals. */
function rangeInSentence(range: DirectoryRange): string {
  return range.kind === 'between' ? rangeLabel(range) : rangeLabel(range).toLowerCase()
}

const SEARCH_SETTLE_MS = 250

// ── The page body ───────────────────────────────────────────────────────────

type Patch = Partial<Pick<DirectoryBrowseRow, 'name' | 'tier' | 'memberSince' | 'memberUntil'>>

function CustomersBrowse({
  outletId,
  goldOffered,
  pointsShown,
  mayCampaign,
  patches,
  onChanged,
}: {
  outletId: string
  goldOffered: boolean
  pointsShown: boolean
  /** The owner: campaigns are theirs alone. */
  mayCampaign: boolean
  patches: ReadonlyMap<string, Patch>
  onChanged: (card: DirectoryCustomerCard) => void
}) {
  const { customerDirectory } = useAdapters()
  const navigate = useNavigate()
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [filtering, setFiltering] = useState(false)
  const [search, setSearch] = useState('')
  const [settled, setSettled] = useState('')
  /** Null when not picking; otherwise who is ticked, kept whatever the filters show next. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  const [matchingAnswer, setMatchingAnswer] = useState<{
    key: string
    ids: readonly string[] | null
    error: string | null
  } | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(search), SEARCH_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [search])

  // Gold since exists only while the list shows members [owner, 2026-11-28].
  const goldSortOffered = filters.gold === 'gold'
  const shown: Filters =
    filters.sort === 'gold_since' && !goldSortOffered
      ? { ...filters, sort: 'last_visit', descending: true }
      : filters

  const query = parseCustomerQuery(search.trim())
  const tooShort = search.trim() !== '' && query.kind === 'too-short'
  const said = filterSummary(shown)
  const settledQuery = parseCustomerQuery(settled.trim())
  const effectiveSearch = settledQuery.kind === 'too-short' ? '' : settled.trim()
  const fullQuery: DirectoryBrowseQuery = { ...shown, search: effectiveSearch }
  const queryKey = JSON.stringify(fullQuery)

  const selecting = picked !== null

  // Select all needs everybody the list matches, not only the rows loaded.
  useEffect(() => {
    if (!selecting) return
    let active = true
    customerDirectory
      .browseIds(outletId, JSON.parse(queryKey) as DirectoryBrowseQuery)
      .then((ids) => {
        if (active) setMatchingAnswer({ key: queryKey, ids, error: null })
      })
      .catch((cause: unknown) => {
        if (active) {
          setMatchingAnswer({
            key: queryKey,
            ids: null,
            error:
              cause instanceof DataActionError
                ? cause.message
                : 'Everybody this list matches could not be read.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [selecting, customerDirectory, outletId, queryKey])
  const matching = matchingAnswer?.key === queryKey ? matchingAnswer : null
  const matchingIds = matching?.ids ?? null

  const toggle = (id: string) =>
    setPicked((held) => {
      const next = new Set(held ?? [])
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const allTicked =
    matchingIds !== null &&
    matchingIds.length > 0 &&
    matchingIds.every((id) => picked?.has(id) ?? false)
  const someTicked = !allTicked && (matchingIds ?? []).some((id) => picked?.has(id) ?? false)

  function startCampaign() {
    if (!picked || picked.size === 0) return
    // The people, not the filters: a campaign goes to exactly who was ticked,
    // handed over in the navigation's state and never in the address (D11).
    void navigate('../campaigns/new', {
      relative: 'path',
      state: { audience: { ...nobodyAt(outletId), picked: { kind: 'only', ids: [...picked] } } },
    })
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-[var(--size-control-phone)] min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-border bg-surface pl-3 focus-within:focus-ring">
          <Search aria-hidden size={18} className="shrink-0 text-content-muted" />
          <input
            aria-label="Search by name or number"
            data-testid="customer-search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Name, or digits of their number"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-content outline-none placeholder:text-content-muted"
          />
          {search !== '' && (
            <button
              type="button"
              aria-label="Clear the search"
              onClick={() => setSearch('')}
              className="flex h-full w-[var(--size-control-phone)] shrink-0 items-center justify-center rounded-r-xl text-content-muted hover:bg-surface-raised focus-visible:focus-ring"
            >
              <X aria-hidden size={18} />
            </button>
          )}
        </div>
        {/* Billing's Filter: one button opens every choice. */}
        <button
          type="button"
          onClick={() => setFiltering(true)}
          aria-label={said ? `Filter: ${said}` : 'Filter'}
          data-testid="customer-filter"
          className={cn(
            'inline-flex size-[var(--size-control-phone)] shrink-0 items-center justify-center rounded-xl border-2 font-bold focus-visible:focus-ring',
            said ? 'border-primary text-accent-text' : 'border-border text-content',
          )}
        >
          <SlidersHorizontal aria-hidden size={20} />
        </button>
      </div>
      {tooShort && (
        <p className="mb-2 text-xs text-content-muted">
          Keep typing: at least three letters or digits.
        </p>
      )}
      {said && (
        <div className="mb-1 flex items-center gap-2">
          <p
            data-testid="customer-filter-summary"
            className="min-w-0 flex-1 text-sm font-semibold text-accent-text"
          >
            {said}
          </p>
          <Button
            variant="ghost"
            size="phone"
            className="shrink-0"
            data-testid="customer-filter-clear"
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            Clear
          </Button>
        </div>
      )}

      <BrowseList
        key={`${outletId}|${queryKey}`}
        outletId={outletId}
        query={fullQuery}
        highlight={effectiveSearch === '' ? null : settledQuery}
        goldOffered={goldOffered}
        pointsShown={pointsShown}
        patches={patches}
        picked={picked}
        onToggle={toggle}
        onChanged={onChanged}
        onClear={() => {
          setFilters(DEFAULT_FILTERS)
          setSearch('')
        }}
        header={(total) =>
          selecting ? (
            /*
              Attendance's selection bar [owner, 2026-11-29]: it takes the count
              line's place rather than floating over the foot of the list, and
              stays pinned at the top while the list scrolls under it. The
              negative margin bleeds its backing across the page's padding, so
              rows pass under it rather than beside it.
            */
            <div
              className="sticky top-0 z-10 -mx-4 mb-2 bg-canvas px-4 py-2"
              data-testid="customer-selection-bar"
            >
              <div className="flex items-center gap-2 rounded-xl border border-primary bg-surface p-2">
                <SelectAll
                  all={allTicked}
                  some={someTicked}
                  picked={picked.size}
                  count={matchingIds?.length ?? total}
                  ready={matchingIds !== null}
                  onChange={(next) =>
                    setPicked((held) => {
                      const ids = new Set(held ?? [])
                      for (const id of matchingIds ?? []) {
                        if (next) ids.add(id)
                        else ids.delete(id)
                      }
                      return ids
                    })
                  }
                />
                <Button
                  size="phone"
                  className="shrink-0 px-3"
                  disabled={picked.size === 0}
                  data-testid="customer-start-campaign"
                  onClick={startCampaign}
                >
                  <Megaphone aria-hidden size={18} />
                  Campaign
                </Button>
                <Button
                  variant="ghost"
                  size="phone"
                  className="shrink-0 px-3"
                  data-testid="customer-select-cancel"
                  onClick={() => setPicked(null)}
                >
                  Cancel
                </Button>
              </div>
              {matching?.error && (
                <p role="alert" className="mt-1 text-xs font-semibold text-danger">
                  {matching.error}
                </p>
              )}
            </div>
          ) : (
            <div className="mb-2 flex items-center gap-2">
              <p
                className="min-w-0 flex-1 text-xs font-semibold text-content-muted"
                data-testid="customer-count"
              >
                {total === 1 ? '1 customer' : `${total.toLocaleString('en-IN')} customers`}
                <span className="text-content-muted"> · figures for </span>
                <span className="text-accent-text">{rangeInSentence(shown.range)}</span>
              </p>
              {mayCampaign && (
                <Button
                  variant="ghost"
                  size="phone"
                  className="shrink-0"
                  data-testid="customer-select"
                  onClick={() => setPicked(new Set())}
                >
                  Select
                </Button>
              )}
            </div>
          )
        }
      />

      {filtering && (
        <FilterSheet
          filters={shown}
          goldOffered={goldOffered}
          pointsShown={pointsShown}
          campaignsShown={mayCampaign}
          goldSortOffered={goldSortOffered}
          onChange={setFilters}
          onClose={() => setFiltering(false)}
        />
      )}
    </div>
  )
}

/**
 * The tick above the list. Ticked is everybody the list matches; part-ticked is
 * some of them; a press from either picks them all, and from ticked, nobody.
 */
function SelectAll({
  all,
  some,
  picked,
  count,
  ready,
  onChange,
}: {
  all: boolean
  some: boolean
  /** How many are ticked, whatever the filters show now. */
  picked: number
  count: number
  /** Everybody the list matches has been read. */
  ready: boolean
  onChange: (all: boolean) => void
}) {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (box.current) box.current.indeterminate = some
  }, [some])
  return (
    <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-surface-raised">
      <input
        ref={box}
        type="checkbox"
        aria-label={`Select all ${count.toLocaleString('en-IN')}`}
        data-testid="customer-select-all"
        className="size-5 shrink-0 accent-primary"
        checked={all}
        disabled={!ready || count === 0}
        onChange={() => onChange(!all)}
      />
      {/* The count, said once: all on offer before any are ticked, then how many of them. */}
      <span className="truncate text-sm font-semibold tabular-nums text-content" role="status">
        {picked === 0
          ? `Select all ${count.toLocaleString('en-IN')}`
          : `${picked.toLocaleString('en-IN')} of ${count.toLocaleString('en-IN')}`}
      </span>
    </label>
  )
}

// ── The sheet ───────────────────────────────────────────────────────────────

/**
 * A sort and its direction in one chip [owner, 2026-11-26]: a tap picks it, a
 * second tap turns it round, and the arrow says which way it runs.
 */
function SortChip({
  label,
  selected,
  descending,
  words,
  onClick,
}: {
  label: string
  selected: boolean
  descending: boolean
  words: readonly [string, string]
  onClick: () => void
}) {
  const Arrow = descending ? ArrowDown : ArrowUp
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={
        selected ? `${label}, ${(descending ? words[0] : words[1]).toLowerCase()}` : label
      }
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-sm font-semibold focus-visible:focus-ring',
        selected
          ? 'border-primary bg-primary text-on-primary'
          : 'border-border bg-surface text-content',
      )}
    >
      {label}
      {selected && <Arrow aria-hidden size={16} strokeWidth={2.75} />}
    </button>
  )
}

/**
 * Billing's sheet (D1, D4): choices apply as tapped, Done closes it. Members
 * sits above Last visit so Between dates' calendars never push it off screen
 * [owner, 2026-11-29].
 */
function FilterSheet({
  filters,
  goldOffered,
  pointsShown,
  campaignsShown,
  goldSortOffered,
  onChange,
  onClose,
}: {
  filters: Filters
  goldOffered: boolean
  pointsShown: boolean
  campaignsShown: boolean
  goldSortOffered: boolean
  onChange: (next: Filters) => void
  onClose: () => void
}) {
  const today = todayBusinessDate()
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  const choose = <K extends keyof Filters>(
    label: string,
    choices: readonly Choice<Filters[K]>[],
    key: K,
    between?: { label: string; start: () => Filters[K] },
  ) => (
    <Group label={label}>
      {choices.map((choice) => (
        <Option
          key={choice.label}
          role="radio"
          selected={same(choice.value, filters[key])}
          onClick={() => set({ [key]: choice.value } as Partial<Filters>)}
        >
          {choice.label}
        </Option>
      ))}
      {between && (
        <Option
          role="radio"
          selected={kindOf(filters[key]) === 'between'}
          onClick={() => {
            if (kindOf(filters[key]) !== 'between')
              set({ [key]: between.start() } as Partial<Filters>)
          }}
        >
          {between.label}
        </Option>
      )}
    </Group>
  )
  const sorts = (Object.keys(SORT_LABELS) as DirectorySort[]).filter(
    (sort) => (sort !== 'points' || pointsShown) && (sort !== 'gold_since' || goldSortOffered),
  )
  const over = rangeInSentence(filters.range)

  return (
    <FormSheet
      open
      title="Show customers"
      onClose={onClose}
      footer={
        <Button
          size="phone"
          className="w-full"
          data-testid="customer-filter-done"
          onClick={onClose}
        >
          Done
        </Button>
      }
    >
      <div className="space-y-5" data-testid="customer-filter-sheet">
        <section className="space-y-2" aria-label="Sort by">
          <h3 className="text-sm font-bold uppercase tracking-wide text-content-muted">Sort by</h3>
          <div role="radiogroup" aria-label="Sort by" className="flex flex-wrap gap-2">
            {sorts.map((sort) => (
              <SortChip
                key={sort}
                label={SORT_LABELS[sort]}
                selected={filters.sort === sort}
                descending={filters.descending}
                words={ORDER_WORDS[sort]}
                onClick={() =>
                  filters.sort === sort
                    ? set({ descending: !filters.descending })
                    : set({ sort, descending: true })
                }
              />
            ))}
          </div>
          {!goldSortOffered && goldOffered && (
            <p className="text-xs text-content-muted">
              Pick Gold under Members to sort by Gold since.
            </p>
          )}
        </section>

        {choose('Figures for', RANGES, 'range', {
          label: 'Between dates',
          // Opens on the last 30 days, to move from there.
          start: () => ({ kind: 'between', from: shiftBusinessDate(today, -29), to: today }),
        })}
        {filters.range.kind === 'between' && (
          <DateRange
            from={filters.range.from}
            to={filters.range.to}
            today={today}
            testId="customer-range"
            onChange={(from, to) => set({ range: { kind: 'between', from, to } })}
          />
        )}

        {goldOffered && choose('Members', GOLD, 'gold')}
        {choose('Last visit', LAST_VISIT, 'lastVisit', {
          label: 'Between dates',
          // Campaigns' opening stretch: sixty days back to thirty.
          start: () => ({
            kind: 'between',
            from: shiftBusinessDate(today, -60),
            to: shiftBusinessDate(today, -30),
            notSince: false,
          }),
        })}
        {filters.lastVisit.kind === 'between' && (
          <div className="space-y-3">
            <DateRange
              from={filters.lastVisit.from}
              to={filters.lastVisit.to}
              today={today}
              testId="customer-last-visit"
              onChange={(from, to) =>
                filters.lastVisit.kind === 'between' &&
                set({ lastVisit: { ...filters.lastVisit, from, to } })
              }
            />
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="text-sm font-semibold text-content">
                Not back since {formatBusinessDateShort(filters.lastVisit.to)}
              </span>
              <Switch
                checked={filters.lastVisit.notSince}
                label="Not back since"
                testId="customer-not-since"
                onChange={(notSince) =>
                  filters.lastVisit.kind === 'between' &&
                  set({ lastVisit: { ...filters.lastVisit, notSince } })
                }
              />
            </div>
          </div>
        )}

        {choose(`Spent · ${over}`, SPENT, 'spentAtLeastPaise')}
        {choose(`Visits · ${over}`, VISITS, 'visits')}
        {pointsShown && choose('Points', POINTS, 'points')}
        {campaignsShown && choose('Sent a campaign', CAMPAIGNS, 'campaigns')}
      </div>
    </FormSheet>
  )
}

/**
 * Two calendars, never typed, as Campaigns' Between dates has them: neither
 * passes the other (moving one past brings the other along) and nothing ends
 * after today.
 */
function DateRange({
  from,
  to,
  today,
  testId,
  onChange,
}: {
  from: string
  to: string
  today: string
  testId: string
  onChange: (from: string, to: string) => void
}) {
  const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= today
  return (
    <div className="grid grid-cols-2 gap-3" data-testid={testId}>
      <div className="space-y-1">
        <label htmlFor={`${testId}-from`} className="block text-sm font-semibold">
          From
        </label>
        <Input
          id={`${testId}-from`}
          type="date"
          value={from}
          max={today}
          onChange={(event) => {
            const next = event.target.value
            if (valid(next)) onChange(next, next > to ? next : to)
          }}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${testId}-to`} className="block text-sm font-semibold">
          To
        </label>
        <Input
          id={`${testId}-to`}
          type="date"
          value={to}
          max={today}
          onChange={(event) => {
            const next = event.target.value
            if (valid(next)) onChange(next < from ? next : from, next)
          }}
        />
      </div>
    </div>
  )
}

// ── The list ────────────────────────────────────────────────────────────────

/**
 * One list, twenty at a time, the next twenty as the reader nears the bottom:
 * the sentinel every paged list here uses, re-armed after every page. A failed
 * page says so and offers to try again.
 */
function BrowseList({
  outletId,
  query,
  highlight,
  goldOffered,
  pointsShown,
  patches,
  picked,
  onToggle,
  onChanged,
  onClear,
  header,
}: {
  outletId: string
  query: DirectoryBrowseQuery
  /** The search in force, for bolding what matched; null with none. */
  highlight: CustomerQuery | null
  goldOffered: boolean
  pointsShown: boolean
  patches: ReadonlyMap<string, Patch>
  picked: ReadonlySet<string> | null
  onToggle: (id: string) => void
  onChanged: (card: DirectoryCustomerCard) => void
  onClear: () => void
  header: (total: number) => ReactNode
}) {
  const { customerDirectory } = useAdapters()
  const [rows, setRows] = useState<DirectoryBrowseRow[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [next, setNext] = useState<number | null>(0)
  const [failed, setFailed] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const inFlight = useRef(false)
  const sentinel = useRef<HTMLLIElement>(null)
  const queryKey = JSON.stringify(query)

  /** Corrects a name, and lays the answer over the row; says what went wrong, or null. */
  async function rename(customerId: string, name: string): Promise<string | null> {
    try {
      const card = await customerDirectory.rename(outletId, customerId, name)
      onChanged(card)
      setRenamingId(null)
      return null
    } catch (cause) {
      return cause instanceof DataActionError ? cause.message : 'The name could not be saved.'
    }
  }

  const loadMore = useCallback(() => {
    if (inFlight.current || next === null) return
    inFlight.current = true
    setFailed(false)
    customerDirectory
      .browse(outletId, JSON.parse(queryKey) as DirectoryBrowseQuery, next)
      .then((page) => {
        // Nobody twice, should the list have moved between two pages.
        setRows((current) => {
          const seen = new Set((current ?? []).map((row) => row.id))
          return [...(current ?? []), ...page.rows.filter((row) => !seen.has(row.id))]
        })
        setTotal(page.total)
        setNext(page.next)
      })
      .catch(() => setFailed(true))
      .finally(() => {
        inFlight.current = false
      })
  }, [customerDirectory, outletId, queryKey, next])

  useEffect(() => {
    if (rows === null && !failed) loadMore()
  }, [rows, failed, loadMore])

  useEffect(() => {
    const node = sentinel.current
    if (!node || next === null || failed) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore()
      },
      { rootMargin: '300px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [next, failed, loadMore, rows?.length])

  if (rows === null) {
    return failed ? (
      <div className="flex items-center justify-between gap-3">
        <p role="alert" className="text-sm font-semibold text-danger">
          This list could not be loaded.
        </p>
        <Button variant="secondary" size="phone" onClick={() => setFailed(false)}>
          Try again
        </Button>
      </div>
    ) : (
      <LoadingList label="the customer list" rows={6} blockHeight="h-16" />
    )
  }

  if (rows.length === 0) {
    return (
      <div className="space-y-3" data-testid="customer-list">
        <EmptyState icon={Contact} title="Nobody matches" />
        <div className="flex justify-center">
          <Button variant="secondary" size="phone" onClick={onClear}>
            Clear
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="customer-list">
      {header(total ?? rows.length)}
      <ul className="space-y-2">
        {rows.map((raw) => {
          const row = { ...raw, ...patches.get(raw.id) }
          const expanded = openId === row.id
          return (
            <li key={row.id} data-testid={`customer-${row.id}`} className="flex items-start gap-2">
              {picked !== null && (
                <label className="flex min-h-16 w-9 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    className="size-5 accent-primary"
                    checked={picked.has(row.id)}
                    onChange={() => onToggle(row.id)}
                    aria-label={`Pick ${row.name ?? 'this customer'}`}
                  />
                </label>
              )}
              <div className="min-w-0 flex-1">
                <CustomerRow
                  row={row}
                  sort={query.sort}
                  highlight={highlight}
                  pointsShown={pointsShown}
                  expanded={expanded}
                  onToggle={() => {
                    setRenamingId(null)
                    setOpenId(expanded ? null : row.id)
                  }}
                  renaming={renamingId === row.id}
                  onRename={(name) => rename(row.id, name)}
                  onCancelRename={() => setRenamingId(null)}
                />
                {expanded && (
                  <BillDetailTransition open={expanded}>
                    <OpenedRow
                      outletId={outletId}
                      row={row}
                      range={query.range}
                      goldOffered={goldOffered}
                      onEditName={() => setRenamingId(row.id)}
                      onChanged={onChanged}
                    />
                  </BillDetailTransition>
                )}
              </div>
            </li>
          )
        })}
        {next !== null && !failed && (
          // The next page's shape, standing where it will land.
          <li ref={sentinel} aria-hidden data-testid="customer-list-more">
            <Shimmer className="h-16 rounded-xl" />
          </li>
        )}
      </ul>
      {failed && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p role="alert" className="text-sm font-semibold text-danger">
            The rest of this list could not be loaded.
          </p>
          <Button variant="secondary" size="phone" onClick={loadMore}>
            Try again
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * An opened row (D7–D10): the status line, the figures, the dishes and the
 * bills. What only an opened row needs is read once, as it opens.
 */
function OpenedRow({
  outletId,
  row,
  range,
  goldOffered,
  onEditName,
  onChanged,
}: {
  outletId: string
  row: DirectoryBrowseRow
  range: DirectoryRange
  goldOffered: boolean
  onEditName: () => void
  onChanged: (card: DirectoryCustomerCard) => void
}) {
  const { customerDirectory } = useAdapters()
  const [answer, setAnswer] = useState<DirectoryOpened | 'failed' | null>(null)
  const rangeKey = JSON.stringify(range)

  useEffect(() => {
    let active = true
    customerDirectory
      .opened(outletId, row.id, JSON.parse(rangeKey) as DirectoryRange)
      .then((opened) => {
        if (active) setAnswer(opened)
      })
      .catch(() => {
        if (active) setAnswer('failed')
      })
    return () => {
      active = false
    }
  }, [customerDirectory, outletId, row.id, rangeKey])

  const opened = answer === 'failed' ? null : answer
  return (
    <div
      className="rounded-b-xl border border-t-0 border-border bg-surface-raised p-3"
      data-testid="customer-opened"
    >
      <StatusLine
        outletId={outletId}
        row={row}
        opened={opened}
        goldOffered={goldOffered}
        onEditName={onEditName}
        onChanged={onChanged}
      />
      {answer === 'failed' && (
        <p role="alert" className="mb-2 text-xs font-semibold text-danger">
          The rest of this customer could not be loaded. Close it and open it again.
        </p>
      )}
      <CustomerStats row={row} range={range} opened={opened} />
      <CustomerBillsView
        outletId={outletId}
        customerId={row.id}
        range={range}
        days={opened?.billDays ?? null}
      />
    </div>
  )
}

// ── One customer ────────────────────────────────────────────────────────────

const average = (spent: number, visits: number) =>
  visits > 0 ? Math.round(spent / visits / 100) * 100 : null

/** The figure the list is sorted by, where Points and Spent above do not already say it (D6). */
function sortedFigure(row: DirectoryBrowseRow, sort: DirectorySort) {
  switch (sort) {
    case 'last_visit':
      return seenWords(row.lastSeenAt)
    case 'average': {
      const avg = average(row.spendInRangePaise, row.visitsInRange)
      return avg === null ? 'Avg –' : `Avg ${formatPaise(avg)}`
    }
    case 'first_visit':
      return `Since ${businessDay(row.firstSeenAt)}`
    case 'gold_since':
      return `Gold ${day(row.memberSince)}`
    default:
      return visitsLabel(row.visitsInRange)
  }
}

function CustomerRow({
  row,
  sort,
  highlight,
  pointsShown,
  expanded,
  onToggle,
  renaming,
  onRename,
  onCancelRename,
}: {
  row: DirectoryBrowseRow
  sort: DirectorySort
  highlight: CustomerQuery | null
  pointsShown: boolean
  expanded: boolean
  onToggle: () => void
  /** The name is being corrected in place, in this header. */
  renaming: boolean
  /** Saves the name; answers with what went wrong, or null. */
  onRename: (name: string) => Promise<string | null>
  onCancelRename: () => void
}) {
  const third = sortedFigure(row, sort)
  const thirdIsSort = sort !== 'spent' && sort !== 'points'
  const phoneText = formatIndianPhone(row.phone)

  const figures = (
    <span className="shrink-0 text-right">
      {/*
        Points and Spent share the top line: both are what a customer has
        built up here. When they were last in, or whatever else the list is
        sorted by, is a different kind of fact and has the line under it to
        itself [owner, 2026-11-26].
      */}
      <span className="flex items-baseline justify-end gap-1 tabular-nums">
        {pointsShown && row.pointsBalance !== null && (
          <>
            <span
              className={cn(
                'text-xs font-semibold',
                sort === 'points' ? 'text-accent-text' : 'text-content-muted',
              )}
            >
              Points
            </span>
            <span
              className={cn('font-black', row.pointsBalance < 0 ? 'text-danger' : 'text-content')}
            >
              {row.pointsBalance.toLocaleString('en-IN')}
            </span>
            <span aria-hidden className="px-0.5 text-content-muted">
              ·
            </span>
          </>
        )}
        <span
          className={cn(
            'text-xs font-semibold',
            sort === 'spent' ? 'text-accent-text' : 'text-content-muted',
          )}
        >
          Spent
        </span>
        <span className="font-black text-content">{formatPaise(row.spendInRangePaise)}</span>
      </span>
      <span
        className={cn(
          'block text-sm tabular-nums',
          thirdIsSort ? 'font-semibold text-content' : 'font-normal text-content-muted',
        )}
      >
        {third}
      </span>
    </span>
  )
  const phone = (
    <span className="block text-sm font-normal tabular-nums text-content-muted">
      +91{' '}
      {highlight ? (
        <Highlighted
          segments={highlightPhone(phoneText, highlight)}
          strong="font-bold text-content"
        />
      ) : (
        phoneText
      )}
    </span>
  )

  if (renaming) {
    return (
      <RenameHeader
        row={row}
        phone={phone}
        figures={figures}
        onRename={onRename}
        onCancel={onCancelRename}
      />
    )
  }

  return (
    <Button
      variant="secondary"
      className={cn(
        'min-h-16 w-full justify-start gap-3 p-3 text-left',
        expanded ? 'rounded-b-none' : '',
      )}
      aria-expanded={expanded}
      onClick={onToggle}
    >
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5 font-bold text-content">
          <span className={row.name ? 'truncate' : 'truncate text-content-muted'}>
            {row.name === null ? (
              'No saved name'
            ) : highlight ? (
              <Highlighted segments={highlightName(row.name, highlight)} strong="font-black" />
            ) : (
              row.name
            )}
          </span>
          {row.tier === 'gold' && <MemberMark />}
        </span>
        {phone}
      </span>
      {figures}
      <ChevronDown
        aria-hidden
        size={18}
        className={cn('shrink-0 text-content-muted transition-transform', expanded && 'rotate-180')}
      />
    </Button>
  )
}

/** Text with its matched runs set in `strong`, as the search has always shown them. */
function Highlighted({ segments, strong }: { segments: MatchSegment[]; strong: string }) {
  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={index} data-match="" className={`bg-transparent text-inherit ${strong}`}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}

/**
 * The header with its name as a text box [owner, 2026-11-26]: the pencil in
 * the status line turns the name the reader already sees into the place to
 * correct it, rather than repeating the name lower down. Enter or the tick
 * saves; Escape or the cross puts it back. Corrected, never erased: the tick
 * waits for something typed.
 */
function RenameHeader({
  row,
  phone,
  figures,
  onRename,
  onCancel,
}: {
  row: DirectoryBrowseRow
  phone: ReactNode
  figures: ReactNode
  onRename: (name: string) => Promise<string | null>
  onCancel: () => void
}) {
  const [name, setName] = useState(row.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save() {
    const next = name.trim()
    if (next === '' || busy) return
    if (next === (row.name ?? '')) return onCancel()
    setBusy(true)
    const problem = await onRename(next)
    setBusy(false)
    if (problem) setError(problem)
  }
  return (
    <form
      data-testid="customer-rename"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      className="flex min-h-16 w-full items-center gap-3 rounded-xl rounded-b-none border border-border bg-surface p-3"
    >
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1">
          <label htmlFor={`rename-${row.id}`} className="sr-only">
            Name
          </label>
          <input
            id={`rename-${row.id}`}
            data-testid="customer-rename-input"
            autoFocus
            value={name}
            maxLength={80}
            enterKeyHint="done"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onCancel()
            }}
            className="h-7 min-w-0 flex-1 rounded-md border-2 border-primary bg-surface-raised px-1.5 font-bold text-content outline-none"
          />
          <button
            type="submit"
            aria-label="Save the name"
            data-testid="customer-rename-save"
            disabled={busy || name.trim() === ''}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-primary hover:bg-surface-raised disabled:opacity-40"
          >
            <Check aria-hidden size={18} strokeWidth={2.75} />
          </button>
          <button
            type="button"
            aria-label="Keep the name as it was"
            onClick={onCancel}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-content-muted hover:bg-surface-raised"
          >
            <X aria-hidden size={16} />
          </button>
        </span>
        {error ? (
          <span role="alert" className="block text-xs font-semibold text-danger">
            {error}
          </span>
        ) : (
          phone
        )}
      </span>
      {figures}
    </form>
  )
}

const STATUS_ICON =
  'flex size-9 shrink-0 items-center justify-center rounded-lg text-content hover:bg-surface focus-visible:focus-ring disabled:opacity-40'

/**
 * One line at the top of an opened row [owner, 2026-11-26]: who they are here,
 * before what they spent. Their gold, when they were last in, and two icon
 * buttons: the star gives or takes gold (asking first, in the card's words),
 * the pencil corrects the name in the header above. Who gave the gold is said
 * in the question before it is taken away, and on the chip's title.
 */
function StatusLine({
  outletId,
  row,
  opened,
  goldOffered,
  onEditName,
  onChanged,
}: {
  outletId: string
  row: DirectoryBrowseRow
  /** Null until the row's read lands. */
  opened: DirectoryOpened | null
  goldOffered: boolean
  onEditName: () => void
  onChanged: (card: DirectoryCustomerCard) => void
}) {
  const { customerDirectory } = useAdapters()
  /** The card a gold change answered with: who gave it now, since the row's read. */
  const [card, setCard] = useState<DirectoryCustomerCard | null>(null)
  const [confirming, setConfirming] = useState<'grant' | 'revoke' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const gold = row.tier === 'gold'
  const who = row.name ?? 'this customer'
  const via = card ? card.grantedVia : (opened?.grantedVia ?? null)
  const by = card ? card.grantedByName : (opened?.grantedByName ?? null)
  const given =
    via === 'counter'
      ? `Given at the counter by ${by ?? 'somebody'}`
      : via === 'management'
        ? `Given by ${by ?? 'somebody'}`
        : null
  const editable = card?.editable ?? opened?.editable ?? false

  async function changeGold() {
    if (confirming === null) return
    setBusy(true)
    setError(null)
    try {
      const next =
        confirming === 'grant'
          ? await customerDirectory.grantMembership(outletId, row.id)
          : await customerDirectory.revokeMembership(outletId, row.id)
      setCard(next)
      onChanged(next)
    } catch (cause) {
      setError(
        cause instanceof DataActionError ? cause.message : 'The membership could not be changed.',
      )
    } finally {
      setBusy(false)
      setConfirming(null)
    }
  }

  return (
    <div className="mb-3" data-testid="customer-status">
      <div className="flex min-h-9 items-center gap-3">
        {goldOffered && gold && (
          <span
            title={given ?? undefined}
            data-testid="customer-gold"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-member/15 px-2 py-0.5 text-xs font-bold text-content"
          >
            <Star aria-hidden size={13} className="text-member" fill="currentColor" />
            {row.memberUntil ? `Gold till ${day(row.memberUntil)}` : 'Gold'}
          </span>
        )}
        <Fact icon={CalendarClock} label="Last visit">
          {seenWords(row.lastSeenAt)}
        </Fact>
        <span className="flex-1" />
        {goldOffered && (
          <button
            type="button"
            aria-label={gold ? 'Remove gold membership' : 'Upgrade to Gold'}
            data-testid={gold ? 'customer-revoke' : 'customer-grant'}
            disabled={busy}
            onClick={() => setConfirming(gold ? 'revoke' : 'grant')}
            className={STATUS_ICON}
          >
            {gold ? <StarOff aria-hidden size={18} /> : <Star aria-hidden size={18} />}
          </button>
        )}
        {editable && (
          <button
            type="button"
            aria-label="Correct the name"
            data-testid="customer-edit-name"
            onClick={onEditName}
            className={STATUS_ICON}
          >
            <Pencil aria-hidden size={17} />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={
          confirming === 'grant' ? `Upgrade ${who} to Gold?` : `Remove ${who}’s gold membership?`
        }
        consequence={
          confirming === 'grant'
            ? 'Gold here, for this outlet’s gold duration: a star at this outlet’s counter from their next order, and this outlet’s higher points cap.'
            : `${given ? `${given}. ` : ''}Gold here ends now. Orders and bills already rung keep their star.`
        }
        confirmLabel={confirming === 'grant' ? 'Upgrade to Gold' : 'Remove gold'}
        busy={busy}
        onConfirm={() => void changeGold()}
        onClose={() => setConfirming(null)}
      />
    </div>
  )
}
