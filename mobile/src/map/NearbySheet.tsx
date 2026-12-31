/** Places close to you: a list that rises from the bottom and can be thrown back down. */
import { useEffect } from 'react'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import type { Haunt } from '@haunt/domain'
import { CloseIcon } from '../components/icons'
import { emptyGround } from '../art/generated'
import { InkArt } from '../components/InkArt'
import { InkButton } from '../components/ink'
import { RoundButton } from '../components/ui'
import { color, floatMargin } from '../theme'
import { PlaceRow } from './PlaceCard'

const FRICTION = 0.32
/** Points per second: past this, a flick decides, wherever the sheet is. */
const FLICK = 450

export function NearbySheet({
  haunts,
  viewer,
  open,
  onClose,
  onPick,
  onLeave,
  onAlerts,
}: {
  haunts: Haunt[]
  viewer: string
  open: boolean
  onClose: () => void
  onPick: (haunt: Haunt) => void
  onLeave: () => void
  /** Left out once alerts are on. */
  onAlerts?: () => void
}) {
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const still = useReducedMotion()
  const height = screen.height * 0.62
  const side = floatMargin(screen.width)
  const bottom = Math.max(12, insets.bottom - 8)
  const shut = height + bottom + 4
  const offset = useSharedValue(shut)

  const move = { duration: still ? 0 : 450, easing: Easing.bezier(0.32, 0.72, 0, 1) }
  useEffect(() => {
    offset.value = withTiming(open ? 0 : shut, move)
  }, [open, shut, still])

  const drag = Gesture.Pan()
    .onUpdate(({ translationY }) => {
      offset.value = translationY < 0 ? translationY * FRICTION : translationY
    })
    .onEnd(({ velocityY }) => {
      const leave = Math.abs(velocityY) >= FLICK ? velocityY > 0 : offset.value > shut / 2
      if (leave) scheduleOnRN(onClose)
      else offset.value = withTiming(0, move)
    })
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }))

  return (
    <Animated.View
      style={[styles.sheet, { height, bottom, left: side, right: side }, style]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
    >
      <GestureDetector gesture={drag}>
        <View style={styles.head} collapsable={false}>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header">Places close to you</Text>
            <RoundButton label="close nearby places" onPress={onClose}><CloseIcon /></RoundButton>
          </View>
        </View>
      </GestureDetector>
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {haunts.length === 0 && (
          <View style={styles.none}>
            {open && <InkArt art={emptyGround} width={168} height={128} tilt={-1.4} />}
            <Text style={styles.empty}>nothing close by yet. leave one where you are, or wait for a friend to pass you theirs.</Text>
            <View style={styles.wide}><InkButton onPress={onLeave}>leave a haunt</InkButton></View>
          </View>
        )}
        {haunts.map((haunt) => (
          <PlaceRow key={haunt.id} haunt={haunt} viewer={viewer} onPress={() => onPick(haunt)} />
        ))}
        {onAlerts && haunts.length > 0 && <InkButton quiet onPress={onAlerts}>tell me when I’m near one</InkButton>}
      </ScrollView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.inkLine,
    backgroundColor: '#090a0d',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 30,
    borderBottomRightRadius: 40,
    borderBottomLeftRadius: 40,
  },
  head: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.26)' },
  titleRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: 'rgba(255,255,255,0.93)', fontSize: 17, fontWeight: '500' },
  list: { paddingHorizontal: 10, paddingBottom: 28 },
  none: { alignItems: 'center', paddingTop: 16 },
  wide: { alignSelf: 'stretch', paddingHorizontal: 10 },
  empty: { padding: 28, color: 'rgba(255,255,255,0.58)', fontSize: 14, lineHeight: 21, textAlign: 'center' },
})
