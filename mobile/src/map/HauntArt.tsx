/** What a haunt looks like: fog while it is sealed, its drawn sign once visited. */
import { useMemo, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { Canvas, Group, Rect, Shader, Skia } from '@shopify/react-native-skia'
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { HAUNT_SYMBOLS } from '@haunt/components/HauntSymbol'
import type { Haunt, NormalizedPoint } from '@haunt/domain'
import { stringSeed } from '@haunt/lib/seed'
import type { Box } from './camera'
import { FOG_SKSL } from './fogShader'

const fog = Skia.RuntimeEffect.Make(FOG_SKSL)

/** Shroud shapes cycle through this many variants, as on the web. */
const VARIANTS = 17
const SHAPE_POINTS = 8
/**
 * Fog is drawn on a sheet of this size and stretched when a place fills the
 * screen. It is soft enough not to show, and the cost stays the same however far
 * in the map is.
 */
const SHEET = 150
/** Drawn at two pixels a point, like the web, on screens that have three. */
const DENSITY = 1.5

export type Size = Pick<Box, 'width' | 'height'>

/** What decides the look of a place's fog. */
export type Shroud = Pick<Haunt, 'id' | 'shroudPath' | 'shroudSeed' | 'shroudTemperament'>

/** The parts of the shader's input that never change for a haunt. */
export function useShroud(haunt: Shroud) {
  return useMemo(() => {
    const path = haunt.shroudPath && haunt.shroudPath.length > 1 ? haunt.shroudPath : []
    const count = Math.min(SHAPE_POINTS, path.length)
    const shape = Array.from({ length: SHAPE_POINTS }, (_, index) => {
      const point = index < count && path[Math.round((index / (count - 1)) * (path.length - 1))]
      return point ? [point.x, point.y] : [0, 0]
    }).flat()
    return {
      u_seed: (haunt.shroudSeed ?? stringSeed(haunt.id) % VARIANTS) + 1,
      u_temperament: haunt.shroudTemperament,
      u_shape: shape,
      u_shape_count: count,
      u_clear: 0,
    }
  }, [haunt.id, haunt.shroudPath, haunt.shroudSeed, haunt.shroudTemperament])
}

/** Living fog, sized on the UI thread so it keeps up with a pinch. */
export function Fog({ haunt, size, clock }: { haunt: Shroud; size: SharedValue<Size>; clock: SharedValue<number> }) {
  const shroud = useShroud(haunt)
  const drawn = useDerivedValue(() => {
    const { width, height } = size.value
    const shrink = Math.min(1 / DENSITY, SHEET / Math.max(width, height, 1))
    return { width: Math.max(1, width * shrink), height: Math.max(1, height * shrink), grow: 1 / shrink }
  })
  const width = useDerivedValue(() => drawn.value.width)
  const height = useDerivedValue(() => drawn.value.height)
  const place = useDerivedValue(() => [
    { translateX: (SHEET - drawn.value.width) / 2 },
    { translateY: (SHEET - drawn.value.height) / 2 },
  ])
  const uniforms = useDerivedValue(() => ({
    ...shroud,
    u_resolution: [drawn.value.width, drawn.value.height],
    u_time: clock.value,
  }))
  const stretch = useAnimatedStyle(() => ({ transform: [{ scale: drawn.value.grow }] }))
  if (!fog) return null
  return (
    <Animated.View style={[styles.sheet, stretch]}>
      <Canvas style={styles.fill}>
        <Group transform={place}>
          <Rect x={0} y={0} width={width} height={height}>
            <Shader source={fog} uniforms={uniforms} />
          </Rect>
        </Group>
      </Canvas>
    </Animated.View>
  )
}

const RING =
  'M20.3 3.8c8.2-.4 15.2 6.5 15.5 14.7.4 8.5-6 15.9-14.5 16.5C12.9 35.6 5.2 29.4 4.5 21 3.7 12.7 10.1 5 18.4 4.2'

/** What a count sits in: the ring of a sign, filled dark so the number reads over fog. */
export function CountRing({ size = 42 }: { size?: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${(40 * 72) / size} ${(40 * 72) / size}`} fill="none">
      <Path d={RING} transform={`translate(${((72 / size) - 1) * 20} ${((72 / size) - 1) * 20})`} fill="rgba(9,10,13,0.86)" stroke="#f1f0eb" strokeWidth={1.3} strokeLinecap="round" />
    </Svg>
  )
}

/** The mark a place earns once you have been: what its finder drew, in a loose ring. */
export function Sign({ path = HAUNT_SYMBOLS[0].path, size = 38, weight = 1, bare = false, tint }: { path?: NormalizedPoint[]; size?: number; weight?: number; /** Without the ring. */ bare?: boolean; /** Ink for a pale ground, where the dark edge would only smudge it. */ tint?: string }) {
  const line = path
    .map(({ x, y, move }, index) => `${index === 0 || move ? 'M' : 'L'} ${x * 40} ${y * 40}`)
    .join(' ')
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* A dark edge, so the drawing reads over a pale road. */}
      {!tint && <Path d={line} stroke="#000" strokeOpacity={0.6} strokeWidth={3.5 * weight} />}
      {!bare && <Path d={RING} stroke="#f1f0eb" strokeWidth={0.8 * weight} opacity={0.65} />}
      <Path d={line} stroke={tint ?? '#f1f0eb'} strokeWidth={1.5 * weight} />
    </Svg>
  )
}

/** The broken ring round a place you have reached but not opened. */
export function ArrivedRing({ size }: { size: SharedValue<Size> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleX: (size.value.width * 0.86) / 60 }, { scaleY: (size.value.height * 0.86) / 60 }],
  }))
  return (
    <Animated.View style={[styles.ring, style]}>
      <Svg width={60} height={60} viewBox="0 0 60 60">
        <Circle cx={30} cy={30} r={29.4} fill="none" stroke="rgba(210,226,238,0.5)" strokeWidth={1} strokeDasharray="4 3" />
      </Svg>
    </Animated.View>
  )
}

/** A square of fog for cards, whatever their size: drawn small, then stretched. */
export function FogSheet({
  haunt,
  size,
  clock,
  clear,
}: {
  haunt: Haunt
  size: number
  clock?: SharedValue<number>
  /** 0 to 1: how far it has lifted. */
  clear?: SharedValue<number>
}) {
  const shroud = useShroud(haunt)
  const drawn = Math.min(size, SHEET)
  const uniforms = useDerivedValue(() => ({
    ...shroud,
    u_resolution: [drawn, drawn],
    u_time: clock ? clock.value : 11,
    u_clear: clear ? clear.value : 0,
  }))
  if (!fog) return null
  return (
    <View style={{ width: drawn, height: drawn, transform: [{ scale: size / drawn }] }} pointerEvents="none">
      <Canvas style={styles.fill}>
        <Rect x={0} y={0} width={drawn} height={drawn}>
          <Shader source={fog} uniforms={uniforms} />
        </Rect>
      </Canvas>
    </View>
  )
}

/**
 * A haunt's picture in cards and lists.
 *
 * A photo when there is one. Otherwise the place's own sign or fog, as on the web.
 */
export function Artwork({
  haunt,
  hidden,
  width,
  height,
  clock,
  style,
}: {
  haunt: Haunt
  hidden: boolean
  width: number
  height: number
  /** Left out, the fog holds still: a list of moving pictures only costs battery. */
  clock?: SharedValue<number>
  style?: StyleProp<ViewStyle>
}) {
  const [broken, setBroken] = useState<string | null>(null)
  const photo = hidden ? undefined : haunt.photoUrls[0]
  return (
    <View style={[styles.artwork, { width, height }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {photo && photo !== broken ? (
        <>
          <Image source={{ uri: photo, cache: 'force-cache' }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setBroken(photo)} />
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
        </>
      ) : haunt.status === 'visited' && !hidden ? (
        <Sign path={haunt.sigilPath} size={Math.min(height * 0.72, 72)} />
      ) : (
        <FogSheet haunt={haunt} size={width} clock={clock} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', width: SHEET, height: SHEET },
  ring: { position: 'absolute', width: 60, height: 60 },
  artwork: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#111114', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  scrim: { experimental_backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.72), rgba(0,0,0,0.08))' },
})
