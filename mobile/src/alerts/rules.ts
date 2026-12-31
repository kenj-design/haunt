/** Which places are worth a tap on the shoulder, and what an alert opens. Pure. */
import { isHauntActive } from '@haunt/domain'
import type { Haunt } from '@haunt/domain'
import { isHidden } from '../map/places'

/** Everything a phone in a pocket needs to know about one place. */
export type Watched = { id: string; name: string; by: string; lat: number; lng: number; radiusM: number }

/** An iPhone watches twenty at most, for the whole app. */
const MOST = 20
/** Phones don't notice anything much smaller. */
const SMALLEST_M = 100
/** Walking in and out of the same place all day is one piece of news. */
export const QUIET_MS = 24 * 60 * 60 * 1000

/**
 * The closest places left for this person that they haven't been to yet.
 *
 * Works from the zone already on their map, so an alert says no more than the
 * map does: never the exact spot, and nothing at all about a place under `???`.
 */
export function worthWatching(haunts: Haunt[], viewer: string, from: { lat: number; lng: number } | null): Watched[] {
  const away = ({ lat, lng }: Watched) =>
    from ? Math.hypot(lat - from.lat, (lng - from.lng) * Math.cos((from.lat * Math.PI) / 180)) : 0
  return haunts
    .filter((haunt) => haunt.status === 'locked' && haunt.finderHandle !== viewer && !isHidden(haunt, viewer) && isHauntActive(haunt))
    .flatMap(({ id, name, finderHandle, zone: { lat, lng, radiusM } }) =>
      typeof lat === 'number' && typeof lng === 'number'
        ? [{ id, name, by: finderHandle, lat, lng, radiusM: Math.max(SMALLEST_M, radiusM) }]
        : [])
    .sort((a, b) => away(a) - away(b) || a.id.localeCompare(b.id))
    .slice(0, MOST)
}

export type Opens = { screen: 'Haunt' | 'Lineage'; id: string } | { screen: 'Profile' } | null

/** Where tapping an alert leads. It came from outside the app, so nothing in it is taken on trust. */
export function opens(data: unknown): Opens {
  const { kind, hauntId } = (data ?? {}) as { kind?: unknown; hauntId?: unknown }
  if (kind === 'friend') return { screen: 'Profile' }
  if (typeof hauntId !== 'string') return null
  if (kind === 'near' || kind === 'pass') return { screen: 'Haunt', id: hauntId }
  // A visit is about the chain growing, as in Quiet news.
  return kind === 'visit' || kind === 'anon' ? { screen: 'Lineage', id: hauntId } : null
}
