/**
 * One mark on the map: a place, or several too close together to tell apart.
 *
 * The map itself holds the mark to its spot, in step with every frame it draws.
 * Only the size comes from here.
 */
import { memo, useEffect } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { Marker } from '@maplibre/maplibre-react-native'
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import type { Haunt } from '@haunt/domain'
import { MAP_BEARING, hauntLatLng } from '@haunt/lib/geo'
import { ArrivedRing, Fog, Sign } from './HauntArt'
import type { Size } from './HauntArt'
import type { Box } from './camera'
import { TOUCH, isHidden } from './places'

const FRAME = TOUCH * 2
/** A gathered group is a small composition, not a pile of full-size zones. */
const GATHERED = 62
const MAX_GATHERED = 4
/** Room a name needs either side before it runs off the screen. */
const NAME_HALF = 82
const LABEL_WIDTH = 190

type Boxes = SharedValue<Record<string, Box>>
const NOWHERE: Box = { x: 0, y: 0, width: 1, height: 1 }

export const HauntMarker = memo(function HauntMarker({
  haunts,
  viewer,
  boxes,
  clock,
  screenWidth,
  named,
  onOpen,
}: {
  haunts: Haunt[]
  viewer: string
  boxes: Boxes
  clock: SharedValue<number>
  screenWidth: number
  named: boolean
  onOpen: (haunts: Haunt[]) => void
}) {
  const only = haunts.length === 1 ? haunts[0] : null
  const spots = haunts.map((haunt) => hauntLatLng(haunt.zone))
  const lat = spots.reduce((sum, spot) => sum + spot[0], 0) / spots.length
  const lng = spots.reduce((sum, spot) => sum + spot[1], 0) / spots.length
  const ids = haunts.map((haunt) => haunt.id)

  const shown = useSharedValue(0)
  useEffect(() => {
    shown.value = withTiming(1, { duration: 260 })
  }, [shown])
  const emerge = useAnimatedStyle(() => ({ opacity: shown.value }))

  const label = only
    ? isHidden(only, viewer) ? 'sealed nearby haunt' : only.name
    : `${haunts.length} haunts close together`
  return (
    // On iPhone the map wraps each mark in its own button, which VoiceOver reads by its title.
    <Marker lngLat={[lng, lat]} onPress={() => onOpen(haunts)} {...(Platform.OS === 'ios' && { title: label })}>
      <View
        style={styles.frame}
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        onAccessibilityTap={() => onOpen(haunts)}
      >
        <Animated.View collapsable={false} style={[styles.frame, emerge]}>
          {haunts.slice(0, MAX_GATHERED).map((haunt) => (
            <Layer key={haunt.id} haunt={haunt} viewer={viewer} ids={ids} boxes={boxes} clock={clock} />
          ))}
          {only && named && (
            <Name id={only.id} boxes={boxes} screenWidth={screenWidth}>
              {isHidden(only, viewer) ? '???' : only.name}
            </Name>
          )}
        </Animated.View>
      </View>
    </Marker>
  )
})

function Layer({
  haunt,
  viewer,
  ids,
  boxes,
  clock,
}: {
  haunt: Haunt
  viewer: string
  ids: string[]
  boxes: Boxes
  clock: SharedValue<number>
}) {
  const { id } = haunt
  const alone = ids.length === 1
  const phase = (haunt.zone.x * 37) % 4
  const size = useDerivedValue<Size>(() => {
    const box = boxes.value[id] ?? NOWHERE
    const shrink = alone ? 1 : Math.min(1, GATHERED / Math.max(box.width, box.height, 1))
    return { width: box.width * shrink, height: box.height * shrink }
  })
  const style = useAnimatedStyle(() => {
    const breath = 1 + 0.0225 * (1 - Math.cos(((clock.value + phase) / 5.5) * Math.PI * 2))
    if (alone) return { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: breath }] }
    // Lean each one toward where it really is, just enough to read as several.
    const all = ids.map((each) => boxes.value[each] ?? NOWHERE)
    const box = boxes.value[id] ?? NOWHERE
    const dx = box.x - all.reduce((sum, each) => sum + each.x, 0) / all.length
    const dy = box.y - all.reduce((sum, each) => sum + each.y, 0) / all.length
    const pull = Math.min(0.13, 9 / Math.max(Math.hypot(dx, dy), 1))
    return { transform: [{ translateX: dx * pull }, { translateY: dy * pull }, { scale: breath }] }
  })
  const hidden = isHidden(haunt, viewer)
  if (haunt.status === 'visited' && !hidden) {
    return (
      <Animated.View style={[styles.layer, style]}>
        <Sign path={haunt.sigilPath} />
      </Animated.View>
    )
  }
  const arrived = haunt.status === 'arrived' && !hidden
  return (
    <Animated.View collapsable={false} style={[styles.layer, style]}>
      <View style={[styles.layer, { opacity: hidden ? 0.55 : arrived ? 0.5 : 1 }]}>
        <Fog haunt={haunt} size={size} clock={clock} />
      </View>
      {arrived && <ArrivedRing size={size} />}
    </Animated.View>
  )
}

function Name({ id, boxes, screenWidth, children }: { id: string; boxes: Boxes; screenWidth: number; children: string }) {
  const style = useAnimatedStyle(() => {
    const { x, height } = boxes.value[id] ?? NOWHERE
    const shift = Math.max(NAME_HALF - x, 0) - Math.max(x + NAME_HALF - screenWidth, 0)
    return {
      // A name goes when its place does, rather than clinging to the edge.
      opacity: Math.max(0, Math.min(1, 1 + x / 24, 1 + (screenWidth - x) / 24)),
      transform: [
        { translateX: shift },
        { translateY: Math.max(height * 0.42, 18) + 4 },
        { rotate: `${MAP_BEARING / 2}deg` },
      ],
    }
  })
  return (
    <Animated.View style={[styles.name, style]}>
      <View style={styles.pill}>
        <Text style={styles.nameText} numberOfLines={1}>{children}</Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  frame: { width: FRAME, height: FRAME, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute', width: FRAME, height: FRAME, alignItems: 'center', justifyContent: 'center' },
  name: {
    position: 'absolute',
    top: FRAME / 2,
    left: (FRAME - LABEL_WIDTH) / 2,
    width: LABEL_WIDTH,
    alignItems: 'center',
    transformOrigin: 'center top',
  },
  pill: {
    maxWidth: LABEL_WIDTH,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    backgroundColor: 'rgba(0,0,0,0.74)',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  nameText: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '500' },
})
