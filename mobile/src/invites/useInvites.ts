import { useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native'
import type { Screens } from '../navigation'
import { isFinal } from '@haunt/lib/pendingInvite'
import { toDataError } from '@haunt/data/dataSource'
import { useApp } from '../state/AppState'
import { letInviteGo, useInvite } from './incoming'
import { CLOSED, USED } from './words'

/**
 * Answers an invite once there is somebody to answer it.
 *
 * It asks first, because any page can open a link in the app, and opening the
 * place also asks its sender to be friends.
 */
export function useInvites(navigation: NavigationContainerRefWithCurrent<Screens>, ready: boolean) {
  const { snapshot, connection, readInvite, acceptInvite } = useApp()
  const code = useInvite()
  const handle = snapshot?.user.handle
  const asking = useRef<string | null>(null)

  useEffect(() => {
    if (!ready || !code || !handle || connection === 'offline' || asking.current === code) return
    asking.current = code
    const over = (title: string, why?: string) => {
      letInviteGo()
      asking.current = null
      Alert.alert(title, why)
    }
    const open = async () => {
      try {
        const id = await acceptInvite(code)
        // Null is a lost connection: it stays, and is asked again when there is one.
        if (id) letInviteGo()
        asking.current = null
        if (id && navigation.isReady()) navigation.navigate('Haunt', { id })
      } catch (cause) {
        const { code: why, message } = toDataError(cause, 'try again in a moment')
        // Anything else may be the server's trouble, so it waits for next time.
        if (isFinal(why)) letInviteGo()
        Alert.alert('That invite didn’t open', message)
      }
    }
    void (async () => {
      const invite = await readInvite(code).catch(() => undefined)
      if (invite === undefined) {
        // Tried again when the connection changes, or the next time it opens.
        asking.current = null
        return
      }
      if (invite === null) return over(CLOSED.title, CLOSED.why)
      if (invite === 'used') return over(USED.title, USED.why)
      if (invite.from.toLowerCase() === handle.toLowerCase()) {
        return over('That’s your own invite', 'It’s for someone else. Send them the link.')
      }
      Alert.alert(
        `${invite.from} kept a place for you`,
        `${invite.name}\n“${invite.note}”\n\nOpening it also asks ${invite.from} to be friends.`,
        [
          { text: 'not now', style: 'cancel', onPress: () => { letInviteGo(); asking.current = null } },
          { text: 'open it', isPreferred: true, onPress: () => void open() },
        ],
        { cancelable: false },
      )
    })()
  }, [ready, code, handle, connection, readInvite, acceptInvite])
}
