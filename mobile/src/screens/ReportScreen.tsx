/** Telling whoever runs Haunt that something is wrong with a place or a person. */
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import * as Haptics from 'expo-haptics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ReportReason } from '@haunt/data/supabase/supabaseSafety'
import { Header } from '../components/Header'
import { CheckIcon } from '../components/icons'
import { InkButton, Panel } from '../components/ink'
import { FormNote } from '../components/ui'
import type { Screens } from '../navigation'
import { confirmBlock } from '../safety/menu'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'

const REASONS: [ReportReason, string][] = [
  ['hurtful', 'hurtful, hateful or threatening'],
  ['sexual', 'sexual'],
  ['child', 'puts a child at risk'],
  ['danger', 'the place is dangerous, or someone is in danger'],
  ['private', 'somebody’s home, or private details'],
  ['spam', 'spam, or pretending to be someone'],
  ['other', 'something else'],
]

export default function ReportScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Report'>) {
  const { report, block } = useApp()
  const insets = useSafeAreaInsets()
  const { hauntId, name, handle } = route.params
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const toMap = () => navigation.popTo('Map')

  const send = async () => {
    if (!reason || busy) return
    setBusy(true)
    setError(null)
    try {
      await report(hauntId ? { hauntId } : { handle }, reason, details.trim())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setSent(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t send that report')
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <View style={[styles.page, styles.done]}>
        <View style={[column, styles.middle]} accessibilityLiveRegion="polite">
          <CheckIcon size={26} tint={color.ink} />
          <Text style={styles.big} accessibilityRole="header">Thank you for saying so</Text>
          <Text style={styles.words}>
            {hauntId ? 'It’s off your map, and we’ll look at it. ' : 'We’ll look at it. '}
            {handle} isn’t told who said something. If you don’t want to come across them again, you can block them too.
          </Text>
          <View style={styles.wide}>
            <InkButton onPress={toMap}>back to the map</InkButton>
            <InkButton quiet onPress={() => confirmBlock(handle, () => block(handle), toMap)}>{`block ${handle}`}</InkButton>
          </View>
        </View>
      </View>
    )
  }

  return (
    <View style={styles.page}>
      <Header title="Report" onBack={navigation.goBack} />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 28 }]}
      >
        <Text style={styles.lead}>What’s wrong with {name ?? handle}?</Text>
        <View style={styles.reasons} accessibilityRole="radiogroup">
          {REASONS.map(([id, words]) => (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityLabel={words}
              accessibilityState={{ checked: reason === id }}
              onPress={() => setReason(id)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Panel style={styles.reason}>
                <Text style={styles.reasonText}>{words}</Text>
                <View style={[styles.mark, reason === id && styles.marked]} />
              </Panel>
            </Pressable>
          ))}
        </View>
        <Panel>
          <TextInput
            accessibilityLabel="anything that would help, optional"
            placeholder="anything that would help (optional)"
            placeholderTextColor="rgba(255,255,255,0.4)"
            selectionColor={color.unvisited}
            keyboardAppearance="dark"
            multiline
            maxLength={1000}
            value={details}
            onChangeText={setDetails}
            style={styles.details}
          />
        </Panel>
        <View style={styles.send}>
          <FormNote error={error} hint="if someone is in danger right now, call your local emergency number first" />
          <InkButton busy={busy} disabled={!reason} onPress={() => void send()}>send report</InkButton>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { gap: 18, paddingHorizontal: 20, paddingTop: 10 },
  lead: { color: color.ink, fontSize: 17, lineHeight: 24 },
  reasons: { gap: 8 },
  pressed: { opacity: 0.7 },
  reason: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  reasonText: { flex: 1, color: color.ink2, fontSize: 14, lineHeight: 20 },
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  marked: { borderWidth: 6, borderColor: '#fff' },
  details: { minHeight: 96, padding: 16, color: color.ink, fontSize: 15, lineHeight: 21, textAlignVertical: 'top' },
  send: { gap: 8 },
  done: { justifyContent: 'center' },
  middle: { alignItems: 'center', gap: 14, paddingHorizontal: 32 },
  big: { color: color.ink, fontSize: 24, fontWeight: '500', letterSpacing: -0.4, textAlign: 'center' },
  words: { color: color.ink2, fontSize: 15, lineHeight: 23, textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 18, gap: 6 },
})
