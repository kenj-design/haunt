/** Which haunts the map shows, how they gather, and which one a tap meant. Pure. */
import { isHauntActive } from '@haunt/domain'
import type { Haunt } from '@haunt/domain'
import type { Box } from './camera'

/** One hop past a friend: the backend sends no name, so nothing here shows one. */
export const isHidden = (haunt: Haunt, viewer: string) =>
  haunt.visibility === 'fof' && haunt.finderHandle !== viewer

export function mappable(haunts: Haunt[], viewer: string): Haunt[] {
  return haunts.filter(
    (haunt) =>
      isHauntActive(haunt) &&
      (haunt.audience !== 'self' || haunt.finderHandle === viewer) &&
      // Without real coordinates it would be drawn somewhere it is not.
      typeof haunt.zone.lat === 'number' &&
      typeof haunt.zone.lng === 'number',
  )
}

type Point = { lat: number; lng: number }

/** How far places are from somewhere, for putting them in order. Not metres. */
export const awayFrom = (from: Point | null) => ({ lat, lng }: Partial<Point>) => {
  if (!from) return 0
  if (typeof lat !== 'number' || typeof lng !== 'number') return Infinity
  return Math.hypot(lat - from.lat, (lng - from.lng) * Math.cos((from.lat * Math.PI) / 180))
}

/** Somewhere to go, nearest first: what friends left, then your own, strangers' not at all. */
export function nearbyList(haunts: Haunt[], viewer: string, from: Point | null): Haunt[] {
  const away = awayFrom(from)
  const own = (haunt: Haunt) => (haunt.finderHandle === viewer ? 1 : 0)
  return haunts
    .filter((haunt) => !isHidden(haunt, viewer))
    // Two places without a position are both Infinity away, which can't be subtracted.
    .sort((a, b) => own(a) - own(b) || (away(a.zone) === away(b.zone) ? 0 : away(a.zone) - away(b.zone)))
}

/** The web app's distances: near enough merges, and a little further to part again. */
const JOIN = 112
const SPLIT = 136

/**
 * Sorts places into groups that can't be told apart on screen.
 *
 * A place on its own is a group of one. `previous` keeps a group together a
 * little longer than it took to form, so it doesn't flicker at the boundary.
 */
export function gather(boxes: Record<string, Box>, previous: string[][]): string[][] {
  const ids = Object.keys(boxes).sort()
  const before = new Map(previous.flatMap((group, index) => group.map((id) => [id, index] as const)))
  const root = new Map(ids.map((id) => [id, id]))
  const find = (id: string): string => {
    const up = root.get(id)!
    return up === id ? id : find(up)
  }
  ids.forEach((a, index) => {
    for (const b of ids.slice(index + 1)) {
      const together = before.has(a) && before.get(a) === before.get(b)
      const apart = Math.hypot(boxes[a].x - boxes[b].x, boxes[a].y - boxes[b].y)
      if (apart <= (together ? SPLIT : JOIN)) root.set(find(b), find(a))
    }
  })
  const groups = new Map<string, string[]>()
  for (const id of ids) groups.set(find(id), [...(groups.get(find(id)) ?? []), id])
  return [...groups.values()]
}

/** Half of a marker's 72-point touch area. */
export const TOUCH = 36

/** The group a tap landed on, nearest first: its mark, or the fog around a single place. */
export function tapped(
  [x, y]: [number, number],
  groups: string[][],
  boxes: Record<string, Box>,
): string[] | null {
  let best: string[] | null = null
  let nearest = Infinity
  for (const group of groups) {
    const members = group.map((id) => boxes[id]).filter(Boolean)
    if (!members.length) continue
    const dx = x - members.reduce((sum, box) => sum + box.x, 0) / members.length
    const dy = y - members.reduce((sum, box) => sum + box.y, 0) / members.length
    const away = Math.hypot(dx, dy)
    const [only] = members
    const inFog =
      members.length === 1 && Math.hypot(dx / (only.width / 2), dy / (only.height / 2)) <= 1
    if ((away <= TOUCH || inFog) && away < nearest) {
      nearest = away
      best = group
    }
  }
  return best
}

/**
 * The zoom to ask for when a move also changes the camera's tilt, on iPhone.
 *
 * MapLibre React Native (11.5) sets the camera's height from the tilt it had
 * before the move, so asking plainly for a leaning camera lands too far out.
 */
export function zoomThroughTilt(zoom: number, from: number, to: number): number {
  const lean = (degrees: number) => Math.cos((degrees * Math.PI) / 180)
  return zoom + Math.log2(lean(from) / lean(to))
}
