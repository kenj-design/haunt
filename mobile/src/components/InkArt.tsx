/**
 * An engraving that draws itself, then never quite sits still.
 *
 * Lines are traced, masses soak in, shadow is cut stroke by stroke, and then every
 * mark shivers between three places a hair apart. It waits until enough of it is
 * on screen, and rests when nobody can see it.
 */
import { useContext, useEffect, useMemo } from 'react'
import { AppState, View, useWindowDimensions } from 'react-native'
import { NavigationContext } from '@react-navigation/native'
import { Canvas, Picture, Skia } from '@shopify/react-native-skia'
import Animated, { measure, useAnimatedRef, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated'
import { BLEED, draw, prepare } from '../art/ink'

/** Every frame while it is being drawn, then as many as its slow movements need. */
const DRAWING_MS = 6600
const RESTING_FRAME = 32
const LOOK_EVERY = 200

/** As tall as `height`, or as `width` allows. */
export function InkArt({ art, height, width = Infinity, tilt = 0 }: { art: string; height: number; width?: number; tilt?: number }) {
  const still = useReducedMotion()
  const { height: screen } = useWindowDimensions()
  const drawing = useMemo(() => prepare(art), [art])
  const [left, top, wide, tall] = drawing.box
  const unit = Math.min(height / tall, width / wide)
  const spare = wide * BLEED

  const box = useAnimatedRef<Animated.View>()
  const clock = useSharedValue(0)
  const pending = useSharedValue(0)
  const looked = useSharedValue(LOOK_EVERY)
  const seen = useSharedValue(false)
  const { setActive } = useFrameCallback(({ timeSincePreviousFrame }) => {
    // Counts its own steps, so it carries on from where it was after a rest.
    const step = Math.min(timeSincePreviousFrame ?? 0, 60)
    looked.value += step
    if (looked.value >= LOOK_EVERY) {
      looked.value = 0
      const at = measure(box)
      if (at) {
        const showing = Math.min(at.pageY + at.height, screen) - Math.max(at.pageY, 0)
        // It begins with a good part of it on screen, and rests once it has all gone.
        seen.value = showing > (clock.value === 0 ? at.height * 0.35 : 0)
      }
    }
    if (!seen.value) return
    pending.value += step
    if (clock.value > DRAWING_MS && pending.value < RESTING_FRAME) return
    clock.value += pending.value
    pending.value = 0
  }, false)

  // Another screen on top covers this one without taking it away.
  const navigation = useContext(NavigationContext)
  useEffect(() => {
    if (still) return
    const update = () => setActive(AppState.currentState === 'active' && (navigation?.isFocused() ?? true))
    update()
    const watching = [AppState.addEventListener('change', update)]
    const leaving = [navigation?.addListener('focus', update), navigation?.addListener('blur', update)]
    return () => {
      watching.forEach((watch) => watch.remove())
      leaving.forEach((leave) => leave?.())
      setActive(false)
    }
  }, [navigation, setActive, still])

  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, (wide + spare * 2) * unit, (tall + spare * 2) * unit))
    canvas.scale(unit, unit)
    canvas.translate(spare - left, spare - top)
    if (still || clock.value > 0) draw(canvas, drawing, clock.value, still)
    return recorder.finishRecordingAsPicture()
  })

  return (
    <Animated.View
      ref={box}
      collapsable={false}
      style={{ width: wide * unit, height: tall * unit, transform: [{ rotate: `${tilt}deg` }] }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={{ position: 'absolute', left: -spare * unit, right: -spare * unit, top: -spare * unit, bottom: -spare * unit }}>
        <Canvas style={{ flex: 1 }}><Picture picture={picture} /></Canvas>
      </View>
    </Animated.View>
  )
}
