/** Everyone this person has blocked, and the way back. */
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Header } from '../components/Header'
import { Avatar, InkButton, Panel } from '../components/ink'
import { FormNote } from '../components/ui'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { color, column, mono } from '../theme'

export default function BlockedScreen({ navigation }: NativeStackScreenProps<Screens, 'Blocked'>) {
  const { blockedPeople, unblock } = useApp()
  const insets = useSafeAreaInsets()
  const large = useWindowDimensions().fontScale > 1.6
  const [people, setPeople] = useState<string[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const say = (cause: unknown) => setError(cause instanceof Error ? cause.message : 'that didn’t go through')

  const read = useCallback(() => {
    setError(null)
    void blockedPeople().then(setPeople, say)
  }, [])
  useEffect(read, [read])

  const letBack = async (handle: string) => {
    setBusy(handle)
    setError(null)
    try {
      await unblock(handle)
      setPeople((now) => now && now.filter((one) => one !== handle))
    } catch (cause) {
      say(cause)
    } finally {
      setBusy(null)
    }
  }

  return (
    <View style={styles.page}>
      <Header title="Blocked people" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 32 }]}>
        <Text style={styles.small}>
          You and they can’t see each other’s places, names or notes. Unblocking doesn’t make you friends again: one of you has to ask.
        </Text>
        {!people && !error && <ActivityIndicator color={color.ink3} accessibilityLabel="loading" />}
        {people?.length === 0 && <Text style={styles.none}>nobody</Text>}
        {people?.map((handle) => (
          <Panel key={handle} style={large ? styles.stack : styles.row}>
            <View style={[styles.who, !large && styles.fill]}>
              <Avatar handle={handle} />
              <Text style={styles.handle}>{handle}</Text>
            </View>
            <InkButton quiet label={`unblock ${handle}`} busy={busy === handle} disabled={!!busy && busy !== handle} onPress={() => void letBack(handle)}>unblock</InkButton>
          </Panel>
        ))}
        {error && <FormNote error={error} hint={null} />}
        {error && !people && <InkButton onPress={read}>try again</InkButton>}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { gap: 12, paddingHorizontal: 20, paddingTop: 10 },
  small: { marginBottom: 8, color: color.ink3, fontSize: 13, lineHeight: 20 },
  none: { paddingVertical: 24, color: color.ink3, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  // With large text the button goes under the name, rather than squeezing it out.
  stack: { gap: 4, paddingHorizontal: 14, paddingTop: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  handle: { flex: 1, color: color.ink, fontFamily: mono, fontSize: 14 },
})
