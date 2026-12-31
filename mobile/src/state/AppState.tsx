/**
 * Who is signed in, and what they can see.
 *
 * The phone's counterpart to the web's `AppProvider`, and like it the only place
 * that talks to the data layer. Screens go through `useApp()`.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AppState as NativeAppState } from 'react-native'
import * as Location from 'expo-location'
import { alreadyLanded, sendChange } from '@haunt/data/changes'
import type { Change } from '@haunt/data/changes'
import type { AuthGateway } from '@haunt/data/auth'
import { toDataError } from '@haunt/data/dataSource'
import type { AppSnapshot, HauntDataSource } from '@haunt/data/dataSource'
import { createSupabaseAuthGateway } from '@haunt/data/supabase/supabaseAuthGateway'
import { clearCachedPosition, createSupabaseDataSource } from '@haunt/data/supabase/supabaseDataSource'
import type { Haunt, HauntDraft } from '@haunt/domain'
import type { UserLocation } from '@haunt/lib/geo'
import { forgetSession } from '../platform/supabaseClient'

type Status = 'loading' | 'signed-out' | 'needs-handle' | 'ready' | 'error'

interface AppValue {
  status: Status
  bootError: string | null
  snapshot: AppSnapshot | null
  /** The username just signed in with, offered as a first guess at a handle. */
  username: string | null
  location: UserLocation | null
  retry: () => void
  signIn: (username: string, password: string) => Promise<void>
  createAccount: (username: string, password: string) => Promise<void>
  claimHandle: (handle: string) => Promise<void>
  signOut: () => Promise<void>
  /** Resolves false when there was no position to be had. */
  locate: () => Promise<boolean>
  /** Checks where the phone is, and unseals the note if it's close enough. Throws with why not. */
  arrive: (hauntId: string) => Promise<void>
  logVisit: (hauntId: string) => Promise<void>
  /**
   * Leaves a place, and resolves with it as the server has it. Throws with why not.
   * Trying again with the same id can only ever make one place.
   */
  leaveHaunt: (draft: HauntDraft, hauntId: string) => Promise<Haunt>
  dismissMissedVisit: (hauntId: string) => Promise<void>
  passHaunt: (hauntId: string, toHandle: string, note: string) => Promise<void>
  addStory: (hauntId: string, story: string) => Promise<void>
  /** Asks by exact handle. If they had already asked, it makes you friends. */
  askToKnow: (handle: string) => Promise<void>
  answerRequest: (handle: string, accept: boolean) => Promise<void>
  markNewsRead: () => Promise<void>
  /** An empty new password keeps the one they have. */
  changeSignIn: (username: string, password: string, currentPassword: string) => Promise<void>
  /** Reads everything again. Resolves false if that didn't work. */
  refresh: () => Promise<boolean>
}

const Context = createContext<AppValue | null>(null)

export function useApp(): AppValue {
  const value = useContext(Context)
  if (!value) throw new Error('useApp needs an AppProvider above it')
  return value
}

/** The words for a failure. Only a lost connection needs different ones here. */
const spoken = (failure: ReturnType<typeof toDataError>) =>
  failure.code === 'network' ? new Error('no connection. try again in a moment') : failure

/** What a change is about, whatever its words: a retry may carry an edited note. */
const subjectOf = (change: Change) =>
  [change.kind, 'hauntId' in change && change.hauntId, 'toHandle' in change && change.toHandle, 'handle' in change && change.handle].join(' ')

