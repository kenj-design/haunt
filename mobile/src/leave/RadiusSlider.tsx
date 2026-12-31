import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { RADIUS, radiusAt } from './zone'

const KNOB = 26

export function RadiusSlider({ value, onChange, onSettle }: {
  value: number
  onChange: (metres: number) => void
  /** Once, when the finger lifts. */
  onSettle: (metres: number) => void
}) {
  const [width, setWidth] = useState(0)
  const share = (value - RADIUS.least) / (RADIUS.most - RADIUS.least)
  const reach = Math.max(1, width - KNOB)

  const at = (x: number) => {
    const next = radiusAt((x - KNOB / 2) / reach)
    if (next !== value) {
      void Haptics.selectionAsync()
      onChange(next)
    }
    return next
  }
  const drag = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin(({ x }) => void at(x))
    .onUpdate(({ x }) => void at(x))
    .onFinalize(({ x }) => onSettle(at(x)))

  const nudge = (by: number) => {
    const next = Math.min(RADIUS.most, Math.max(RADIUS.least, value + by))
    onChange(next)
    onSettle(next)
  }

  return (
    <GestureDetector gesture={drag}>
      <View
        collapsable={false}
        style={styles.area}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="radius"
        accessibilityValue={{ min: RADIUS.least, max: RADIUS.most, now: value, text: `${value} metres` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => nudge(nativeEvent.actionName === 'increment' ? 50 : -50)}
      >
        <View style={styles.track} />
        <View style={[styles.track, styles.filled, { width: share * reach + KNOB / 2 }]} />
        <View style={[styles.knob, { left: share * reach }]} />
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  area: { height: 48, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: 3, borderRadius: 2, backgroundColor: 'rgba(235,235,238,0.2)' },
  filled: { right: undefined, backgroundColor: '#d5d5d8' },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 1, borderColor: '#f2f2f4', backgroundColor: '#232326' },
})
