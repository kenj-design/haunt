/**
 * The line that shows while the phone and the server disagree.
 *
 * Quiet when there is nothing to do about it, and a button once there is
 * something to look at: what's still waiting, and anything that was refused.
 */
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { describeChange } from '@haunt/data/changes'
import { sortWaiting } from '@haunt/data/outbox'
import { useApp } from '../state/AppState'
import { color, COLUMN } from '../theme'
import { InkButton } from './ink'

const count = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`

/** Null when all is well, so a screen can make room only when it has to. */
export function useOfflineWords(): string | null {
  const { connection, waiting } = useApp()
  const { ready, refused } = sortWaiting(waiting)
  if (refused.length) return `${count(refused.length)} couldn’t be sent`
  if (connection === 'offline') return ready.length ? `offline · ${count(ready.length)} waiting` : 'offline · showing saved places'
  if (connection === 'trouble') return ready.length ? `couldn’t reach haunt · ${count(ready.length)} waiting` : 'couldn’t reach haunt · showing saved places'
  return ready.length ? `sending ${count(ready.length)}…` : null
}

export function OfflineLine({ style }: { style?: StyleProp<ViewStyle> }) {
  const { waiting } = useApp()
  const words = useOfflineWords()
  const [open, setOpen] = useState(false)
  const some = waiting.length > 0
  // Once everything is sent the list goes, and mustn't come back by itself.
  useEffect(() => {
    if (!some) setOpen(false)
  }, [some])
  if (!words) return null
  return (
    <Animated.View entering={FadeIn.duration(240)} exiting={FadeOut.duration(160)} style={[styles.place, style]} pointerEvents="box-none">
      <Pressable
        accessibilityRole={some ? 'button' : 'text'}
        accessibilityLabel={words}
        accessibilityHint={some ? 'shows what is waiting' : undefined}
        accessibilityLiveRegion="polite"
        disabled={!some}
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.line, pressed && styles.pressed]}
      >
        <Text style={[styles.words, some && styles.more]}>{words}</Text>
      </Pressable>
      {some && open && <WaitingList onClose={() => setOpen(false)} />}
    </Animated.View>
  )
}

function WaitingList({ onClose }: { onClose: () => void }) {
  const { waiting, snapshot, retryChange, discardChange } = useApp()
  const insets = useSafeAreaInsets()
  const { refused, held } = sortWaiting(waiting)
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.veil, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">{refused.length ? 'not everything got through' : 'saved on this phone'}</Text>
          <Text style={styles.small}>{refused.length ? 'try again, or let it go.' : 'these send themselves once you’re back online.'}</Text>
          <ScrollView style={styles.list} alwaysBounceVertical={false}>
            {waiting.map((item) => (
              <View key={item.id} style={styles.item}>
                <Text style={styles.what}>{describeChange(item.change, snapshot?.haunts ?? [])}</Text>
                {held.includes(item) && <Text style={styles.small}>waiting on the one above</Text>}
                {refused.includes(item) && (
                  <>
                    <Text style={[styles.small, styles.why]}>{item.refused}</Text>
                    <View style={styles.answers}>
                      <Answer label="try again" onPress={() => retryChange(item.id)} />
                      <Answer label="let it go" onPress={() => discardChange(item.id)} />
                    </View>
                  </>
                )}
              </View>
            ))}
          </ScrollView>
          <InkButton onPress={onClose}>close</InkButton>
        </View>
      </View>
    </Modal>
  )
}

const Answer = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.answer, pressed && styles.pressed]}>
    <Text style={styles.answerText}>{label}</Text>
  </Pressable>
)

const styles = StyleSheet.create({
  place: { alignItems: 'center' },
  line: { minHeight: 32, justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: color.glassLine, backgroundColor: color.card, paddingHorizontal: 14, paddingVertical: 6 },
  words: { color: color.ink2, fontSize: 12, textAlign: 'center' },
  more: { textDecorationLine: 'underline', textDecorationColor: 'rgba(255,255,255,0.35)' },
  pressed: { opacity: 0.7 },
  veil: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.72)' },
  card: { width: '100%', maxWidth: COLUMN - 60, maxHeight: '100%', padding: 22, borderRadius: 22, borderWidth: 1, borderColor: color.inkLine, backgroundColor: color.card },
  title: { color: color.ink, fontSize: 20, fontWeight: '600', letterSpacing: -0.5 },
  small: { marginTop: 4, color: color.ink3, fontSize: 13, lineHeight: 18 },
  why: { color: color.fof },
  list: { flexGrow: 0, flexShrink: 1, marginTop: 14, marginBottom: 14 },
  item: { paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  what: { color: color.ink, fontSize: 15, lineHeight: 21 },
  answers: { flexDirection: 'row', gap: 10, marginTop: 10 },
  answer: { minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: color.glassLine, paddingHorizontal: 18 },
  answerText: { color: color.ink2, fontSize: 14 },
})
