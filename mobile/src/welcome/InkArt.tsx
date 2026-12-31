/** An engraving that soaks into the page, the way ink takes to paper. */
import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { Canvas, Fill, Group, ImageSVG, Mask, Shader, Skia } from '@shopify/react-native-skia'
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

const DRAW_MS = 2600

/** Opaque where the ink has reached: outward from the foot of the picture, unevenly. */
const soak = Skia.RuntimeEffect.Make(`
uniform float2 size;
uniform float reach;
uniform float close;
float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x), mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
}
half4 main(float2 p) {
  float2 at = p / size;
  float far = distance(at, float2(0.5, 0.68)) / 0.86;
  float rough = noise(at * 7.0) * 0.6 + noise(at * 19.0) * 0.4;
  float edge = far * 0.72 + rough * 0.28;
  float ink = 1.0 - smoothstep(reach * 1.25 - 0.22, reach * 1.25, edge);
  // Up close the picture runs past its edges, so they fade.
  float frame = 1.0 - smoothstep(0.3, 0.52, distance(at, float2(0.5, 0.52)));
  return half4(ink * mix(1.0, frame, close));
}`)

/** Somewhere in a drawing to lean in to once it's done: its point, and how many times larger. */
export type Lean = { x: number; y: number; scale: number }

export function InkArt({ art, height, tilt = 0, lean }: { art: string; height: number; tilt?: number; lean?: Lean }) {
  const still = useReducedMotion()
  const svg = useMemo(() => Skia.SVG.MakeFromString(art), [art])
  const unit = useMemo(() => {
    const [, , wide, tall] = (/viewBox="([^"]+)"/.exec(art)?.[1] ?? '0 0 1 1').split(' ').map(Number)
    return { wide, size: height / tall }
  }, [art, height])
  const width = unit.wide * unit.size
  const reach = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    if (!still) reach.value = withTiming(1, { duration: DRAW_MS, easing: Easing.inOut(Easing.quad) })
  }, [reach, still])
  const close = useSharedValue(still && lean ? 1 : 0)
  useEffect(() => {
    if (!still && lean) close.value = withDelay(2000, withTiming(1, { duration: 1900, easing: Easing.bezier(0.45, 0, 0.2, 1) }))
  }, [close, lean, still])
  const uniforms = useDerivedValue(() => ({ size: [width, height], reach: reach.value, close: close.value }))
  const transform = useDerivedValue(() => {
    if (!lean) return []
    const scale = 1 + (lean.scale - 1) * close.value
    return [
      { translateX: (width / 2 - lean.x * unit.size * lean.scale) * close.value },
      { translateY: (height / 2 - lean.y * unit.size * lean.scale) * close.value },
      { scale },
    ]
  })
  if (!svg || !soak) return null
  return (
    <View style={{ width, height, transform: [{ rotate: `${tilt}deg` }] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Canvas style={{ flex: 1 }}>
        <Mask mask={<Fill><Shader source={soak} uniforms={uniforms} /></Fill>}>
          <Group transform={transform}><ImageSVG svg={svg} x={0} y={0} width={width} height={height} /></Group>
        </Mask>
      </Canvas>
    </View>
  )
}
