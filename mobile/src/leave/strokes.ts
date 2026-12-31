/**
 * A hand-drawn sign as a list of points, each stroke's first marked `move`.
 *
 * The same rules as the web's `SymbolDrawScreen`, so a sign drawn on either is
 * stored, limited and shown alike.
 */
import type { NormalizedPoint } from '@haunt/domain'

const MOST = 512
/** Closer together than this, points add weight and no detail. */
const LEAST_STEP = 0.008

const inside = (value: number) => Math.min(1, Math.max(0, value))

export function begin(points: NormalizedPoint[], x: number, y: number): NormalizedPoint[] {
  if (points.length >= MOST - 1) return points
  return [...points, { x: inside(x), y: inside(y), move: true }]
}

export function extend(points: NormalizedPoint[], x: number, y: number): NormalizedPoint[] {
  const last = points.at(-1)
  const next = { x: inside(x), y: inside(y) }
  if (!last || points.length >= MOST || Math.hypot(next.x - last.x, next.y - last.y) < LEAST_STEP) return points
  return [...points, next]
}

/** A tap leaves a dot: a stroke needs a second point to be seen at all. */
export function finish(points: NormalizedPoint[]): NormalizedPoint[] {
  const last = points.at(-1)
  if (!last?.move || points.length >= MOST) return points
  return [...points, { x: last.x >= 0.998 ? last.x - 0.002 : last.x + 0.002, y: last.y }]
}

export function undo(points: NormalizedPoint[]): NormalizedPoint[] {
  const start = points.findLastIndex(({ move }) => move)
  return start < 0 ? [] : points.slice(0, start)
}
