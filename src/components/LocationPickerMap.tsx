import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Map as MapLibreMap } from 'maplibre-gl'
import type { MapMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import HauntShader from './HauntShader'
import {
  MAP_CENTER,
  MAP_MAX_ZOOM,
  zoneDiameterPx,
} from '../lib/geo'
import { MAP_ATTRIBUTION, hauntMapStyle } from '../lib/mapStyle'

export interface PickedLocation {
  lat: number
  lng: number
}

const PICKER_MIN_ZOOM = 2
const PICKER_CLOSEST_ZOOM = 18
/** How much of the 224px-tall map the zone may fill when it is framed. */
const FRAMED_ZONE_PX = 130

/** The closest zoom that still shows the whole zone with ground around it. */
function framingZoom(radiusM: number, latitude: number): number {
  let zoom = PICKER_CLOSEST_ZOOM
  while (
    zoom > PICKER_MIN_ZOOM &&
    zoneDiameterPx(radiusM, latitude, zoom, { min: 0, max: Infinity }) > FRAMED_ZONE_PX
  ) {
    zoom -= 0.5
  }
  return zoom
}

const RADIUS_PX_BOUNDS = { min: 4, max: 2000 }

/**
 * Choosing the spot by hand: the fallback for people who decline browser
 * location, and the way to leave a place you are not standing in.
 *
 * There is no geographic fence here: a person can pan anywhere in the world
 * and tap the map to choose the centre of the fogged zone.
 */
export default function LocationPickerMap({
  location,
  radius,
  onChange,
}: {
  location: PickedLocation | null
  radius: number
  onChange: (location: PickedLocation) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const locationRef = useRef(location)
  const radiusRef = useRef(radius)
  const onChangeRef = useRef(onChange)
  const syncRef = useRef<() => void>(() => undefined)
  const [markerPoint, setMarkerPoint] = useState({ left: 0, top: 0 })
  const [radiusPixels, setRadiusPixels] = useState(120)

  radiusRef.current = radius
  locationRef.current = location
  onChangeRef.current = onChange

  syncRef.current = () => {
    const map = mapRef.current
    if (!map) return
    const point = map.project(locationRef.current ?? map.getCenter())
    setMarkerPoint({ left: point.x, top: point.y })
    setRadiusPixels(
      zoneDiameterPx(radius, (locationRef.current ?? map.getCenter()).lat, map.getZoom() + 1, RADIUS_PX_BOUNDS),
    )
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const sync = () => syncRef.current()
    const choose = (event: MapMouseEvent) => {
      const { lat, lng } = event.lngLat.wrap()
      onChangeRef.current({ lat, lng })
    }
    let map: MapLibreMap | null = null

    const createMap = () => {
      const selected = locationRef.current
      map = new MapLibreMap({
        container,
        style: hauntMapStyle(),
        center: [selected?.lng ?? MAP_CENTER[1], selected?.lat ?? MAP_CENTER[0]],
        // MapLibre counts zoom one step coarser than the scale the app is written in.
        zoom: framingZoom(radiusRef.current, selected?.lat ?? MAP_CENTER[0]) - 1,
        minZoom: PICKER_MIN_ZOOM - 1,
        maxZoom: MAP_MAX_ZOOM - 1,
        // Flat and facing north, so the ring drawn over it stays true to its size.
        maxPitch: 0,
        // A flick on a map this small would otherwise throw the pin out of sight.
        dragPan: { maxSpeed: 500 },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        attributionControl: false,
      })
      map.touchZoomRotate.disableRotation()
      map.on('error', (event) => console.error('[map]', event.error?.message ?? String(event)))

      mapRef.current = map
      map.on('move', sync)
      map.on('resize', sync)
      map.on('click', choose)
      sync()
    }

    const hasSize = () => container.clientWidth > 0 && container.clientHeight > 0
    const observer = new ResizeObserver(() => {
      if (!hasSize()) return
      if (!map) {
        createMap()
        return
      }
      map.resize()
      sync()
    })
    observer.observe(container)
    if (hasSize()) createMap()

    return () => {
      observer.disconnect()
      map?.off('move', sync)
      map?.off('resize', sync)
      map?.off('click', choose)
      map?.remove()
      mapRef.current = null
    }
  }, [])

  // Going back to "where I am" can move the zone clean off the map.
  useEffect(() => {
    const map = mapRef.current
    if (map && location && !map.getBounds().contains([location.lng, location.lat])) {
      map.jumpTo({ center: [location.lng, location.lat] })
    }
    syncRef.current()
  }, [location])

  // A resized zone is kept in frame, so the slider always shows what it did.
  useEffect(() => {
    const map = mapRef.current
    if (map) {
      const centre = locationRef.current ?? map.getCenter()
      map.jumpTo({ center: [centre.lng, centre.lat], zoom: framingZoom(radius, centre.lat) - 1 })
    }
    syncRef.current()
  }, [radius])

  const zoomMap = (direction: 1 | -1) => {
    const map = mapRef.current
    if (!map) return
    if (direction > 0) map.zoomIn({ duration: 320 })
    else map.zoomOut({ duration: 320 })
  }

  return (
    <div
      className="zone-picker-map relative mt-3 h-56 overflow-hidden border border-white/[0.35] bg-[#07080a] outline-none"
      role="application"
      aria-label="Choose the haunt zone on the world map. Drag to explore, pinch or use the controls to zoom, and tap to place it."
    >
      <div ref={containerRef} className="absolute inset-0 z-0 h-full w-full" />
      {location && <>
      <span
        className="pointer-events-none absolute z-[2] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/28 bg-white/[0.035] shadow-[0_0_34px_rgba(255,255,255,.1)] backdrop-blur-[2px] transition-[width,height] duration-75"
        style={{ ...markerPoint, width: radiusPixels, height: radiusPixels }}
      />
      <span
        className="haunt-field pointer-events-none absolute z-[3] -translate-x-1/2 -translate-y-1/2 transition-[width,height] duration-75"
        style={{ ...markerPoint, width: radiusPixels, height: radiusPixels }}
      >
        <HauntShader seed={8} />
      </span></>}
      <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-black/55 px-2.5 py-1 text-[10px] text-white/76 backdrop-blur-md">
        {location ? 'tap to move' : 'tap to place'}
      </span>
      <div className="glass-control absolute right-2.5 top-2.5 z-10 flex flex-col overflow-hidden rounded-[15px]">
        <button
          type="button"
          onClick={() => zoomMap(1)}
          className="pressable flex h-9 w-9 items-center justify-center text-white/75"
          aria-label="zoom zone map in"
        >
          <Plus size={15} strokeWidth={1.7} />
        </button>
        <span className="mx-2 h-px bg-white/10" />
        <button
          type="button"
          onClick={() => zoomMap(-1)}
          className="pressable flex h-9 w-9 items-center justify-center text-white/75"
          aria-label="zoom zone map out"
        >
          <Minus size={15} strokeWidth={1.7} />
        </button>
      </div>
      <span className="pointer-events-none absolute right-2.5 bottom-2 z-10 text-[7px] tracking-wide text-white/42">
        {MAP_ATTRIBUTION}
      </span>
    </div>
  )
}
