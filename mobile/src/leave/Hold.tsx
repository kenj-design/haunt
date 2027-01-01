/**
 * Leaving a haunt as something you do, not something you submit.
 *
 * Holding gathers the fog until it has the whole screen; letting go early sends
 * it back. It is a hold because this can't be undone, and the wait is the point.
 */
import { useCallback, useMemo, useRef } from 'react'
import type { ComponentRef, ReactNode, Ref } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Canvas, Rect, Shader, Skia } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  Easing, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, { Circle, SvgXml } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import type { NormalizedPoint } from '@haunt/domain'
import { emptySeal, sealMark } from '@haunt/lib/sealMark'
import { Shiver } from '../components/ink'
import { say } from '../dialog/say'
import { Sign } from '../map/HauntArt'
import { ENGULF_SKSL } from './engulfShader'

const HOLD_MS = 2200
const HOLD = 'hold to leave it here'
const RETREAT_MS = 420
const ORB = 140
/** Wider than the seal, for the words under it. */
const WIDE = 240
const RING = 2 * Math.PI * 62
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

/** The place's own symbol, inked on the thing you hold to leave it. */
function Seal({ hold, sigil, label, disc, resting = false }: {
  hold: SharedValue<number>
  sigil?: NormalizedPoint[]
  label: string
  /** The seal without its words, which is where the fog comes from. */
  disc?: Ref<ComponentRef<typeof View>>
  resting?: boolean
}) {
  const progress = useAnimatedProps(() => ({
    strokeDashoffset: RING * (1 - hold.value),
    // A round end shows as a dot before there is any line.
    strokeOpacity: Math.min(1, hold.value * 40),
  }))
  // Gives at once under the thumb, then keeps sinking for as long as it is held.
  const press = useAnimatedStyle(() => ({ transform: [{ scale: 1 - Math.min(1, hold.value * 12) * 0.05 - hold.value * 0.09 }] }))
  return (
    <View style={styles.seal}>
      <View ref={disc} collapsable={false} style={styles.orb}>
        <Animated.View style={[styles.orb, press]}>
          <Shiver frames={sealMark} resting={resting} />
          <Sign path={sigil} size={62} weight={1.25} tint="#0b0b0d" bare />
          <Svg width={ORB} height={ORB} viewBox="0 0 140 140" fill="none" style={StyleSheet.absoluteFill} pointerEvents="none">
            <Ring cx={70} cy={70} r={62} stroke="#f1f0eb" strokeWidth={4} strokeLinecap="round" strokeDasharray={RING} animatedProps={progress} transform="rotate(-90 70 70)" />
          </Svg>
        </Animated.View>
      </View>
      <Text style={styles.label} maxFontSizeMultiplier={1.5}>{label}</Text>
    </View>
  )
}

export function HoldToLeave({ hold, sigil, name, waiting, onWaiting, hidden, onBegin, onLetGo, onFull }: {
  hold: SharedValue<number>
  sigil?: NormalizedPoint[]
  name: string
  /** What is still missing, said under an empty seal. */
  waiting: string | null
  /** Goes to what is missing. */
  onWaiting: () => void
  /** While the fog is up, a copy of the seal is drawn above it instead. */
  hidden: boolean
  onBegin: (middle: Middle) => void
  /** The fog is all the way back after letting go early. */
  onLetGo: () => void
  onFull: () => void
}) {
  const disc = useRef<ComponentRef<typeof View>>(null)
  const full = useSharedValue(false)
  const holding = useSharedValue(false)
  const handlers = useRef({ onBegin, onLetGo, onFull })
  handlers.current = { onBegin, onLetGo, onFull }

  const start = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
    disc.current?.measureInWindow((x, y, width, height) => handlers.current.onBegin({ x: x + width / 2, y: y + height / 2 }))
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
        style={({ pressed }) => [styles.seal, pressed && styles.pressed]}
      >
        <View style={styles.orb}>
          <SvgXml xml={emptySeal} width={ORB} height={ORB} style={StyleSheet.absoluteFill} />
          <View style={styles.faint}><Sign path={sigil} size={62} weight={1.1} bare /></View>
        </View>
        <Text style={[styles.label, styles.waitingText]} maxFontSizeMultiplier={1.5}>{waiting}</Text>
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
        collapsable={false}
        style={[styles.seal, hidden && styles.hidden]}
        accessible
        accessibilityRole="button"
        accessibilityLabel="leave this haunt"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={ask}
      >
        <Seal hold={hold} sigil={sigil} label={HOLD} disc={disc} resting={hidden} />
      </View>
    </GestureDetector>
  )
}

/** The fog over everything, the seal it came from, and whatever it lifts onto. */
export function Engulf({ hold, sigil, middle, clock, sending, left, children }: {
  hold: SharedValue<number>
  middle: Middle
  clock: SharedValue<number>
  sigil?: NormalizedPoint[]
  sending: boolean
  /** The seal has done its work. */
  left: boolean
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
  const seal = useAnimatedStyle(() => ({ opacity: withTiming(left ? 0 : 1, { duration: 320 }) }))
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
      <Animated.View style={[styles.floating, { left: middle.x - WIDE / 2, top: middle.y - ORB / 2 }, seal]} pointerEvents="none">
        <Seal hold={hold} sigil={sigil} label={left ? '' : sending ? 'leaving it here' : HOLD} resting={left} />
      </Animated.View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  seal: { alignSelf: 'center', width: WIDE, alignItems: 'center', gap: 6 },
  hidden: { opacity: 0 },
  orb: { width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#eeeef0', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  faint: { opacity: 0.45 },
  pressed: { opacity: 0.6 },
  waitingText: { color: 'rgba(240,240,243,0.66)' },
  cover: { backgroundColor: '#0a0b0e' },
  sheet: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  floating: { position: 'absolute', width: WIDE },
})
