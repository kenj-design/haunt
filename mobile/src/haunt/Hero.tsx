/** The picture at the top of a haunt: its photos, or its own fog or sign. */
import { useEffect, useState } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import type { Haunt } from '@haunt/domain'
import { FogSheet, Sign } from '../map/HauntArt'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { COLUMN, color, mono } from '../theme'
import { Stamp } from './Stamp'

const GUTTER = 16
const PORTRAIT = 4 / 5
/** The most of the screen a picture may take, so the name under it still shows. */
const TALLEST = 0.62

/** Follows the cover photo's own shape, within reason. */
export function heroRatio(width: number, height: number) {
  if (!width || !height) return PORTRAIT
  const ratio = width / height
  return ratio > 1 ? Math.min(1.7, Math.max(1.25, ratio)) : Math.min(0.9, Math.max(0.72, ratio))
}

export function Hero({
  haunt,
  hidden,
  clock,
  stamp,
  onOpen,
}: {
  haunt: Haunt
  hidden: boolean
  clock: SharedValue<number>
  /** What is pressed across the picture, if anything. */
  stamp: string | null
  onOpen: (photos: string[], index: number) => void
}) {
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const width = Math.min(screen.width, COLUMN) - GUTTER * 2
  const tallest = screen.height * TALLEST
  // Clear of a clock that sits down the side, as on a folding iPhone.
  const clear = Math.max(16, insets.right - (screen.width - width) / 2)
  const [broken, setBroken] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [first] = useState(stamp)
  // A sealed haunt's photos never arrive, and aren't shown even if some do.
  const photos = hidden ? [] : haunt.photoUrls.filter((url) => !broken.includes(url))
  const page = Math.min(index, Math.max(photos.length - 1, 0))

  const ratio = useSharedValue(photos.length ? PORTRAIT : 1.15)
  const empty = photos.length === 0
  useEffect(() => {
    if (empty) ratio.value = withTiming(1.15, { duration: 300 })
  }, [empty, ratio])
  const frame = useAnimatedStyle(() => ({ height: Math.min(width / ratio.value, tallest) }))

  return (
    <Animated.View collapsable={false} style={[styles.hero, { width }, frame]}>
      {photos.length > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          scrollEnabled={photos.length > 1}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={({ nativeEvent }) => setIndex(Math.max(0, Math.round(nativeEvent.contentOffset.x / width)))}
          style={StyleSheet.absoluteFill}
        >
          {photos.map((photo, at) => (
            <Pressable
              key={at}
              accessibilityRole="imagebutton"
              accessibilityLabel={photos.length === 1 ? 'open the photo' : `open photo ${at + 1} of ${photos.length}`}
              onPress={() => onOpen(photos, at)}
              style={{ width, height: '100%' }}
            >
              <Image
                source={{ uri: photo, cache: 'force-cache' }}
                resizeMode="cover"
                style={styles.photo}
                onError={() => setBroken((now) => [...now, photo])}
                onLoad={at > 0 ? undefined : ({ nativeEvent: { source } }) => {
                  ratio.value = withTiming(heroRatio(source.width, source.height), { duration: 300 })
                }}
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.art} pointerEvents="none">
          {haunt.status === 'visited' && !hidden
            ? <Sign path={haunt.sigilPath} size={148} weight={0.42} />
            : <FogSheet haunt={haunt} size={width * 1.12} clock={clock} />}
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, styles.shade]} pointerEvents="none" />
      {photos.length > 1 && (
        <View style={[styles.count, { right: clear }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {photos.map((_, at) => <View key={at} style={[styles.dot, at === page && styles.dotOn]} />)}
        </View>
      )}
      {stamp && <Stamp key={stamp} fresh={stamp !== first}>{stamp}</Stamp>}
      <View style={styles.words} pointerEvents="none">
        <Text style={styles.name} accessibilityRole="header">{hidden ? '???' : haunt.name}</Text>
        {hidden ? (
          <Text style={styles.by}>a friend of a friend keeps this one</Text>
        ) : (
          <Text style={styles.by}>
            found by <Text style={styles.handle}>{haunt.finderHandle}</Text>
            {haunt.passedByHandle && <> · passed by <Text style={styles.handle}>{haunt.passedByHandle}</Text></>}
          </Text>
        )}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: GUTTER,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(235,235,238,0.48)',
    borderTopLeftRadius: 9,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 8,
    borderBottomLeftRadius: 11,
    backgroundColor: '#111114',
  },
  photo: { width: '100%', height: '100%' },
  art: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  shade: { experimental_backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.72), rgba(0,0,0,0) 55%)' },
  count: { position: 'absolute', top: 16, flexDirection: 'row', gap: 6, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 12, backgroundColor: 'rgba(8,9,12,0.6)' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { width: 16, backgroundColor: 'rgba(255,255,255,0.92)' },
  words: { padding: 20 },
  name: { color: color.ink, fontSize: 30, fontWeight: '600', letterSpacing: -1.2 },
  by: { marginTop: 5, color: color.ink2, fontSize: 13 },
  handle: { fontFamily: mono },
})
