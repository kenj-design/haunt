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

  const connect = useCallback(() => {
    backend.current ??= { auth: createSupabaseAuthGateway(), data: createSupabaseDataSource() }
    return backend.current
  }, [])

  const leave = useCallback(async () => {
    visit.current += 1
    await connect().auth.signOut().catch(() => undefined)
    forgetSession()
    clearCachedPosition()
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

  /** Sends one change and folds in what the server says happened. */
  const send = useCallback(async (change: Change) => {
    const current = visit.current
    const { data } = connect()
    edits.current += 1
    try {
      const { patch, haunt } = await sendChange(data, change)
      if (current === visit.current) setSnapshot((now) => now && { ...now, ...patch(now) })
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
      throw spoken(failure)
    } finally {
      edits.current += 1
    }
  }, [connect])

  /** A place whose sending failed: it may have been made all the same. */
  const doubtful = useRef<string | null>(null)
  const leaveHaunt = useCallback(async (draft: HauntDraft, hauntId: string) => {
    if (doubtful.current === hauntId) {
      const current = visit.current
      const fresh = await connect().data.loadSnapshot().catch((cause) => {
        throw spoken(toDataError(cause, "couldn't leave that haunt"))
      })
      const landed = fresh.haunts.find(({ id }) => id === hauntId)
      if (landed && current === visit.current) {
        setSnapshot(fresh)
        doubtful.current = null
        return landed
      }
    }
    doubtful.current = hauntId
    const haunt = await send({ kind: 'drop', hauntId, draft })
    doubtful.current = null
    return haunt!
  }, [connect, send])

  // Coming back to the app is when friends' new places should have appeared.
  // Position is only read here if it was already allowed: no surprise prompts.
  useEffect(() => {
    if (status !== 'ready') return
    const refresh = async () => {
      const current = visit.current
      const before = edits.current
      try {
        const permission = await Location.getForegroundPermissionsAsync()
        if (permission.granted) {
          await locate()
          return
        }
        const fresh = await connect().data.loadSnapshot()
        if (current === visit.current && before === edits.current) setSnapshot(fresh)
      } catch (cause) {
        // What is already on the map is better than an error over it, unless the
        // session has ended: then nothing here would work again until signing in.
        const { code } = toDataError(cause, '')
        if (code === 'signed-out' && current === visit.current) await leave()
      }
    }
    void Location.getForegroundPermissionsAsync().then((permission) => {
      if (permission.granted) void refresh()
    }, () => undefined)
    const listener = NativeAppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh()
    })
    return () => listener.remove()
  }, [status, connect, leave, locate])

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
      leaveHaunt,
      dismissMissedVisit: async (hauntId) => void (await send({ kind: 'dismiss', hauntId })),
    }),
    [status, bootError, snapshot, username, location, locate, load, connect, leave, send, leaveHaunt],
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
