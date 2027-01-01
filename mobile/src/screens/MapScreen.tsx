/**
 * The map: your haunts, under living fog, on the web app's own basemap.
 *
 * The map holds each mark to its spot. This works out how big the fog is as the
 * camera moves, and which places are too close together to tell apart.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Camera, Layer, Map, UserLocation } from '@maplibre/maplibre-react-native'
import type { CameraRef, MapRef, StyleSpecification, ViewState } from '@maplibre/maplibre-react-native'
import * as Haptics from 'expo-haptics'
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import Animated, { FadeOut, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import type { AppSnapshot } from '@haunt/data/dataSource'
import type { Haunt } from '@haunt/domain'
import {
  MAP_BEARING, MAP_CENTER, MAP_DEFAULT_ZOOM, MAP_MAX_ZOOM, MAP_MIN_ZOOM, MAP_PITCH, hauntLatLng,
} from '@haunt/lib/geo'
import { makeRoom, namesWithRoom } from '@haunt/lib/mapMarks'
import { hauntMapStyle } from '@haunt/lib/mapStyle'
import { wordmark } from '../art/generated'
import { chosen as chosenAlerts } from '../alerts/phone'
import { TabBar } from '../components/TabBar'
import { LocateIcon } from '../components/icons'
import { OfflineLine, useOfflineWords } from '../components/OfflineLine'
import { RoundButton } from '../components/ui'
import { say } from '../dialog/say'
import { HauntMarker, LABEL_WIDTH, nameDrop } from '../map/HauntMarker'
import { LEAVE_SIZE, LeaveButton } from '../map/LeaveButton'
import { MissedVisit } from '../map/MissedVisit'
import { NearbySheet } from '../map/NearbySheet'
import { PlaceCard } from '../map/PlaceCard'
import { footprint, openingView } from '../map/camera'
import type { Box, CameraView } from '../map/camera'
import { gather, isHidden, mappable, nearbyList, tapped, zoomThroughTilt } from '../map/places'
import { useFogClock } from '../map/useFogClock'
import type { Navigation, Screens } from '../navigation'
import { hasNews } from '../people/rules'
import { useApp } from '../state/AppState'
import { blockedBySettings, offerSettings } from '../state/useArrival'
import { color, floatMargin } from '../theme'

// `lib/geo` counts zoom in 256 px tiles; MapLibre is one step coarser.
const ZOOM = MAP_DEFAULT_ZOOM - 1
const MAX_ZOOM = MAP_MAX_ZOOM - 1
const NAMES_FROM = 14.5
/** Marks this far past the edge stay up, so fog doesn't vanish as it leaves. */
const MARGIN = 70

/** The usual zoom, asked for in a way that lands there from the given tilt. */
const zoomFrom = (tilt: number) =>
  Platform.OS === 'ios' ? zoomThroughTilt(ZOOM, tilt, MAP_PITCH) : ZOOM

const mapStyle = hauntMapStyle() as StyleSpecification

/**
 * OpenStreetMap's license asks for a credit people can read. It may leave after
 * five seconds, as long as it can still be found: it stays on the profile.
 */
const CREDIT = '© OpenStreetMap · © OpenMapTiles'
const CREDIT_MS = 5000
/** How wide the tab bar is, which the leave button has to sit beside on a narrow phone. */
const DOCK = 190

