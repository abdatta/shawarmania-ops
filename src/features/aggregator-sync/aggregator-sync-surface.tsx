import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LoadingBlock } from '@/components/ui/loading'
import { Toast, useToast } from '@/components/ui/toast'
import type {
  AggregatorSyncEventRow,
  AggregatorSyncHealth,
  HyperpureHealth,
} from '@/data-access/adapters'

import { readingWorked } from '@/domain/delivery-attention'
import { readSignIn, type SignInView } from '@/domain/sign-in-progress'
import { signInDue, signInDueTitle } from '@/domain/zomato-sign-in'
import { useChangeGate } from '@/change-gates/context'
import { attentionChanged } from '@/features/attention/attention'
import { cn } from '@/lib/cn'
import { RUNNING_SYNC_CHECK_MS } from '@/lib/freshness'

import type { AggregatorChannelConfig } from './channel-config'
import { needsOwner } from './needs-you-count'
import { RunHistory } from './run-history'
import { SignedBackIn, SignInProgress } from './sign-in-progress'
import { hasGoneQuiet, readAgainAfterHours, readsPerDayPhrase, whenItRan } from './when'
import { SyncEventRow } from './sync-event-row'

/**
 * What a restaurant channel's sync has done, and the two things the owner can
 * do about it.
 *
 * **A row here is something that happened, not a time the job ran.** The sync
 * runs several times a day against every outlet, which is hundreds of runs a
 * month of which nearly all change nothing. (How many exactly is the runner's to
 * report, not this file's to claim — see `when.ts`.) A row per run would bury the
 * two that matter inside a hundred and eighteen that say "nothing", and a log
 * nobody reads is the same as no log. The line at the top carries "it ran, it
 * was fine"; the list carries only what moved.
 *
 * One implementation serves every restaurant channel through its
 * {@link AggregatorChannelConfig}: the questions are the same — what was read,
 * what moved, what wants a decision, how do I sign back in — and only the
 * portal answering them differs. What genuinely differs beyond wording is
 * Hyperpure: it rides Zomato's login, so only Zomato's page carries its health
 * line and their shared repair ladder. Swiggy owns its session outright, so
 * nothing here can render or repair another channel on its behalf.
 *
 * **Nothing on this page can make a discrepancy disappear.** A week that will
 * not reconcile offers checking again and accepting the gap on the record. There
 * is no button that writes the figures and says nothing, because that is the one
 * outcome the whole capability exists to prevent.
 */

/**
 * Whether reading again could tell the owner anything new, in hours.
 *
 * Two conditions withhold the button and they are different in kind [owner,
 * 2026-08-18]. A run in progress is about correctness, and is handled at the
 * button: two readers would race for one session, and the sliding idle window
 * means the loser can invalidate the winner's token. A SUCCESSFUL run in the
 * last six hours is this one, and it is about not offering a control whose only
 * effect is to make somebody wait for figures they already have.
 *
 * A FAILED run does not count. Pressing this after a failure is exactly the point,
 * and a six-hour lockout on a lapsed session would leave the owner staring at a
 * disabled button on the one screen built to fix it.
 */
export function readAgainInHours(health: AggregatorSyncHealth, now = Date.now()): number | null {
  if (health.lastOutcome !== 'ok' || !health.lastRunAt) return null
  // One read interval, from the cadence the runner reported — not a constant six
  // beside it. Six was one interval while the readers ran four times a day and
  // silently became half of one when they did not.
  const window = readAgainAfterHours(health.readsPerDay)
  const since = (now - new Date(health.lastRunAt).getTime()) / 3_600_000
  if (!Number.isFinite(since) || since >= window) return null
  return Math.max(1, Math.ceil(window - since))
}

/**
 * The word a channel's health line shows, and whether it is a fault.
 *
 * **Exported for the same reason `readAgainInHours` is: the precedence is the
 * part worth testing, and a chain of ternaries inside a component is the part
 * hardest to reach.** Ordered most specific first.
 *
 * `Overdue` is the LEAST specific thing on this list and sits second to last
 * deliberately. A channel that is stuck is also, eventually, overdue; letting
 * that win would replace the sentence naming the actual fault with one that
 * merely notes its consequence.
 *
 * Until 2026-09-01 there was no `Overdue` at all: `All quiet` was the word for
 * every `ok`, however old, so a channel that read four minutes ago and one that
 * read four days ago rendered identically and the only difference was a
 * timestamp in the grey line below — which a reader had to convert, compare
 * against a cadence, and disbelieve the green word above. Every failure that
 * posts nothing at all lands here: a disabled workflow, a job that dies before
 * it can report, a cold Vault, a repository out of Actions minutes.
 */
export function channelHealthWord(
  health: AggregatorSyncHealth,
  now = Date.now(),
): readonly [string, boolean] {
  if (health.running) return ['Reading', false] as const
  if (health.lastOutcome === null) return ['Never run', false] as const
  // The line answers whether the reads are working [owner, 2026-11-12]. A run
  // that read fine but found a week that would not add up is working; that
  // week asks on its own row in Needs you.
  if (!readingWorked(health.lastOutcome)) return ['Stuck', true] as const
  // A channel not switched on here has no schedule to be late against.
  if (health.syncedFrom && hasGoneQuiet(health.lastRunAt, health.readsPerDay, now)) {
    return ['Overdue', true] as const
  }
  return ['All quiet', false] as const
}

