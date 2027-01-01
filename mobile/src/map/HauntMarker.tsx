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
import { GROUP_SIZE } from '@haunt/lib/mapMarks'
import { ArrivedRing, CountRing, Fog, Sign } from './HauntArt'
import type { Size } from './HauntArt'
import type { Box } from './camera'
import { TOUCH, isHidden } from './places'

const FRAME = TOUCH * 2
/** Room a name needs either side before it runs off the screen. */
const NAME_HALF = 82
export const LABEL_WIDTH = 190
/** How far under the middle of its place a name hangs. */
export const nameDrop = (height: number) => {
  'worklet'
  return Math.max(height * 0.42, 18) + 4
}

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
          {only
            ? <Place haunt={only} viewer={viewer} boxes={boxes} clock={clock} />
            : <Gathered haunts={haunts} viewer={viewer} clock={clock} />}
          {only && (
            <Name id={only.id} shown={named} boxes={boxes} screenWidth={screenWidth}>
              {isHidden(only, viewer) ? '???' : only.name}
            </Name>
          )}
        </Animated.View>
      </View>
    </Marker>
  )
})

function Place({ haunt, viewer, boxes, clock }: { haunt: Haunt; viewer: string; boxes: Boxes; clock: SharedValue<number> }) {
  const { id } = haunt
  const phase = (haunt.zone.x * 37) % 4
  const size = useDerivedValue<Size>(() => {
    const { width, height } = boxes.value[id] ?? NOWHERE
    return { width, height }
  })
  const style = useBreath(clock, phase)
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

/** Several places as one mark: how many, in fog if any of them still is. */
function Gathered({ haunts, viewer, clock }: { haunts: Haunt[]; viewer: string; clock: SharedValue<number> }) {
  const sealed = haunts.find((haunt) => haunt.status !== 'visited' || isHidden(haunt, viewer))
  const size = useSharedValue<Size>({ width: GROUP_SIZE, height: GROUP_SIZE })
  const style = useBreath(clock, 0)
  return (
    <>
      {sealed && (
        <Animated.View collapsable={false} style={[styles.layer, style]}>
          <Fog haunt={sealed} size={size} clock={clock} />
        </Animated.View>
      )}
      <View style={styles.layer}>
        <CountRing />
        <Text style={styles.count} allowFontScaling={false}>{haunts.length}</Text>
      </View>
    </>
  )
}

function useBreath(clock: SharedValue<number>, phase: number) {
  return useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.0225 * (1 - Math.cos(((clock.value + phase) / 5.5) * Math.PI * 2)) }],
  }))
}

function Name({ id, shown, boxes, screenWidth, children }: { id: string; /** Off while it would run into another. */ shown: boolean; boxes: Boxes; screenWidth: number; children: string }) {
  const room = useSharedValue(shown ? 1 : 0)
  useEffect(() => {
    room.value = withTiming(shown ? 1 : 0, { duration: 180 })
  }, [room, shown])
  const style = useAnimatedStyle(() => {
    const { x, height } = boxes.value[id] ?? NOWHERE
    const shift = Math.max(NAME_HALF - x, 0) - Math.max(x + NAME_HALF - screenWidth, 0)
    return {
      // A name goes when its place does, rather than clinging to the edge.
      opacity: room.value * Math.max(0, Math.min(1, 1 + x / 24, 1 + (screenWidth - x) / 24)),
      transform: [
        { translateX: shift },
        { translateY: nameDrop(height) },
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
  count: { color: '#f4f3ee', fontSize: 16, fontWeight: '600', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  nameText: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '500' },
})
