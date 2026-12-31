/**
 * The front door for someone who was sent a place.
 *
 * A link that opens the app lands here with the place already on show. After an
 * install an iPhone has forgotten the link, so there is somewhere to paste it.
 */
import { useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { envelope, passedNote } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { InkButton } from '../components/ink'
import { Field, FormNote } from '../components/ui'
import { color, mono } from '../theme'
import { takeInvite } from './incoming'
import { InviteCard } from './InviteCard'
import type { OpenInvite } from './InviteCard'

const NOT_ONE = 'that doesn’t look like an invite link'

export function InviteScreen({ held, invite, over, onBack, onJoin, onSignIn }: {
  held: boolean
  invite: OpenInvite | null
  over: string | null
  onBack: () => void
  onJoin: () => void
  onSignIn: () => void
}) {
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  const take = (next: string) => {
    const took = takeInvite(next)
    setText(took ? '' : next)
    setWrong(!took && next.length > 0)
  }

  if (held) {
    return (
      <FormScreen key="held" art={passedNote} tilt={-1.6} title="You’re invited." big onBack={onBack}>
        <InviteCard invite={invite} full />
        <View style={styles.actions}>
          <InkButton alive onPress={onJoin}>join and open it</InkButton>
          <InkButton quiet onPress={onSignIn}>I have an account</InkButton>
        </View>
        {invite && <Text style={styles.small}>Opening it also asks <Text style={styles.mono}>{invite.from}</Text> to be friends.</Text>}
      </FormScreen>
    )
  }
  return (
    <FormScreen key="paste" art={envelope} tilt={-1.6} title="Got an invite?" big body="Paste the link your friend sent you." onBack={onBack}>
      <Field accessibilityLabel="invite link" placeholder="invite link" value={text} onChangeText={take} returnKeyType="done" />
      <FormNote error={over} hint={wrong ? NOT_ONE : null} />
      {Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable ? (
        // Apple's own button, which pastes without asking for permission first.
        <Clipboard.ClipboardPasteButton
          style={styles.paste}
          backgroundColor={color.ink}
          foregroundColor={color.bg}
          cornerStyle="capsule"
          displayMode="iconAndLabel"
          acceptedContentTypes={['plain-text', 'url']}
          onPress={(data) => data.type === 'text' && take(data.text)}
        />
      ) : (
        <InkButton alive onPress={() => void Clipboard.getStringAsync().then(take, () => setWrong(true))}>paste</InkButton>
      )}
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  actions: { marginTop: 14 },
  small: { color: color.ink3, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  mono: { fontFamily: mono },
  paste: { width: '100%', height: 54 },
})