/**
 * The same question for Hyperpure, which picks its word from a different chain.
 *
 * It rides Zomato's login but files its own runs, so it can fall silent on its
 * own and needs its own overdue clause rather than inheriting Zomato's verdict.
 * A lapsed session still outranks everything below it, because that is the one
 * state on this line the owner can fix themselves.
 */
export function hyperpureHealthWord(
  health: HyperpureHealth,
  now = Date.now(),
): readonly [string, boolean] {
  if (health.running) return ['Reading', false] as const
  if (!health.hasSession || health.lastOutcome === 'session_lapsed') {
    return ['Session ended', true] as const
  }
  if (health.lastOutcome === 'shape_changed') return ['Stuck', true] as const
  if (health.lastOutcome === null) return ['Never run', false] as const
  if (hasGoneQuiet(health.lastRunAt, health.readsPerDay, now)) return ['Overdue', true] as const
  return ['All quiet', false] as const
}

export function AggregatorSyncSurface({
  config,
  heading,
  channelSwitch,
  outletId,
  outletSelector,
}: {
  config: AggregatorChannelConfig
  /**
   * The word at the top of the page. Defaults to the channel's own.
   *
   * The Delivery container overrides it, because the switch directly below
   * already names the channel and a header repeating it is a wasted line on a
   * phone — two rows of controls sit between the title and the first figure as
   * it is.
   */
  heading?: string
  /**
   * Which channel this screen is about, rendered directly under the header.
   *
   * Above the loading block rather than inside the loaded body, so switching
   * channels moves the selection immediately and the panel beneath it fills in
   * afterwards. A switch that disappeared while its own channel loaded would be
   * a control that cannot be used twice in a row.
   */
  channelSwitch?: ReactNode
  /**
   * Which outlet this is about, chosen by the container above.
   *
   * **The scope is not this component's**, since #48 gave the surface two
   * controls that have to agree: the outlet chips and the channel switch nest,
   * and a component that owned one of them while the container owned the other
   * could not make their arithmetic line up. Null while the outlets load.
   */
  outletId: string | null
  /** The chips themselves, rendered in this surface's header. */
  outletSelector: ReactNode
}) {
  const adapter = config.adapter
  const { pathname } = useLocation()
  // #88: a Zomato sign-in in its last five days asks to be renewed. Off, the
  // health read and every card below are exactly as before the change.
  const signInDueOn = useChangeGate('zomato-sign-in-due')

  // Each chip carries its own outlet's waiting work, from the same read the tab
  // badge uses. Without it the tab says three, the page shows one, and the other
  // two are somewhere the reader has to go looking for by switching outlets and
  // hoping.
  const [health, setHealth] = useState<AggregatorSyncHealth | null>(null)
  const [hyperpure, setHyperpure] = useState<HyperpureHealth | null>(null)
  const [events, setEvents] = useState<AggregatorSyncEventRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  /*
   * The clock a sign-in is judged against (#46): whether a stage has gone quiet,
   * and how long the code has left. Held in state for the same reason as
   * `readAgainIn` below — reading a clock during render is impure — and moved on
   * by every read, and by a one-second tick while a sign-in is live.
   */
  const [now, setNow] = useState(() => Date.now())
  /**
   * How many codes had been refused when the owner last sent one, or null.
   *
   * While that count still stands the code is with the runner, so the field
   * steps aside for "OTP sent" instead of inviting a second code for the same
   * attempt. A refusal raises the count and brings the field back.
   */
  const [codeSentAt, setCodeSentAt] = useState<number | null>(null)
  /*
   * Hours until reading again could say anything new, or null if it could now.
   *
   * Held in state rather than derived at render, because deciding it needs the
   * current time and reading a clock during render is impure: two renders of the
   * same data would disagree, and React is entitled to render whenever it likes.
   */
  const [readAgainIn, setReadAgainIn] = useState<number | null>(null)
  /**
   * Bumped when a run finishes or the owner does something, so the history
   * re-reads from its first page.
   *
   * Deliberately not tied to `refresh`, which polls every 700ms while a run is
   * going: a list that reset itself twice a second would be unscrollable while
   * anything was happening. The two moments the history can actually have
   * changed are a run ending and an action landing.
   */
  const [historyKey, setHistoryKey] = useState(0)
  const historyChanged = useCallback(() => setHistoryKey((key) => key + 1), [])

  /**
   * When this channel's reconnect was dispatched, or null.
   *
   * Set the moment a dispatch is confirmed, then resolved against what a newer
   * run reports. Held as a ref rather than state: nothing renders from the tap
   * itself — verdicts render, derived against this timestamp in the refresh
   * chain below.
   */
  const reconnectAskedAtRef = useRef<number | null>(null)
  /**
   * Whether a VERDICT (a run newer than the tap) has confirmed the repair did
   * not follow — distinct from a mere tap, which proves nothing yet.
   */
  const [halfFailure, setHalfFailure] = useState(false)

  // Written as a promise chain rather than an awaited async call, matching the
  // ledger surface beside it: state set inside a `then` is set after the render
  // that started it, which is what keeps this out of the cascading-render
  // pattern the lint rule watches for.
  const refresh = useCallback(() => {
    if (!outletId) return Promise.resolve()
    return Promise.all([
      signInDueOn ? adapter.getHealth(outletId, { signInDue: true }) : adapter.getHealth(outletId),
      adapter.listEvents(outletId),
      // Account-level Hyperpure health exists for the Zomato variant alone; the
      // Swiggy surface never reads another channel's state at all.
      config.showsHyperpure ? adapter.getHyperpureHealth() : Promise.resolve(null),
    ])
      .then(([nextHealth, nextEvents, nextHyperpure]) => {
        setNow(Date.now())
        setHealth(nextHealth)
        setEvents(nextEvents)
        setHyperpure(nextHyperpure)
        setReadAgainIn(readAgainInHours(nextHealth))
        const askedAt = reconnectAskedAtRef.current
        if (askedAt !== null && nextHealth.lastRunAt && !nextHealth.running) {
          const ranAfterTap = new Date(nextHealth.lastRunAt).getTime() >= askedAt
          const healed = ranAfterTap && nextHealth.lastOutcome !== 'session_lapsed' ? askedAt : null
          if (healed !== null) reconnectAskedAtRef.current = null
        }
        if (!config.showsHyperpure) return
        setHalfFailure(() => {
          if (reconnectAskedAtRef.current === null) return false
          const askedAt = reconnectAskedAtRef.current
          if (!nextHyperpure || nextHyperpure.running) return false
          if (!nextHyperpure.lastRunAt) return false
          if (new Date(nextHyperpure.lastRunAt).getTime() < askedAt) return false
          return !nextHyperpure.hasSession || nextHyperpure.lastOutcome === 'session_lapsed'
        })
      })
      .catch(() => {
        setError('Could not read the sync. Try again in a moment.')
      })
  }, [adapter, config.showsHyperpure, outletId, signInDueOn])

  useEffect(() => {
    void refresh()
  }, [refresh])

  /**
   * While a run is going, ask again.
   *
   * The surface follows the run rather than the request that started it: asking
   * for a run succeeds within a moment, long before the reader has read
   * anything, so a screen that settled on the request would report a finished
   * sync about a job that had not begun.
   */
  const wasRunning = useRef(false)
  // A run takes tens of seconds; three seconds between checks is as soon as
  // anybody notices it finish (the-app-asks-the-server-less, D7).
  useEffect(() => {
    // On the Zomato side a capture-only repair never touches the Zomato run
    // rows, so following the surface means watching EITHER channel's running
    // state there. Swiggy has no child to tow, so its own flag is the whole
    // story.
    const anyRunning =
      (health?.running ?? false) || (config.showsHyperpure ? (hyperpure?.running ?? false) : false)
    if (!anyRunning) {
      // A run that has just finished is the moment the work it did becomes
      // visible, and the tab's badge is somewhere else on the screen. Nudging
      // when the action was *asked for* would be too early: asking succeeds
      // immediately and the reader has not read anything yet.
      if (wasRunning.current) {
        wasRunning.current = false
        attentionChanged()
        // A run that just finished is a new line at the top of the history, and
        // the one it replaces read as under way.
        historyChanged()
      }
      return
    }
    wasRunning.current = true
    const timer = setInterval(() => {
      void refresh().catch(() => undefined)
    }, RUNNING_SYNC_CHECK_MS)
    return () => clearInterval(timer)
  }, [health?.running, hyperpure?.running, refresh, config.showsHyperpure, historyChanged])

  const act = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await refresh()
      // Tell the tab's badge to re-read. Resolving the last week that would
      // not reconcile should take the number away, and the number is on the
      // other side of the screen from the button that cleared it.
      attentionChanged()
      historyChanged()
    } catch {
      setError('That did not go through. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (event: FormEvent) => {
    event.preventDefault()
    if (!outletId || code.trim() === '') return
    const entered = code
    const refusedSoFar = health?.codeAttempts ?? 0
    // Cleared before it is sent, and never put in a URL or a log. It is a
    // credential passing through, and it should live on this screen for as
    // little time as possible.
    setCode('')
    await act(() =>
      adapter.answerOneTimePassword(outletId, entered).then(() => setCodeSentAt(refusedSoFar)),
    )
  }

  const [uploadWrote, setUploadWrote] = useState<readonly string[] | null>(null)

  /**
   * The disaster-recovery upload: a file supplied by hand when the reader cannot run.
   *
   * It does not go through `act`, because its failure is worth showing in the
   * file's own words — "this matches no known statement shape" is actionable in a
   * way "that did not go through" is not — and its success is a per-outlet list
   * rather than a silent refresh. The file is read to base64 and handed to the
   * one parser every caller shares.
   */
  const onUpload = async (file: File) => {
    // Uploading parses and writes server-side, so it needs a connection. Said
    // outright rather than left to fail as a timeout, and it does not queue: a
    // statement is a deliberate recovery act, not something to replay silently
    // later against figures that may have moved in between.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError('Uploading a statement needs a connection. Try again once you are back online.')
      return
    }
    setBusy(true)
    setError(null)
    setUploadWrote(null)
    try {
      const base64 = await fileToBase64(file)
      const result = await adapter.uploadStatement({ filename: file.name, base64 })
      setUploadWrote(result.wrote)
      await refresh()
      attentionChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That upload did not go through.')
    } finally {
      setBusy(false)
    }
  }

  /**
   * Where a day lives in the ledger.
   *
   * Derived from this page's own address rather than hard-coded, because the
   * role segment differs per shell and demo mode carries the persona in the URL:
   * a fixed path would walk the reader into somebody else's shell mid-flow. The
   * outlet needs no parameter, since the ledger reads the same remembered scope
   * this page is already set to.
   */
  const ledgerDayLink = (businessDate: string) =>
    `${pathname.replace(new RegExp(`${config.pathSegment}$`), '')}?date=${businessDate}`

  /** Nothing may be started while something is running. */
  const acting =
    busy ||
    (health?.running ?? false) ||
    (config.showsHyperpure ? (hyperpure?.running ?? false) : false)

  /*
   * An OTP request past its own expiry is not waiting for anything, even while
   * its row is still open: a run that died after a refused OTP reopened it and
   * nobody closed it, and the old OTP card stood on the page for hours asking
   * for an OTP no run would read (2026-11-04). The next request sweeps it.
   */
  const asked = health?.awaitingOneTimePassword ?? null
  const waiting = asked && new Date(asked.expiresAt).getTime() > now ? asked : null
  /** Where a full sign-in has got to, judged against the clock (#46). */
  const recordedSignIn: SignInView = health
    ? readSignIn(health.signIn, now, health.lastRunAt)
    : { kind: 'none' }
  /*
   * An OTP that is genuinely wanted is always asked for in the steps, never
   * anywhere else. The stage is written best effort, so a run can be waiting
   * at the mailbox with no live stage recorded; then the steps stand at
   * "Waiting for your OTP" on the strength of the request alone. This replaced
   * a separate OTP card kept for that case, which came back on its own when a
   * stale request outlived its sign-in (owner, 2026-11-04): one screen asks for
   * an OTP, and only while one is wanted.
   */
  const signIn: SignInView =
    waiting && recordedSignIn.kind !== 'live'
      ? { kind: 'live', stage: 'waiting_for_code' }
      : recordedSignIn
  /*
   * A live sign-in locks this page (#46): its steps sit over the page, which
   * takes no input until they end, while the rest of the app stays reachable.
   * Nothing about the lock lives in the page — it is read from the recorded
   * stage — so a refresh, a second phone or a return from another page finds it
   * exactly where the sign-in is. One this page watched to the end stays up
   * with every step ticked until the owner says Done — even after the read it
   * starts has overtaken it; one that finished while nobody watched is the
   * one-line Signed back in below.
   */
  const [watched, setWatched] = useState<'live' | 'done' | null>(null)
  const nextWatched =
    signIn.kind === 'live'
      ? 'live'
      : signIn.kind === 'done' && watched !== null
        ? 'done'
        : signIn.kind === 'none' && watched === 'done'
          ? 'done'
          : null
  if (nextWatched !== watched) setWatched(nextWatched)
  /*
   * The tap answers at once. Starting a sign-in waits on GitHub accepting the
   * job before the server records its first stage — two or three seconds in
   * which the page looked frozen — so a Reconnect that will sign in shows the
   * first stage while it is asked for. A reconnect that turns out to need no
   * sign-in, or fails, drops it when the answer comes back.
   */
  const [startingSignIn, setStartingSignIn] = useState(false)
  const lockView: Extract<SignInView, { kind: 'live' | 'done' }> | null =
    signIn.kind === 'live'
      ? signIn
      : nextWatched === 'done'
        ? { kind: 'done', at: signIn.kind === 'done' ? signIn.at : '' }
        : startingSignIn
          ? { kind: 'live', stage: 'starting' }
          : null
  /*
   * How a sign-in this page watched ended, said as a toast (owner,
   * 2026-11-04): the steps hold the page while it runs, and the end — signed
   * back in, stopped, gone quiet — should not depend on looking at the right
   * card at the right moment.
   */
  const toast = useToast()
  const showToast = toast.show
  // Remembered across the in-between reads (a refresh can pass through none),
  // and spent on the toast, so one sign-in ends in one toast.
  const watchedLive = useRef(false)
  useEffect(() => {
    if (signIn.kind === 'live') {
      watchedLive.current = true
      return
    }
    if (!watchedLive.current || signIn.kind === 'none') return
    watchedLive.current = false
    if (signIn.kind === 'done') showToast({ text: `Signed back in to ${config.label}` })
    else if (signIn.kind === 'stopped') {
      showToast({ text: `The ${config.label} sign-in stopped`, tone: 'warning' })
    } else {
      showToast({ text: `The ${config.label} sign-in went quiet`, tone: 'warning' })
    }
  }, [signIn.kind, config.label, showToast])
  // Quiet and stopped are not under way, so they do not lock: they say so in
  // Needs you, with Reconnect beside them.
  const showsSignIn = signIn.kind === 'quiet' || signIn.kind === 'stopped'
  const codeSent =
    codeSentAt !== null &&
    signIn.kind === 'live' &&
    signIn.stage === 'waiting_for_code' &&
    (health?.codeAttempts ?? 0) === codeSentAt
  const actionable = events?.filter((row) => needsOwner(row)) ?? []
  /**
   * Resolved rows that record a DECISION rather than a write.
   *
   * The history below covers everything a run did. These two are the rows a run
   * cannot reproduce, because the run is not what settled them — the owner is.
   */
  const decided =
    events?.filter(
      (row) =>
        row.resolvedAt !== null &&
        (row.event.kind === 'possible-duplicate-expense' || row.event.kind === 'week-disputed'),
    ) ?? []

  /**
   * Who is signed out, collapsed into ONE repair per family.
   *
   * On the Zomato side a lapse arrives as event rows and the Hyperpure line —
   * two vocabularies for what is usually one problem, since a dead parent takes
   * the child with it; when both are out the owner gets one card and one
   * button. Swiggy answers to itself alone: its lapsed card dispatches Swiggy's
   * own login, and no code typed for Swiggy can ever close another channel's
   * request or the reverse.
   */
  const missingConfiguredSwiggySession =
    config.channel === 'swiggy' &&
    health !== null &&
    !health.running &&
    health.syncedFrom !== null &&
    !health.hasSession
  // A sign-in that finished after the last read means the channel is back, even
  // though that read's own outcome still says it lapsed: the next read will say
  // so, and until it does the card must not invite a second sign-in (#46, D7).
  const channelLapsed =
    signIn.kind !== 'done' &&
    (missingConfiguredSwiggySession ||
      health?.lastOutcome === 'session_lapsed' ||
      (actionable.some((row) => row.event.kind === 'session-lapsed') ?? false))
  const hyperpureLapsed =
    config.showsHyperpure &&
    hyperpure !== null &&
    (!hyperpure.hasSession || hyperpure.lastOutcome === 'session_lapsed') &&
    !hyperpure.running
  const reconnectCopy = reconnectCardCopy(config, channelLapsed, hyperpureLapsed, halfFailure)
  /*
   * A Zomato sign-in in its last five days (#88, design D5). Only while nothing
   * is signed out (a lapse has its own card, which always wins) and no sign-in
   * is on screen (its stages, or its quiet or stopped card with Reconnect, say
   * what is happening). The badge counts the same thing from the same rule.
   */
  const due =
    signInDueOn && reconnectCopy === null && !showsSignIn && health !== null
      ? signInDue({ ...health, channel: config.channel }, now)
      : null
  const dueCopy = due
    ? {
        title: signInDueTitle(due.daysLeft),
        body: 'Sign in now and the reads carry on.',
        action: 'Sign in again',
        testId: 'sign-in-due-zomato',
      }
    : null
  // The card carries the action, so the event row that would duplicate it steps
  // aside while the card is up; it resolves itself once the sign-in lands.
  // So does a sign-in on screen (#46): live, it is the repair under way; done,
  // the lapse it answers is over even though no read has said so yet.
  const actionableCovered = actionable.filter(
    (row) =>
      !((reconnectCopy !== null || signIn.kind !== 'none') && row.event.kind === 'session-lapsed'),
  )

  /*
   * A login is worth watching while a repair card is on screen.
   *
   * The full-login rung does all its work before anything lands in
   * `aggregator_sync_runs`, so neither channel's running flag rises while the
   * robot boots — and without a watch the code card would appear only whenever
   * somebody happened to reload. Keyed to the repair state, the watch survives
   * navigation and refreshes, and stops the moment both lines go quiet.
   */
  const watchForLogin = reconnectCopy !== null || waiting !== null || signIn.kind === 'live'
  // While a sign-in is live the watch keeps the running-read pace, so a stage
  // reaches the screen within three seconds of being recorded (#46); otherwise
  // the steadier five seconds that only has to catch a mailbox opening.
  const watchEvery = signIn.kind === 'live' ? RUNNING_SYNC_CHECK_MS : 5_000
  useEffect(() => {
    if (!watchForLogin) return
    const timer = setInterval(() => {
      void refresh().catch(() => undefined)
    }, watchEvery)
    return () => clearInterval(timer)
  }, [watchForLogin, watchEvery, refresh])

  /*
   * A live sign-in's clock: the code's countdown, and the moment a stage that
   * stopped moving is called quiet. Only the clock — the reads stay on the
   * five-second watch above, so this adds no request.
   */
  const ticking = signIn.kind === 'live'
  useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [ticking])

  /*
   * A finished sign-in reads straight away (#46, D7).
   *
   * The owner reconnected to get their figures, and the next scheduled read can
   * be hours off. Once per finished sign-in, keyed on when it finished, so a
   * re-render or a remount cannot ask twice; and quietly, because a refused ask
   * (one already running, say) changes nothing the screen is showing.
   */
  const readAfterSignIn = useRef<string | null>(null)
  const finishedAt = signIn.kind === 'done' ? signIn.at : null
  useEffect(() => {
    if (!finishedAt || !outletId || readAfterSignIn.current === finishedAt) return
    if (health?.running || !health?.syncedFrom) return
    readAfterSignIn.current = finishedAt
    void adapter
      .requestRun(outletId)
      .then(() => refresh())
      .catch(() => undefined)
  }, [finishedAt, outletId, health?.running, health?.syncedFrom, adapter, refresh])

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        scope={outletSelector}
        title={heading ?? config.title}
        subtitle={config.subtitle}
      />

      {channelSwitch}

      {error && (
        <p className="mb-4 rounded-md border border-danger/40 bg-danger/5 p-3 text-sm text-content">
          {error}
        </p>
      )}

      {!health || !events ? (
        <LoadingBlock label="Reading the sync" />
      ) : (
        <div className={cn('relative', lockView && 'min-h-[34rem]')}>
          <div className="space-y-4" inert={lockView !== null}>
            <HealthLine
              config={config}
              health={health}
              busy={acting}
              readAgainIn={readAgainIn}
              onRun={() => act(() => adapter.requestRun(outletId!))}
            />

            {config.showsHyperpure && hyperpure && (
              <HyperpureHealthLine health={hyperpure} halfFailed={halfFailure} />
            )}

            <UploadStatement
              config={config}
              busy={acting}
              wrote={uploadWrote}
              onUpload={onUpload}
            />

            {signIn.kind === 'done' && <SignedBackIn config={config} reading={health.running} />}

            {(reconnectCopy !== null ||
              dueCopy !== null ||
              showsSignIn ||
              actionableCovered.length > 0) && (
              <section className="space-y-2">
                <h2 className="text-xs font-medium uppercase tracking-wide text-content-muted">
                  Needs you
                </h2>
                {/*
                A live sign-in is told over the page (below), so its lapsed card
                steps aside; one that went quiet or stopped is told here, with
                Reconnect beside it.
              */}
                {showsSignIn ? (
                  <SignInProgress
                    config={config}
                    view={signIn}
                    waiting={waiting}
                    codeAttempts={health.codeAttempts}
                    codeSent={codeSent}
                    code={code}
                    now={now}
                    busy={busy}
                    onCode={setCode}
                    onSubmitCode={submitCode}
                    onReconnect={onReconnect}
                  />
                ) : reconnectCopy !== null ? (
                  signIn.kind !== 'live' && (
                    <ReconnectCard copy={reconnectCopy} busy={acting} onReconnect={onReconnect} />
                  )
                ) : (
                  dueCopy !== null &&
                  signIn.kind !== 'live' && (
                    <ReconnectCard copy={dueCopy} busy={acting} onReconnect={onSignInAgain} />
                  )
                )}
                {actionableCovered.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
              </section>
            )}

            {/*
            The decisions the owner has already taken.

            The merged derived list retired into two halves: anything still
            unresolved is above in Needs you, and the runs are below. A dismissed
            duplicate pair and an accepted difference are neither — they are
            decisions, and they must not simply vanish when the list that carried
            them does. They are the only rows here a run cannot reproduce: a run
            says what it wrote, and these say what a person concluded about it.

            Only the two that were decided. A settled week and a revised day
            were also resolved rows, and both are now runs that say what moved
            and by how much, so listing them here as well would be the same fact
            twice under two headings.
          */}
            {decided.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-medium uppercase tracking-wide text-content-muted">
                  What you decided
                </h2>
                {decided.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
              </section>
            )}

            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wide text-content-muted">
                What has happened
              </h2>
              {/*
              Keyed, so switching channel or outlet — or a run finishing — gives
              a fresh list rather than one that has to unpick itself. A history
              that could outlive its own subject is a history that can splice two
              of them together.
            */}
              <RunHistory
                key={`${config.channel}:${outletId}:${historyKey}`}
                adapter={adapter}
                outletId={outletId!}
                channelLabel={config.label}
              />
            </section>
          </div>

          {lockView && (
            <div
              className="absolute inset-0 bg-canvas/75 backdrop-blur-[2px]"
              data-testid={`${config.testIdPrefix}-sign-in-lock`}
            >
              {/*
                Sticky, so the steps stay in view however far the page was
                scrolled. The layer takes no z-index: the app's fixed navigation
                comes later in the document, paints above it and stays tappable.
              */}
              <div className="sticky top-4">
                <SignInProgress
                  className="rounded-xl shadow-lg"
                  config={config}
                  view={lockView}
                  waiting={waiting}
                  codeAttempts={health.codeAttempts}
                  codeSent={codeSent}
                  code={code}
                  now={now}
                  busy={busy}
                  onCode={setCode}
                  onSubmitCode={submitCode}
                  onReconnect={onReconnect}
                  onDone={() => setWatched(null)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <Toast toast={toast.current} testId={`${config.testIdPrefix}-sign-in-toast`} />
    </div>
  )

  function onReconnect() {
    // Only a channel that is signed out signs in; Hyperpure alone repairs
    // quietly and shows no stages.
    const signsIn =
      reconnectCopy?.channel === 'zomato' ||
      reconnectCopy?.channel === 'swiggy' ||
      signIn.kind === 'quiet' ||
      signIn.kind === 'stopped'
    if (signsIn) setStartingSignIn(true)
    void act(() =>
      adapter
        // A quiet or stopped sign-in offers Reconnect even where no lapsed card
        // would, so it falls back to this page's own channel.
        .requestReconnect(outletId!, reconnectCopy?.channel ?? config.channel)
        .then((result) => {
          if (result.outcome === 'dispatched') {
            reconnectAskedAtRef.current = Date.now()
            setHalfFailure(false)
          }
        })
        .then(() => undefined),
    ).finally(() => setStartingSignIn(false))
  }

  /**
   * Sign in again (#88): the full Zomato sign-in on a session that still
   * answers, so a new thirty days starts before the old one ends. The server
   * still probes and refuses it while the gate is off; everything after the
   * dispatch (the stages, the code field, the Hyperpure hop, the read on Done)
   * is the same path a Reconnect after a lapse takes.
   */
  function onSignInAgain() {
    setStartingSignIn(true)
    void act(() =>
      adapter
        .requestReconnect(outletId!, 'zomato', { early: true })
        .then((result) => {
          if (result.outcome === 'dispatched') {
            reconnectAskedAtRef.current = Date.now()
            setHalfFailure(false)
          }
        })
        .then(() => undefined),
    ).finally(() => setStartingSignIn(false))
  }

  function Row({ row }: { row: AggregatorSyncEventRow }) {
    return (
      <SyncEventRow
        row={row}
        channelLabel={config.label}
        busy={acting}
        onRecheck={(from, to) => void act(() => adapter.recheckWeek(outletId!, from, to))}
        onAccept={(from, to) => void act(() => adapter.acceptDifference(outletId!, from, to))}
        onReconnect={() =>
          void act(() => adapter.requestReconnect(outletId!).then(() => undefined))
        }
        onNotDuplicate={() => void act(() => adapter.markNotDuplicate(outletId!, row.id))}
        ledgerDayLink={ledgerDayLink}
      />
    )
  }
}

/**
 * The reconnect card's words, or null when nothing is signed out.
 *
 * Computed rather than embedded so the shared surface stays ignorant of each
 * channel's family: Zomato tows Hyperpure and collapses two outages into one
 * repair; Swiggy stands alone and says exactly that. `halfFailed` names the
 * moment Zomato came back but the child did not follow — a verdict, never a tap.
 */
function reconnectCardCopy(
  config: AggregatorChannelConfig,
  channelLapsed: boolean,
  hyperpureLapsed: boolean,
  halfFailed: boolean,
): {
  title: string
  body: string
  action: string
  testId: string
  /** Which channel's repair this card dispatches. */
  channel: 'zomato' | 'swiggy' | 'hyperpure'
} | null {
  if (config.channel === 'swiggy') {
    if (!channelLapsed) return null
    return {
      title: config.lapsedTitle,
      body: 'Nothing was written while it was out, so no figure is wrong.',
      action: `Reconnect ${config.label}`,
      testId: `needs-reconnect-${config.testIdPrefix}`,
      channel: 'swiggy',
    }
  }

  if (channelLapsed && hyperpureLapsed) {
    return {
      title: 'Zomato and Hyperpure are signed out',
      body: 'Nothing was written while they were out, so no figure is wrong. One sign-in brings both back.',
      action: 'Reconnect Zomato & Hyperpure',
      testId: 'needs-reconnect-both',
      channel: 'zomato',
    }
  }
  if (hyperpureLapsed) {
    return {
      title: "Hyperpure's session ended",
      body: 'Zomato is still signed in, so this repairs quietly — no OTP needed.',
      action: 'Reconnect Hyperpure',
      testId: 'needs-reconnect-hyperpure',
      channel: 'hyperpure',
    }
  }
  if (channelLapsed) {
    return {
      title: config.lapsedTitle,
      body: halfFailed
        ? 'Signed into Zomato, but Hyperpure didn’t follow — try again.'
        : 'Nothing was written while it was out, so no figure is wrong.',
      action: `Reconnect ${config.label}`,
      testId: `needs-reconnect-${config.testIdPrefix}`,
      channel: 'zomato',
    }
  }
  return null
}

/** One line for every run that changed nothing. */
function HealthLine({
  config,
  health,
  busy,
  readAgainIn,
  onRun,
}: {
  config: AggregatorChannelConfig
  health: AggregatorSyncHealth
  busy: boolean
  readAgainIn: number | null
  onRun: () => void
}) {
  const when = health.lastRunAt ? whenItRan(health.lastRunAt) : null
  const [word, wrong] = channelHealthWord(health)

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
      <div className="flex items-center gap-2.5">
        <div>
          <p className={cn('text-sm font-medium', wrong ? 'text-danger' : 'text-content')}>
            {word}
          </p>
          <p className="text-xs text-content-muted">
            {!health.syncedFrom
              ? `Not switched on here yet`
              : word === 'Overdue'
                ? // What is wrong, then when it was last right. A reader who sees
                  // `Overdue` needs to know a read was MISSED, not merely that one
                  // happened a while ago, which is all a timestamp alone says.
                  `A read was due · last ran ${when}`
                : when
                  ? `${when} · ${readsPerDayPhrase(health.readsPerDay)}`
                  : `Reads ${readsPerDayPhrase(health.readsPerDay)}`}
          </p>
        </div>
      </div>
      <div className="text-right">
        <Button
          variant="secondary"
          onClick={onRun}
          disabled={busy || health.running || readAgainIn !== null}
          data-testid={`${config.testIdPrefix}-read-now`}
        >
          {health.running ? 'Reading…' : 'Read now'}
        </Button>
        {readAgainIn !== null && !health.running && (
          <p
            className="mt-1 text-xs text-content-muted"
            data-testid={`${config.testIdPrefix}-read-now-why`}
          >
            {/*
              Not "just read": the lockout runs for six hours after a SUCCESSFUL
              run, so this sat under a button saying "just" about something that
              happened five hours ago. When it last ran is on the line to the
              left; what this has to say is only when pressing would be worth
              anything again.
            */}
            Ready again in {readAgainIn}h.
          </p>
        )}
      </div>
    </Card>
  )
}

/**
 * Hyperpure's health, beside Zomato's but thinner. Rendered on Zomato's page
 * only — account level, towing child, and never shown where it would be noise.
 */
function HyperpureHealthLine({
  health,
  halfFailed,
}: {
  health: HyperpureHealth
  halfFailed: boolean
}) {
  const when = health.lastRunAt ? whenItRan(health.lastRunAt) : null

  const stale = !health.hasSession || health.lastOutcome === 'session_lapsed'
  const [word, wrong] = hyperpureHealthWord(health)

  let note: string
  if (health.running) {
    note = 'Repairing the session — this can take a few minutes'
  } else if (halfFailed) {
    note = 'Signed into Zomato, but Hyperpure didn’t follow — try again'
  } else if (stale) {
    note = 'Upload the Hyperpure account statement below to bring its figures in'
  } else if (word === 'Stuck') {
    note = 'A statement could not be read — a maintainer has been told'
  } else if (word === 'Overdue') {
    note = `A read was due · last ran ${when}`
  } else {
    note = when
      ? `${when} · ${readsPerDayPhrase(health.readsPerDay)}`
      : `Reads ${readsPerDayPhrase(health.readsPerDay)}`
  }

  return (
    <Card
      className="flex flex-wrap items-center justify-between gap-3 p-3"
      data-testid="hyperpure-health"
    >
      <div>
        <p className={cn('text-sm font-medium', wrong ? 'text-danger' : 'text-content')}>
          Hyperpure · {word}
        </p>
        <p className="text-xs text-content-muted">{note}</p>
      </div>
    </Card>
  )
}

function ReconnectCard({
  copy,
  busy,
  onReconnect,
}: {
  copy: { title: string; body: string; action: string; testId: string }
  busy: boolean
  onReconnect: () => void
}) {
  return (
    <Card className="border-warning/60 bg-warning/5 p-4">
      <h2 className="text-sm font-medium text-content">{copy.title}</h2>
      <p className="mt-1 text-sm text-content-muted">{copy.body}</p>
      {/* The default variant is the alert fill: this is a Needs-you action, and
          Needs-you actions are the loud ones, matching every row below. */}
      <Button disabled={busy} onClick={onReconnect} className="mt-3" data-testid={copy.testId}>
        {copy.action}
      </Button>
    </Card>
  )
}

/** A file's bytes as base64, for handing to the parser through the adapter. */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('That file could not be read.'))
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.readAsDataURL(file)
  })
}

