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
import * as Network from 'expo-network'
import { alreadyLanded, sendChange, showChange } from '@haunt/data/changes'
import type { Change } from '@haunt/data/changes'
import type { AuthGateway, AuthSession } from '@haunt/data/auth'
import { toDataError } from '@haunt/data/dataSource'
import type { AppSnapshot, HauntDataSource } from '@haunt/data/dataSource'
import { sortWaiting } from '@haunt/data/outbox'
import type { WaitingChange } from '@haunt/data/outbox'
import { createSupabaseAuthGateway } from '@haunt/data/supabase/supabaseAuthGateway'
import { clearCachedPosition, createSupabaseDataSource } from '@haunt/data/supabase/supabaseDataSource'
import { createSupabaseInvites } from '@haunt/data/supabase/supabaseInvites'
import type { Invite, Invites } from '@haunt/data/supabase/supabaseInvites'
import { createSupabaseSafety } from '@haunt/data/supabase/supabaseSafety'
import type { ReportReason, ReportSubject, Safety } from '@haunt/data/supabase/supabaseSafety'
import { newHauntFromDraft } from '@haunt/domain'
import type { Haunt, HauntDraft } from '@haunt/domain'
import { requestUserLocation } from '@haunt/lib/geo'
import type { UserLocation } from '@haunt/lib/geo'
import { quietPhone } from '../alerts/phone'
import { photoShelf } from '../platform/photoShelf'
import { forgetSession } from '../platform/supabaseClient'
import { createOutbox, subjectOf } from './outbox'
import { readSaved, removeSaved, writeSaved } from './saved'
import { sendWaiting } from './sendWaiting'

type Status = 'loading' | 'signed-out' | 'welcome' | 'ready' | 'error'
/** `trouble` is a server that answers, but not with anything usable. */
export type Connection = 'fine' | 'offline' | 'trouble'

/** How often to try again while something is unsent or out of date. */
const RETRY_MS = 30_000

interface AppValue {
  status: Status
  bootError: string | null
  /** Why the sign-in page is up when nobody pressed sign out. */
  signedOutNote: string | null
  /** What the server last said, with anything still waiting to be sent laid over it. */
  snapshot: AppSnapshot | null
  connection: Connection
  /** What this phone has done that the server hasn't heard about, oldest first. */
  waiting: WaitingChange[]
  retryChange: (id: string) => void
  /** Lets go of a change, and of whatever could only have followed it. */
  discardChange: (id: string) => void
  /** The username signed in with. Private, unlike the handle. */
  username: string | null
  location: UserLocation | null
  retry: () => void
  signIn: (username: string, password: string) => Promise<void>
  createAccount: (username: string, password: string) => Promise<void>
  /** Makes the handle theirs. The welcome stays up until `finishWelcome`. */
  claimHandle: (handle: string) => Promise<void>
  finishWelcome: () => void
  signOut: () => Promise<void>
  /** Resolves false when there was no position to be had. */
  locate: () => Promise<boolean>
  /*
   * Everything below is sent now if it can be, and kept on the phone if it can't.
   * Either way it counts as done; `waiting` tells the two apart. It throws only
   * when the server says no, or the phone won't keep it.
   */
  /** Checks where the phone is, and unseals the note if it's close enough. False if that has to wait for a signal. */
  arrive: (hauntId: string) => Promise<boolean>
  logVisit: (hauntId: string) => Promise<void>
  /**
   * Leaves a place, and resolves with it.
   * Trying again with the same id can only ever make one place.
   */
  leaveHaunt: (draft: HauntDraft, hauntId: string) => Promise<Haunt>
  dismissMissedVisit: (hauntId: string) => Promise<void>
  passHaunt: (hauntId: string, toHandle: string, note: string) => Promise<void>
  addStory: (hauntId: string, story: string) => Promise<void>
  /** Changes the name and note of a place left moments ago. */
  editHaunt: (hauntId: string, name: string, note: string) => Promise<void>
  /** Asks by exact handle. If they had already asked, it makes you friends. */
  askToKnow: (handle: string) => Promise<void>
  answerRequest: (handle: string, accept: boolean) => Promise<void>
  markNewsRead: () => Promise<void>
  /** An empty new password keeps the one they have. */
  changeSignIn: (username: string, password: string, currentPassword: string) => Promise<void>
  /*
   * These need a connection, and are never kept for later: someone who blocks a
   * person must be able to trust that it has happened.
   */
  /** Hides two people from each other, and ends the friendship. */
  block: (handle: string) => Promise<void>
  unblock: (handle: string) => Promise<void>
  blockedPeople: () => Promise<string[]>
  /** Tells whoever runs Haunt. A reported place also leaves this person's map. */
  report: (subject: ReportSubject, reason: ReportReason, details: string) => Promise<void>
  /** Makes a link that hands one place to one person, and resolves with its code. */
  makeInvite: (hauntId: string, note: string) => Promise<string>
  /** Works signed out. It throws when there is no answer. */
  readInvite: (code: string) => Promise<Invite>
  /** Resolves with the place, once it is on the map. Null when the connection was lost: ask again. */
  acceptInvite: (code: string) => Promise<string | null>
  /** Deletes the account for good, once the password shows whose phone this is. */
  deleteAccount: (password: string) => Promise<void>
  savePushToken: (token: string) => Promise<void>
  forgetPushToken: (token: string) => Promise<void>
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

const statusFor = (snapshot: AppSnapshot): Status => (snapshot.onboarded ? 'ready' : 'welcome')

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [bootError, setBootError] = useState<string | null>(null)
  const [signedOutNote, setSignedOutNote] = useState<string | null>(null)
  /** Only ever what the server said, so a refused change has nothing to undo. */
  const [server, setServer] = useState<AppSnapshot | null>(null)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [connection, setConnection] = useState<Connection>('fine')
  const [location, setLocation] = useState<UserLocation | null>(null)