export default function MapScreen({ snapshot }: { snapshot: AppSnapshot }) {
  const { location, locate } = useApp()
  const offline = useOfflineWords()
  const insets = useSafeAreaInsets()
  const screen = useWindowDimensions()
  /** Where notices start: under the name, and under the offline line when there is one. */
  const below = insets.top + (offline ? 104 : 64)
  const viewer = snapshot.user.handle
  const map = useRef<MapRef>(null)
  const camera = useRef<CameraRef>(null)
  const focused = useIsFocused()
  const navigation = useNavigation<Navigation>()
  const { show, nearby } = useRoute<RouteProp<Screens, 'Map'>>().params ?? {}
  const clock = useFogClock(focused)

  const [card, setCard] = useState<{ ids: string[]; source: { x: number; y: number } | null; closing: boolean } | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [failed, setFailed] = useState(false)
  const [credited, setCredited] = useState(false)

  const haunts = useMemo(() => mappable(snapshot.haunts, viewer), [snapshot.haunts, viewer])
  const byId = useMemo(() => new globalThis.Map(haunts.map((haunt) => [haunt.id, haunt])), [haunts])
  const near = byId.get(snapshot.missedVisitId ?? '')
  const missed = near && !isHidden(near, viewer) ? near : null
  const lookup = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? [])

  // Open where the haunts are. The camera only reads this once.
  const [start] = useState<[number, number]>(() => {
    const [lat, lng] = haunts[0] ? hauntLatLng(haunts[0].zone) : MAP_CENTER
    return [lng, lat]
  })

  // --- keeping the marks in step with the camera ---
  const boxes = useSharedValue<Record<string, Box>>({})
  const boxesNow = useRef<Record<string, Box>>({})
  const view = useRef<CameraView>({ center: start, zoom: ZOOM, bearing: MAP_BEARING, pitch: MAP_PITCH, width: 0, height: 0 })
  const [groups, setGroups] = useState<string[][]>([])
  const gathering = useRef<string[][]>([])
  /** The places there is room to name. */
  const [named, setNamed] = useState<string[]>([])

  const sync = useCallback(() => {
    const { width, height, zoom } = view.current
    if (!width) return
    const next: Record<string, Box> = {}
    for (const haunt of haunts) {
      const box = footprint(view.current, hauntLatLng(haunt.zone), haunt.zone.radiusM)
      if (box && box.x > -MARGIN && box.x < width + MARGIN && box.y > -MARGIN && box.y < height + MARGIN) next[haunt.id] = box
    }
    const gathered = gather(next, gathering.current)
    const roomy = makeRoom(next, gathered)
    boxesNow.current = roomy
    boxes.value = roomy
    if (gathered.map(String).join('|') !== gathering.current.map(String).join('|')) {
      gathering.current = gathered
      setGroups(gathered)
    }
    const alone = new Set(gathered.flatMap((group) => (group.length === 1 ? group : [])))
    const names = zoom < NAMES_FROM ? [] : namesWithRoom(
      // Somewhere still to go is named before somewhere already seen.
      haunts.filter(({ id }) => alone.has(id))
        .map((haunt) => ({ id: haunt.id, name: isHidden(haunt, viewer) ? '???' : haunt.name, rank: isHidden(haunt, viewer) ? 2 : haunt.status === 'visited' ? 1 : 0 }))
        .sort((a, b) => a.rank - b.rank),
      roomy,
      gathered,
      { width, longest: LABEL_WIDTH, below: ({ height }) => nameDrop(height) },
    )
    setNamed((current) => (current.join() === names.join() ? current : names))
  }, [boxes, haunts, viewer])
  useEffect(sync, [sync])

  const follow = ({ center, zoom, bearing, pitch }: ViewState) => {
    Object.assign(view.current, { center, zoom, bearing, pitch })
    sync()
  }

  // Go to the person the first time a position arrives, then leave the camera be.
  // Wait for the map: until it has settled, its tilt can't be trusted.
  const [ready, setReady] = useState(false)
  const settled = useRef(false)
  useEffect(() => {
    if (!location || !ready || settled.current) return
    settled.current = true
    const center: [number, number] = [location.lng, location.lat]
    void (async () => {
      const tilt = (await map.current?.getPitch()) ?? MAP_PITCH
      camera.current?.flyTo({
        center, zoom: zoomFrom(tilt), pitch: MAP_PITCH, bearing: MAP_BEARING, duration: 760,
      })
    })()
  }, [location, ready])

  useEffect(() => {
    if (credited) return
    const timer = setTimeout(() => setCredited(true), CREDIT_MS)
    return () => clearTimeout(timer)
  }, [credited])

  // --- opening and closing ---
  const chosen = card ? lookup(card.ids) : []
  const closeCard = useCallback(() => setCard((current) => current && { ...current, closing: true }), [])
  const cardClosed = useCallback(() => setCard(null), [])
  const cardOpen = chosen.length > 0 && !card?.closing

  useEffect(() => {
    if (!focused || (!cardOpen && !sheetOpen)) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetOpen) setSheetOpen(false)
      else closeCard()
      return true
    })
    return () => back.remove()
  }, [cardOpen, closeCard, focused, sheetOpen])

  const pick = useCallback((haunt: Haunt) => {
    void Haptics.selectionAsync()
    setSheetOpen(false)
    setCard({ ids: [haunt.id], source: boxesNow.current[haunt.id] ?? null, closing: false })
    const [lat, lng] = hauntLatLng(haunt.zone)
    camera.current?.easeTo({ center: [lng, lat], duration: 360 })
  }, [])

  // Back from leaving a place: show where it went. Its card opens too, since it
  // may have landed among others and gathered with them.
  useEffect(() => {
    const haunt = show && byId.get(show)
    if (!haunt || !ready || !focused) return
    navigation.setParams({ show: undefined })
    settled.current = true
    pick(haunt)
  }, [byId, focused, navigation, pick, ready, show])

  useEffect(() => {
    if (!nearby) return
    navigation.setParams({ nearby: undefined })
    setSheetOpen(true)
  }, [navigation, nearby])

  const open = useCallback((group: Haunt[]) => {
    if (group.length === 1) return pick(group[0])
    void Haptics.selectionAsync()
    const { zoom } = view.current
    if (zoom >= MAX_ZOOM - 0.1) {
      return setCard({ ids: group.map((haunt) => haunt.id), source: boxesNow.current[group[0].id] ?? null, closing: false })
    }
    const spots = group.map((haunt) => hauntLatLng(haunt.zone))
    camera.current?.easeTo({ ...openingView(view.current, spots, MAX_ZOOM), duration: 420 })
  }, [pick])

  /** Straight into the place, leaving the map as it was to come back to. */
  const enter = useCallback((haunt: Haunt) => {
    navigation.navigate('Haunt', { id: haunt.id })
  }, [navigation])

  const leave = () => {
    setSheetOpen(false)
    closeCard()
    navigation.navigate('Leave')
  }

  const onMapPress = (point: [number, number]) => {
    if (sheetOpen) return setSheetOpen(false)
    const group = tapped(point, groups, boxesNow.current)
    if (group) open(lookup(group))
    else closeCard()
  }

  const findMe = async () => {
    if (locating) return
    setLocating(true)
    const before = settled.current
    settled.current = false
    let found = false
    try {
      found = await locate()
      if (!found) {
        const settings = await blockedBySettings()
        if (settings) offerSettings(settings)
        else say({ title: 'Couldn’t find you', why: 'Your phone didn’t get a position. Try again in a moment, or by a window.' })
      }
    } catch (cause) {
      say({ title: 'Something went wrong', why: cause instanceof Error ? cause.message : undefined })
    } finally {
      // Or the map would leap away later, when a position next turns up.
      if (!found) settled.current = before
      setLocating(false)
    }
  }

  return (
    <View style={styles.fill}>
      <Map
        ref={map}
        style={styles.fill}
        mapStyle={mapStyle}
        attribution={false}
        logo={false}
        compass={false}
        onLayout={({ nativeEvent: { layout } }) => {
          Object.assign(view.current, { width: layout.width, height: layout.height })
          sync()
        }}
        onPress={({ nativeEvent }) => onMapPress(nativeEvent.point as [number, number])}
        onRegionIsChanging={({ nativeEvent }) => follow(nativeEvent)}
        onRegionDidChange={({ nativeEvent }) => follow(nativeEvent)}
        onDidFailLoadingMap={() => setFailed(true)}
        onDidFinishLoadingMap={() => {
          setFailed(false)
          setReady(true)
        }}
      >
        <Camera
          ref={camera}
          initialViewState={{ center: start, zoom: zoomFrom(0), pitch: MAP_PITCH, bearing: MAP_BEARING }}
          minZoom={MAP_MIN_ZOOM - 1}
          maxZoom={MAX_ZOOM}
        />
        {location && (
          <UserLocation>
            <Layer
              id="me"
              type="circle"
              source="mlrn-user-location"
              paint={{
                'circle-color': color.ink,
                'circle-radius': 6,
                'circle-stroke-width': 3,
                'circle-stroke-color': '#000000',
              }}
            />
          </UserLocation>
        )}
        {groups.map((group) => {
          const members = lookup(group)
          return members.length ? (
            <HauntMarker
              key={group.join('|')}
              haunts={members}
              viewer={viewer}
              boxes={boxes}
              clock={clock}
              screenWidth={screen.width}
              named={named.includes(group[0])}
              onOpen={open}
            />
          ) : null
        })}
      </Map>
      <View style={[StyleSheet.absoluteFill, styles.focus]} pointerEvents="none" />

      <View style={[styles.top, { top: insets.top + 8 }]} accessible accessibilityRole="header" accessibilityLabel="Haunt" pointerEvents="none">
        <SvgXml xml={wordmark} width={84} height={42} />
      </View>

      <OfflineLine style={[styles.offline, { top: insets.top + 60 }]} />
      {(failed || haunts.length === 0) && (
        <View style={[styles.notice, { top: below }]} pointerEvents="none">
          <Text style={styles.noticeText}>
            {failed ? 'the map couldn’t load. check your connection' : 'no places here yet'}
          </Text>
        </View>
      )}

      {missed && (
        <MissedVisit key={missed.id} haunt={missed} top={below} onArrived={(haunt) => navigation.navigate('Haunt', { id: haunt.id, opening: true })} />
      )}

      <View style={[styles.dock, { bottom: Math.max(16, insets.bottom) }]} pointerEvents="box-none">
        {!credited && <Animated.Text exiting={FadeOut.duration(600)} style={styles.credit} maxFontSizeMultiplier={1.4}>{CREDIT}</Animated.Text>}
        <View style={[styles.tools, { right: Math.min(14, (screen.width - DOCK) / 2 - LEAVE_SIZE - 4) }]}>
          <RoundButton label="find me" onPress={() => void findMe()}>
            {locating ? <ActivityIndicator size="small" color={color.ink2} /> : <LocateIcon />}
          </RoundButton>
          <LeaveButton onPress={leave} resting={!focused} />
        </View>
        <TabBar
          news={hasNews(snapshot)}
          active={sheetOpen ? 'nearby' : 'map'}
          onPress={(tab) => {
            if (tab === 'account') navigation.navigate('Profile')
            else setSheetOpen(tab === 'nearby')
          }}
        />
      </View>

      <NearbySheet
        haunts={nearbyList(haunts, viewer, location)}
        viewer={viewer}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onPick={enter}
        onLeave={leave}
        onAlerts={chosenAlerts().near ? undefined : () => navigation.navigate('Alerts')}
      />
      {card && chosen.length > 0 && (
        <View style={[styles.card, { bottom: Math.max(12, insets.bottom - 8), left: floatMargin(screen.width), right: floatMargin(screen.width) }]} pointerEvents="box-none">
          <PlaceCard
            key={card.ids.join('|')}
            haunts={chosen}
            viewer={viewer}
            clock={clock}
            source={card.source}
            closing={card.closing}
            onClose={closeCard}
            onClosed={cardClosed}
            onPick={pick}
            onOpen={enter}
          />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Keeps the middle readable and lets the edges fall away.
  focus: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(6,7,9,0.3), transparent 20%), linear-gradient(0deg, rgba(5,6,8,0.5), transparent 29%)',
  },
  top: { position: 'absolute', left: 20 },
  notice: { position: 'absolute', alignSelf: 'center', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: color.glass },
  noticeText: { color: color.ink2, fontSize: 13 },
  offline: { position: 'absolute', left: 0, right: 0 },
  dock: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  credit: { position: 'absolute', bottom: 66, color: 'rgba(255,255,255,0.7)', fontSize: 11 },
  tools: { position: 'absolute', bottom: 0, gap: 12, alignItems: 'center' },
  card: { position: 'absolute' },
})
