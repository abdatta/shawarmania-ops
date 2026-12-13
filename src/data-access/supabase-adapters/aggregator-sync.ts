import type { SupabaseClient } from '@supabase/supabase-js'
import {
  integrationReason,
  lapsedSince,
  READING_WORKED,
  type DeliveryReason,
} from '@/domain/delivery-attention'
import { formatBusinessDate } from '@/domain/datetime'
import { formatPaise } from '@/domain/money'
import { isSignInStage } from '@/domain/sign-in-progress'
import { signInDue } from '@/domain/zomato-sign-in'

import type {
  AggregatorReadOptions,
  AggregatorRunOutcome,
  AggregatorSyncAdapter,
  AggregatorSyncEvent,
  AggregatorSyncEventRow,
  AggregatorSyncHealth,
  AggregatorSyncRunPage,
  HyperpureHealth,
  StatementUploadResult,
} from '../adapters'
import { parseRunSummary } from '../aggregator-run-summary'
import type { Database } from '../database.types'

/**
 * The Zomato sync, read from what actually happened.
 *
 * **Nothing here is a table.** There is no `sync_events` row anywhere: every line the
 * surface shows is derived from the records the sync already keeps — the runs, the day
 * figures, the reconciliation conclusions, the sourced expenses. An event table would
 * be a second account of the same facts, free to drift from them, and the first
 * disagreement would be unresolvable because both would look authoritative.
 *
 * Tenancy comes from the policies, as it does for every other adapter here. Each of
 * these tables refuses every outlet role at every outlet including their own, so a
 * query that returns rows has already proved the caller is the owner.
 */

/**
 * One raw ingest result, rendered as a human line for the upload confirmation.
 *
 * The parser returns per-write bookkeeping — orders written for a supply
 * statement, days written (or a reconciliation refusal) for a Zomato cycle. The
 * owner needs the plain fact, not the JSON: "17 Hyperpure supply orders written".
 */
function describeUpload(
  kind: StatementUploadResult['kind'],
  r: Record<string, unknown>,
  channel: 'zomato' | 'swiggy',
): string {
  const count = (value: unknown) => (typeof value === 'number' ? value : Number(value) || 0)
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const who = channel === 'swiggy' ? 'Swiggy' : 'Zomato'

  if (kind === 'hyperpure-statement') {
    return `${plural(count(r.orders_written), 'Hyperpure supply order', 'Hyperpure supply orders')} written`
  }
  if (kind === 'swiggy-annexure') {
    if (r.outcome === 'reconciliation_failed') {
      return 'The annexure did not add up to what Swiggy paid — nothing was overwritten'
    }
    const orders = count(r.orders_written)
    const days = count(r.days_written)
    if (orders > 0 && days > 0) {
      return `${plural(days, 'day', 'days')} and ${plural(orders, 'order', 'orders')} of Swiggy figures written`
    }
    if (r.evidence_path) return 'Annexure kept as evidence'
    return `${plural(days, 'day', 'days')} of Swiggy figures written`
  }
  if (kind === 'swiggy-metrics-evidence') {
    // Written nowhere by design: calendar-day evidence about the portal's own
    // numbers names no business window, so it can never become a ledger row.
    return `${plural(count(r.days), 'calendar day', 'calendar days')} read as evidence only — nothing was written`
  }
  if (r.outcome === 'reconciliation_failed') {
    return `A week did not add up to what ${who} paid — nothing was overwritten`
  }
  if (r.already_settled === true) {
    // Design D5: a week the sync already settled is left alone, and the owner
    // is told whether the file they brought agrees with what the ledger holds.
    const week = `${formatBusinessDate(String(r.cycle_start))} – ${formatBusinessDate(String(r.cycle_end))}`
    const held = typeof r.held_payout_paise === 'number' ? r.held_payout_paise : null
    const file = typeof r.file_payout_paise === 'number' ? r.file_payout_paise : null
    if (r.agrees === true && held !== null) {
      return `${week} is already settled at ${formatPaise(held)} and this file agrees — nothing was changed`
    }
    const heldText = held === null ? 'a payout' : formatPaise(held)
    const fileText = file === null ? 'a different amount' : formatPaise(file)
    return `${week} is already settled at ${heldText}, but this file says ${fileText} — nothing was changed`
  }
  return `${plural(count(r.days_written), 'day', 'days')} of ${who} figures written`
}

