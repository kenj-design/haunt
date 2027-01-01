/**
 * Leaving a haunt as something you do, not something you submit.
 *
 * Holding gathers the fog until it has the whole screen; letting go early sends
 * it back. It is a hold because this can't be undone, and the wait is the point.
 */
import { useCallback, useMemo, useRef } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Canvas, Rect, Shader, Skia } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  Easing, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { say } from '../dialog/say'
import { ENGULF_SKSL } from './engulfShader'

const HOLD_MS = 2200
const RETREAT_MS = 420
const ORB = 140
const RING = 2 * Math.PI * 59
/** The fog is soft enough to be drawn at a third of the size. */
const SHRINK = 3

const engulf = Skia.RuntimeEffect.Make(ENGULF_SKSL)
const Ring = Animated.createAnimatedComponent(Circle)

// Reduced motion makes animations jump to their end, which here would leave the
// haunt at a touch. How long the hold takes is not decoration, so it is exempt.
const timing = (duration: number, easing = Easing.linear) => {
  'worklet'
  return { duration, easing, reduceMotion: ReduceMotion.Never }
}

export interface Middle {
  x: number
  y: number
}

/** Sends the fog back to where it came from. */
export function retreat(hold: SharedValue<number>, onGone: () => void) {
  'worklet'
  hold.value = withTiming(0, timing(RETREAT_MS, Easing.out(Easing.quad)), (done) => {
    if (done) scheduleOnRN(onGone)
  })
}

export function Orb({ hold, label }: { hold: SharedValue<number>; label: string }) {
  const progress = useAnimatedProps(() => ({ strokeDashoffset: RING * (1 - hold.value) }))
  const press = useAnimatedStyle(() => ({ transform: [{ scale: 1 - Math.min(1, hold.value * 12) * 0.05 }] }))
  return (
    <Animated.View style={[styles.orb, press]}>
      <Svg width={ORB} height={ORB} viewBox="0 0 140 140" fill="none" stroke="#e5e5e8" strokeLinecap="round" style={StyleSheet.absoluteFill}>
        <Path
          d="M70 10 C104 9 129 36 130 69 C132 102 106 130 72 130 C38 132 11 106 10 72 C8 38 35 11 70 10 Z"
          strokeWidth={1.3} strokeOpacity={0.85} strokeDasharray="30 1.4 10 1.2"
        />
        <Ring cx={70} cy={70} r={59} strokeWidth={2.2} strokeDasharray={RING} animatedProps={progress} transform="rotate(-90 70 70)" />
        <Path
          d="M24 44 Q39 22 64 20 M83 21 Q111 27 119 52 M21 88 Q31 114 57 120 M84 119 Q108 113 118 92 M43 102 Q51 99 59 101 M80 102 Q90 99 98 102 M52 36 Q58 34 63 35 M78 35 Q85 34 90 37"
          strokeWidth={0.8} strokeOpacity={0.46}
        />
      </Svg>
      <Text style={styles.label} maxFontSizeMultiplier={1.5}>{label}</Text>
    </Animated.View>
  )
}

