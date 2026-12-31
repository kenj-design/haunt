/**
 * The note left at a haunt, under fog until its reader has made it there.
 *
 * It stays one panel throughout, so when the place opens the fog lifts off the
 * words where they lie. Until then there are no words on the phone to uncover:
 * the server only sends them once it agrees someone arrived.
 */
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, FadeIn, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { Haunt } from '@haunt/domain'
import { LockIcon } from '../components/icons'
import { Panel } from '../components/ink'
import { FogSheet } from '../map/HauntArt'
import { useApp } from '../state/AppState'
import { color, COLUMN, mono } from '../theme'

const LIFT_MS = 3200

export function Note({ haunt, clock, opening = false }: { haunt: Haunt; clock: SharedValue<number>; opening?: boolean }) {
  const { waiting } = useApp()
  /** Made it, but the server hasn't been told, and it alone has the words. */
  const saved = waiting.some(({ change }) => change.kind === 'arrive' && change.hauntId === haunt.id) && haunt.status !== 'locked'
  const sealed = haunt.status === 'locked' || saved
  // Only a note opened just now makes an entrance; one opened before is just there.
  const [starts] = useState(sealed || opening)
  const width = Math.min(useWindowDimensions().width, COLUMN) - 40
  const still = useReducedMotion()
  const clear = useSharedValue(starts ? 0 : 1)
  const [foggy, setFoggy] = useState(starts)

  useEffect(() => {
    if (sealed) return
    clear.value = withDelay(still ? 0 : 250, withTiming(1, { duration: still ? 200 : LIFT_MS, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (done) scheduleOnRN(setFoggy, false)
    }))
  }, [clear, sealed, still])

  return (
    <Panel style={styles.panel}>
      {sealed ? (
        <View style={styles.sealed}>
          <LockIcon size={16} tint="rgba(236,235,242,0.8)" />
          <Text style={styles.waiting}>{saved ? 'saved that you made it.\nthe note opens once you’re back online' : 'a note waits for you there'}</Text>
        </View>
      ) : (
        <Animated.View entering={starts ? FadeIn.delay(still ? 0 : 700).duration(still ? 160 : 1400) : undefined}>
          <Text style={styles.from}>
            {haunt.finderHandle === '???' || !haunt.arrivalNote ? 'the note' : <><Text style={styles.handle}>{haunt.finderHandle}</Text> left this here</>}
          </Text>
          <Text style={styles.words} selectable>{haunt.arrivalNote || 'no note was left here.'}</Text>
        </Animated.View>
      )}
      {foggy && (
        <View style={[styles.fog, sealed && styles.behind]} pointerEvents="none">
          <FogSheet haunt={haunt} size={width * 1.3} clock={clock} clear={clear} />
        </View>
      )}
    </Panel>
  )
}

const styles = StyleSheet.create({
  panel: { minHeight: 168, justifyContent: 'center', padding: 24, overflow: 'hidden' },
  sealed: { alignItems: 'center', gap: 10 },
  waiting: { textAlign: 'center', lineHeight: 22, color: color.noteInk, fontSize: 15, letterSpacing: -0.2, textShadowColor: '#000', textShadowRadius: 8 },
  from: { color: 'rgba(236,235,242,0.62)', fontSize: 13 },
  handle: { fontFamily: mono },
  words: { marginTop: 12, color: color.noteInk, fontSize: 21, fontWeight: '500', lineHeight: 31, letterSpacing: -0.4 },
  fog: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  behind: { zIndex: -1 },
})
