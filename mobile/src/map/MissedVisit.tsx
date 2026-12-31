/** Asks about a place someone passed close to without saying so. */
import { useState } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated'
import type { Haunt } from '@haunt/domain'
import { CloseIcon } from '../components/icons'
import { InkButton } from '../components/ink'
import { FormNote, RoundButton } from '../components/ui'
import { useApp } from '../state/AppState'
import { useArrival } from '../state/useArrival'
import { color, floatMargin } from '../theme'

export function MissedVisit({ haunt, top, onArrived }: { haunt: Haunt; top: number; onArrived: (haunt: Haunt) => void }) {
  const { dismissMissedVisit } = useApp()
  const { attempt, busy, error } = useArrival()
  const side = floatMargin(useWindowDimensions().width)
  // A folding iPhone keeps its clock down the right side, over the close button.
  const right = Math.max(side, useSafeAreaInsets().right)
  const [gone, setGone] = useState(false)
  if (gone) return null

  const dismiss = () => {
    setGone(true)
    // If this doesn't get through, being asked once more later is no harm.
    void dismissMissedVisit(haunt.id).catch(() => undefined)
  }
  return (
    <Animated.View entering={FadeInUp.duration(260)} exiting={FadeOut.duration(160)} style={[styles.card, { top, left: side, right }]}>
      <View style={styles.head}>
        <Text style={styles.words}>
          looks like you were near <Text style={styles.name}>{haunt.name}</Text>. did you make it?
        </Text>
        <RoundButton label="dismiss" onPress={dismiss}><CloseIcon size={16} /></RoundButton>
      </View>
      <View style={styles.answers}>
        <View style={styles.answer}>
          <InkButton busy={busy} onPress={() => void attempt(haunt.id).then((landed) => landed && onArrived(haunt))}>I made it</InkButton>
        </View>
        <View style={styles.answer}><InkButton quiet disabled={busy} onPress={dismiss}>not this time</InkButton></View>
      </View>
      {error && <FormNote error={error} hint={null} />}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  card: { position: 'absolute', padding: 14, borderRadius: 26, borderWidth: 1, borderColor: color.inkLine, backgroundColor: color.card },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  words: { flex: 1, paddingLeft: 4, paddingTop: 2, color: color.ink2, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  name: { color: color.ink, fontWeight: '600' },
  answers: { flexDirection: 'row', marginTop: 10, gap: 8 },
  answer: { flex: 1 },
})
