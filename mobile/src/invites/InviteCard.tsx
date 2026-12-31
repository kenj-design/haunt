/** The invite this phone is holding, as the form shows it on the way in. */
import { useEffect, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import type { Invite } from '@haunt/data/supabase/supabaseInvites'
import { Panel } from '../components/ink'
import { useApp } from '../state/AppState'
import { color, mono } from '../theme'
import { letInviteGo, useInvite } from './incoming'
import { CLOSED, USED } from './words'

export type OpenInvite = Exclude<Invite, 'used' | null>

/** What it is, once it's been read. `over` is why one had to be let go. */
export function useHeldInvite() {
  const { readInvite } = useApp()
  const code = useInvite()
  const [invite, setInvite] = useState<OpenInvite | null>(null)
  const [over, setOver] = useState<string | null>(null)
  useEffect(() => {
    setInvite(null)
    if (!code) return
    let current = true
    setOver(null)
    void readInvite(code).then((found) => {
      if (!current) return
      if (found && found !== 'used') return setInvite(found)
      const { title, why } = found ? USED : CLOSED
      setOver(`${title}. ${why}`)
      letInviteGo()
      // Without a signal it still says that something is waiting.
    }, () => undefined)
    return () => {
      current = false
    }
  }, [code, readInvite])
  return { held: code !== null, invite, over }
}

export function InviteCard({ invite, full = false }: { invite: OpenInvite | null; /** With their note. */ full?: boolean }) {
  return (
    <Panel style={full ? styles.full : styles.card}>
      <Text style={styles.small}>{invite ? <><Text style={styles.mono}>{invite.from}</Text> kept a place for you</> : 'a place is waiting for you'}</Text>
      {invite && <Text style={full ? styles.big : styles.name} numberOfLines={full ? 3 : 1}>{invite.name}</Text>}
      {full && !!invite?.note && <Text style={styles.note}>“{invite.note}”</Text>}
    </Panel>
  )
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 18, paddingVertical: 12, gap: 2 },
  full: { padding: 20, gap: 8 },
  name: { color: color.ink, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  big: { color: color.ink, fontSize: 24, lineHeight: 29, fontWeight: '600', letterSpacing: -0.6 },
  note: { marginTop: 4, color: color.noteInk, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  small: { color: color.ink2, fontSize: 13, lineHeight: 19 },
  mono: { fontFamily: mono },
})
