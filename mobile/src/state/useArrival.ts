import { useCallback, useState } from 'react'
import { AccessibilityInfo, Linking } from 'react-native'
import * as Haptics from 'expo-haptics'
import * as Location from 'expo-location'
import { lampDark } from '../art/generated'
import { say } from '../dialog/say'
import { useApp } from './AppState'

/** What in Settings is stopping Haunt from telling where the phone is, if anything. */
export async function blockedBySettings(): Promise<string | null> {
  const permission = await Location.getForegroundPermissionsAsync().catch(() => null)
  if (!permission) return null
  if (!permission.granted) return 'Allow location for Haunt in Settings, so it can tell you made it.'
  // An approximate position can be kilometres out, which no place would accept.
  const rough = permission.ios?.accuracy === 'reduced' || permission.android?.accuracy === 'coarse'
  return rough ? 'Turn on precise location for Haunt in Settings. An approximate one is too far out to tell.' : null
}

export function offerSettings(why: string) {
  say({
    title: 'Haunt can’t see where you are',
    why,
    art: lampDark,
    choices: [{ text: 'open Settings', onPress: () => void Linking.openSettings() }],
    stay: 'not now',
  })
}

/** Saying "I'm here", and what to tell someone when they aren't. */
export function useArrival() {
  const { arrive } = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const attempt = useCallback(async (hauntId: string) => {
    setBusy(true)
    setError(null)
    try {
      const told = await arrive(hauntId)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      AccessibilityInfo.announceForAccessibility(told ? 'you made it. the note is open' : 'saved that you made it. the note opens once you’re back online')
      return true
    } catch (cause) {
      const settings = await blockedBySettings()
      if (settings) {
        offerSettings(settings)
      } else {
        const why = cause instanceof Error ? cause.message : 'couldn’t mark you as here'
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        AccessibilityInfo.announceForAccessibility(why)
        setError(why)
      }
      return false
    } finally {
      setBusy(false)
    }
  }, [arrive])

  return { attempt, busy, error }
}
