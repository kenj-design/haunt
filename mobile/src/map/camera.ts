/**
 * Where the ground lands on the glass. Pure.
 *
 * The map keeps markers in place by itself, but not their size: fog has to cover
 * the ground it stands for, and the camera leans. Asking the map to project
 * every edge of every zone, every frame, means a round trip each time, so the
 * same projection is worked out here.
 */
const TILE_PX = 512
const RING = 24
/** MapLibre's camera stands one and a half screen heights back from the ground. */
const CAMERA_HEIGHTS = 1.5

export interface CameraView {
  center: [number, number]
  zoom: number
  bearing: number
  pitch: number
  width: number
  height: number
}

/** A zone's box on screen, by its middle. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const radians = (degrees: number) => (degrees * Math.PI) / 180

function world(lng: number, lat: number, size: number): [number, number] {
  return [
    ((lng + 180) / 360) * size,
    ((1 - Math.asinh(Math.tan(radians(lat))) / Math.PI) / 2) * size,
  ]
}

/** Null when the point is behind the camera. */
export function projectTo(view: CameraView, lng: number, lat: number): [number, number] | null {
  const size = TILE_PX * 2 ** view.zoom
  const [x, y] = world(lng, lat, size)
  const [cx, cy] = world(view.center[0], view.center[1], size)
  const turn = radians(-view.bearing)
  const dx = x - cx
  const dy = y - cy
  const across = dx * Math.cos(turn) - dy * Math.sin(turn)
  const along = dx * Math.sin(turn) + dy * Math.cos(turn)
  const back = view.height * CAMERA_HEIGHTS
  const depth = back - along * Math.sin(radians(view.pitch))
  if (depth <= back * 0.05) return null
  const near = back / depth
  return [
    view.width / 2 + across * near,
    view.height / 2 + along * Math.cos(radians(view.pitch)) * near,
  ]
}

/** A zone's true footprint, squashed by the lean the way the ground is. */
export function footprint(
  view: CameraView,
  [lat, lng]: [number, number],
  radiusM: number,
): Box | null {
  const middle = projectTo(view, lng, lat)
  if (!middle) return null
  const latStep = radiusM / 111_320
  const lngStep = latStep / Math.cos(radians(lat))
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (let index = 0; index < RING; index++) {
    const angle = (index / RING) * Math.PI * 2
    const point = projectTo(view, lng + Math.cos(angle) * lngStep, lat + Math.sin(angle) * latStep)
    if (!point) return null
    left = Math.min(left, point[0])
    right = Math.max(right, point[0])
    top = Math.min(top, point[1])
    bottom = Math.max(bottom, point[1])
  }
  return { x: middle[0], y: middle[1], width: right - left, height: bottom - top }
}

/** Room around an opened group for the wordmark, the dock and the names. */
const EDGE = { x: 40, top: 130, bottom: 140 }
const OPENING = 2.25
/** Less than this wouldn't reliably part anything. */
const LEAST = 0.5

/**
 * Where to go so a group comes apart with all of it still on screen.
 *
 * A group too strung out for that goes in on its middlemost place instead, so
 * the camera never lands on the empty ground between them.
 */
export function openingView(
  view: CameraView,
  spots: [number, number][],
  maxZoom: number,
): { center: [number, number]; zoom: number } {
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  const lat = middle(spots.map((spot) => spot[0]))
  const lng = middle(spots.map((spot) => spot[1]))
  const center: [number, number] = [lng, lat]
  const fits = (zoom: number) =>
    spots.every((spot) => {
      const at = projectTo({ ...view, center, zoom }, spot[1], spot[0])
      return (
        at !== null &&
        at[0] >= EDGE.x && at[0] <= view.width - EDGE.x &&
        at[1] >= EDGE.top && at[1] <= view.height - EDGE.bottom
      )
    })
  for (let step = OPENING; step >= LEAST; step -= 0.05) {
    const zoom = Math.min(view.zoom + step, maxZoom)
    if (fits(zoom)) return { center, zoom }
  }
  const away = (spot: [number, number]) => Math.hypot(spot[0] - lat, (spot[1] - lng) * Math.cos(radians(lat)))
  const nearest = spots.reduce((best, spot) => (away(spot) < away(best) ? spot : best))
  return { center: [nearest[1], nearest[0]], zoom: Math.min(view.zoom + 1, maxZoom) }
}
