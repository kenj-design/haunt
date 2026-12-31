import { useCallback, useEffect, useRef, useState } from 'react'
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native'
import type { Screens } from '../navigation'
import { isFinal } from '@haunt/lib/pendingInvite'
import { toDataError } from '@haunt/data/dataSource'
import { useApp } from '../state/AppState'
import { letInviteGo, useInvite } from './incoming'
import type { OpenInvite } from './InviteCard'
import { CLOSED, USED } from './words'

export type Asking = {
  invite: OpenInvite | null
  /** Why there is nothing to open, or why it didn't open just now. */
  said: { title: string; why: string } | null
  opening: boolean
}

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
  const reading = useRef<string | null>(null)
  const [asking, setAsking] = useState<Asking | null>(null)

  useEffect(() => {
    if (!ready || !code || !handle || connection === 'offline' || reading.current === code) return
    reading.current = code
    const over = (said: Asking['said']) => {
      letInviteGo()
      reading.current = null
      setAsking({ invite: null, said, opening: false })
    }
    void (async () => {
      const invite = await readInvite(code).catch(() => undefined)
      // A newer link came in while this one was being read.
      if (reading.current !== code) return
      if (invite === undefined) {
        // Tried again when the connection changes, or the next time it opens.
        reading.current = null
        return
      }
      if (invite === null) return over(CLOSED)
      if (invite === 'used') return over(USED)
      if (invite.from.toLowerCase() === handle.toLowerCase()) {
        return over({ title: 'That’s your own invite', why: 'It’s for someone else. Send them the link.' })
      }
      setAsking({ invite, said: null, opening: false })
    })()
  }, [ready, code, handle, connection, readInvite])

  const dismiss = useCallback(() => {
    letInviteGo()
    reading.current = null
    setAsking(null)
  }, [])

  const open = useCallback(async () => {
    if (!code) return
    setAsking((now) => now && { ...now, said: null, opening: true })
    try {
      const id = await acceptInvite(code)
      // Null is a lost connection: it stays, and is asked again when there is one.
      if (id) letInviteGo()
      reading.current = null
      setAsking(null)
      if (id && navigation.isReady()) navigation.navigate('Haunt', { id })
    } catch (cause) {
      const { code: why, message } = toDataError(cause, 'try again in a moment')
      // Anything else may be the server's trouble, so it can be tried again.
      const final = isFinal(why)
      if (final) {
        letInviteGo()
        reading.current = null
      }
      setAsking((now) => now && { invite: final ? null : now.invite, said: { title: 'That invite didn’t open', why: message }, opening: false })
    }
  }, [acceptInvite, code, navigation])

  return { asking, open, dismiss }
}
