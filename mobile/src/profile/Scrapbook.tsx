/**
 * The places someone has left, as a stack of folded cards.
 *
 * Swipe for another, tap to unfold the front one into a page with its photos
 * and the note that waits there.
 */
import { useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import * as Haptics from 'expo-haptics'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import type { Haunt } from '@haunt/domain'
import { ArrowIcon, BackIcon, CloseIcon, PinIcon } from '../components/icons'
import { InkButton, Panel } from '../components/ink'
import { RoundButton } from '../components/ui'
import { Artwork, Sign } from '../map/HauntArt'
import { color } from '../theme'

const WIDTH = 292
const HEIGHT = 196
/** Where a card rests, by how many lie on top of it. The last is out of sight. */
const REST = [
  { x: 0, y: 5, turn: -1.5, scale: 1 },
  { x: 11, y: -5, turn: 4, scale: 0.975 },
  { x: 19, y: -11, turn: 7, scale: 0.95 },
  { x: 27, y: -18, turn: 10, scale: 0.93 },
]
const move = { duration: 260, easing: Easing.bezier(0.77, 0, 0.175, 1) }

const OUTLINE = 'M5 5 C36 3 59 6 88 4 S139 6 165 4 S224 6 268 4 Q271 4 270 10 C269 38 272 63 270 90 S272 144 270 177 Q270 181 265 180 C236 179 211 182 184 180 S132 182 104 180 S53 182 8 180 Q4 180 5 175 C6 146 3 120 5 94 S3 39 5 9 Z'
const CREASE = 'M6 80 C39 91 74 109 104 123 S128 135 137 138 C170 124 221 99 269 81 M7 87 C35 97 57 108 76 117 M178 122 C208 109 235 97 264 86'
const HATCH = 'M9 92 l18 7 M12 98 l24 10 M15 104 l28 12 M17 110 l19 8 M26 119 l18 8 M202 111 l20 -9 M212 112 l28 -13 M227 111 l25 -12 M244 110 l16 -8 M181 131 l12 -5 M96 132 l15 6 M104 136 l16 7 M147 142 l15 -6 M151 146 l11 -5'

const when = (haunt: Haunt) => haunt.lineage[0]?.time || 'your place'

export function Scrapbook({ haunts, onOpen, onLeave }: { haunts: Haunt[]; onOpen: (haunt: Haunt) => void; onLeave: () => void }) {
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const at = Math.min(index, Math.max(0, haunts.length - 1))
  const current = haunts[at]
  const go = (by: number) => {
    void Haptics.selectionAsync()
    setIndex((at + by + haunts.length) % haunts.length)
  }

  return (
    <View>
      <View style={styles.head}>
        <View style={styles.fill}>
          <Text style={styles.title} accessibilityRole="header">Places you left behind</Text>
          <Text style={styles.small}>a little scrapbook of your haunts</Text>
        </View>
        <Text style={styles.small}>{haunts.length}</Text>
      </View>
      {!current ? (
        <Panel style={styles.empty}>
          <View style={styles.frame}><PinIcon size={26} weight={1.1} /></View>
          <Text style={styles.name}>Your first page is waiting.</Text>
          <Text style={[styles.small, styles.center]}>Leave a haunt with a photo and a note. It will find its way back here.</Text>
          <View style={styles.wide}><InkButton onPress={onLeave}>leave a haunt</InkButton></View>
        </Panel>
      ) : open ? (
        <Page key={current.id} haunt={current} count={`${at + 1} / ${haunts.length}`} onClose={() => setOpen(false)} onOpen={() => onOpen(current)} />
      ) : (
        <Stack haunts={haunts} at={at} onMove={go} onUnfold={() => setOpen(true)} />
      )}
      {current && (
        <View style={styles.tools}>
          <Text style={[styles.small, styles.fill]}>{open ? '' : haunts.length > 1 ? 'swipe for another · tap to unfold' : 'tap to unfold'}</Text>
          {haunts.length > 1 && (
            <>
              <RoundButton label="previous haunt" onPress={() => go(-1)}><BackIcon size={16} /></RoundButton>
              {!open && <Text style={styles.small} accessibilityLabel={`${at + 1} of ${haunts.length}`}>{at + 1} / {haunts.length}</Text>}
              <RoundButton label="next haunt" onPress={() => go(1)}><ArrowIcon size={16} /></RoundButton>
            </>
          )}
        </View>
      )}
    </View>
  )
}

function Stack({ haunts, at, onMove, onUnfold }: { haunts: Haunt[]; at: number; onMove: (by: number) => void; onUnfold: () => void }) {
  const drag = useSharedValue(0)
  const several = haunts.length > 1
  // Sideways only, so the page still scrolls under a thumb that starts here.
  const swipe = Gesture.Pan()
    .enabled(several)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate(({ translationX }) => {
      drag.value = translationX
    })
    .onEnd(({ translationX, velocityX }) => {
      if (Math.abs(translationX) > 60 || Math.abs(velocityX) > 500) scheduleOnRN(onMove, translationX < 0 ? 1 : -1)
    })
    .onFinalize(() => {
      drag.value = withTiming(0, move)
    })
  return (
    <GestureDetector gesture={swipe}>
      <View style={styles.stack} collapsable={false}>
        {haunts.map((haunt, position) => {
          const depth = (position - at + haunts.length) % haunts.length
          // The last one is kept too: it is the card that was just put away.
          if (depth > 2 && depth < haunts.length - 1) return null
          return <Folded key={haunt.id} haunt={haunt} depth={depth} order={haunts.length - depth} drag={drag} onPress={onUnfold} />
        })}
        <Text style={styles.date}>{when(haunts[at])}</Text>
      </View>
    </GestureDetector>
  )
}

function Folded({ haunt, depth, order, drag, onPress }: { haunt: Haunt; depth: number; order: number; drag: SharedValue<number>; onPress: () => void }) {
  const still = useReducedMotion()
  const spot = Math.min(depth, REST.length - 1)
  const front = depth === 0
  const place = useSharedValue(spot)
  // One when this card is the one in hand, and fading out once it isn't.
  const held = useSharedValue(front ? 1 : 0)
  useEffect(() => {
    const time = still ? { duration: 0 } : move
    place.value = withTiming(spot, time)
    held.value = withTiming(front ? 1 : 0, time)
  }, [spot, front, still, place, held])

  const style = useAnimatedStyle(() => {
    const low = Math.floor(place.value)
    const from = REST[low]
    const to = REST[Math.min(low + 1, REST.length - 1)]
    const part = place.value - low
    const mix = (a: number, b: number) => a + (b - a) * part
    const pulled = drag.value * held.value
    return {
      opacity: Math.min(1, Math.max(0, 3 - place.value)),
      transform: [
        { translateX: mix(from.x, to.x) + pulled },
        { translateY: mix(from.y, to.y) },
        { rotate: `${mix(from.turn, to.turn) + pulled * 0.03}deg` },
        { scale: mix(from.scale, to.scale) },
      ],
    }
  })

  return (
    <Animated.View
      style={[styles.card, { zIndex: order }, style]}
      pointerEvents={front ? 'auto' : 'none'}
      accessibilityElementsHidden={!front}
      importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={`unfold ${haunt.name}`} onPress={onPress} style={styles.cover}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 274 184" preserveAspectRatio="none" fill="none" stroke="#d9d9dc" strokeLinecap="round" strokeLinejoin="round">
          <Path d={OUTLINE} strokeWidth={1} opacity={0.68} />
          <Path d={CREASE} strokeWidth={1} opacity={0.68} />
          <Path d={HATCH} strokeWidth={0.75} opacity={0.34} />
        </Svg>
        <View style={styles.words}>
          <Text style={styles.cardName} numberOfLines={1} maxFontSizeMultiplier={1.3}>{haunt.name}</Text>
          <Text style={styles.cardNote} numberOfLines={2} maxFontSizeMultiplier={1.2}>{haunt.arrivalNote || 'A place worth keeping.'}</Text>
        </View>
        {/* Without a photo, the sign is the picture already. */}
        {haunt.photoUrls.length > 0 && <View style={styles.mark}><Sign path={haunt.sigilPath} size={42} weight={0.8} /></View>}
        <Artwork haunt={haunt} hidden={false} width={124} height={80} style={styles.picture} />
      </Pressable>
    </Animated.View>
  )
}

function Page({ haunt, count, onClose, onOpen }: { haunt: Haunt; count: string; onClose: () => void; onOpen: () => void }) {
  const still = useReducedMotion()
  const unfolded = useSharedValue(still ? 1 : 0)
  const [broken, setBroken] = useState<string[]>([])
  const photos = haunt.photoUrls.filter((url) => !broken.includes(url)).slice(0, 3)
  useEffect(() => {
    unfolded.value = withTiming(1, { duration: still ? 0 : 460, easing: Easing.bezier(0.2, 0.78, 0.2, 1) })
  }, [still, unfolded])
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, unfolded.value * 2),
    transform: [{ perspective: 900 }, { rotateX: `${(1 - unfolded.value) * -58}deg` }],
  }))
  return (
    <Animated.View style={[styles.unfolded, style]}>
      <View style={styles.page}>
        <View style={styles.head}>
          <View style={styles.fill}>
            <Text style={styles.name} accessibilityRole="header">{haunt.name}</Text>
            <Text style={styles.small}>{when(haunt)} · {count}</Text>
          </View>
          <RoundButton label="fold the page" onPress={onClose}><CloseIcon size={16} /></RoundButton>
        </View>
        {photos.length > 0 ? (
          <View style={styles.photos}>
            {photos.map((photo, place) => (
              <View key={photo} style={[styles.photo, PLACES[place]]}>
                <Image
                  source={{ uri: photo, cache: 'force-cache' }}
                  style={styles.image}
                  resizeMode="cover"
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={photos.length === 1 ? `photo left at ${haunt.name}` : `photo ${place + 1} of ${photos.length} left at ${haunt.name}`}
                  onError={() => setBroken((now) => [...now, photo])}
                />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.bare}>
            <Sign path={haunt.sigilPath} size={112} weight={0.5} />
            <Text style={styles.small}>no photograph, just the feeling</Text>
          </View>
        )}
        <View style={styles.note}>
          <Text style={styles.small}>the note you left</Text>
          <Text style={styles.quote}>{haunt.arrivalNote.trim() ? `“${haunt.arrivalNote.trim()}”` : 'No note was left here.'}</Text>
        </View>
        <InkButton onPress={onOpen}>open haunt</InkButton>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  wide: { alignSelf: 'stretch' },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { color: color.ink2, fontSize: 15, fontWeight: '500' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 18 },
  empty: { alignItems: 'center', gap: 12, marginTop: 14, paddingHorizontal: 24, paddingVertical: 26 },
  frame: { width: 104, height: 108, marginBottom: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(235,235,238,0.6)', transform: [{ rotate: '-6deg' }] },
  name: { color: color.ink, fontSize: 21, fontWeight: '500', letterSpacing: -0.5 },
  stack: { height: HEIGHT + 74, alignItems: 'center' },
  card: { position: 'absolute', top: 30, width: WIDTH, height: HEIGHT, backgroundColor: '#101114', borderRadius: 6, boxShadow: '0 12px 22px rgba(0,0,0,0.35)' },
  cover: { flex: 1 },
  words: { position: 'absolute', top: 15, left: 18, right: 70, gap: 3 },
  cardName: { color: '#eeeef0', fontSize: 16, fontWeight: '500' },
  cardNote: { color: '#bcbcc1', fontSize: 12, lineHeight: 16 },
  mark: { position: 'absolute', top: 12, right: 14 },
  picture: { position: 'absolute', left: 22, bottom: 16, borderRadius: 4, transform: [{ rotate: '-3deg' }] },
  date: { position: 'absolute', bottom: 10, color: '#b6b6bc', fontSize: 12 },
  tools: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  unfolded: { marginTop: 16, marginBottom: 12, transformOrigin: 'top' },
  // A plain line: the drawn one stretches thick on something this tall.
  page: {
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(235,235,238,0.45)',
    borderTopLeftRadius: 15,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 14,
    borderBottomLeftRadius: 17,
    backgroundColor: color.panel,
  },
  photos: { height: 290, marginTop: 14, marginBottom: 8 },
  photo: { position: 'absolute', padding: 4, paddingBottom: 12, backgroundColor: '#d7d7da', boxShadow: '0 8px 20px rgba(0,0,0,0.45)' },
  image: { flex: 1, backgroundColor: '#242428' },
  bare: { alignItems: 'center', gap: 14, paddingVertical: 34 },
  note: { gap: 6, marginBottom: 10, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(235,235,238,0.18)' },
  quote: { color: '#e2e2e5', fontSize: 15, lineHeight: 22 },
})

/** How the photos lie on the page: a big one, then two half under it. */
const PLACES = [
  { top: 12, left: 8, width: '66%', height: 248, transform: [{ rotate: '-5deg' }] },
  { right: 2, bottom: 6, width: '48%', height: 160, transform: [{ rotate: '6deg' }] },
  { top: 12, right: 4, width: '37%', height: 106, transform: [{ rotate: '7deg' }] },
] as const
