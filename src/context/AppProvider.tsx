import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import BootScreen from '../components/BootScreen'
import PhoneFrame from '../components/PhoneFrame'
import SignIn from '../screens/SignIn'
import { BACK, usePhoneBack } from '../lib/phoneBack'
import { createAuthGateway } from '../data/auth'
import type { AuthGateway } from '../data/auth'
import { createDataSource, toDataError } from '../data'
import { readSnapshot, writeSnapshot, removeSnapshot, readCachedSession, writeCachedSession, removeCachedSession } from '../data/snapshotCache'
import { alreadyLanded, isQuiet, sendChange, showChange } from '../data/changes'
import type { Change, Patch } from '../data/changes'
import { forgetChange, keepChange, markRefused, sortWaiting, waitingChanges } from '../data/outbox'
import type { WaitingChange } from '../data/outbox'
import type { AppSnapshot, HauntDataSource } from '../data'
import { newHauntFromDraft } from '../domain'
import type { Haunt, HauntDraft } from '../domain'
import { requestUserLocation } from '../lib/geo'
import { dropInvite, isFinal, pendingInvite } from '../lib/pendingInvite'
import { config } from '../config'
import type { UserLocation } from '../lib/geo'
import { AppContext } from './appState'
import { SPLASH_HOLD_MS, splashAnimates } from '../splash/timing'
import type { AppState, Screen, Tab } from './appState'

/**
 * Holds the application's state and hands it to the tree.
 *
 * Two things and nothing else: a cache of the last snapshot the backend gave us,
 * and where the person is in the app. Every rule about what a mutation *means*
 * lives in the data source, so this file stays the same whichever backend runs.
 *
 * The contract screens read is in `appState.ts`, next door — see the note there
 * for why the hook is not in this file.
 */

/** `?onboarding=1` replays the intro without clearing anything else. */
function shouldPreviewOnboarding() {
  if (typeof window === 'undefined') return false
  const value = new URLSearchParams(window.location.search).get('onboarding')
  return value === '1' || value === 'true'
}

/**
 * `?add=handle` — an invite link, opened.
 *
 * Onboarding hands out `origin/?add=<their handle>`; whoever follows it asks to
 * know that person as soon as they have an account of their own. Read once and
 * then wiped from the URL, so a reload doesn't ask again.
 */
function invitedHandle(): string | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('add')?.trim()
  return value ? `@${value.replace(/^@/, '')}` : null
}

/** `signed-out` is a destination, not a failure: it renders the way in. */
type BootStatus = 'loading' | 'signed-out' | 'ready' | 'error'

