/** The card a place opens into, growing out of its spot on the map. */
import { useEffect } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { Haunt } from '@haunt/domain'
import { CloseIcon } from '../components/icons'
import { RoundButton } from '../components/ui'
import { color, floatMargin } from '../theme'
import { Artwork } from './HauntArt'
import { isHidden } from './places'

const statusWords = { locked: 'sealed nearby', arrived: 'you made it', visited: 'visited' } as const

export function describe(haunt: Haunt, viewer: string) {
  const hidden = isHidden(haunt, viewer)
  const from = hidden ? 'from someone nearby' : `from ${haunt.finderHandle}`
  return {
    hidden,
    name: hidden ? '???' : haunt.name,
    detail: haunt.distanceLabel ? `${from} · ${haunt.distanceLabel}` : from,
  }
}

export function PlaceCard({
  haunts,
  viewer,
  clock,
  source,
  closing,
  onClose,
  onClosed,
  onPick,
  onOpen,
}: {
  /** One shows itself; several ask which was meant. */
  haunts: Haunt[]
  viewer: string
  clock: SharedValue<number>
  source: { x: number; y: number } | null
  closing: boolean
  onClose: () => void
  onClosed: () => void
  onPick: (haunt: Haunt) => void
  onOpen: (haunt: Haunt) => void
}) {
  const screen = useWindowDimensions()
  const still = useReducedMotion()
  const open = useSharedValue(0)
  const size = useSharedValue({ y: 0, height: 0 })

  useEffect(() => {
    open.value = closing
      ? withTiming(0, { duration: 240, easing: Easing.bezier(0.32, 0, 0.67, 0) }, (done) => {
          if (done) scheduleOnRN(onClosed)
        })
      : withTiming(1, { duration: 460, easing: Easing.bezier(0.22, 1, 0.36, 1) })
  }, [closing, onClosed, open])

  const style = useAnimatedStyle(() => {
    const away = 1 - open.value
    if (still || !source) return { opacity: open.value, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] }
    return {
      opacity: Math.min(1, open.value * 1.6),
      transform: [
        { translateX: (source.x - screen.width / 2) * away },
        { translateY: (source.y - (size.value.y + size.value.height / 2)) * away },
        { scale: 0.16 + 0.84 * open.value },
      ],
    }
  })

  const [first] = haunts
  const { hidden, name, detail } = describe(first, viewer)
  const inner = screen.width - floatMargin(screen.width) * 2 - 28 - 2
  return (
    <Animated.View
      style={[styles.card, style]}
      onLayout={({ nativeEvent: { layout } }) => {
        size.value = { y: screen.height - 40 - layout.height, height: layout.height }
      }}
      accessibilityViewIsModal
    >
      <View style={styles.head}>
        <View style={styles.words}>
          <Text style={styles.eyebrow}>{haunts.length > 1 ? 'close together' : statusWords[first.status]}</Text>
          <Text style={styles.name} numberOfLines={2}>{haunts.length > 1 ? 'Which one?' : name}</Text>
          {haunts.length === 1 && <Text style={styles.detail} numberOfLines={1}>{detail}</Text>}
        </View>
        <RoundButton label="close" onPress={onClose}><CloseIcon /></RoundButton>
      </View>
      {haunts.length === 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`open ${hidden ? 'sealed haunt' : name}`}
          onPress={() => onOpen(first)}
          style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
        >
          <Artwork haunt={first} hidden={hidden} width={inner} height={104} clock={clock} style={styles.picture} />
          <Text style={styles.hint}>tap to open</Text>
        </Pressable>
      ) : (
        <ScrollView style={styles.choices}>
          {haunts.map((haunt) => (
            <PlaceRow key={haunt.id} haunt={haunt} viewer={viewer} onPress={() => onPick(haunt)} />
          ))}
        </ScrollView>
      )}
    </Animated.View>
  )
}

export function PlaceRow({
  haunt,
  viewer,
  onPress,
}: {
  haunt: Haunt
  viewer: string
  onPress: () => void
}) {
  const { hidden, name } = describe(haunt, viewer)
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Artwork haunt={haunt} hidden={hidden} width={48} height={48} style={styles.thumb} />
      <View style={styles.words}>
        <Text style={styles.rowName} numberOfLines={1}>{name}</Text>
        <Text style={styles.rowDetail} numberOfLines={1}>{hidden ? 'sealed nearby' : `from ${haunt.finderHandle}`}</Text>
      </View>
      {!!haunt.distanceLabel && <Text style={styles.distance}>{haunt.distanceLabel}</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: color.inkLine,
    backgroundColor: color.card,
    padding: 14,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 28,
    borderBottomRightRadius: 24,
    borderBottomLeftRadius: 27,
  },
  head: { flexDirection: 'row', gap: 12 },
  words: { flex: 1, minWidth: 0 },
  eyebrow: { color: 'rgba(255,255,255,0.55)', fontSize: 12 },
  name: { marginTop: 3, color: 'rgba(255,255,255,0.95)', fontSize: 21, fontWeight: '600', letterSpacing: -0.6 },
  detail: { marginTop: 4, color: 'rgba(255,255,255,0.58)', fontSize: 13 },
  banner: { marginTop: 14 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  picture: { borderRadius: 18 },
  hint: { position: 'absolute', right: 14, bottom: 11, color: 'rgba(255,255,255,0.85)', fontSize: 12, textShadowColor: '#000', textShadowRadius: 6 },
  choices: { maxHeight: 260, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 10 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  thumb: { borderRadius: 16 },
  rowName: { color: color.ink, fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  rowDetail: { marginTop: 3, color: 'rgba(255,255,255,0.55)', fontSize: 12 },
  distance: { color: 'rgba(255,255,255,0.55)', fontSize: 12, fontVariant: ['tabular-nums'] },
})
