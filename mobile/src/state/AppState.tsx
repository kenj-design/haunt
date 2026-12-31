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
import type { AuthGateway } from '@haunt/data/auth'
import { toDataError } from '@haunt/data/dataSource'
import type { AppSnapshot, HauntDataSource } from '@haunt/data/dataSource'
import { createSupabaseAuthGateway } from '@haunt/data/supabase/supabaseAuthGateway'
import { clearCachedPosition, createSupabaseDataSource } from '@haunt/data/supabase/supabaseDataSource'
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
}

const Context = createContext<AppValue | null>(null)

export function useApp(): AppValue {
  const value = useContext(Context)
  if (!value) throw new Error('useApp needs an AppProvider above it')
  return value
}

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
    // A refusal is remembered for a minute, and settings may have changed since.
    clearCachedPosition()
    const result = await connect().data.requestLocation()
    if (current !== visit.current) return false
    setSnapshot(result.snapshot)
    if (result.location) setLocation(result.location)
    return result.location !== null
  }, [connect])

  // Coming back to the app is when friends' new places should have appeared.
  // Position is only read here if it was already allowed: no surprise prompts.
  useEffect(() => {
    if (status !== 'ready') return
    const refresh = async () => {
      const current = visit.current
      try {
        const permission = await Location.getForegroundPermissionsAsync()
        if (permission.granted) {
          await locate()
          return
        }
        const fresh = await connect().data.loadSnapshot()
        if (current === visit.current) setSnapshot(fresh)
      } catch {
        // What is already on the map is better than an error over it.
      }
    }
    void Location.getForegroundPermissionsAsync().then((permission) => {
      if (permission.granted) void refresh()
    }, () => undefined)
    const listener = NativeAppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh()
    })
    return () => listener.remove()
  }, [status, connect, locate])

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
    }),
    [status, bootError, snapshot, username, location, locate, load, connect, leave],
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
