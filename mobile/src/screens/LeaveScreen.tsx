/** Leaving a haunt: what the place is, where it is, then the fog. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { AccessibilityInfo, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Camera, Map } from '@maplibre/maplibre-react-native'
import type { StyleSpecification } from '@maplibre/maplibre-react-native'
import { useIsFocused, usePreventRemove } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import Animated, { FadeInDown, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HAUNT_SYMBOLS } from '@haunt/components/HauntSymbol'
import { GRADIENT_SWATCHES, VIBE_TAGS } from '@haunt/domain'
import type { Haunt, HauntDraft, NormalizedPoint } from '@haunt/domain'
import { hauntMapStyle } from '@haunt/lib/mapStyle'
import { emptyGround } from '../art/generated'
import { Header } from '../components/Header'
import { CheckIcon, DownIcon, LockIcon, PencilIcon, PeopleIcon } from '../components/icons'
import { InkButton, Panel, Pill } from '../components/ink'
import { FormNote } from '../components/ui'
import { say } from '../dialog/say'
import { Aftermath } from '../leave/Aftermath'
import { DrawSign } from '../leave/DrawSign'
import { Engulf, HoldToLeave, retreat } from '../leave/Hold'
import type { Middle } from '../leave/Hold'
import { PhotoPicker } from '../leave/Photos'
import type { Photo } from '../leave/Photos'
import { PlacePicker, Zone } from '../leave/PlacePicker'
import { RADIUS, TIGHT_M, framingZoom } from '../leave/zone'
import type { Spot } from '../leave/zone'
import { Sign } from '../map/HauntArt'
import type { Shroud } from '../map/HauntArt'
import { useFogClock } from '../map/useFogClock'
import type { Screens } from '../navigation'
import { whoCanGo } from '../people/rules'
import { useApp } from '../state/AppState'
import { color, column, mono } from '../theme'

const LONGEST_NAME = 50
const LONGEST_NOTE = 280
const MOST_FEELINGS = 3
/** Solid fog between the hold ending and the place being sent. */
const THRESHOLD_MS = 600
/** The least time under fog: a fast answer would close and lift it in one breath. */
const DWELL_MS = 520
const PREVIEW_ZONE = 112

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const mapStyle = hauntMapStyle() as StyleSpecification

