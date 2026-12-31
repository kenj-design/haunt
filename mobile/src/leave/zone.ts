/** The size of the area a place is fogged over, and how close to look at it. */
import { metresPerPixel } from '@haunt/lib/geo'

export const RADIUS = { least: 10, most: 400, step: 10, usual: 150 }
/** Below this the fog is barely wider than the place, and the form says so. */
export const TIGHT_M = 50
export const FARTHEST_ZOOM = 1
const CLOSEST_ZOOM = 18

export interface Spot {
  lat: number
  lng: number
}

/** `lib/geo` counts zoom in 256 px tiles; MapLibre is one step coarser. */
export const zoneWidth = (radiusM: number, lat: number, zoom: number) => (radiusM * 2) / metresPerPixel(lat, zoom + 1)

/** The zoom at which the area is `width` points across. */
export function framingZoom(radiusM: number, lat: number, width: number): number {
  const zoom = Math.log2(width / zoneWidth(radiusM, lat, 0))
  return Math.min(CLOSEST_ZOOM, Math.max(FARTHEST_ZOOM, zoom))
}

/** Good for telling "right here" from "moved", not for long distances. */
export function metresApart(a: Spot, b: Spot): number {
  const east = (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(a.lat - b.lat, east) * 111_320
}

/** Where on the slider a finger is, as a radius it can be set to. */
export function radiusAt(share: number): number {
  const { least, most, step } = RADIUS
  const metres = least + Math.min(1, Math.max(0, share)) * (most - least)
  return Math.round(metres / step) * step
}