/**
 * The reason a refused upload gave, read out of the response itself.
 *
 * `functions.invoke` hands a non-2xx answer back as an error whose `context` is
 * the HTTP `Response`, not its parsed body, so the reason has to be read from
 * it. Reading `context.detail` directly - as this adapter once did - is always
 * undefined, which is how every refusal came to read as "did not go through".
 */
async function refusalReason(error: unknown): Promise<string | null> {
  const context = (error as { context?: unknown } | null)?.context
  if (!context || typeof (context as Response).json !== 'function') return null
  try {
    const body = (await (context as Response).clone().json()) as { detail?: unknown }
    return typeof body.detail === 'string' && body.detail ? body.detail : null
  } catch {
    return null
  }
}

/** How wide a net the duplicate signal casts. Deliberately loose; see below. */
const DUPLICATE_DAYS = 4
const DUPLICATE_FLOOR_PAISE = 5_000
const DUPLICATE_FRACTION = 0.02

/**
 * One screenful and a bit, so the sentinel has something to reach for without
 * the first page carrying a month nobody scrolled to.
 */
const RUN_PAGE = 25

export function createSupabaseAggregatorSyncAdapter(
  client: SupabaseClient<Database>,
  { channel = 'zomato' }: { channel?: 'zomato' | 'swiggy' } = {},
): AggregatorSyncAdapter {
  async function call(body: Record<string, unknown>, fn: string): Promise<void> {
    const { error } = await client.functions.invoke(fn, { body })
    if (error) {
      // Deliberately plain. These four actions are all owner-initiated on a screen
      // that already reports the sync's own state, so the surface says "that did not
      // go through" and the next read shows what is actually true. A code-per-failure
      // vocabulary would be inventing distinctions the screen cannot act on.
      throw new Error(`${fn} did not go through`)
    }
  }

  async function health(
    outletId: string,
    options: AggregatorReadOptions = {},
  ): Promise<AggregatorSyncHealth> {
    // v3 only when asked (the zomato-sign-in-due gate, #88): the same one call as
    // v2, plus the last accepted sign-in. Off, the read is v2 exactly as before.
    const withSignedIn = options.signInDue === true && channel === 'zomato'
    const [run, configured, credential] = await Promise.all([
      client
        .from('aggregator_sync_runs')
        .select('started_at, finished_at, outcome, rehearsal, reads_per_day')
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        // A rehearsal wrote nothing, so it is not what "last ran" means to somebody
        // asking whether their figures are current.
        .eq('rehearsal', false)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      client
        .from('outlet_channel_sync')
        .select('synced_from')
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        .maybeSingle(),
      // Owner-only, and it answers with dates and booleans: whether a session exists,
      // when it dies, and whether a code is being waited for — and, from v2 (#46),
      // the one word saying where a sign-in has got to. Never the session.
      withSignedIn
        ? client.rpc('aggregator_credential_health_v3', { p_channel: channel }).maybeSingle()
        : client.rpc('aggregator_credential_health_v2', { p_channel: channel }).maybeSingle(),
    ])

    const waiting = credential.data?.awaiting_code_since
      ? {
          requestedAt: credential.data.awaiting_code_since,
          expiresAt:
            credential.data.awaiting_code_expires_at ?? credential.data.awaiting_code_since,
        }
      : null

    if (run.error) throw run.error
    if (configured.error) throw configured.error
    if (credential.error) throw credential.error

    return {
      outletId,
      lastRunAt: run.data?.started_at ?? null,
      lastOutcome: (run.data?.outcome ?? null) as AggregatorSyncHealth['lastOutcome'],
      // A run with no finish is one still going. There is no separate flag, so the
      // two cannot disagree about whether something is happening.
      running: run.data !== null && run.data.finished_at === null,
      awaitingOneTimePassword: waiting,
      codeAttempts: waiting ? (credential.data?.awaiting_code_attempts ?? 0) : 0,
      signIn:
        credential.data?.login_stage_at && isSignInStage(credential.data.login_stage)
          ? { stage: credential.data.login_stage, at: credential.data.login_stage_at }
          : null,
      hasSession: credential.data?.has_session ?? false,
      ...(withSignedIn
        ? {
            signedInAt:
              (credential.data as { last_signed_in_at?: string | null } | null)
                ?.last_signed_in_at ?? null,
          }
        : {}),
      syncedFrom: configured.data?.synced_from ?? null,
      readsPerDay: run.data?.reads_per_day ?? null,
    }
  }

  async function hyperpureHealth(): Promise<HyperpureHealth> {
    // Account-level: the statement covers every Hyperpure outlet, so the run is not
    // filtered by outlet — the latest hyperpure run is the account's last read.
    const [run, credential] = await Promise.all([
      client
        .from('aggregator_sync_runs')
        .select('started_at, finished_at, outcome, rehearsal, reads_per_day')
        .eq('channel', 'hyperpure')
        .eq('rehearsal', false)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      client.rpc('aggregator_credential_health', { p_channel: 'hyperpure' }).maybeSingle(),
    ])

    if (run.error) throw run.error
    if (credential.error) throw credential.error
    return {
      lastRunAt: run.data?.started_at ?? null,
      lastOutcome: (run.data?.outcome ?? null) as HyperpureHealth['lastOutcome'],
      running: run.data !== null && run.data.finished_at === null,
      hasSession: credential.data?.has_session ?? false,
      sessionExpiresAt: credential.data?.session_expires_at ?? null,
      readsPerDay: run.data?.reads_per_day ?? null,
    }
  }

  /**
   * Every line the page shows, newest first.
   *
   * Five queries rather than one view, because each answers a different question and a
   * view joining them would multiply rows and then need distinct-ing back down — which
   * is where a total quietly doubles.
   */
  async function events(outletId: string): Promise<AggregatorSyncEventRow[]> {
    const [runs, recovered, cycles, days, typed, sourced, dismissedPairs] = await Promise.all([
      client
        .from('aggregator_sync_runs')
        .select('id, started_at, outcome, detail, rehearsal')
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        .in('outcome', ['session_lapsed', 'shape_changed'])
        .order('started_at', { ascending: false })
        .limit(20),
      // When reading last worked. One run that read ends every failure older
      // than it — they were all symptoms of the one dead session — which is the
      // newest-run-wins rule the tab's badge has counted by all along; without
      // it here the badge says quiet while the page below keeps asking. A
      // rehearsal proves nothing about the live session, so only a real one heals.
      client
        .from('aggregator_sync_runs')
        .select('started_at')
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        .in('outcome', READING_WORKED)
        .eq('rehearsal', false)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      client
        .from('aggregator_cycle_reconciliations')
        .select(
          'id, cycle_start, cycle_end, computed_paise, stated_payout_paise, outcome, accepted_at, updated_at',
        )
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        .order('cycle_start', { ascending: false })
        .limit(8),
      client
        .from('aggregator_channel_days')
        .select(
          'business_date, revenue_paise, commission_paise, provisional_revenue_paise, provisional_commission_paise, revised_at',
        )
        .eq('outlet_id', outletId)
        .eq('channel', channel)
        .not('revised_at', 'is', null)
        .order('business_date', { ascending: false })
        .limit(20),
      client
        .from('expenses')
        .select('id, business_date, amount_paise, description')
        .eq('outlet_id', outletId)
        .is('source_system', null)
        .is('voided_at', null),
      client
        .from('expenses')
        .select('id, business_date, amount_paise, description, created_at')
        .eq('outlet_id', outletId)
        .eq('source_system', channel)
        .is('voided_at', null),
      client
        .from('aggregator_dismissed_duplicates')
        .select('expense_a, expense_b')
        .eq('outlet_id', outletId),
    ])

    // Pairs the owner has already settled as two real purchases. Keyed the same
    // way the event id is built, so a dismissed pair never raises the flag again.
    const dismissed = new Set(
      (dismissedPairs.data ?? []).map((row) => `${row.expense_a}-${row.expense_b}`),
    )

    const rows: AggregatorSyncEventRow[] = []
    const push = (id: string, at: string, event: AggregatorSyncEvent, resolvedAt: string | null) =>
      rows.push({ id, outletId, at, event, resolvedAt })

    // A failure is over once reading works again, which the next successful run
    // proves — and it ends every failure older than itself at once. Resolved
    // rather than removed: "Zomato signed us out on Tuesday" is worth being able
    // to find.
    const healedAt = recovered.data?.started_at ?? null
    for (const run of runs.data ?? []) {
      push(
        `run-${run.id}`,
        run.started_at,
        run.outcome === 'session_lapsed'
          ? { kind: 'session-lapsed', detail: run.detail }
          : { kind: 'shape-changed', detail: run.detail },
        healedAt !== null && run.started_at < healedAt ? healedAt : null,
      )
    }

    for (const cycle of cycles.data ?? []) {
      const difference = cycle.computed_paise - cycle.stated_payout_paise
      if (cycle.outcome === 'disputed') {
        push(
          `cycle-${cycle.id}`,
          cycle.updated_at,
          {
            kind: 'week-disputed',
            from: cycle.cycle_start,
            to: cycle.cycle_end,
            computedPaise: cycle.computed_paise,
            statedPayoutPaise: cycle.stated_payout_paise,
            differencePaise: difference,
          },
          cycle.accepted_at,
        )
      } else {
        push(
          `cycle-${cycle.id}`,
          cycle.updated_at,
          {
            kind: 'week-settled',
            from: cycle.cycle_start,
            to: cycle.cycle_end,
            netPaise: cycle.stated_payout_paise,
          },
          null,
        )
      }
    }

    for (const day of days.data ?? []) {
      // Present is what "revised" means, and the constraint guarantees both sides are
      // there when it is, so neither coalesce below can hide a missing figure.
      const was = (day.provisional_revenue_paise ?? 0) - (day.provisional_commission_paise ?? 0)
      const now = (day.revenue_paise ?? 0) - (day.commission_paise ?? 0)
      push(
        `revised-${day.business_date}`,
        day.revised_at as string,
        {
          kind: 'day-revised',
          businessDate: day.business_date,
          fromNetPaise: was,
          toNetPaise: now,
        },
        null,
      )
    }

    /*
     * Two expenses that may be one purchase entered twice.
     *
     * Matched on the same outlet exactly, an amount within the larger of 2% or ₹50, and
     * a date within four days either way. Never on category or description, which name
     * the same purchase differently by construction: a hand-entered row says what the
     * owner calls it and a sourced row says what Zomato calls it.
     *
     * The looseness is chosen from an asymmetry rather than from taste. A flag the
     * owner dismisses costs one tap. A duplicate nobody flags overstates costs and
     * understates profit, quietly and permanently.
     */
    for (const mine of typed.data ?? []) {
      const twin = (sourced.data ?? []).find((theirs) => {
        const tolerance = Math.max(DUPLICATE_FLOOR_PAISE, mine.amount_paise * DUPLICATE_FRACTION)
        if (Math.abs(theirs.amount_paise - mine.amount_paise) > tolerance) return false
        const apart =
          Math.abs(Date.parse(theirs.business_date) - Date.parse(mine.business_date)) / 86_400_000
        return apart <= DUPLICATE_DAYS
      })
      if (!twin) continue
      // Already settled as two real purchases, so it is not raised again.
      if (dismissed.has(`${mine.id}-${twin.id}`)) continue

      push(
        `duplicate-${mine.id}-${twin.id}`,
        twin.created_at,
        {
          kind: 'possible-duplicate-expense',
          typed: {
            businessDate: mine.business_date,
            amountPaise: mine.amount_paise,
            note: mine.description,
            expenseId: mine.id,
          },
          synced: {
            businessDate: twin.business_date,
            amountPaise: twin.amount_paise,
            note: twin.description,
            expenseId: twin.id,
          },
        },
        null,
      )
    }

    return rows.sort((a, b) => b.at.localeCompare(a.at))
  }

  /**
   * The history of runs, newest first, a page at a time (#48).
   *
   * One query. It rides `aggregator_sync_runs_outlet_started_idx`, which is
   * `(outlet_id, started_at desc)` and already exists — this change adds no
   * index and no table.
   *
   * **Keyset, not offset.** A run arriving while somebody is scrolling shifts
   * every offset by one and duplicates a row across the boundary; continuing
   * from the oldest `started_at` already shown cannot.
   *
   * **No count query.** The list ends when a page comes back short, because
   * counting a year of runs to render the first screen is exactly what
   * pagination is for.
   *
   * **Every outcome, and runs still going.** The events read asks for two of
   * the five words the check constraint permits, so a run refused over money
   * and a run holding for a code have both been invisible. There is no filter
   * on outcome here at all.
   *
   * **And no healing.** `events()` resolves failures older than the newest
   * run that read (`READING_WORKED`) and should keep doing so: that is what stops *Needs you* asking for a
   * repair that has already happened. Doing it here would delete the record of
   * an outage at the moment the outage ended.
   */
  async function runs(
    outletId: string,
    options: { before?: string | null; limit?: number } = {},
  ): Promise<AggregatorSyncRunPage> {
    const limit = options.limit ?? RUN_PAGE
    let query = client
      .from('aggregator_sync_runs')
      .select(
        'id, outlet_id, channel, started_at, finished_at, outcome, detail, started_by, summary, reads_per_day',
      )
      .eq('outlet_id', outletId)
      .eq('channel', channel)
      // A rehearsal wrote nothing, so it reports nothing about the figures.
      // Stated as a decision here rather than inherited quietly, in a list that
      // otherwise claims to show everything.
      .eq('rehearsal', false)
      .order('started_at', { ascending: false })
      .limit(limit)

    if (options.before) query = query.lt('started_at', options.before)

    const { data, error } = await query
    if (error) throw new Error('Could not read the run history')

    const rows = (data ?? []).map((row) => ({
      id: row.id,
      outletId: row.outlet_id,
      channel: row.channel,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      outcome: row.outcome as AggregatorRunOutcome,
      detail: row.detail,
      startedBy: (row.started_by ?? null) as 'schedule' | 'owner' | null,
      summary: parseRunSummary(row.summary),
      readsPerDay: row.reads_per_day,
    }))

    return {
      runs: rows,
      // A short page is the end of the history. A full one may or may not be,
      // and asking once more is cheaper than counting.
      before: rows.length < limit ? null : (rows[rows.length - 1]?.startedAt ?? null),
    }
  }

  return {
    getHealth: health,
    getHyperpureHealth: hyperpureHealth,
    listEvents: events,
    listRuns: runs,

    async countNeedsOwner(options = {}) {
      /*
       * Counted across every outlet the caller reaches, not the one in view.
       *
       * The badge sits on a navigation tab: a week that would not reconcile at the
       * other outlet, appearing only once that outlet was selected, would be a badge
       * that hides at exactly the moment it is worth having.
       */
      const [outlets, disputed] = await Promise.all([
        client.from('outlet_channel_sync').select('outlet_id').eq('channel', channel),
        client
          .from('aggregator_cycle_reconciliations')
          .select('outlet_id')
          .eq('channel', channel)
          .eq('outcome', 'disputed')
          .is('accepted_at', null),
      ])

      if (outlets.error) throw outlets.error
      if (disputed.error) throw disputed.error
      const issues = new Set<string>()

      const counts = new Map<string, number>()
      // Why, beside how many, from the same reads (attention-alerts-say-what-and-how-urgent, D4).
      const reasons = new Map<string, DeliveryReason[]>()
      for (const outlet of outlets.data ?? []) {
        counts.set(outlet.outlet_id, 0)
        reasons.set(outlet.outlet_id, [])
      }
      const bump = (outletId: string) => counts.set(outletId, (counts.get(outletId) ?? 0) + 1)
      const because = (outletId: string, reason: DeliveryReason) =>
        reasons.set(outletId, [...(reasons.get(outletId) ?? []), reason])

      const disputedAt = new Map<string, number>()
      for (const row of disputed.data ?? []) {
        bump(row.outlet_id)
        disputedAt.set(row.outlet_id, (disputedAt.get(row.outlet_id) ?? 0) + 1)
      }

      // Duplicates are per outlet and need the same pairing the page does, so they are
      // asked for through it rather than reimplemented — one rule, one answer.
      await Promise.all(
        [...counts.keys()].map(async (outletId) => {
          const [rows, state] = await Promise.all([events(outletId), health(outletId, options)])
          const now = Date.now()
          const reason = integrationReason(state, now)
          // A sign-in in its last five days is the same one issue a lapse is (#88,
          // design D4), and only with the gate on. integrationNeedsAttention is
          // shared with Swiggy and Hyperpure, so the OR lives here, not in it.
          const due = options.signInDue === true ? signInDue({ ...state, channel }, now) : null
          if (reason !== null) {
            issues.add(outletId)
            bump(outletId)
            because(outletId, {
              kind: reason,
              since: reason === 'signed-out' ? lapsedSince(rows) : null,
            })
          } else if (due !== null) {
            issues.add(outletId)
            bump(outletId)
            because(outletId, { kind: 'sign-in-due', daysLeft: due.daysLeft })
          }
          const disputedHere = disputedAt.get(outletId) ?? 0
          if (disputedHere > 0) because(outletId, { kind: 'week-disputed', count: disputedHere })
          const duplicates = rows.filter(
            (row) => row.event.kind === 'possible-duplicate-expense' && row.resolvedAt === null,
          ).length
          if (duplicates > 0) {
            counts.set(outletId, (counts.get(outletId) ?? 0) + duplicates)
            because(outletId, { kind: 'possible-duplicate', count: duplicates })
          }
        }),
      )

      return [...counts].map(([outletId, needing]) => ({
        outletId,
        needing,
        integrationIssue: issues.has(outletId),
        reasons: reasons.get(outletId) ?? [],
      }))
    },

    async requestRun(outletId) {
      await call({ outlet_id: outletId, channel, mode: 'sync' }, 'request-aggregator-sync')
    },

    async requestReconnect(outletId, requestedChannel = channel, options = {}) {
      // The body carries the ladder's verdict: `dispatched` (a runner is on it)
      // or `still_signed_in` (the probe found both channels alive). Anything
      // else — already running, not configured, probe failed — is an error the
      // surface reports as its own did-not-go-through, and the next health read
      // shows what is actually true.
      const { data, error } = await client.functions.invoke('request-aggregator-sync', {
        body: {
          outlet_id: outletId,
          channel: requestedChannel,
          mode: 'reconnect',
          // Only a due card's Sign in again sends it, so every other reconnect's
          // body is byte for byte what it was before #88.
          ...(options.early === true ? { early: true } : {}),
        },
      })
      if (error) throw new Error('request-aggregator-sync did not go through')
      const outcome = (data as { outcome?: string } | null)?.outcome
      return outcome === 'still_signed_in'
        ? { outcome: 'still_signed_in' }
        : { outcome: 'dispatched' }
    },

    async answerOneTimePassword(_outletId, code) {
      // The code goes nowhere else. Not logged, not held, not put in a URL: it is
      // handed over and this adapter keeps nothing.
      await call({ channel, code }, 'answer-aggregator-otp')
    },

    async recheckWeek(outletId, _from, _to) {
      // A re-check is an ordinary run. The reader re-reads whole cycles every time, so
      // there is nothing to narrow and nothing gained by pretending otherwise.
      await call({ outlet_id: outletId, channel, mode: 'sync' }, 'request-aggregator-sync')
    },

    async acceptDifference(outletId, from, to) {
      // The acceptance is recorded in the database first: who, when, and the
      // figures the owner saw. It writes nothing else, because the week's
      // per-order figures exist only in a fresh read, so one is started at once,
      // exactly as Re-check does, and that read (and every later one) honours it.
      // This once sent `mode: 'accept'` to the function, which read it as an
      // ordinary sync, so the button never accepted anything
      // (an-accepted-week-is-written).
      const { error } = await client.rpc('accept_aggregator_week', {
        p_outlet_id: outletId,
        p_channel: channel,
        p_cycle_start: from,
        p_cycle_end: to,
      })
      if (error) throw new Error('accept_aggregator_week did not go through')
      await call({ outlet_id: outletId, channel, mode: 'sync' }, 'request-aggregator-sync')
    },

    async markNotDuplicate(outletId, eventId) {
      // The event id is `duplicate-<typed>-<synced>`, the two expenses the signal
      // paired. The decision is remembered against that ordered pair, so the next
      // read excludes it and the owner is not asked again. Neither expense is
      // touched: they are two real purchases, and both belong in the ledger.
      const match = eventId.match(/^duplicate-([0-9a-f-]{36})-([0-9a-f-]{36})$/)
      if (!match) {
        throw new Error(`That is not a duplicate flag this surface can dismiss (${eventId}).`)
      }
      const expenseA = match[1] ?? ''
      const expenseB = match[2] ?? ''
      const { data: session } = await client.auth.getUser()
      const { error } = await client.from('aggregator_dismissed_duplicates').insert({
        outlet_id: outletId,
        expense_a: expenseA,
        expense_b: expenseB,
        dismissed_by: session.user?.id ?? '',
      })
      // A pair dismissed twice is already remembered, which is success, not an error.
      if (error && error.code !== '23505') {
        throw new Error('That did not go through')
      }
    },

    async uploadStatement(file) {
      // The bytes go to the one parser both callers share; the outlets it writes
      // for are re-derived server-side from the caller's own session, never sent.
      const { data, error } = await client.functions.invoke('parse-operator-statement', {
        body: { file_base64: file.base64, filename: file.filename, confirmed: file.confirmed },
      })
      if (error) {
        // The function speaks a small vocabulary of refusals; the surface only
        // needs to distinguish "this file is wrong" from "that did not go
        // through", and the former is worth showing verbatim.
        throw new Error((await refusalReason(error)) ?? 'That upload did not go through')
      }
      const result = data as {
        kind: StatementUploadResult['kind']
        results: Record<string, unknown>[]
      }
      return {
        kind: result.kind,
        wrote: result.results.map((r) => describeUpload(result.kind, r, channel)),
      }
    },
  }
}

/**
 * The same reads, pointed at the Swiggy channel.
 *
 * Nothing about Swiggy's figures is a different shape from Zomato's: runs,
 * reconciliations and channel days answer the same questions, so the variant
 * threads through every outlet-scoped query, credential health check and
 * action body rather than forking a second adapter a future change would have
 * to keep in step. A Swiggy tab can therefore never read - or ask to repair -
 * another channel's rows; the Hyperpure sub-health stays a Zomato-variant
 * fact, and the Swiggy surface does not render it.
 */
export function createSupabaseSwiggySyncAdapter(
  client: SupabaseClient<Database>,
): AggregatorSyncAdapter {
  return createSupabaseAggregatorSyncAdapter(client, { channel: 'swiggy' })
}
