/** Drawing a sign of your own for a place. */
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import type { NormalizedPoint } from '@haunt/domain'
import { Header } from '../components/Header'
import { ClearIcon, PencilIcon, UndoIcon } from '../components/icons'
import { InkButton } from '../components/ink'
import { color, column } from '../theme'
import { begin, extend, finish, undo } from './strokes'

export function DrawSign({ initial, onCancel, onSave }: {
  initial: NormalizedPoint[]
  onCancel: () => void
  onSave: (points: NormalizedPoint[]) => void
}) {
  const [points, setPoints] = useState(initial)
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const side = Math.min(width - 48, height * 0.46, 380)

  const draw = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .maxPointers(1)
    // The touches themselves: a pan only reports once it is sure it is one,
    // which cuts the start off every stroke.
    .onTouchesDown(({ allTouches: [touch] }) => setPoints((now) => begin(now, touch.x / side, touch.y / side)))
    .onTouchesMove(({ allTouches: [touch] }) => setPoints((now) => extend(now, touch.x / side, touch.y / side)))
    .onFinalize(() => setPoints(finish))

  const line = points
    .map(({ x, y, move }, index) => `${index === 0 || move ? 'M' : 'L'} ${x * 100} ${y * 100}`)
    .join(' ')

  return (
    <Modal animationType="fade" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.page}>
        <Header title="draw a symbol" onBack={onCancel} />
        <View style={[styles.body, column, { paddingBottom: insets.bottom + 24 }]}>
          <Text style={styles.hint}>make a mark for this place</Text>
          <GestureDetector gesture={draw}>
            <View
              style={[styles.pad, { width: side, height: side }]}
              collapsable={false}
              accessible
              accessibilityLabel="drawing area. to skip drawing, go back and pick a symbol"
            >
              <Svg width="100%" height="100%" viewBox="0 0 100 100">
                <Path d={line} fill="none" stroke="#f2f2f4" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              {points.length === 0 && (
                <View style={styles.empty} pointerEvents="none">
                  <PencilIcon size={18} tint="rgba(240,240,243,0.45)" weight={1.4} />
                  <Text style={styles.emptyText}>draw here</Text>
                </View>
              )}
            </View>
          </GestureDetector>
          <View style={styles.tools}>
            <Tool label="undo" off={!points.length} onPress={() => setPoints(undo)}><UndoIcon size={16} /></Tool>
            <Tool label="clear" off={!points.length} onPress={() => setPoints([])}><ClearIcon size={15} /></Tool>
          </View>
          <View style={styles.save}>
            <InkButton disabled={points.length < 2} onPress={() => onSave(points)}>use this symbol</InkButton>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  )
}

function Tool({ label, off, onPress, children }: { label: string; off: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, (off || pressed) && styles.faded]}
    >
      {children}
      <Text style={styles.toolText}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  hint: { marginBottom: 18, color: 'rgba(240,240,243,0.6)', fontSize: 14 },
  pad: { borderWidth: 1, borderColor: 'rgba(240,240,243,0.58)', borderRadius: 11, overflow: 'hidden' },
  empty: { ...StyleSheet.absoluteFill, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: 'rgba(240,240,243,0.45)', fontSize: 14 },
  tools: { flexDirection: 'row', gap: 12, marginTop: 12 },
  tool: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14 },
  toolText: { color: 'rgba(240,240,243,0.78)', fontSize: 14 },
  faded: { opacity: 0.35 },
  save: { alignSelf: 'stretch', marginTop: 20 },
})
