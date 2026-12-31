/** Two slow banks of fog behind the welcome. */
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'

export function Atmosphere() {
  const still = useReducedMotion()
  const drift = useSharedValue(0)
  useEffect(() => {
    if (!still) drift.value = withRepeat(withTiming(1, { duration: 16_000, easing: Easing.inOut(Easing.sin) }), -1, true)
  }, [drift, still])
  const upper = useAnimatedStyle(() => ({
    opacity: 0.6 + drift.value * 0.4,
    transform: [{ translateX: -30 + drift.value * 70 }, { translateY: drift.value * 24 }, { scale: 1 + drift.value * 0.08 }],
  }))
  const lower = useAnimatedStyle(() => ({
    opacity: 1 - drift.value * 0.45,
    transform: [{ translateX: 40 - drift.value * 80 }, { translateY: -drift.value * 18 }, { scale: 1.08 - drift.value * 0.08 }],
  }))
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[styles.fog, styles.upper, upper]} />
      <Animated.View style={[styles.fog, styles.lower, lower]} />
    </View>
  )
}

const styles = StyleSheet.create({
  fog: { position: 'absolute', width: '150%', height: '44%', experimental_backgroundImage: 'radial-gradient(ellipse at center, rgba(214,217,224,0.11), rgba(150,154,162,0.04) 45%, rgba(0,0,0,0) 70%)' },
  upper: { top: '4%', left: '-40%' },
  lower: { bottom: '2%', right: '-42%' },
})
