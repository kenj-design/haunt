/**
 * Choosing where a haunt goes: move the map until the fog is over the place.
 *
 * The fog stays in the middle and the ground moves under it, so the spot is
 * never beneath the finger choosing it. It can be anywhere: someone may be
 * leaving a place from their sofa.
 */
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Camera, Map } from '@maplibre/maplibre-react-native'
import type { CameraRef, StyleSpecification, ViewState } from '@maplibre/maplibre-react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MAP_ATTRIBUTION, hauntMapStyle } from '@haunt/lib/mapStyle'
import { MAP_CENTER } from '@haunt/lib/geo'
import { Header } from '../components/Header'
import { LocateIcon } from '../components/icons'
import { InkButton } from '../components/ink'
import { RoundButton } from '../components/ui'
import { DialogsInside } from '../dialog/Dialogs'
import { stay } from '../dialog/say'
import { Fog } from '../map/HauntArt'
import type { Shroud, Size } from '../map/HauntArt'
import { useApp } from '../state/AppState'
import { blockedBySettings, offerSettings } from '../state/useArrival'
import { color, column } from '../theme'
import { RadiusSlider } from './RadiusSlider'
import { FARTHEST_ZOOM, TIGHT_M, framingZoom, metresApart, zoneWidth } from './zone'
import type { Spot } from './zone'

const mapStyle = hauntMapStyle() as StyleSpecification
/** Moved less than this, it is still where they are standing. */
const SAME_SPOT_M = 3
/** Smaller than this on screen, nobody could say where the area really is. */
const TOO_FAR = 24
/** Drawn no bigger than this, however far in the map is. */
const WIDEST = 900

/** How the fog of an area looks on the ground, with its edge drawn round it. */
export function Zone({ shroud, size, clock }: { shroud: Shroud; size: SharedValue<Size>; clock: SharedValue<number> }) {
  const ring = useAnimatedStyle(() => ({ width: size.value.width, height: size.value.width, borderRadius: size.value.width / 2 }))
  return (
    <View style={styles.zone} pointerEvents="none">
      <Animated.View style={[styles.ring, ring]} />
      <Fog haunt={shroud} size={size} clock={clock} />
      <View style={styles.dot} />
    </View>
  )
}

export function PlacePicker({ spot, radius, shroud, clock, onCancel, onChoose }: {
  spot: Spot | null
  radius: number
  shroud: Shroud
  clock: SharedValue<number>
  onCancel: () => void
  /** A null spot means "wherever I am". */
  onChoose: (spot: Spot | null, radius: number) => void
}) {
  const { location, locate } = useApp()
  const insets = useSafeAreaInsets()
  const screen = useWindowDimensions()
  const framed = Math.min(screen.width, screen.height) * 0.5
  const camera = useRef<CameraRef>(null)
  const [start] = useState<Spot>(() => spot ?? { lat: MAP_CENTER[0], lng: MAP_CENTER[1] })
  const [startZoom] = useState(() => (spot ? framingZoom(radius, spot.lat, framed) : 11))
  const view = useRef({ ...start, zoom: startZoom })
  const [metres, setMetres] = useState(radius)
  const [locating, setLocating] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const size = useSharedValue<Size>({ width: 0, height: 0 })

  const fit = (metres: number) => {
    const width = Math.min(WIDEST, Math.max(8, zoneWidth(metres, view.current.lat, view.current.zoom)))
    size.value = { width, height: width }
  }
  useEffect(() => fit(radius), [])

  const follow = ({ center, zoom }: ViewState) => {
    view.current = { lng: center[0], lat: center[1], zoom }
    fit(metres)
  }

  const goTo = (to: Spot, metres: number) =>
    camera.current?.easeTo({ center: [to.lng, to.lat], zoom: framingZoom(metres, to.lat, framed), duration: 420 })

  // `locate` answers before the position reaches this screen.
  const awaiting = useRef(false)
  useEffect(() => {
    if (!awaiting.current || !location) return
    awaiting.current = false
    goTo(location, metres)
  }, [location])

  const findMe = async () => {
    if (locating) return
    setLocating(true)
    setNote(null)
    awaiting.current = true
    const found = await locate().catch(() => false)
    setLocating(false)
    if (found) return
    awaiting.current = false
    const settings = await blockedBySettings()
    if (settings) offerSettings(settings)
    else setNote('couldn’t find you just now. move the map instead')
  }

  const choose = () => {
    const { lat, lng, zoom } = view.current
    if (zoneWidth(metres, lat, zoom) < TOO_FAR) {
      goTo({ lat, lng }, metres)
      setNote('is this the place? move the map if not')
      return
    }
    const here = location && metresApart(location, { lat, lng }) < SAME_SPOT_M
    onChoose(here ? null : { lat, lng: ((((lng + 180) % 360) + 360) % 360) - 180 }, metres)
  }

  return (
    <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (!stay()) onCancel() }}>
      <GestureHandlerRootView style={styles.page}>
        <Header title="choose the place" onBack={onCancel} />
        <View style={styles.fill}>
          <Map
            style={styles.fill}
            mapStyle={mapStyle}
            attribution={false}
            logo={false}
            compass={false}
            touchPitch={false}
            touchRotate={false}
            onRegionIsChanging={({ nativeEvent }) => follow(nativeEvent)}
            onRegionDidChange={({ nativeEvent }) => follow(nativeEvent)}
          >
            <Camera
              ref={camera}
              initialViewState={{ center: [start.lng, start.lat], zoom: startZoom, pitch: 0, bearing: 0 }}
              minZoom={FARTHEST_ZOOM}
              maxZoom={18}
            />
          </Map>
          <Zone shroud={shroud} size={size} clock={clock} />
          <Text style={styles.tip} pointerEvents="none">move the map under the fog</Text>
          <Text style={styles.credit} pointerEvents="none">{MAP_ATTRIBUTION}</Text>
          <View style={styles.locate}>
            <RoundButton label="use where I am" onPress={() => void findMe()}>
              {locating ? <ActivityIndicator size="small" color={color.ink2} /> : <LocateIcon />}
            </RoundButton>
          </View>
        </View>
        <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom) }]}>
          <View style={column}>
            <View style={styles.line}>
              <Text style={styles.label}>radius</Text>
              <Text style={styles.value}>{metres} m</Text>
            </View>
            <RadiusSlider
              value={metres}
              onChange={(next) => {
                setMetres(next)
                setNote(null)
                fit(next)
              }}
              onSettle={(next) => goTo(view.current, next)}
            />
            <Text style={styles.hint} accessibilityLiveRegion="polite">
              {note ?? (metres < TIGHT_M ? 'this tight, friends can nearly see the exact spot' : '')}
            </Text>
            <InkButton onPress={choose}>use this place</InkButton>
          </View>
        </View>
        <DialogsInside />
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  fill: { flex: 1, overflow: 'hidden' },
  zone: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.035)' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#f7f7f8', boxShadow: '0 0 6px rgba(0,0,0,0.8)' },
  tip: { position: 'absolute', top: 12, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, overflow: 'hidden', color: color.ink2, fontSize: 13, textAlign: 'center', backgroundColor: color.glass },
  credit: { position: 'absolute', left: 12, bottom: 8, color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  locate: { position: 'absolute', right: 16, bottom: 14 },
  foot: { paddingHorizontal: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(235,235,238,0.2)' },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: color.ink2, fontSize: 14 },
  value: { color: color.ink, fontSize: 14, fontVariant: ['tabular-nums'] },
  hint: { marginBottom: 10, color: color.ink3, fontSize: 13, textAlign: 'center' },
})