  const backend = useRef<{ auth: AuthGateway; data: HauntDataSource; safety: Safety; invites: Invites } | null>(null)
  /** Goes up on every sign-in and sign-out, so a late answer for the last account is dropped. */
  const visit = useRef(0)
  /** Goes up around every change, so a refresh begun before one can't undo it. */
  const edits = useRef(0)

  const [outbox] = useState(() => createOutbox(localStorage, photoShelf))
  const account = useRef<string | null>(null)
  const [waiting, setWaiting] = useState<WaitingChange[]>([])
  const waitingNow = useRef<WaitingChange[]>([])
  const readWaiting = useCallback(() => {
    waitingNow.current = account.current ? outbox.all(account.current) : []
    setWaiting(waitingNow.current)
  }, [outbox])
  const snapshot = useMemo(
    () => server && sortWaiting(waiting).ready.reduce<AppSnapshot>((now, { change }) => ({ ...now, ...showChange(change, now) }), server),
    [server, waiting],
  )

  /** Changes whose sending failed: they may have gone through all the same. */
  const doubtful = useRef(new Set<string>())
  const underway = useRef(new Map<string, ReturnType<typeof sendOnce>>())

  const connect = useCallback(() => {
    backend.current ??= { auth: createSupabaseAuthGateway(), data: createSupabaseDataSource(), safety: createSupabaseSafety(), invites: createSupabaseInvites() }
    return backend.current
  }, [])

  const leave = useCallback(async (unasked = false) => {
    visit.current += 1
    // Saying goodbye to the server can take a while on a bad signal. Nothing may
    // start, or look as if the tap was missed, in the meantime.
    setStatus('loading')
    const unsent = waitingNow.current.length > 0
    // While there is still a session to do it with.
    await quietPhone((token) => connect().safety.forgetPushToken(token), unasked)
    await connect().auth.signOut().catch(() => undefined)
    forgetSession()
    clearCachedPosition()
    doubtful.current.clear()
    underway.current.clear()
    // What hasn't been sent stays on the phone, for when this account comes back.
    removeSaved()
    account.current = null
    readWaiting()
    setServer(null)
    setSession(null)
    setConnection('fine')
    setLocation(null)
    setSignedOutNote(
      unasked ? `You’ve been signed out. Sign in again to carry on.${unsent ? ' What hasn’t been sent is still on this phone.' : ''}` : null,
    )
    setStatus('signed-out')
  }, [connect, readWaiting])