export function HoldToLeave({ hold, name, waiting, onWaiting, hidden, onBegin, onLetGo, onFull }: {
  hold: SharedValue<number>
  name: string
  /** What is still missing, in place of the orb. */
  waiting: string | null
  /** Goes to what is missing. */
  onWaiting: () => void
  /** While the fog is up, a copy of the orb is drawn above it instead. */
  hidden: boolean
  onBegin: (middle: Middle) => void
  /** The fog is all the way back after letting go early. */
  onLetGo: () => void
  onFull: () => void
}) {
  const area = useRef<ComponentRef<typeof View>>(null)
  const full = useSharedValue(false)
  const holding = useSharedValue(false)
  const handlers = useRef({ onBegin, onLetGo, onFull })
  handlers.current = { onBegin, onLetGo, onFull }

  const start = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
    area.current?.measureInWindow((x, y, width, height) => handlers.current.onBegin({ x: x + width / 2, y: y + height / 2 }))
  }, [])
  const gone = useCallback(() => handlers.current.onLetGo(), [])
  const taken = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
    handlers.current.onFull()
  }, [])

  // The fog thickens under the finger as well as on the screen.
  const beat = useCallback((step: number) => {
    const { Light, Medium, Rigid } = Haptics.ImpactFeedbackStyle
    void Haptics.impactAsync(step < 3 ? Light : step < 5 ? Medium : Rigid)
  }, [])
  useAnimatedReaction(() => Math.floor(hold.value * 7), (step, before) => {
    if (before !== null && step > before && step < 7) scheduleOnRN(beat, step)
  })

  const gesture = useMemo(() => Gesture.LongPress()
    .minDuration(1)
    // A thumb drifts over two seconds. Only lifting it counts as letting go.
    .maxDistance(10_000)
    .shouldCancelWhenOutside(false)
    .onStart(() => {
      full.value = false
      holding.value = true
      hold.value = withTiming(1, timing(HOLD_MS * (1 - hold.value)), (done) => {
        if (!done) return
        full.value = true
        scheduleOnRN(taken)
      })
      scheduleOnRN(start)
    })
    .onFinalize(() => {
      // However it ended: a call or a notification pulled down takes the touch
      // away without it being lifted, and that must never leave the haunt.
      if (holding.value && !full.value) retreat(hold, gone)
      holding.value = false
    }), [full, gone, hold, holding, start, taken])

  if (waiting) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${waiting}, to leave this haunt`}
        onPress={onWaiting}
        style={({ pressed }) => [styles.waiting, pressed && styles.pressed]}
      >
        <Text style={styles.waitingText}>{waiting}</Text>
      </Pressable>
    )
  }

  /** Holding isn't possible with a screen reader on, so it asks outright instead. */
  const ask = () =>
    say({
      title: `Leave ${name} here?`,
      choices: [{
        text: 'leave it',
        onPress: () => {
          start()
          hold.value = withTiming(1, timing(600), (done) => {
            if (done) scheduleOnRN(taken)
          })
        },
      }],
      stay: 'not yet',
    })

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={area}
        collapsable={false}
        style={[styles.area, hidden && styles.hidden]}
        accessible
        accessibilityRole="button"
        accessibilityLabel="leave this haunt"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={ask}
      >
        <Orb hold={hold} label={'hold to\nleave it here'} />
      </View>
    </GestureDetector>
  )
}

/** The fog over everything, the orb it came from, and whatever it lifts onto. */
export function Engulf({ hold, middle, clock, label, children }: {
  hold: SharedValue<number>
  middle: Middle
  clock: SharedValue<number>
  /** Null once the orb has done its work. */
  label: string | null
  children?: ReactNode
}) {
  const { width, height } = useWindowDimensions()
  const still = useReducedMotion()
  const uniforms = useDerivedValue(() => ({
    u_resolution: [width, height],
    u_origin: [middle.x, middle.y],
    u_time: clock.value,
    u_progress: hold.value,
    u_shrink: SHRINK,
  }))
  const cover = useAnimatedStyle(() => ({ opacity: Math.pow(Math.max(0, (hold.value - 0.2) / 0.8), 1.6) }))
  const small = { width: Math.ceil(width / SHRINK), height: Math.ceil(height / SHRINK) }
  const orb = useAnimatedStyle(() => ({ opacity: withTiming(label ? 1 : 0, { duration: 320 }) }))
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal={!!children}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, cover]} />
      {engulf && !still && (
        <View style={[styles.sheet, small, { transform: [{ scale: SHRINK }] }]} pointerEvents="none">
          <Canvas style={small}>
            <Rect x={0} y={0} width={small.width} height={small.height}>
              <Shader source={engulf} uniforms={uniforms} />
            </Rect>
          </Canvas>
        </View>
      )}
      <Animated.View style={[styles.floating, { left: middle.x - ORB / 2, top: middle.y - ORB / 2 }, orb]} pointerEvents="none">
        <Orb hold={hold} label={label ?? ''} />
      </Animated.View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  area: { alignSelf: 'center', borderRadius: ORB / 2 },
  hidden: { opacity: 0 },
  orb: { width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' },
  label: { maxWidth: 100, color: '#eeeef0', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  waiting: { alignSelf: 'center', minHeight: 48, minWidth: 220, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1.5, borderBottomColor: 'rgba(235,235,238,0.32)' },
  pressed: { opacity: 0.6 },
  waitingText: { color: 'rgba(240,240,243,0.6)', fontSize: 14 },
  cover: { backgroundColor: '#0a0b0e' },
  sheet: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  floating: { position: 'absolute', width: ORB, height: ORB },
})
