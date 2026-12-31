/**
 * How the marks of a drawing move: the `ink-*` animations in the web app's
 * `src/index.css`, worked out for any moment. Times are in ms since the drawing began.
 */
export type Motion = [kind: string, ...numbers: number[]]

/** Where a mark is at one moment. `length` is how much of its line has been drawn. */
export type Pose = { alpha: number; length: number; x: number; y: number; turn: number; scale: number }

/** CSS's cubic-bezier. */
export function ease(x1: number, y1: number, x2: number, y2: number, t: number) {
  'worklet'
  if (t <= 0) return 0
  if (t >= 1) return 1
  let low = 0
  let high = 1
  let at = t
  for (let step = 0; step < 14; step++) {
    const x = 3 * (1 - at) * (1 - at) * at * x1 + 3 * (1 - at) * at * at * x2 + at * at * at
    if (Math.abs(x - t) < 0.0005) break
    if (x < t) low = at
    else high = at
    at = (low + high) / 2
  }
  return 3 * (1 - at) * (1 - at) * at * y1 + 3 * (1 - at) * at * at * y2 + at * at * at
}

const wave = (t: number, period: number) => {
  'worklet'
  return Math.sin((t / period) * Math.PI * 2)
}
/** Nought, up to one, and back again. */
const swell = (t: number, period: number) => {
  'worklet'
  return (1 - Math.cos((t / period) * Math.PI * 2)) / 2
}

/** A falling leaf, as [how far through, sideways, down, degrees]. */
const FALL = [[0, 0, 0, 0], [0.14, 0.7, 0.24, 38], [0.26, 0.3, 0.52, -24], [0.38, 1.15, 0.8, 30], [0.48, 1, 1, 4], [1, 1, 1, 4]]

/** `still` is the finished drawing, for anyone who has asked their phone for less movement. */
export function pose(motion: Motion, t: number, still: boolean): Pose {
  'worklet'
  const at: Pose = { alpha: 1, length: 1, x: 0, y: 0, turn: 0, scale: 1 }
  const [kind, a = 0, b = 0, c = 0, d = 0, e = 0] = motion
  if (still) {
    if (kind === 'star') at.alpha = 0.55
    if (kind === 'shoot' || kind === 'leaf' || kind === 'blink') at.alpha = 0
    return at
  }
  if (kind === 'trace') {
    at.length = ease(0.5, 0.05, 0.3, 1, (t - a) / b)
  } else if (kind === 'boil') {
    // Never quite still: three places a hair apart, held and jumped between.
    const frame = t < a ? 0 : Math.floor((((t - a) % d) / d) * 3)
    if (frame === 1) {
      at.x = b
      at.y = c
    } else if (frame === 2) {
      at.x = -c
      at.y = b
    }
  } else if (kind === 'soak') {
    at.alpha = ease(0.23, 1, 0.32, 1, (t - a) / 600)
  } else if (kind === 'fogIn') {
    at.alpha = ease(0.23, 1, 0.32, 1, (t - a) / 1000)
    at.x = -14 * (1 - at.alpha)
  } else if (kind === 'fogDrift') {
    if (t > a) at.x = 5 * swell(t - a, 18000)
  } else if (kind === 'mapFog') {
    at.x = 2 * wave(t, 14000)
  } else if (kind === 'star') {
    at.alpha = 0.22 + 0.68 * swell(t - a, 3600)
  } else if (kind === 'shoot') {
    const part = t < 4600 ? 1 : ((t - 4600) % 14000) / 14000
    const moved = ease(0.3, 0, 0.6, 1, part / 0.08)
    at.alpha = part >= 0.08 ? 0 : part < 0.02 ? part / 0.02 : part < 0.05 ? 1 : 1 - (part - 0.05) / 0.03
    at.x = 12 - 60 * moved
    at.y = -5.5 + 27.5 * moved
  } else if (kind === 'sway') {
    if (t > a) at.turn = b * wave(t - a, 6400)
  } else if (kind === 'reach') {
    at.x = b * (1 - ease(0.23, 1, 0.32, 1, (t - a) / 1300))
  } else if (kind === 'hover') {
    if (t > a) at.y = -2.6 * swell(t - a, 4800)
  } else if (kind === 'leaf') {
    const part = t < a ? 1 : ((t - a) % 11000) / 11000
    at.alpha = part < 0.04 ? (part / 0.04) * 0.9 : part < 0.48 ? 0.9 : part < 0.62 ? (0.9 * (0.62 - part)) / 0.14 : 0
    let step = 1
    while (step < FALL.length - 1 && part > FALL[step][0]) step++
    const from = FALL[step - 1]
    const to = FALL[step]
    const eased = ease(0.42, 0, 0.58, 1, (part - from[0]) / (to[0] - from[0]))
    at.x = b * (from[1] + (to[1] - from[1]) * eased)
    at.y = c * (from[2] + (to[2] - from[2]) * eased)
    at.turn = from[3] + (to[3] - from[3]) * eased
  } else if (kind === 'lightOn') {
    at.alpha = ease(0.23, 1, 0.32, 1, (t - a) / 900)
    at.scale = 0.55 + 0.45 * at.alpha
  } else if (kind === 'breathe') {
    if (t > a) {
      const deep = swell(t - a, 5500)
      at.alpha = 1 - 0.18 * deep
      at.scale = 1 + 0.06 * deep
    }
  } else if (kind === 'zoom') {
    const near = ease(0.45, 0, 0.2, 1, (t - a) / b)
    at.scale = 1 + (c - 1) * near
    at.x = d * near
    at.y = e * near
  } else if (kind === 'glide') {
    const gone = Math.max(0, Math.min(1, (t - a) / b))
    at.x = c * gone
    at.y = d * gone
  } else if (kind === 'blink') {
    const part = t < a ? 1 : ((t - a) % b) / b
    at.alpha = part < 0.08 ? part / 0.08 : part < 0.2 ? 1 - (part - 0.08) / 0.12 : 0
  }
  return at
}
