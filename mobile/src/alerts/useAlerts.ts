import { useEffect } from 'react'
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native'
import * as Notifications from 'expo-notifications'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { keepNews, keepWatch } from './phone'
import { opens, worthWatching } from './rules'

/** Keeps the phone's alerts in step with the map, and opens what a tapped one was about. */
export function useAlerts(navigation: NavigationContainerRefWithCurrent<Screens>, ready: boolean) {
  const { snapshot, location, refresh, savePushToken } = useApp()

  useEffect(() => {
    // Trying again on the next change is enough: nothing here is worth an error.
    if (snapshot) void keepWatch(worthWatching(snapshot.haunts, snapshot.user.handle, location)).catch(() => undefined)
  }, [snapshot, location])

  useEffect(() => {
    void keepNews(savePushToken).catch(() => undefined)
    // Once per launch.
  }, [])

  // News that arrives while the app is open should be there when they look.
  useEffect(() => {
    const arrived = Notifications.addNotificationReceivedListener(() => void refresh())
    return () => arrived.remove()
  }, [refresh])

  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    if (!ready || !tapped || tapped.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return
    Notifications.clearLastNotificationResponse()
    const to = opens(tapped.notification.request.content.data)
    if (!to) return
    void (async () => {
      if (to.screen === 'Profile') return navigation.navigate('Profile')
      // A place just passed on isn't on this phone yet.
      if (!snapshot?.haunts.some(({ id }) => id === to.id)) await refresh()
      if (navigation.isReady()) navigation.navigate(to.screen, { id: to.id })
    })()
  }, [ready, tapped])
}