export function AppProvider({ children }: { children: ReactNode }) {
  // One data source for the life of the app, built during boot because the
  // Supabase adapter is imported on demand. Swapping backends is a config change
  // inside `createDataSource`, not a change here.
  const dataSourceRef = useRef<HauntDataSource>(undefined)
  // `null` once resolved means this backend has no accounts, so there is no
  // sign-in step and nothing to recover.
  const authGatewayRef = useRef<AuthGateway | null | undefined>(undefined)
  const cacheAccountRef = useRef<string | null>(null)
  const revisionRef = useRef(0)
  const refreshingRef = useRef(false)
  const pendingRef = useRef(0)
  const refreshNeededRef = useRef(false)
  const refreshRef = useRef<() => void>(() => undefined)

  /**
   * The live data source.
   *
   * Actions can only run once children have mounted, which happens only after
   * boot succeeded — so this is always populated by the time it is called. The
   * guard is here to fail loudly rather than silently if that ever stops holding.
   */
  const source = useCallback((): HauntDataSource => {
    const dataSource = dataSourceRef.current
    if (!dataSource) throw new Error('the app is still starting up')
    return dataSource
  }, [])

  /*
   * State, not a memo. The replay has to be able to end: holding it constant
   * for the session meant the last step of a replayed intro re-rendered the
   * intro, with no way out of it but a reload.
   */
  const [previewOnboarding, setPreviewOnboarding] = useState(shouldPreviewOnboarding)
  const invited = useMemo(invitedHandle, [])
  const invitedSent = useRef(false)

  const [status, setStatus] = useState<BootStatus>('loading')
  const [bootError, setBootError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [offline, setOffline] = useState(!navigator.onLine)

  /*
   * What this phone has done that the server hasn't heard about.
   *
   * `snapshot` only ever holds what the server said. The changes still waiting
   * are laid over it for display, so nothing here has to be rolled back: one
   * that lands becomes part of the snapshot, and one refused simply lifts off.
   */
  const [waiting, setWaitingState] = useState<WaitingChange[]>([])
  const waitingRef = useRef<WaitingChange[]>([])
  const outboxAccountRef = useRef<string | null>(null)
  const setWaiting = useCallback((next: WaitingChange[]) => {
    waitingRef.current = next
    setWaitingState(next)
  }, [])
  const view = useMemo(
    () =>
      snapshot &&
      sortWaiting(waiting).ready.reduce<AppSnapshot>(
        (current, item) => ({ ...current, ...showChange(item.change, current) }),
        snapshot,
      ),
    [snapshot, waiting],
  )

  const [pendingCount, setPendingCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [needsCredentials, setNeedsCredentials] = useState(false)
  const [accountUsername, setAccountUsername] = useState<string | null>(null)
  const [hasAccounts, setHasAccounts] = useState(false)
  const [location, setLocation] = useState<UserLocation | null>(null)

  /*
   * The splash's own clock. On a cold start the drawing runs from the first
   * paint and the app waits for it, and a beat after, so the splash never
   * stops mid-stroke and is seen whole before it goes. The
   * clock is page time, so a later boot — signing in or out — finds the
   * drawing long since done and waits for nothing.
   */
  const [splashDrawn, setSplashDrawn] = useState(
    () => !splashAnimates() || performance.now() >= SPLASH_HOLD_MS,
  )
  // Whether the splash has finished fading off the screen beneath it.
  const [splashLeft, setSplashLeft] = useState(false)
  const markSplashLeft = useCallback(() => setSplashLeft(true), [])

  const [tab, setTabState] = useState<Tab>('map')
  const [stack, setStack] = useState<Screen[]>([{ name: 'map' }])
  const [focusHauntId, setFocusHauntId] = useState<string | null>(null)

  // --- boot -----------------------------------------------------------------

  const boot = useCallback(async () => {
    setStatus('loading')
    setBootError(null)
    try {
      if (authGatewayRef.current === undefined) {
        authGatewayRef.current = await createAuthGateway()
      }
      const gateway = authGatewayRef.current
      setHasAccounts(gateway !== null)

      let cacheAccount: string | null = null
      if (gateway) {
        let session
        try {
          session = !navigator.onLine ? await readCachedSession() : await gateway.currentSession()
        } catch (cause) {
          if (toDataError(cause, "couldn't reach your account").code !== 'network') throw cause
          session = await readCachedSession()
        }
        if (!session) {
          setStatus('signed-out')
          return
        }
        cacheAccount = session.userId
        if (navigator.onLine) void writeCachedSession(session)
        setNeedsCredentials(session.needsCredentials)
        setAccountUsername(session.username)
      }

      cacheAccountRef.current = cacheAccount
      // The mock backend has no accounts, but its one person still gets a queue.
      outboxAccountRef.current = cacheAccount ?? 'local'
      setWaiting(await waitingChanges(outboxAccountRef.current))
      dataSourceRef.current ??= await createDataSource()
      let loaded: AppSnapshot
      try {
        if (!navigator.onLine && cacheAccount) {
          const cached = await readSnapshot(cacheAccount)
          if (cached) {
            setOffline(true)
            setSnapshot(cached)
            setTabState('map')
            setStack([{ name: 'map' }])
            setStatus('ready')
            return
          }
        }
        loaded = await dataSourceRef.current.loadSnapshot()
        setOffline(!navigator.onLine)
      } catch (cause) {
        const error = toDataError(cause, "couldn't reach your places")
        const cached = cacheAccount && (!navigator.onLine || error.code === 'network')
          ? await readSnapshot(cacheAccount)
          : undefined
        if (!cached) throw cause
        loaded = cached
        setOffline(true)
      }
      setSnapshot(loaded)
      setTabState('map')
      setStack([{ name: 'map' }])
      setStatus('ready')
    } catch (cause) {
      const failure = toDataError(cause, "couldn't reach your places")
      if (failure.code === 'signed-out' && authGatewayRef.current) {
        // The account is gone but this device still holds its session. Trying
        // again can never work, so let go of it and show the way in.
        const account = cacheAccountRef.current
        cacheAccountRef.current = null
        outboxAccountRef.current = null
        setWaiting([])
        dataSourceRef.current = undefined
        await authGatewayRef.current.signOut().catch(() => undefined)
        if (account) await removeSnapshot(account)
        await removeCachedSession()
        setSnapshot(null)
        setNeedsCredentials(false)
        setAccountUsername(null)
        setStatus('signed-out')
        return
      }
      setBootError(failure.message)
      setStatus('error')
    }
  }, [setWaiting])

  useEffect(() => {
    void boot()
  }, [boot])

  useEffect(() => {
    const account = cacheAccountRef.current
    if (snapshot && account) void writeSnapshot(account, snapshot)
  }, [snapshot])

  useEffect(() => {
    if (status !== 'ready') return
    const markOffline = () => setOffline(true)

    /**
     * Sends what is waiting, oldest first, starting from a fresh snapshot so
     * anything that already landed is recognised instead of sent twice.
     */
    const sendWaiting = async (source: HauntDataSource, fresh: AppSnapshot) => {
      const account = outboxAccountRef.current
      if (!account) return
      let server = fresh
      for (;;) {
        // Read again each time: another change may have been made meanwhile.
        const saved = await waitingChanges(account)
        if (account !== outboxAccountRef.current) return
        setWaiting(saved)
        const [next] = sortWaiting(saved).ready
        if (!next) return
        const settle = async (patch?: Patch) => {
          await forgetChange(next.id)
          if (account !== outboxAccountRef.current) return
          if (patch) setSnapshot((current) => (current ? { ...current, ...patch(current) } : current))
          setWaiting(waitingRef.current.filter((item) => item.id !== next.id))
        }
        if (alreadyLanded(next.change, server)) {
          await settle()
          continue
        }
        try {
          const { patch } = await sendChange(source, next.change)
          server = { ...server, ...patch(server) }
          await settle(patch)
        } catch (cause) {
          const failure = toDataError(cause, "couldn't send that")
          // Still no connection, or no longer signed in: keep it for next time.
          if (failure.code === 'network' || !navigator.onLine) {
            setOffline(true)
            return
          }
          if (failure.code === 'signed-out') return
          if (isQuiet(next.change)) await settle()
          else {
            const gone =
              failure.code === 'not-found' &&
              (next.change.kind === 'arrive' || next.change.kind === 'visit')
            await markRefused(next.id, gone ? 'that place isn’t there any more' : failure.message)
          }
        }
      }
    }

    /** One tab at a time, or two would each send the same change. */
    const alone = async (work: () => Promise<void>) => {
      if (!navigator.locks) return work()
      await navigator.locks.request('haunt-outbox', { ifAvailable: true }, async (lock) => {
        if (lock) await work()
      })
    }

    const refresh = async () => {
      if (!navigator.onLine) return
      if (refreshingRef.current || pendingRef.current) {
        refreshNeededRef.current = true
        return
      }
      refreshNeededRef.current = false
      const source = dataSourceRef.current
      const account = cacheAccountRef.current
      if (!source) return
      const revision = revisionRef.current
      refreshingRef.current = true
      try {
        const fresh = await source.loadSnapshot()
        if (revision === revisionRef.current && account === cacheAccountRef.current && !pendingRef.current) {
          setSnapshot(fresh)
          setOffline(!navigator.onLine)
          if (sortWaiting(waitingRef.current).ready.length > 0) {
            await alone(() => sendWaiting(source, fresh))
          }
        } else if (account === cacheAccountRef.current) {
          refreshNeededRef.current = true
        }
      } catch (cause) {
        const failure = toDataError(cause, "couldn't refresh your places")
        if (!navigator.onLine || failure.code === 'network') setOffline(true)
        else setError(failure.message)
      } finally {
        refreshingRef.current = false
        if (refreshNeededRef.current && !pendingRef.current) void refresh()
      }
    }
    refreshRef.current = () => { void refresh() }
    const foreground = () => { if (document.visibilityState === 'visible') void refresh() }
    const timer = window.setInterval(() => {
      const unsent = sortWaiting(waitingRef.current).ready.length > 0
      if (navigator.onLine && (offline || unsent)) void refresh()
    }, 30000)
    // Left over from last time: send as soon as the app is open again.
    if (sortWaiting(waitingRef.current).ready.length > 0) void refresh()
    window.addEventListener('offline', markOffline)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', foreground)
    return () => {
      window.clearInterval(timer)
      refreshRef.current = () => undefined
      window.removeEventListener('offline', markOffline)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', foreground)
    }
  }, [status, offline, setWaiting])

  useEffect(() => {
    if (splashDrawn) return
    const timer = window.setTimeout(
      () => setSplashDrawn(true),
      Math.max(0, SPLASH_HOLD_MS - performance.now()),
    )
    return () => window.clearTimeout(timer)
  }, [splashDrawn])

  // Any later boot puts the splash back over the screen, so the next time
  // there is something to show, it fades off again rather than being cut.
  useEffect(() => {
    if (status === 'loading') setSplashLeft(false)
  }, [status])

  /**
   * Runs a mutation, folding its response into the cached snapshot.
   *
   * `apply` receives the response and the snapshot as it was, and returns the
   * fields that changed — so a mutation only ever writes what the backend
   * actually confirmed.
   */
  const mutate = useCallback(
    async <T,>(
      request: () => Promise<T>,
      apply: (result: T, current: AppSnapshot) => Partial<AppSnapshot>,
      failureMessage: string,
      onSuccess?: (result: T) => void,
    ): Promise<boolean> => {
      revisionRef.current += 1
      pendingRef.current += 1
      setPendingCount((count) => count + 1)
      setError(null)
      try {
        const result = await request()
        setSnapshot((current) => (current ? { ...current, ...apply(result, current) } : current))
        onSuccess?.(result)
        return true
      } catch (cause) {
        const failure = toDataError(cause, failureMessage)
        if (!navigator.onLine || failure.code === 'network') {
          setOffline(true)
          setError('connection lost · check before trying again')
        } else setError(failure.message)
        return false
      } finally {
        pendingRef.current -= 1
        if (!pendingRef.current && refreshNeededRef.current) refreshRef.current()
        setPendingCount((count) => count - 1)
      }
    },
    [],
  )

  /**
   * Makes a change: sent now if it can be, kept on the phone if it can't.
   *
   * Once anything is waiting, whatever comes after waits behind it. Order
   * matters: a visit logged to a place that has not been created yet has to
   * arrive second.
   */
  const perform = useCallback(
    async (
      prepare: Change | (() => Promise<Change>),
      failureMessage: string,
    ): Promise<{ haunt?: Haunt } | null> => {
      revisionRef.current += 1
      pendingRef.current += 1
      setPendingCount((count) => count + 1)
      setError(null)
      let kept = false
      try {
        const change = typeof prepare === 'function' ? await prepare() : prepare
        const account = outboxAccountRef.current
        const source = dataSourceRef.current
        if (!account || !source) throw new Error('nothing to send this to yet')

        // Trying again to arrive somewhere replaces the attempt that was refused.
        if (change.kind === 'arrive') {
          const { refused, held } = sortWaiting(waitingRef.current)
          const stale = [...refused, ...held].filter(
            ({ change: old }) => 'hauntId' in old && old.hauntId === change.hauntId,
          )
          for (const item of stale) await forgetChange(item.id)
          if (stale.length > 0) {
            setWaiting(waitingRef.current.filter((item) => !stale.includes(item)))
          }
        }

        if (navigator.onLine && sortWaiting(waitingRef.current).ready.length === 0) {
          try {
            const { patch, haunt } = await sendChange(source, change)
            setSnapshot((current) => (current ? { ...current, ...patch(current) } : current))
            setOffline(false)
            return { haunt }
          } catch (cause) {
            const failure = toDataError(cause, failureMessage)
            if (failure.code !== 'network' && navigator.onLine) {
              if (!isQuiet(change)) setError(failure.message)
              return null
            }
          }
          setOffline(true)
        } else if (!navigator.onLine) setOffline(true)

        try {
          const saved = await keepChange(account, change)
          setWaiting([...waitingRef.current.filter((item) => item.id !== saved.id), saved])
          kept = true
          return {}
        } catch {
          setError("you're offline, and this phone wouldn't save that for later")
          return null
        }
      } catch (cause) {
        setError(toDataError(cause, failureMessage).message)
        return null
      } finally {
        pendingRef.current -= 1
        if (!pendingRef.current && (refreshNeededRef.current || kept)) refreshRef.current()
        setPendingCount((count) => count - 1)
      }
    },
    [setWaiting],
  )

  const retryChange = useCallback(
    async (id: string) => {
      await markRefused(id, undefined).catch(() => undefined)
      setWaiting(
        waitingRef.current.map((item) => (item.id === id ? { ...item, refused: undefined } : item)),
      )
      refreshRef.current()
    },
    [setWaiting],
  )

  const discardChange = useCallback(
    async (id: string) => {
      const target = waitingRef.current.find((item) => item.id === id)
      if (!target) return
      const hauntId = 'hauntId' in target.change ? target.change.hauntId : null
      const { held } = sortWaiting(waitingRef.current)
      const leaving = [
        target,
        ...held.filter(({ change }) => 'hauntId' in change && change.hauntId === hauntId),
      ]
      for (const item of leaving) await forgetChange(item.id).catch(() => undefined)
      setWaiting(waitingRef.current.filter((item) => !leaving.some(({ id: gone }) => gone === item.id)))
    },
    [setWaiting],
  )

  // --- navigation -----------------------------------------------------------

  const navigate = useCallback((next: Screen, options?: { replace?: boolean }) => {
    setStack((current) =>
      options?.replace ? [...current.slice(0, -1), next] : [...current, next],
    )
  }, [])

  const goBack = useCallback(() => {
    setStack((current) => (current.length > 1 ? current.slice(0, -1) : current))
  }, [])

  const setTab = useCallback((next: Tab) => {
    setTabState(next)
    setStack([{ name: next }])
  }, [])

  // The phone's back button: out of a screen, then from the profile to the map,
  // and only from the map out of the app.
  usePhoneBack(
    stack.length > 1 || tab !== 'map',
    () => (stack.length > 1 ? goBack() : setTab('map')),
    BACK.screen,
  )

  const clearFocusHaunt = useCallback(() => setFocusHauntId(null), [])

  // --- account ---------------------------------------------------------------

  /**
   * Signing in re-runs boot, which is what turns a session into a loaded app.
   *
   * These are handed to `SignIn` as plain callbacks rather than the gateway
   * itself, so a screen never holds a piece of the data layer.
   */
  const createAccount = useCallback(
    async (username: string, password: string) => {
      const gateway = authGatewayRef.current
      if (!gateway) throw new Error('this backend has no accounts')
      await gateway.createAccount(username, password)
      await boot()
    },
    [boot],
  )

  const signInWithPassword = useCallback(
    async (username: string, password: string) => {
      const gateway = authGatewayRef.current
      if (!gateway) throw new Error('this backend has no accounts')
      await gateway.signInWithUsernamePassword(username, password)
      await boot()
    },
    [boot],
  )

  /**
   * Applies the session the gateway hands back rather than rebooting.
   *
   * Rebooting threw away the navigation stack, so saving from the profile
   * landed the person back on the map with nothing to say the change had
   * taken. The data is unaffected by a credential change — only these two
   * fields are — so there is nothing to reload.
   */
  const setAccountCredentials = useCallback(async (
    username: string,
    password: string,
    currentPassword?: string,
  ) => {
    const gateway = authGatewayRef.current
    if (!gateway) throw new Error('this backend has no accounts')
    const session = await gateway.setCredentials(username, password, currentPassword)
    setNeedsCredentials(session.needsCredentials)
    setAccountUsername(session.username)
  }, [])

  /**
   * Ends the session and goes back to the way in.
   *
   * Everything cached from the old account is dropped rather than left on
   * screen: the next person to sign in on this device should never see a frame
   * of someone else's places.
   */
  const signOut = useCallback(async () => {
    const gateway = authGatewayRef.current
    if (!gateway) return
    setStatus('loading')
    try {
      await gateway.signOut()
    } catch (cause) {
      setError(toDataError(cause, "couldn't sign you out").message)
      setStatus('ready')
      return
    }
    // The data source caches rows for the account that just left, so it is
    // rebuilt on the next sign-in rather than reused. Changes still waiting are
    // the exception: they exist nowhere else, so they stay on the phone, out of
    // sight, until that same account signs in again.
    outboxAccountRef.current = null
    setWaiting([])
    const oldAccount = cacheAccountRef.current
    cacheAccountRef.current = null
    revisionRef.current += 1
    if (oldAccount) await removeSnapshot(oldAccount)
    await removeCachedSession()
    dataSourceRef.current = undefined
    setSnapshot(null)
    setNeedsCredentials(false)
    setAccountUsername(null)
    setLocation(null)
    setError(null)
    setTabState('map')
    setStack([{ name: 'map' }])
    setStatus('signed-out')
  }, [])

  const dismissError = useCallback(() => setError(null), [])

  // --- session --------------------------------------------------------------

  const completeOnboarding = useCallback(
    async (handle: string) => {
      const claimed = await mutate(
        () => source().completeOnboarding(handle),
        // Replaces the snapshot wholesale: the new handle is woven through
        // lineage entries and founder lists, not just the user row.
        (next) => next,
        "couldn't claim that handle",
      )
      if (claimed && previewOnboarding) {
        // Drop the preview flag so neither this session nor a reload replays
        // the intro again.
        setPreviewOnboarding(false)
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`)
      }
      return claimed
    },
    [mutate, source, previewOnboarding],
  )

  /**
   * Claims the handle while keeping the onboarding gate visible. The backend
   * owns the uniqueness check; the final onboarding action calls the normal
   * completion path again, which is safe because this account now owns it.
   */
  const claimOnboardingHandle = useCallback(
    async (handle: string): Promise<string | null> => {
      revisionRef.current += 1
      pendingRef.current += 1
      setPendingCount((count) => count + 1)
      setError(null)
      try {
        const next = await source().completeOnboarding(handle)
        setSnapshot((current) =>
          current ? { ...current, ...next, onboarded: false } : current,
        )
        return null
      } catch (cause) {
        const message = toDataError(cause, "couldn't claim that handle").message
        setError(message)
        return message
      } finally {
        pendingRef.current -= 1
        if (!pendingRef.current && refreshNeededRef.current) refreshRef.current()
        setPendingCount((count) => count - 1)
      }
    },
    [source],
  )

  const requestLocation = useCallback(async () => {
    revisionRef.current += 1
    pendingRef.current += 1
    setPendingCount((count) => count + 1)
    setError(null)
    try {
      const result = await source().requestLocation()
      setSnapshot(result.snapshot)
      setLocation(result.location)
      return result.location !== null
    } catch (cause) {
      const failure = toDataError(cause, "couldn't get your location")
      if (failure.code === 'network' || !navigator.onLine) {
        // The phone knows where it is without any help. Only the distances need
        // the server, and leaving a place offline depends on this.
        setOffline(true)
        const here = await requestUserLocation({
          enableHighAccuracy: true,
          timeout: 8_000,
          maximumAge: 60_000,
        })
        if (here) setLocation(here)
        return here !== null
      }
      setError(toDataError(cause, "couldn't get your location").message)
      return false
    } finally {
      pendingRef.current -= 1
      if (!pendingRef.current && refreshNeededRef.current) refreshRef.current()
      setPendingCount((count) => count - 1)
    }
  }, [source])

  // --- haunts ---------------------------------------------------------------

  const arrive = useCallback(
    async (hauntId: string) =>
      (await perform(
        // The reading is taken now, on the spot, whenever it ends up being sent.
        async () => ({ kind: 'arrive', hauntId, fix: await source().readArrivalFix() }),
        "couldn't mark you as here",
      )) !== null,
    [perform, source],
  )

  const logVisit = useCallback(
    async (hauntId: string) =>
      (await perform({ kind: 'visit', hauntId }, "couldn't log that visit")) !== null,
    [perform],
  )

  /*
   * Stays on the drop screen deliberately.
   *
   * The screen keeps its own aftermath — the fog holds, then lifts onto a
   * confirmation — so navigating away from here would cut the ceremony short and
   * unmount the shroud mid-flood. The haunt comes back so that screen can name
   * the place it just made.
   */
  const finderHandle = snapshot?.user.handle ?? ''
  const dropHaunt = useCallback(
    async (draft: HauntDraft): Promise<Haunt | null> => {
      const hauntId = crypto.randomUUID()
      const done = await perform({ kind: 'drop', hauntId, draft }, "couldn't leave that haunt")
      if (!done) return null
      // Flashes whenever the map is next opened, so a new haunt is findable
      // without having to open it now.
      setFocusHauntId(hauntId)
      return done.haunt ?? newHauntFromDraft(draft, { id: hauntId, finderHandle })
    },
    [perform, finderHandle],
  )

  const shareHaunt = useCallback(
    async (hauntId: string, story: string) =>
      (await perform({ kind: 'share', hauntId, story }, "couldn't share that haunt")) !== null,
    [perform],
  )

  const editHaunt = useCallback(
    async (hauntId: string, name: string, note: string) =>
      (await perform({ kind: 'edit', hauntId, name, note }, "couldn't change that haunt")) !== null,
    [perform],
  )

  const passHaunt = useCallback(
    async (hauntId: string, toHandle: string, note: string) =>
      (await perform({ kind: 'pass', hauntId, toHandle, note }, "couldn't pass that haunt")) !== null,
    [perform],
  )

  // --- people ---------------------------------------------------------------

  const sendFriendRequest = useCallback(
    async (handle: string) =>
      (await perform({ kind: 'ask', handle }, "couldn't ask to know them")) !== null,
    [perform],
  )

  const acceptRequest = useCallback(
    async (handle: string) =>
      (await perform({ kind: 'accept', handle }, "couldn't accept that request")) !== null,
    [perform],
  )

  const ignoreRequest = useCallback(
    async (handle: string) =>
      (await perform({ kind: 'ignore', handle }, "couldn't dismiss that request")) !== null,
    [perform],
  )

  /**
   * Answers an invite link, once the person following it has an account and a
   * handle of their own — before that there is nobody for the request to be from.
   */
  useEffect(() => {
    if (!invited || invitedSent.current) return
    if (status !== 'ready' || !snapshot?.onboarded) return
    invitedSent.current = true
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`)
    // Following your own link is a no-op rather than an error worth showing.
    if (invited.toLowerCase() === snapshot.user.handle.toLowerCase()) return
    void sendFriendRequest(invited)
  }, [invited, status, snapshot?.onboarded, snapshot?.user.handle, sendFriendRequest])

  /**
   * Opens a place somebody sent, under the same conditions. The invite is only
   * let go of once the server has answered, so a lost connection costs nothing.
   */
  const openingInvite = useRef(false)
  useEffect(() => {
    if (config.dataSource !== 'supabase' || openingInvite.current) return
    if (status !== 'ready' || offline || previewOnboarding || !snapshot?.onboarded) return
    const code = pendingInvite()
    if (!code) return
    openingInvite.current = true
    void (async () => {
      let hauntId = ''
      const landed = await mutate(
        async () => {
          try {
            const { createSupabaseInvites } = await import('../data/supabase/supabaseInvites')
            hauntId = await createSupabaseInvites().accept(code)
          } catch (cause) {
            if (isFinal(toDataError(cause, '').code)) dropInvite()
            throw cause
          }
          return source().loadSnapshot()
        },
        (fresh) => fresh,
        "couldn't open that invite",
      )
      openingInvite.current = false
      if (!landed) return
      dropInvite()
      navigate({ name: 'haunt', hauntId })
    })()
  }, [status, offline, previewOnboarding, snapshot?.onboarded, mutate, source, navigate])

  // --- prompts --------------------------------------------------------------

  const markNotificationsRead = useCallback(async () => {
    return (await perform({ kind: 'read' }, "couldn't update your news")) !== null
  }, [perform])

  const missedVisitId = view?.missedVisitId ?? null
  const dismissMissedVisit = useCallback(async () => {
    if (!missedVisitId) return false
    return (
      (await perform({ kind: 'dismiss', hauntId: missedVisitId }, "couldn't dismiss that prompt")) !==
      null
    )
  }, [perform, missedVisitId])

  const confirmMissedVisit = useCallback(async () => {
    if (!missedVisitId) return false
    const landed = await arrive(missedVisitId)
    if (landed) navigate({ name: 'haunt', hauntId: missedVisitId })
    return landed
  }, [arrive, navigate, missedVisitId])

  // --- assembly -------------------------------------------------------------

  const value = useMemo<AppState | null>(() => {
    if (!view) return null
    return {
      user: view.user,
      friends: view.friends,
      haunts: view.haunts,
      keepsakes: view.keepsakes,
      notifications: view.notifications,
      friendRequests: view.friendRequests,
      onboarded: previewOnboarding ? false : view.onboarded,
      screen: stack[stack.length - 1],
      tab,
      focusHauntId,
      missedVisitId: view.missedVisitId,
      notificationsUnread: view.notificationsUnread,
      location,
      needsCredentials,
      accountUsername,
      hasAccounts,
      setAccountCredentials,
      signOut,
      isBusy: pendingCount > 0,
      offline,
      waiting,
      retryChange,
      discardChange,
      error,
      dismissError,
      completeOnboarding,
      claimOnboardingHandle,
      requestLocation,
      navigate,
      goBack,
      setTab,
      arrive,
      logVisit,
      dropHaunt,
      shareHaunt,
      editHaunt,
      passHaunt,
      sendFriendRequest,
      acceptRequest,
      ignoreRequest,
      markNotificationsRead,
      dismissMissedVisit,
      confirmMissedVisit,
      clearFocusHaunt,
    }
  }, [
    view,
    previewOnboarding,
    stack,
    tab,
    focusHauntId,
    location,
    pendingCount,
    offline,
    waiting,
    retryChange,
    discardChange,
    error,
    dismissError,
    needsCredentials,
    accountUsername,
    hasAccounts,
    setAccountCredentials,
    signOut,
    completeOnboarding,
    claimOnboardingHandle,
    requestLocation,
    navigate,
    goBack,
    setTab,
    arrive,
    logVisit,
    dropHaunt,
    shareHaunt,
    editHaunt,
    passHaunt,
    sendFriendRequest,
    acceptRequest,
    ignoreRequest,
    markNotificationsRead,
    dismissMissedVisit,
    confirmMissedVisit,
    clearFocusHaunt,
  ])

  // --- what is on screen ---------------------------------------------------

  // The next real screen, once there is one: the way in, or the app itself.
  // Screens only mount once there is data, so nothing downstream has to handle
  // a half-loaded app or null-check every field.
  const content =
    status === 'signed-out' && authGatewayRef.current ? (
      <PhoneFrame>
        <SignIn
          onCreateAccount={createAccount}
          onSignIn={signInWithPassword}
        />
      </PhoneFrame>
    ) : status === 'ready' && value ? (
      <AppContext.Provider value={value}>{children}</AppContext.Provider>
    ) : null

  // 'signed-out' without a gateway would be a bug — show it as a failure
  // rather than a blank wait.
  const failed = status === 'error' || (status === 'signed-out' && !authGatewayRef.current)

  /*
   * The splash stays over everything until both are true: there is a screen to
   * show, and its drawing has finished. A failure is the exception — it shows
   * at once, because making someone watch a lamp light up before telling them
   * nothing loaded would be a strange kindness.
   */
  const covering = !failed && (content === null || !splashDrawn)
  const leaving = !failed && !covering && !splashLeft

  return (
    <>
      {!covering && !failed && content}
      {(covering || leaving || failed) && (
        <BootScreen
          // One instance throughout, so the drawing it is showing carries
          // straight on into its own exit.
          key="boot"
          status={failed ? 'error' : 'loading'}
          error={bootError}
          onRetry={boot}
          leaving={leaving}
          onLeft={markSplashLeft}
        />
      )}
    </>
  )
}

export default AppProvider