export default function LeaveScreen({ navigation }: NativeStackScreenProps<Screens, 'Leave'>) {
  const { snapshot, location, locate, leaveHaunt } = useApp()
  const insets = useSafeAreaInsets()
  const clock = useFogClock(useIsFocused())
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  const naming = useRef<ComponentRef<typeof TextInput>>(null)

  // Chosen up front and kept through every retry, so there is only ever one place.
  const [id] = useState(randomUUID)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [symbol, setSymbol] = useState<string>(HAUNT_SYMBOLS[0].name)
  const [drawn, setDrawn] = useState<NormalizedPoint[]>([])
  const [feelings, setFeelings] = useState<string[]>([])
  const [chosen, setChosen] = useState<Spot | null>(null)
  const [radius, setRadius] = useState(RADIUS.usual)
  const [withFriends, setWithFriends] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [over, setOver] = useState<'drawing' | 'placing' | null>(null)
  const [finding, setFinding] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Where they are as they start, not as the app last happened to notice.
  useEffect(() => {
    void locate().catch(() => false).then(() => setFinding(false))
  }, [locate])

  const spot: Spot | null = chosen ?? location
  const shroud: Shroud = { id, shroudTemperament: 0 }
  const zoneSize = useSharedValue({ width: PREVIEW_ZONE, height: PREVIEW_ZONE })
  const waiting = !name.trim() ? 'name the place first' : !spot ? (finding ? 'finding where you are' : 'choose a place first') : null

  // --- the fog ---
  const hold = useSharedValue(0)
  const [middle, setMiddle] = useState<Middle | null>(null)
  const [sending, setSending] = useState(false)
  const [left, setLeft] = useState<Haunt | null>(null)

  const leave = async () => {
    if (!spot || sending) return
    setSending(true)
    const typed = note.trim()
    const draft: HauntDraft = {
      name: name.trim(),
      sigilPath: symbol === 'draw' ? drawn : HAUNT_SYMBOLS.find((option) => option.name === symbol)?.path,
      vibeTags: feelings,
      bestTimeTags: [],
      arrivalNoteKind: typed ? 'text' : null,
      arrivalNote: typed,
      zone: { x: 44, y: 44, radiusM: radius, lat: spot.lat, lng: spot.lng },
      lifespan: 'lasting',
      // Shared from the start, as on the web: a place nobody can see does nothing.
      audience: 'circle',
      photoGradient: GRADIENT_SWATCHES[0],
      photoUrls: photos.map(({ uri }) => uri),
      foundedWith: withFriends,
    }
    try {
      await wait(THRESHOLD_MS)
      const [haunt] = await Promise.all([leaveHaunt(draft, id), wait(DWELL_MS)])
      setLeft(haunt)
    } catch (cause) {
      const why = cause instanceof Error ? cause.message : 'couldn’t leave that haunt'
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      AccessibilityInfo.announceForAccessibility(why)
      setError(why)
      retreat(hold, () => setMiddle(null))
    } finally {
      setSending(false)
    }
  }

  // --- walking away ---
  const started = !!(name.trim() || note.trim() || photos.length || feelings.length || drawn.length || withFriends.length || chosen)
  usePreventRemove(!left && (started || sending), ({ data }) => {
    // Mid-send the place is already on its way: there is nothing to walk out on.
    if (sending) return
    say({
      title: 'Discard this haunt?',
      why: 'What you’ve started here won’t be kept.',
      art: emptyGround,
      choices: [{ text: 'discard it', harm: true, onPress: () => navigation.dispatch(data.action) }],
      stay: 'keep going',
    })
  })

  // Without this a swipe drags the page half away before it springs back.
  const held = !!middle && !left
  useLayoutEffect(() => navigation.setOptions({ gestureEnabled: !held }), [held, navigation])

  const friends = snapshot?.friends ?? []
  const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((value) => value !== item) : [...list, item])

  return (
    <View style={styles.page}>
      <View style={styles.fill} accessibilityElementsHidden={!!left} importantForAccessibility={left ? 'no-hide-descendants' : 'auto'}>
        <Header title="Leave a haunt" onBack={navigation.goBack} />
        <ScrollView
          ref={page}
          scrollEnabled={!middle}
          automaticallyAdjustKeyboardInsets
          // Gone before the orb is reached, or the page would move under the thumb.
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[column, styles.form, { paddingBottom: insets.bottom + 28 }]}
        >
          <PhotoPicker photos={photos} onChange={setPhotos} />
          <TextInput
            ref={naming}
            value={name}
            onChangeText={setName}
            maxLength={LONGEST_NAME}
            placeholder="name this place"
            placeholderTextColor={color.hint}
            accessibilityLabel="name this place"
            selectionColor={color.unvisited}
            keyboardAppearance="dark"
            returnKeyType="done"
            style={styles.name}
          />

          <Panel style={styles.note}>
            <View style={styles.between}>
              <View style={styles.fill}>
                <Text style={styles.label}>note</Text>
                <Text style={styles.small}>optional · opens on arrival</Text>
              </View>
              {/* Up here, because the keyboard covers the foot of the card. */}
              <View style={styles.corner}>
                {note.length > 0 && <Text style={[styles.count, note.length >= LONGEST_NOTE && styles.full]}>{note.length} / {LONGEST_NOTE}</Text>}
                <LockIcon size={15} tint={color.ink3} />
              </View>
            </View>
            <TextInput
              value={note}
              onChangeText={setNote}
              maxLength={LONGEST_NOTE}
              multiline
              scrollEnabled={false}
              placeholder="write a note…"
              placeholderTextColor={color.hint}
              accessibilityLabel="note, opens on arrival"
              selectionColor={color.unvisited}
              keyboardAppearance="dark"
              style={styles.noteText}
            />
          </Panel>

          <View>
            <Text style={styles.label} accessibilityRole="header">symbol</Text>
            {[0, 4].map((first) => (
              <View key={first} style={styles.symbols}>
                {HAUNT_SYMBOLS.slice(first, first + 4).map((option) => (
                  <SymbolChoice key={option.name} label={option.name} on={symbol === option.name} onPress={() => setSymbol(option.name)}>
                    <Sign path={option.path} size={34} bare />
                  </SymbolChoice>
                ))}
                {first > 0 && (
                  <SymbolChoice label="draw" spoken={drawn.length ? 'edit your drawn symbol' : 'draw your own symbol'} on={symbol === 'draw'} onPress={() => setOver('drawing')}>
                    {drawn.length ? <Sign path={drawn} size={34} bare /> : <View style={styles.pencil}><PencilIcon size={22} weight={1.3} /></View>}
                  </SymbolChoice>
                )}
              </View>
            ))}
          </View>

          <View>
            <View style={styles.between}>
              <Text style={styles.label} accessibilityRole="header">feelings</Text>
              <Text style={styles.small}>{feelings.length} / {MOST_FEELINGS}</Text>
            </View>
            <View style={styles.tags}>
              {VIBE_TAGS.map((tag) => {
                const on = feelings.includes(tag)
                const off = !on && feelings.length >= MOST_FEELINGS
                return (
                  <Pressable
                    key={tag}
                    accessibilityRole="button"
                    accessibilityLabel={tag}
                    accessibilityState={{ selected: on, disabled: off }}
                    disabled={off}
                    hitSlop={3}
                    onPress={() => {
                      void Haptics.selectionAsync()
                      setFeelings((now) => toggle(now, tag))
                    }}
                    style={({ pressed }) => [off && styles.off, pressed && styles.pressed]}
                  >
                    <Pill label={tag} on={on} />
                  </Pressable>
                )
              })}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${placeLabel(chosen, spot, finding)}, ${radius} metre radius. change`}
            onPress={() => setOver('placing')}
            style={({ pressed }) => pressed && styles.pressed}
          >
            {spot && (
              <View style={styles.ground} pointerEvents="none">
                <Map
                  style={styles.fill}
                  mapStyle={mapStyle}
                  attribution={false}
                  logo={false}
                  compass={false}
                  dragPan={false}
                  touchZoom={false}
                  touchRotate={false}
                  touchPitch={false}
                >
                  <Camera center={[spot.lng, spot.lat]} zoom={framingZoom(radius, spot.lat, PREVIEW_ZONE)} pitch={0} bearing={0} duration={0} />
                </Map>
                <Zone shroud={shroud} size={zoneSize} clock={clock} />
              </View>
            )}
            <View style={styles.between}>
              <View style={styles.fill}>
                <Text style={styles.label}>{placeLabel(chosen, spot, finding)} · {radius} m radius</Text>
                <Text style={styles.small}>
                  {radius < TIGHT_M ? 'this tight, friends can nearly see the exact spot' : 'friends see the area, not the exact spot'}
                </Text>
              </View>
              <Text style={styles.change}>{spot ? 'change' : 'choose'}</Text>
            </View>
          </Pressable>

          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: asking }}
              onPress={() => setAsking((open) => !open)}
              style={({ pressed }) => [styles.group, pressed && styles.pressed]}
            >
              <PeopleIcon size={16} tint={color.ink3} />
              <Text style={styles.groupText}>
                {withFriends.length ? `found with ${withFriends.length} friend${withFriends.length === 1 ? '' : 's'}` : 'found with friends'}
              </Text>
              <View style={asking && styles.flipped}><DownIcon size={15} tint={color.ink3} /></View>
            </Pressable>
            {asking && (
              <Animated.View entering={FadeInDown.duration(180)} style={styles.people}>
                <Text style={styles.small}>{friends.length ? 'choose who was there' : 'no friends here yet, so this one is just yours'}</Text>
                {friends.map(({ handle }) => {
                  const on = withFriends.includes(handle)
                  return (
                    <Pressable
                      key={handle}
                      accessibilityRole="checkbox"
                      accessibilityLabel={handle}
                      accessibilityState={{ checked: on }}
                      onPress={() => setWithFriends((now) => toggle(now, handle))}
                      style={({ pressed }) => [styles.person, on && styles.personOn, pressed && styles.pressed]}
                    >
                      <Text style={[styles.handle, on && styles.handleOn]}>{handle}</Text>
                      {on ? <CheckIcon size={16} tint={color.ink} weight={2} /> : <View style={styles.unchecked} />}
                    </Pressable>
                  )
                })}
                {friends.length > 0 && (
                  <InkButton quiet onPress={() => setAsking(false)}>
                    {withFriends.length ? 'done' : 'just me'}
                  </InkButton>
                )}
              </Animated.View>
            )}
          </View>

          <View style={styles.dock}>
            <HoldToLeave
              hold={hold}
              name={name.trim()}
              waiting={waiting}
              onWaiting={() => {
                if (name.trim()) return setOver('placing')
                page.current?.scrollTo({ y: 0 })
                naming.current?.focus()
              }}
              hidden={!!middle}
              onBegin={(at) => {
                Keyboard.dismiss()
                setError(null)
                setMiddle(at)
              }}
              onLetGo={() => setMiddle(null)}
              onFull={() => void leave()}
            />
            <FormNote error={error} hint={null} />
          </View>
        </ScrollView>
      </View>

      {middle && (
        <Engulf hold={hold} middle={middle} clock={clock} label={left ? null : sending ? 'leaving it here' : 'hold to\nleave it here'}>
          {left && (
            <Aftermath
              haunt={left}
              photos={photos}
              onPass={whoCanGo(left, friends).length > 0 ? () => navigation.replace('Pass', { id: left.id }) : undefined}
              onOpen={() => navigation.replace('Haunt', { id: left.id })}
              onMap={() => navigation.popTo('Map', { show: left.id })}
            />
          )}
        </Engulf>
      )}
      {over === 'drawing' && (
        <DrawSign
          initial={drawn}
          onCancel={() => setOver(null)}
          onSave={(points) => {
            setDrawn(points)
            setSymbol('draw')
            setOver(null)
          }}
        />
      )}
      {over === 'placing' && (
        <PlacePicker
          spot={spot}
          radius={radius}
          shroud={shroud}
          clock={clock}
          onCancel={() => setOver(null)}
          onChoose={(next, metres) => {
            setChosen(next)
            setRadius(metres)
            setOver(null)
          }}
        />
      )}
    </View>
  )
}

const placeLabel = (chosen: Spot | null, spot: Spot | null, finding: boolean) =>
  chosen ? 'place chosen' : spot ? 'where you are' : finding ? 'finding where you are' : 'choose a place'

function SymbolChoice({ label, spoken = label, on, onPress, children }: {
  label: string
  spoken?: string
  on: boolean
  onPress: () => void
  children: React.ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={spoken}
      accessibilityState={{ checked: on }}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={({ pressed }) => [styles.symbol, on && styles.symbolOn, pressed && styles.pressed]}
    >
      {children}
      <Text style={[styles.symbolText, on && styles.handleOn]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: color.page },
  form: { paddingHorizontal: 20, paddingTop: 4, gap: 26 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { color: 'rgba(245,245,247,0.88)', fontSize: 14, fontWeight: '500' },
  small: { marginTop: 2, color: 'rgba(238,238,241,0.58)', fontSize: 13, lineHeight: 18 },
  name: {
    marginTop: -8, paddingTop: 6, paddingBottom: 12, borderBottomWidth: 1.5, borderBottomColor: 'rgba(232,232,235,0.32)',
    color: color.ink, fontSize: 25, fontWeight: '600', letterSpacing: -0.9,
  },
  note: { padding: 18 },
  noteText: { marginTop: 14, minHeight: 78, padding: 0, color: '#eeeef0', fontSize: 16, lineHeight: 24, textAlignVertical: 'top' },
  corner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { color: color.ink3, fontSize: 12, fontVariant: ['tabular-nums'] },
  full: { color: color.fof },
  symbols: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  symbol: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: 'rgba(240,240,243,0.28)', borderRadius: 38 },
  symbolOn: { borderColor: 'rgba(247,247,244,0.88)', backgroundColor: '#1d1d20' },
  symbolText: { color: 'rgba(240,240,243,0.67)', fontSize: 11 },
  pencil: { height: 34, justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.72 },
  ground: { height: 156, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(242,242,244,0.3)', overflow: 'hidden', backgroundColor: '#07080a' },
  change: { paddingVertical: 10, paddingLeft: 8, color: 'rgba(242,242,244,0.86)', fontSize: 14, fontWeight: '500' },
  group: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  groupText: { color: color.ink2, fontSize: 14 },
  flipped: { transform: [{ rotate: '180deg' }] },
  people: { gap: 8, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(242,242,244,0.26)' },
  person: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  personOn: { borderColor: 'rgba(242,242,244,0.65)', backgroundColor: '#242427' },
  handle: { color: color.ink2, fontFamily: mono, fontSize: 14 },
  handleOn: { color: color.ink },
  unchecked: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  dock: { marginTop: 6 },
})
