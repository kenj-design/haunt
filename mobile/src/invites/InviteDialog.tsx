/** An invite that arrives while someone is already in, on a page of its own over whatever they were doing. */
import { useEffect, useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import { lampDark, passedNote } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { InkButton } from '../components/ink'
import { FormNote } from '../components/ui'
import { color, mono } from '../theme'
import { InviteCard } from './InviteCard'
import type { Asking } from './useInvites'

export function InviteDialog({ asking, onOpen, onDismiss }: { asking: Asking | null; onOpen: () => void; onDismiss: () => void }) {
  // Still there to look at while it fades away.
  const [last, setLast] = useState(asking)
  useEffect(() => {
    if (asking) setLast(asking)
  }, [asking])
  const shown = asking ?? last
  const invite = shown?.invite
  return (
    <Modal visible={asking !== null} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={shown?.opening ? () => undefined : onDismiss}>
      {invite ? (
        <FormScreen art={passedNote} tilt={-1.6} title="You’re invited." big>
          <InviteCard invite={invite} full />
          {shown.said && <FormNote error={`${shown.said.title}. ${shown.said.why}`} hint={null} />}
          <View style={styles.actions}>
            <InkButton alive busy={shown.opening} onPress={onOpen}>open it</InkButton>
            <InkButton quiet disabled={shown.opening} onPress={onDismiss}>not now</InkButton>
          </View>
          <Text style={styles.small}>Opening it also asks <Text style={styles.mono}>{invite.from}</Text> to be friends.</Text>
        </FormScreen>
      ) : shown?.said ? (
        <FormScreen art={lampDark} tilt={-1.4} title={`${shown.said.title}.`} body={shown.said.why}>
          <InkButton alive onPress={onDismiss}>back to the map</InkButton>
        </FormScreen>
      ) : null}
    </Modal>
  )
}

const styles = StyleSheet.create({
  actions: { marginTop: 14 },
  small: { color: color.ink3, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  mono: { fontFamily: mono },
})