/** The fallback made visible: bring a period in by hand when the reader is blocked. */
function UploadStatement({
  config,
  busy,
  wrote,
  onUpload,
}: {
  config: AggregatorChannelConfig
  busy: boolean
  wrote: readonly string[] | null
  onUpload: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <Card className="p-4" data-testid={`${config.testIdPrefix}-upload-statement`}>
      <h2 className="text-sm font-medium text-content">Upload a statement</h2>
      <p className="mt-1 text-sm text-content-muted">{config.uploadHint}</p>
      <div className="mt-3">
        <input
          ref={inputRef}
          type="file"
          accept={config.uploadAccept}
          className="sr-only"
          aria-label={`Upload a ${config.label} statement file`}
          data-testid={`${config.testIdPrefix}-upload-input`}
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Cleared so the same file can be chosen again after a fix.
            event.target.value = ''
            if (file) onUpload(file)
          }}
        />
        <Button
          variant="secondary"
          disabled={busy}
          data-testid={`${config.testIdPrefix}-upload-choose`}
          onClick={() => inputRef.current?.click()}
        >
          Choose a file
        </Button>
      </div>
      {wrote && wrote.length > 0 && (
        <ul className="mt-3 space-y-1" data-testid={`${config.testIdPrefix}-upload-result`}>
          {wrote.map((line, index) => (
            <li key={index} className="text-sm text-content">
              {line}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
