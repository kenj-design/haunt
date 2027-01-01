import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { leaveMark } from '@haunt/lib/leaveMark'
import { Shiver } from '../components/ink'

export const LEAVE_SIZE = 58

/** The one thing to do on the map, so the only mark there that is filled in. */
export function LeaveButton({ onPress, resting }: { onPress: () => void; resting: boolean }) {
  const still = useReducedMotion()
  const pressed = useSharedValue(0)
  const press = (to: number) => {
    pressed.value = still ? to : withSpring(to, { mass: 0.5, damping: 11, stiffness: 260 })
  }
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.1 }, { rotate: `${pressed.value * -7}deg` }],
  }))
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="leave a haunt"
      hitSlop={6}
      onPressIn={() => press(1)}
      onPressOut={() => press(0)}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        onPress()
      }}
    >
      <Animated.View style={[styles.mark, style]}>
        <View style={styles.shade} />
        <Shiver frames={leaveMark} resting={resting} />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  mark: { width: LEAVE_SIZE, height: LEAVE_SIZE },
  // Keeps the loose line round it readable over pale streets.
  shade: { position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderRadius: LEAVE_SIZE / 2, backgroundColor: 'rgba(8,9,12,0.92)' },
})
