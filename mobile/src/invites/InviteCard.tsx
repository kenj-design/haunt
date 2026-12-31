/** On the way in: the place that is waiting, or somewhere to paste the link to one. */
import { useEffect, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import type { Invite } from '@haunt/data/supabase/supabaseInvites'
import { Panel } from '../components/ink'
import { Button, Field, FormNote } from '../components/ui'
import { useApp } from '../state/AppState'
import { color, mono } from '../theme'
import { letInviteGo, takeInvite, useInvite } from './incoming'
import { CLOSED, USED } from './words'

export function InviteCard() {
  const { readInvite } = useApp()
  const code = useInvite()
  const [invite, setInvite] = useState<Exclude<Invite, 'used' | null> | null>(null)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    setInvite(null)
    if (!code) return
    let current = true
    setNote(null)
    void readInvite(code).then((found) => {
      if (!current) return
      if (found && found !== 'used') return setInvite(found)
      const { title, why } = found ? USED : CLOSED
      setNote(`${title}. ${why}`)
      letInviteGo()
      // Without a signal the card still says that something is waiting.
    }, () => undefined)
    return () => {
      current = false
    }
  }, [code, readInvite])

  if (code) {
    return (
      <Panel style={styles.card}>
        <Text style={styles.small}>{invite ? <><Text style={styles.mono}>{invite.from}</Text> kept a place for you</> : 'a place is waiting for you'}</Text>
        {invite && <Text style={styles.name} numberOfLines={2}>{invite.name}</Text>}
        <Text style={styles.small}>It opens once you’re in.</Text>
      </Panel>
    )
  }
  return note ? <FormNote error={note} hint={null} /> : null
}

export function PasteInvite() {
  const code = useInvite()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  if (code) return null
  if (!open) return <Button quiet onPress={() => setOpen(true)}>got an invite? paste the link</Button>
  return (
    <>
      <Field
        autoFocus
        accessibilityLabel="invite link"
        placeholder="paste the link you were sent"
        value={text}
        onChangeText={(next) => {
          setText(next)
          if (takeInvite(next)) {
            setText('')
            setOpen(false)
          }
        }}
      />
      <FormNote error={null} hint={text ? 'that doesn’t look like an invite link' : null} />
    </>
  )
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 5 },
  name: { color: color.ink, fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  small: { color: color.ink2, fontSize: 13, lineHeight: 19 },
  mono: { fontFamily: mono },
})