  const enter = useCallback((who: AuthSession, seen: AppSnapshot) => {
    account.current = who.userId
    setSession(who)
    readWaiting()
    setServer(seen)
    setStatus(statusFor(seen))
  }, [readWaiting])

  /** Whether what's on screen came from the phone and is still to be checked. */
  const unchecked = useRef(false)

  const load = useCallback(async () => {
    const current = ++visit.current
    const saved = readSaved()
    unchecked.current = !!saved
    if (saved) {
      // Straight to the map, signal or not. The first refresh follows at once.
      setConnection(navigator.onLine ? 'fine' : 'offline')
      enter(saved.session, saved.snapshot)
      return
    }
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
      const loaded = await data.loadSnapshot()
      if (current !== visit.current) return
      setConnection('fine')
      enter(session, loaded)
    } catch (cause) {
      if (current !== visit.current) return
      const failure = toDataError(cause, "couldn't reach your places")
      if (failure.code === 'signed-out') {
        // The account behind this session is gone, so trying again can't help.
        await leave(true).catch(() => setStatus('signed-out'))
        return
      }
      setBootError(failure.message)
      setStatus('error')
    }
  }, [connect, enter, leave])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (server?.onboarded && session) writeSaved({ session, snapshot: server })
  }, [server, session])

  const refreshAgain = useRef<() => void>(() => undefined)
  const flushing = useRef(false)

  /**
   * Takes in a fresh answer, then sends what was waiting when it was asked for.
   *
   * An answer from before the latest change is thrown away: it can't say whether
   * that change landed.
   */
  const reading = useCallback(async (read: (data: HauntDataSource) => Promise<AppSnapshot>) => {
    const { data } = connect()
    const current = visit.current
    const before = edits.current
    const ids = new Set(sortWaiting(waitingNow.current).ready.map(({ id }) => id))
    const fresh = await read(data)
    if (current !== visit.current) return
    setConnection('fine')
    if (before !== edits.current) {
      if (sortWaiting(waitingNow.current).ready.length) refreshAgain.current()
      return
    }
    setServer(fresh)
    unchecked.current = false
    const who = account.current
    if (!ids.size || !who || flushing.current) return
    flushing.current = true
    const change = (act: () => void) => {
      edits.current += 1
      act()
      readWaiting()
    }
    try {
      const ended = await sendWaiting({
        source: data,
        fresh,
        ids,
        waiting: () => (current === visit.current ? waitingNow.current : null),
        settle: (id, patch) => change(() => {
          outbox.forget(who, [id])
          if (patch) setServer((now) => now && { ...now, ...patch(now) })
        }),
        refuse: (id, why) => change(() => outbox.refuse(who, id, why)),
      })
      if (current !== visit.current) return
      if (ended === 'offline') setConnection('offline')
      else if (ended === 'signed-out') await leave(true)
      // Something done while these were on their way.
      else if (sortWaiting(waitingNow.current).ready.length) refreshAgain.current()
    } finally {
      flushing.current = false
    }
  }, [connect, leave, outbox, readWaiting])

  /** `reached` is whether the server answered too. */
  const findAndRead = useCallback(async (): Promise<{ found: boolean; reached: boolean }> => {
    const current = visit.current
    // A refusal is remembered for a minute, and settings may have changed since.
    clearCachedPosition()
    let found: UserLocation | null = null
    let reached = true
    try {
      await new Promise<void>((resolve, reject) => {
        void reading(async (data) => {
          const result = await data.requestLocation()
          found = result.location
          // The position is ready now. Sending what's waiting can take its time.
          setTimeout(resolve)
          return result.snapshot
        }).catch(reject)
      })
    } catch (cause) {
      const { code } = toDataError(cause, '')
      if (code !== 'network' && navigator.onLine) throw cause
      if (current !== visit.current) return { found: false, reached: false }
      reached = false
      setConnection('offline')
      // The phone knows where it is without any help.
      found = await requestUserLocation({ enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 })
    }
    if (current !== visit.current) return { found: false, reached: false }
    if (found) setLocation(found)
    return { found: found !== null, reached }
  }, [reading])
  const locate = useCallback(async () => (await findAndRead()).found, [findAndRead])

  /**
   * Sends one change, or keeps it on the phone if there is no connection.
   *
   * Once anything is waiting, whatever comes after waits behind it: a pass of a
   * place that hasn't been made yet has to arrive second. A lost answer looks the
   * same as a lost request, so a second try always asks the server first.
   */
  const sendOnce = useCallback(async (change: Change): Promise<Haunt | undefined> => {
    const current = visit.current
    const who = account.current
    if (!who) throw new Error('you are signed out')
    const { data } = connect()
    const subject = subjectOf(change)
    const take = (patch: (now: AppSnapshot) => Partial<AppSnapshot>) => {
      doubtful.current.delete(subject)
      if (current !== visit.current) return
      setConnection('fine')
      setServer((now) => now && { ...now, ...patch(now) })
      // It worked this time, so an earlier refusal of the same thing is over.
      const over = waitingNow.current.filter((item) => item.refused !== undefined && subjectOf(item.change) === subject)
      if (over.length) {
        outbox.forget(who, over.map(({ id }) => id))
        readWaiting()
        refreshAgain.current()
      }
    }
    edits.current += 1
    try {
      if (navigator.onLine && sortWaiting(waitingNow.current).ready.length === 0) {
        try {
          if (doubtful.current.has(subject)) {
            const fresh = await data.loadSnapshot()
            if (alreadyLanded(change, fresh)) {
              take(() => fresh)
              return 'hauntId' in change ? fresh.haunts.find(({ id }) => id === change.hauntId) : undefined
            }
          }
          const { patch, haunt } = await sendChange(data, change)
          take(patch)
          return haunt
        } catch (cause) {
          const failure = toDataError(cause, "that didn't go through")
          // A place meant for one person is gone the moment their visit is saved, so
          // reading it back fails even though the visit counted.
          if (change.kind === 'visit' && failure.code === 'not-found') {
            const fresh = await data.loadSnapshot().catch(() => null)
            if (fresh && alreadyLanded(change, fresh)) return void take(() => fresh)
          }
          // Signed out from elsewhere: kept like anything unsent, for when they're
          // back. The refresh that follows is what shows them the way in.
          if (failure.code !== 'network' && failure.code !== 'signed-out' && navigator.onLine) {
            if (current === visit.current) doubtful.current.add(subject)
            throw failure
          }
        }
        if (current === visit.current) setConnection('offline')
      } else if (!navigator.onLine) setConnection('offline')

      await outbox.keep(who, change).catch(() => {
        throw new Error('there’s no connection, and this phone couldn’t save that for later')
      })
      if (current === visit.current) {
        readWaiting()
        if (navigator.onLine) refreshAgain.current()
      }
    } finally {
      edits.current += 1
    }
  }, [connect, outbox, readWaiting])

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
    try {
      const permission = await Location.getForegroundPermissionsAsync()
      let reached = true
      if (permission.granted) reached = (await findAndRead()).reached
      else await reading((data) => data.loadSnapshot())
      return reached && navigator.onLine
    } catch (cause) {
      if (current !== visit.current) return false
      // What is already on the map is better than an error over it, unless the
      // session has ended: then nothing here would work again until signing in.
      const { code } = toDataError(cause, '')
      if (code === 'signed-out') await leave(true)
      else setConnection(code === 'network' || !navigator.onLine ? 'offline' : 'trouble')
      return false
    }
  }, [findAndRead, leave, reading])
  useEffect(() => {
    let due: ReturnType<typeof setTimeout> | undefined
    // On the next turn, so whatever asked for it has finished first.
    refreshAgain.current = () => {
      clearTimeout(due)
      due = setTimeout(() => void refresh(), 50)
    }
    return () => clearTimeout(due)
  }, [refresh])

  // Coming back to the app is when friends' new places should have appeared.
  useEffect(() => {
    if (status !== 'ready') return
    void Location.getForegroundPermissionsAsync().catch(() => null).then((permission) => {
      const left = sortWaiting(waitingNow.current).ready.length > 0
      if (permission?.granted || unchecked.current || left) void refresh()
    })
    const listener = NativeAppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh()
    })
    let online = navigator.onLine
    const network = Network.addNetworkStateListener(() => {
      if (online === navigator.onLine) return
      online = navigator.onLine
      // Nearby alerts can wake the app in a pocket, where it has no business
      // reading a position. Opening it refreshes anyway.
      if (online && NativeAppState.currentState !== 'background') void refresh()
      else setConnection('offline')
    })
    return () => {
      listener.remove()
      network.remove()
    }
  }, [status, refresh])

  const behind = connection !== 'fine' || sortWaiting(waiting).ready.length > 0
  useEffect(() => {
    if (status !== 'ready' || !behind) return
    const timer = setInterval(() => {
      if (navigator.onLine && NativeAppState.currentState === 'active') void refresh()
    }, RETRY_MS)
    return () => clearInterval(timer)
  }, [behind, refresh, status])

  const username = session?.username ?? null

  /** What to say about a failure. If the session has ended, the refresh shows the way in. */
  const sorry = useCallback((cause: unknown, words: string) => {
    const failure = toDataError(cause, words)
    if (failure.code === 'signed-out') refreshAgain.current()
    return spoken(failure)
  }, [])

  /** For what can't wait on the phone. `patch` is what the screen should show at once. */
  const now = useCallback(async (act: (safety: Safety) => Promise<void>, patch: (seen: AppSnapshot) => Partial<AppSnapshot>) => {
    const current = visit.current
    edits.current += 1
    try {
      await act(connect().safety)
      if (current !== visit.current) return
      setServer((seen) => seen && { ...seen, ...patch(seen) })
      refreshAgain.current()
    } catch (cause) {
      throw sorry(cause, 'that didn’t go through')
    } finally {
      edits.current += 1
    }
  }, [connect, sorry])
  const readInvite = useCallback((code: string) => connect().invites.read(code), [connect])
  const acceptInvite = useCallback(async (code: string) => {
    edits.current += 1
    let id: string
    try {
      id = await connect().invites.accept(code)
    } catch (cause) {
      const failure = toDataError(cause, 'couldn’t open that invite')
      if (failure.code === 'signed-out') refreshAgain.current()
      if (failure.code !== 'network') throw failure
      setConnection('offline')
      return null
    } finally {
      edits.current += 1
    }
    // Accepting twice is harmless, so without the place to show it starts over.
    return (await refresh()) ? id : null
  }, [connect, refresh])
  /** The server may not check a password by itself, so signing in with it is what proves whose phone this is. */
  const prove = useCallback(async (password: string) => {
    if (!username) return
    await connect().auth.signInWithUsernamePassword(username, password).catch((cause) => {
      const failure = toDataError(cause, '')
      throw failure.code === 'unknown' ? new Error('that isn’t your current password') : spoken(failure)
    })
  }, [connect, username])

  const value = useMemo<AppValue>(
    () => ({
      status,
      bootError,
      signedOutNote,
      snapshot,
      connection,
      waiting,
      retryChange: (id) => {
        if (!account.current) return
        outbox.refuse(account.current, id, undefined)
        readWaiting()
        refreshAgain.current()
      },
      discardChange: (id) => {
        const target = waitingNow.current.find((item) => item.id === id)
        if (!target || !account.current) return
        const place = 'hauntId' in target.change ? target.change.hauntId : null
        const { held } = sortWaiting(waitingNow.current)
        const followers = held.filter(({ change }) => 'hauntId' in change && change.hauntId === place)
        outbox.forget(account.current, [target, ...followers].map((item) => item.id))
        readWaiting()
      },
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
        try {
          setServer(await connect().data.completeOnboarding(`@${handle}`))
        } catch (cause) {
          throw sorry(cause, "couldn't claim that handle")
        }
      },
      finishWelcome: () => setStatus('ready'),
      signOut: () => leave(),
      arrive: async (hauntId) => {
        const fix = await connect().data.readArrivalFix()
        return !!(await send({ kind: 'arrive', hauntId, fix }))
      },
      logVisit: async (hauntId) => void (await send({ kind: 'visit', hauntId })),
      leaveHaunt: async (draft, hauntId) =>
        (await send({ kind: 'drop', hauntId, draft })) ?? newHauntFromDraft(draft, { id: hauntId, finderHandle: server?.user.handle ?? '' }),
      dismissMissedVisit: async (hauntId) => void (await send({ kind: 'dismiss', hauntId })),
      passHaunt: async (hauntId, toHandle, note) => void (await send({ kind: 'pass', hauntId, toHandle, note })),
      editHaunt: async (hauntId, name, note) => void (await send({ kind: 'edit', hauntId, name, note })),
      addStory: async (hauntId, story) => void (await send({ kind: 'share', hauntId, story })),
      askToKnow: async (handle) => void (await send({ kind: 'ask', handle })),
      answerRequest: async (handle, accept) => void (await send({ kind: accept ? 'accept' : 'ignore', handle })),
      markNewsRead: async () => void (await send({ kind: 'read' })),
      changeSignIn: async (name, password, currentPassword) => {
        const { auth } = connect()
        await prove(currentPassword)
        setSession(await auth.setCredentials(name, password, currentPassword))
      },
      block: (handle) => now((safety) => safety.block(handle), ({ friends, friendRequests, haunts }) => ({
        friends: friends.filter((one) => one.handle !== handle),
        friendRequests: friendRequests.filter((one) => one.handle !== handle),
        haunts: haunts.filter(({ finderHandle }) => finderHandle !== handle),
      })),
      unblock: (handle) => now((safety) => safety.unblock(handle), () => ({})),
      blockedPeople: () => connect().safety.blocked().catch((cause) => {
        throw sorry(cause, 'couldn’t read who you blocked')
      }),
      report: (subject, reason, details) => now(
        (safety) => safety.report(subject, reason, details),
        ({ haunts }) => ('hauntId' in subject ? { haunts: haunts.filter(({ id }) => id !== subject.hauntId) } : {}),
      ),
      makeInvite: (hauntId, note) => {
        if (waitingNow.current.some(({ change }) => change.kind === 'drop' && change.hauntId === hauntId)) {
          return Promise.reject(new Error('this place is still only on your phone. try again once it’s been sent'))
        }
        return connect().invites.make(hauntId, note).catch((cause) => {
          throw sorry(cause, 'couldn’t make that invite')
        })
      },
      readInvite,
      acceptInvite,
      deleteAccount: async (password) => {
        const who = session?.userId
        if (!who) throw new Error('you are signed out')
        await prove(password)
        await connect().safety.deleteAccount(who).catch((cause) => {
          throw sorry(cause, 'couldn’t delete your account')
        })
        outbox.forget(who, outbox.all(who).map(({ id }) => id))
        await leave()
        setSignedOutNote('Your account is gone, and everything in it.')
      },
      savePushToken: (token) => connect().safety.savePushToken(token),
      forgetPushToken: (token) => connect().safety.forgetPushToken(token),
      refresh,
    }),
    [status, bootError, signedOutNote, snapshot, server, connection, waiting, username, location, locate, load, connect, leave, send, refresh, outbox, readWaiting, now, sorry, prove, session, readInvite, acceptInvite],
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