const statusFor = (snapshot: AppSnapshot): Status => (snapshot.onboarded ? 'ready' : 'needs-handle')

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [bootError, setBootError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [username, setUsername] = useState<string | null>(null)
  const [location, setLocation] = useState<UserLocation | null>(null)

  const backend = useRef<{ auth: AuthGateway; data: HauntDataSource } | null>(null)
  /** Goes up on every sign-in and sign-out, so a late answer for the last account is dropped. */
  const visit = useRef(0)
  /** Goes up around every change, so a refresh begun before one can't undo it. */
  const edits = useRef(0)

  /** Changes whose sending failed: they may have gone through all the same. */
  const doubtful = useRef(new Set<string>())
  const underway = useRef(new Map<string, ReturnType<typeof sendOnce>>())

  const connect = useCallback(() => {
    backend.current ??= { auth: createSupabaseAuthGateway(), data: createSupabaseDataSource() }
    return backend.current
  }, [])

  const leave = useCallback(async () => {
    visit.current += 1
    await connect().auth.signOut().catch(() => undefined)
    forgetSession()
    clearCachedPosition()
    doubtful.current.clear()
    underway.current.clear()
    setSnapshot(null)
    setUsername(null)
    setLocation(null)
    setStatus('signed-out')
  }, [connect])

  const load = useCallback(async () => {
    const current = ++visit.current
    setStatus('loading')
    setBootError(null)
    try {
      const { auth, data } = connect()
      const session = await auth.currentSession()
      if (current !== visit.current) return
      if (!session) {
        setStatus('signed-out')
        return
      }
      setUsername(session.username)
      const loaded = await data.loadSnapshot()
      if (current !== visit.current) return
      setSnapshot(loaded)
      setStatus(statusFor(loaded))
    } catch (cause) {
      if (current !== visit.current) return
      const failure = toDataError(cause, "couldn't reach your places")
      if (failure.code === 'signed-out') {
        // The account behind this session is gone, so trying again can't help.
        await leave().catch(() => setStatus('signed-out'))
        return
      }
      setBootError(failure.message)
      setStatus('error')
    }
  }, [connect, leave])

  useEffect(() => {
    void load()
  }, [load])

  const locate = useCallback(async () => {
    const current = visit.current
    const before = edits.current
    // A refusal is remembered for a minute, and settings may have changed since.
    clearCachedPosition()
    const result = await connect().data.requestLocation()
    if (current !== visit.current) return false
    if (before === edits.current) setSnapshot(result.snapshot)
    if (result.location) setLocation(result.location)
    return result.location !== null
  }, [connect])

  /**
   * Sends one change and folds in what the server says happened.
   *
   * A lost answer looks the same as a lost request, so after any failure the next
   * try asks the server first. Otherwise a retry could tell a friend twice.
   */
  const sendOnce = useCallback(async (change: Change) => {
    const current = visit.current
    const { data } = connect()
    const subject = subjectOf(change)
    edits.current += 1
    try {
      if (doubtful.current.has(subject)) {
        const fresh = await data.loadSnapshot()
        if (alreadyLanded(change, fresh)) {
          doubtful.current.delete(subject)
          if (current === visit.current) setSnapshot(fresh)
          return 'hauntId' in change ? fresh.haunts.find(({ id }) => id === change.hauntId) : undefined
        }
      }
      const { patch, haunt } = await sendChange(data, change)
      if (current === visit.current) setSnapshot((now) => now && { ...now, ...patch(now) })
      doubtful.current.delete(subject)
      return haunt
    } catch (cause) {
      const failure = toDataError(cause, "that didn't go through")
      // A place meant for one person is gone the moment their visit is saved, so
      // reading it back fails even though the visit counted.
      if (change.kind === 'visit' && failure.code === 'not-found') {
        const fresh = await data.loadSnapshot()
        if (alreadyLanded(change, fresh)) {
          if (current === visit.current) setSnapshot(fresh)
          return
        }
      }
      if (current === visit.current) doubtful.current.add(subject)
      throw spoken(failure)
    } finally {
      edits.current += 1
    }
  }, [connect])

  /** Two quick taps are one change: the second waits for the first's answer. */
  const send = useCallback((change: Change) => {
    const subject = subjectOf(change)
    const already = underway.current.get(subject)
    if (already) return already
    const sending = sendOnce(change).finally(() => underway.current.delete(subject))
    underway.current.set(subject, sending)
    return sending
  }, [sendOnce])

  // Position is only read here if it was already allowed: no surprise prompts.
  const refresh = useCallback(async () => {
    const current = visit.current
    const before = edits.current
    try {
      const permission = await Location.getForegroundPermissionsAsync()
      if (permission.granted) {
        await locate()
        return true
      }
      const fresh = await connect().data.loadSnapshot()
      if (current === visit.current && before === edits.current) setSnapshot(fresh)
      return true
    } catch (cause) {
      // What is already on the map is better than an error over it, unless the
      // session has ended: then nothing here would work again until signing in.
      const { code } = toDataError(cause, '')
      if (code === 'signed-out' && current === visit.current) await leave()
      return false
    }
  }, [connect, leave, locate])

  // Coming back to the app is when friends' new places should have appeared.
  useEffect(() => {
    if (status !== 'ready') return
    void Location.getForegroundPermissionsAsync().then((permission) => {
      if (permission.granted) void refresh()
    }, () => undefined)
    const listener = NativeAppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh()
    })
    return () => listener.remove()
  }, [status, refresh])

  const value = useMemo<AppValue>(
    () => ({
      status,
      bootError,
      snapshot,
      username,
      location,
      locate,
      retry: () => void load(),
      signIn: async (name, password) => {
        await connect().auth.signInWithUsernamePassword(name, password)
        await load()
      },
      createAccount: async (name, password) => {
        await connect().auth.createAccount(name, password)
        await load()
      },
      claimHandle: async (handle) => {
        const claimed = await connect().data.completeOnboarding(`@${handle}`)
        setSnapshot(claimed)
        setStatus(statusFor(claimed))
      },
      signOut: leave,
      arrive: async (hauntId) => {
        const fix = await connect().data.readArrivalFix()
        await send({ kind: 'arrive', hauntId, fix })
      },
      logVisit: async (hauntId) => void (await send({ kind: 'visit', hauntId })),
      leaveHaunt: async (draft, hauntId) => (await send({ kind: 'drop', hauntId, draft }))!,
      dismissMissedVisit: async (hauntId) => void (await send({ kind: 'dismiss', hauntId })),
      passHaunt: async (hauntId, toHandle, note) => void (await send({ kind: 'pass', hauntId, toHandle, note })),
      addStory: async (hauntId, story) => void (await send({ kind: 'share', hauntId, story })),
      askToKnow: async (handle) => void (await send({ kind: 'ask', handle })),
      answerRequest: async (handle, accept) => void (await send({ kind: accept ? 'accept' : 'ignore', handle })),
      markNewsRead: async () => void (await send({ kind: 'read' })),
      changeSignIn: async (name, password, currentPassword) => {
        const { auth } = connect()
        // The server may not check this one when only the username changes, so
        // signing in with it is what proves whose phone this is.
        if (username) {
          await auth.signInWithUsernamePassword(username, currentPassword).catch((cause) => {
            const failure = toDataError(cause, '')
            throw failure.code === 'unknown' ? new Error('that isn’t your current password') : failure
          })
        }
        const session = await auth.setCredentials(name, password, currentPassword)
        setUsername(session.username)
      },
      refresh,
    }),
    [status, bootError, snapshot, username, location, locate, load, connect, leave, send, refresh],
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
