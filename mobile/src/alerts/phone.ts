/**
 * Alerts, as far as the phone is concerned.
 *
 * Nearby alerts are the phone's own work: it is given a few circles to watch,
 * and wakes this file when it enters one. No position is sent anywhere, and it
 * works with the app closed and without a signal.
 *
 * News is sent by the server, and needs the setup in the README first.
 */
import { AppState, Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { QUIET_MS } from './rules'
import type { Watched } from './rules'

const TASK = 'haunt-nearby'
const KEY = 'haunt-alerts-v1'

type Saved = {
  near: boolean
  news: boolean
  watching: Watched[]
  /** When each place last spoke up. */
  told: Record<string, number>
  pushToken: string | null
}
const NONE: Saved = { near: false, news: false, watching: [], told: {}, pushToken: null }

function saved(): Saved {
  try {
    return { ...NONE, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) }
  } catch {
    return NONE
  }
}
const save = (change: Partial<Saved>) => localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...change }))

export const chosen = (): Pick<Saved, 'near' | 'news'> => saved()

Notifications.setNotificationHandler({
  handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

// Out here because the phone may start the app only to run this, with no screen.
TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(TASK, async ({ data, error }) => {
  if (!error && data.eventType === Location.GeofencingEventType.Enter) await entered(data.region.identifier)
})

async function entered(id: string | undefined) {
  // With the map open, the place is already in front of them.
  if (AppState.currentState === 'active') return
  const { near, watching, told } = saved()
  const place = watching.find((one) => one.id === id)
  if (!near || !place || Date.now() - (told[place.id] ?? 0) < QUIET_MS) return
  save({ told: { ...told, [place.id]: Date.now() } })
  await Notifications.scheduleNotificationAsync({
    identifier: `near-${place.id}`,
    content: {
      title: 'You’re close to something',
      body: `${place.name}, left by ${place.by}, is somewhere around here.`,
      data: { kind: 'near', hauntId: place.id },
    },
    trigger: Platform.OS === 'android' ? { channelId: 'nearby' } : null,
  })
}

async function channels() {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync('nearby', { name: 'Places nearby', importance: Notifications.AndroidImportance.DEFAULT })
  await Notifications.setNotificationChannelAsync('news', { name: 'Quiet news', importance: Notifications.AndroidImportance.DEFAULT })
}

async function mayNotify(ask: boolean): Promise<boolean> {
  await channels()
  const { granted } = await Notifications.getPermissionsAsync()
  if (granted || !ask) return granted
  return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted
}

/** What stands in the way of nearby alerts, in words for Settings, or null if nothing does. */
export async function nearBlockedBy(ask: boolean): Promise<string | null> {
  const here = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync()
  if (!here.granted) return 'Allow location for Haunt in Settings, so your phone can tell when you’re near a place.'
  if (here.ios?.accuracy === 'reduced' || here.android?.accuracy === 'coarse') {
    return 'Turn on precise location for Haunt in Settings. An approximate one is too far out to tell.'
  }
  if (!(await mayNotify(ask))) return 'Allow notifications for Haunt in Settings.'
  // Asking can answer "no" while the question is still on screen, so a no to this
  // one is worth checking again when the app next becomes active.
  const always = ask ? await Location.requestBackgroundPermissionsAsync() : await Location.getBackgroundPermissionsAsync()
  return always.granted ? null : 'Set location to “Always” for Haunt in Settings. Otherwise your phone only looks while the app is open.'
}

export async function chooseNear(near: boolean): Promise<void> {
  save({ near })
  if (!near) await watch([])
}

/** Older phones without the hardware, and the iPhone simulator. */
const CANNOT = 'This phone can’t tell when it’s near a place.'

/** One at a time: the phone drops areas that are set again while it is still setting them. */
let turn: Promise<unknown> = Promise.resolve()
function watch(places: Watched[]): Promise<void> {
  const mine = turn.then(() => setWatch(places))
  turn = mine.catch(() => undefined)
  return mine
}

/** Watches these places and no others. Does nothing if they are the ones watched already. */
async function setWatch(places: Watched[]): Promise<void> {
  const started = await Location.hasStartedGeofencingAsync(TASK)
  if (places.length === 0) {
    save({ watching: [] })
    if (started) await Location.stopGeofencingAsync(TASK)
    return
  }
  // They come closest first, which changes with every step. The order means
  // nothing here, and setting the same areas again would only lose track of them.
  const inOrder = [...places].sort((a, b) => a.id.localeCompare(b.id))
  if (started && JSON.stringify(saved().watching) === JSON.stringify(inOrder)) return
  save({ watching: inOrder })
  try {
    await Location.startGeofencingAsync(TASK, inOrder.map(({ id, lat, lng, radiusM }) => (
      { identifier: id, latitude: lat, longitude: lng, radius: radiusM, notifyOnEnter: true, notifyOnExit: false }
    )))
  } catch (cause) {
    save({ watching: [] })
    if ((cause as { code?: string }).code === 'ERR_GEOFENCING_UNAVAILABLE') throw new Error(CANNOT)
    throw cause
  }
}

/** Keeps the phone's list in step with the map, as long as alerts are on and still allowed. */
export async function keepWatch(places: Watched[]): Promise<void> {
  const { near } = saved()
  await watch(near && !(await nearBlockedBy(false)) ? places : [])
}

/** Set by `eas init`. Until then there is no push service to talk to, and nothing offers it. */
const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId
export const newsReady = !!projectId

/** Gives the server somewhere to send news. Safe to call on every launch: addresses change. */
export async function keepNews(send: (token: string) => Promise<void>, ask = false): Promise<string | null> {
  if (!projectId || (!ask && !saved().news)) return null
  if (!(await mayNotify(ask))) return 'Allow notifications for Haunt in Settings.'
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId })
  await send(token)
  save({ news: true, pushToken: token })
  return null
}

export async function stopNews(forget: (token: string) => Promise<void>): Promise<void> {
  const { pushToken } = saved()
  if (pushToken) await forget(pushToken)
  save({ news: false, pushToken: null })
}

/**
 * Leaves nothing of this account in the phone's alerts.
 *
 * Being signed out unasked keeps what was chosen, since the same person is about
 * to come back. Never throws: signing out has to work whatever happens here.
 */
export async function quietPhone(forget: (token: string) => Promise<void>, coming: boolean): Promise<void> {
  const { near, news, pushToken } = saved()
  const quietly = (work: Promise<unknown>) => work.catch(() => undefined)
  await quietly(watch([]))
  await quietly(Notifications.dismissAllNotificationsAsync())
  if (pushToken) await quietly(forget(pushToken))
  localStorage.setItem(KEY, JSON.stringify(coming ? { ...NONE, near, news } : NONE))
}
