import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Shimmer } from '@/components/ui/loading'
import { visibleSurfaces, type Surface } from '@/gates/registry'
import { useSession } from '@/session/context'
import { personalHeldRoles, personalNavigationRoles, ROLE_SEGMENTS } from '@/session/session'
import { ATTENTION_SOURCES } from './sources'
import { alertsOf, LEVEL_RANK, type AttentionLevel } from './alerts'
import { TONE_ICON, TONE_SURFACE } from './tone'

export function NeedsAttention() {
  const session = useSession()
  const seen = new Set<string>()
  const pages = visibleSurfaces(
    personalNavigationRoles(session),
    session.mode,
    personalHeldRoles(session),
  ).filter((page) => {
    const source = page.nav?.attention
    if (!source || seen.has(source)) return false
    seen.add(source)
    return true
  })
  const base = `${session.mode === 'demo' ? '/demo' : ''}/${ROLE_SEGMENTS[session.role ?? 'franchise_admin']}`
  // Each row reads its own source, so each row reports what it found here: its
  // count, to leave the section out once nothing waits (owner, 2026-11-02), and
  // its level, to order the rows high, medium, routine. While any row is still
  // loading the section stays, shimmering, and that row keeps its place.
  const [found, setFound] = useState<Record<string, Found>>({})
  const report = useCallback(
    (id: string, next: Found) =>
      setFound((previous) =>
        previous[id]?.count === next.count && previous[id]?.level === next.level
          ? previous
          : { ...previous, [id]: next },
      ),
    [],
  )
  const empty = pages.every((page) => found[page.id]?.count === 0)
  // By level, then money first (owner, 2026-10-20), then navigation order.
  // A row not read yet ranks as routine so it does not jump ahead.
  const ordered = pages
    .map((page, index) => ({ page, index }))
    .sort((a, b) => {
      const level = rank(found[a.page.id]) - rank(found[b.page.id])
      if (level !== 0) return level
      const money = Number(pinned(b.page)) - Number(pinned(a.page))
      return money !== 0 ? money : a.index - b.index
    })
    .map(({ page }) => page)
  return (
    <Card className="space-y-2 !p-3" hidden={empty} data-testid="needs-attention">
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <TriangleAlert size={17} aria-hidden className="text-warning" />
        Needs attention
      </h2>
      <ul className="space-y-1">
        {ordered.map((page) => (
          <AttentionPage key={page.id} page={page} base={base} report={report} />
        ))}
      </ul>
    </Card>
  )
}

interface Found {
  count: number | null
  level: AttentionLevel | null
}

function rank(found: Found | undefined): number {
  return LEVEL_RANK[found?.level ?? 'routine']
}

/** Sources that are money owed: first among the rows of their level. */
const PINNED = new Set(['fixed-costs-unpaid'])

function pinned(page: Surface): boolean {
  return PINNED.has(page.nav?.attention ?? '')
}

/**
 * The row's fill and its icon's, by level (design D2): high is the orange the
 * owner chose for money overdue, medium the amber of money in its pay days.
 */
const LEVEL_LOOK: Record<AttentionLevel, { row: string; icon: string }> = {
  routine: { row: 'bg-surface-raised', icon: 'bg-primary/10 text-accent-text' },
  medium: { row: TONE_SURFACE.due, icon: TONE_ICON.due },
  high: { row: `${TONE_SURFACE.late} font-semibold`, icon: TONE_ICON.late },
}

function AttentionPage({
  page,
  base,
  report,
}: {
  page: Surface
  base: string
  report: (id: string, found: Found) => void
}) {
  const useSource = ATTENTION_SOURCES[page.nav!.attention!]
  const attention = useSource()
  const alerts = attention === null ? null : alertsOf(attention, page.nav!.label)
  const count = attention === null ? null : attention.count
  const level = alerts?.[0]?.level ?? null
  useEffect(() => report(page.id, { count, level }), [report, page.id, count, level])
  if (attention === null || alerts === null)
    return (
      <li aria-label={`Loading ${page.nav?.label} attention`}>
        <Shimmer className="h-11 w-full" />
      </li>
    )
  const [first, ...rest] = alerts
  if (first === undefined) return null
  const Icon = page.nav!.icon
  const look = LEVEL_LOOK[first.level]
  return (
    <li>
      <Link
        to={(attention.path ?? page.path) ? `${base}/${attention.path ?? page.path}` : base}
        className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm focus-visible:focus-ring ${look.row}`}
        data-testid={`overview-attention-${page.nav!.attention}`}
        data-level={first.level}
      >
        <span className={`shrink-0 rounded-lg p-1.5 ${look.icon}`}>
          <Icon size={17} aria-hidden className="shrink-0" />
        </span>
        <span className="min-w-0 flex-1 truncate" data-testid="attention-text">
          {first.text}
        </span>
        {rest.length > 0 && (
          <span
            className="shrink-0 rounded-full bg-surface px-1.5 text-xs font-bold text-accent-text"
            aria-label={`and ${rest.length} more`}
            data-testid="attention-more"
          >
            +{rest.length}
          </span>
        )}
        <ChevronRight size={16} aria-hidden className="shrink-0" />
      </Link>
    </li>
  )
}
