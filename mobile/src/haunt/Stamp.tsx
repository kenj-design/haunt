/** Pressed onto a place's picture once you've made it there, like a page in a passport. */
import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { color, mono } from '../theme'

/** Two loose lines round the words, broken where the ink didn't take. */
const OUTER = 'M5 4.5 C34 2.6 82 3.8 115.5 3.4 C117.4 14 116.2 29 116.8 39.6 C86 41.8 36 40.2 4 41 C2.6 30 3.6 15 3.2 4.2'
const INNER = 'M8.5 8 C38 6.9 84 7.6 112 7 C113 16 112.2 28 112.8 36 C82 37.6 38 36.4 7.6 37.2 C6.8 28 7.4 17 7 8.4'

export function Stamp({ children, fresh }: { children: string; /** Earned just now, so it comes down as you watch. */ fresh: boolean }) {
  const still = useReducedMotion()
  const down = useSharedValue(fresh && !still ? 0 : 1)
  useEffect(() => {
    down.value = withDelay(260, withTiming(1, { duration: 240, easing: Easing.in(Easing.cubic) }))
  }, [down])
  const press = useAnimatedStyle(() => ({
    opacity: Math.min(1, down.value * 1.6),
    transform: [{ rotate: '-7deg' }, { scale: 1.7 - down.value * 0.7 }],
  }))
  return (
    <Animated.View collapsable={false} style={[styles.stamp, press]} pointerEvents="none">
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 120 44" preserveAspectRatio="none" fill="none" stroke={color.ink} strokeLinecap="round">
          {/* A little dark under the ink, so it still reads on a bright or busy photo. */}
          <Path d={OUTER} fill="#000" stroke="#000" strokeWidth={4} opacity={0.5} />
          <Path d={OUTER} strokeWidth={2} strokeDasharray="71 2.5 38 1.5 96 3" />
          <Path d={INNER} strokeWidth={0.8} strokeDasharray="44 3 88 2" opacity={0.8} />
        </Svg>
      </View>
      <Text style={styles.words} maxFontSizeMultiplier={1.3}>{children}</Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  stamp: { position: 'absolute', top: 24, left: 20, paddingHorizontal: 19, paddingVertical: 12, opacity: 0.9 },
  words: {
    color: color.ink, fontFamily: mono, fontSize: 14, fontWeight: '600', letterSpacing: 2.2, textTransform: 'uppercase',
    textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 5,
  },
})
