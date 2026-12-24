/**
 * Leaving a haunt.
 *
 * Hands a `HauntDraft` to the data layer rather than a finished record — the id,
 * lineage, counters, and health all belong to whatever is storing it.
 *
 * The screen does not leave when the drop lands. The hold closes the fog over
 * everything, the write happens under it, and the fog then holds while the
 * confirmation surfaces on top — so the form stays mounted the whole time,
 * which is also what lets a refused drop come back to a filled-in note rather
 * than an empty one.
 *
 * Photos live as in-memory object URLs until the drop lands, so ownership of
 * them transfers at exactly one moment; `drop()` explains the handoff and why it
 * has to happen before the await rather than after.
 *
 * A new haunt is shared with the finder's circle the moment it lands. Everyone
 * outside that circle sees a fogged zone and `???` — nothing else reaches them —
 * so the map fills up without anything leaking. The few words a finder writes
 * for friends are still added afterwards, on Haunt Detail.
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import {
  Check,
  ChevronDown,
  LockKeyhole,
  MapPin,
  Plus,
  Pencil,
  Share2,
  Users,
  X,
} from 'lucide-react'
import { useApp } from '../context/appState'
import { config } from '../config'
import samplePhoto from '../assets/memories/reservoir-steps-wide.jpg'
import { VibePill } from '../components/ui'
import ShareStory from '../components/ShareStory'
import DrawnButton from '../components/DrawnButton'
import LeaveDraft from '../components/LeaveDraft'
import SymbolDrawScreen from '../components/SymbolDrawScreen'
import { inviteLabel } from '../lib/invite'
import { stringSeed } from '../lib/seed'
import ArrivalNoteComposer from '../components/ArrivalNoteComposer'
import { HAUNT_SYMBOLS, HauntSymbol } from '../components/HauntSymbol'
import { HoldToRelease } from '../components/ShroudRitual'
import { DistortionWave } from 'distortion-waves'
/* Leaflet, and only for someone choosing the spot by hand. Most drops never
   render this, so it should not be in the first load. */
const LocationPickerMap = lazy(() => import('../components/LocationPickerMap'))
import { GRADIENT_SWATCHES, VIBE_TAGS } from '../domain'
import type { Haunt, HauntDraft, NormalizedPoint } from '../domain'
import { zonePreviewTileUrl } from '../lib/geo'
import { BACK, usePhoneBack } from '../lib/phoneBack'

const MAX_PHOTOS = 3
const MAX_VIBES = 3
const MAX_NAME_LENGTH = 50
const MIN_ZONE_RADIUS_M = 10
const MAX_ZONE_RADIUS_M = 400
/** Fog about three hundred metres across, which is what onboarding promises. */
const DEFAULT_ZONE_RADIUS_M = 150
/** Below this the fog is barely wider than the place, and the form says so. */
const TIGHT_ZONE_RADIUS_M = 50

/**
 * How long the screen stays wholly under fog before the confirmation surfaces.
 *
 * The write can land in a few milliseconds on a fast backend, and the moment is
 * the point: without a floor under it, the fog would close and lift in the same
 * breath.
 */
const ENGULFED_DWELL_MS = 520

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Where the haunt gets left.
 *
 * The backend records the browser position when the drop lands. The mock also
 * keeps that position on the local haunt so the prototype works away from the
 * fixture city.
 */
const DEFAULT_ZONE_POINT = { x: 44, y: 44 }

function zoneTileStyle(zone: { x: number; y: number; lat?: number; lng?: number }) {
  return {
    backgroundImage: `linear-gradient(145deg, rgba(35,44,54,.12), rgba(4,7,12,.62)), url(${zonePreviewTileUrl(zone)})`,
  }
}

const WAVE_STYLE = { aberration: 0, particleCount: 4, amplitude: 16, rimStrength: 0.55, hairlineOpacity: 0.3, gatherGlow: 0.15 }

/**
 * The wave and the fog that follow the hold, and nothing else.
 *
 * The hold reports its progress every frame for two seconds. Kept in the
 * screen itself, that re-rendered the whole form sixty times a second, on a
 * phone, while two shaders ran: right at the moment that has to feel smooth.
 * Held here instead, a frame re-renders the wave and the two fog layers; the
 * form passed in as children is the same element each time, so React leaves
 * it alone.
 */
function HoldWave({ source, channel, children, after }: {
  source: RefObject<HTMLButtonElement | null>
  /** The hold writes its progress through this; the wave sets it up. */
  channel: RefObject<(progress: number) => void>
  children: ReactNode
  /** What sits above the fog: the screen the drop lands on. */
  after: ReactNode
}) {
  const [progress, setProgress] = useState<number | null>(null)
  useLayoutEffect(() => {
    channel.current = setProgress
    return () => {
      channel.current = () => undefined
    }
  }, [channel])
  return (
    <DistortionWave className="drop-wave relative h-full" type="center" source={source}
      scrub={progress} palette="#c8c9cc" capture={false} live={false} waveStyle={WAVE_STYLE}>
      {children}
      <div className="drop-fog-blur" aria-hidden="true" style={{
        '--fog-blur-opacity': Math.max(0, Math.min(1, ((progress ?? 0) - 0.08) / 0.58)),
      } as CSSProperties} />
      <div className="drop-ink-cover" aria-hidden="true" style={{
        '--cover-opacity': Math.max(0, Math.min(1, ((progress ?? 0) - 0.8) / 0.2)),
      } as CSSProperties} />
      {after}
    </DistortionWave>
  )
}

export default function DropHaunt() {
  const { goBack, navigate, setTab, dropHaunt, friends, user, isBusy, location, requestLocation } = useApp()
  const scrollRef = useRef<HTMLDivElement>(null)
  const holdButtonRef = useRef<HTMLButtonElement>(null)
  const waveChannel = useRef<(progress: number) => void>(() => undefined)
  const reportHold = useCallback((progress: number) => waveChannel.current(progress), [])
  const photoUrlsRef = useRef<string[]>([])
  const submittedRef = useRef(false)
  // Non-null once the drop has landed: the haunt this screen just made, and the
  // signal that the fog is now holding for its confirmation.
  const [dropped, setDropped] = useState<Haunt | null>(null)
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [symbol, setSymbol] = useState(0)
  const [customSymbol, setCustomSymbol] = useState<NormalizedPoint[]>([])
  const [drawingSymbol, setDrawingSymbol] = useState(false)
  const [vibes, setVibes] = useState<string[]>([])
  const [arrivalNote, setArrivalNote] = useState('')
  const [arrivalNoteAudioUrl, setArrivalNoteAudioUrl] = useState<string | null>(null)
  const [arrivalNoteAudioDuration, setArrivalNoteAudioDuration] = useState(0)
  const [radius, setRadius] = useState(DEFAULT_ZONE_RADIUS_M)
  const [zoneEditing, setZoneEditing] = useState(false)
  const [whosHere, setWhosHere] = useState<string[]>([])
  const [askGroup, setAskGroup] = useState(false)
  const [zonePoint] = useState(DEFAULT_ZONE_POINT)
  const [manualLocation, setManualLocation] = useState<{ lat: number; lng: number } | null>(null)
  // A spot chosen by hand wins: someone may be leaving a place from their sofa.
  const selectedLocation = manualLocation ?? location
  const [confirmingLeave, setConfirmingLeave] = useState(false)
  const started =
    name.trim() !== '' ||
    photoUrls.length > 0 ||
    vibes.length > 0 ||
    arrivalNote.trim() !== '' ||
    arrivalNoteAudioUrl !== null ||
    customSymbol.length > 0 ||
    whosHere.length > 0

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [])

  // A haunt is a real place, so keep the location trigger here as well. In the
  // normal first-run flow the onboarding step has already explained the why;
  // returning users still get the browser prompt when they choose to drop.
  useEffect(() => {
    if (!location && !(import.meta.env.DEV && config.dataSource === 'mock')) void requestLocation()
  }, [location, requestLocation])

  useEffect(() => {
    photoUrlsRef.current = photoUrls
  }, [photoUrls])

  useEffect(
    () => () => {
      if (!submittedRef.current) {
        photoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      }
    },
    [],
  )

  const toggleVibe = (tag: string) => {
    setVibes((current) => {
      if (current.includes(tag)) return current.filter((value) => value !== tag)
      return current.length < MAX_VIBES ? [...current, tag] : current
    })
  }

  const choosePhotos = (files: FileList | null) => {
    if (!files?.length) return

    const remaining = MAX_PHOTOS - photoUrlsRef.current.length
    if (remaining <= 0) {
      setPhotoError('up to 3 photos is plenty for one haunt')
      return
    }
    const nextUrls: string[] = []
    let error: string | null = null

    Array.from(files).forEach((file) => {
      if (nextUrls.length >= remaining) {
        error = 'up to 3 photos is plenty for one haunt'
        return
      }
      if (!file.type.startsWith('image/')) {
        error = 'only photos can go on a haunt'
        return
      }
      nextUrls.push(URL.createObjectURL(file))
    })

    if (nextUrls.length > 0) {
      const next = [...photoUrlsRef.current, ...nextUrls]
      photoUrlsRef.current = next
      setPhotoUrls(next)
    }
    setPhotoError(error)
  }

  /**
   * Takes a photo back off the haunt.
   *
   * The object URL is revoked here because nothing else will: the unmount
   * cleanup only knows about the photos still on the draft, and after a drop
   * lands the rest belong to the haunt.
   */
  const removePhoto = (url: string) => {
    const next = photoUrlsRef.current.filter((candidate) => candidate !== url)
    photoUrlsRef.current = next
    setPhotoUrls(next)
    setPhotoError(null)
    URL.revokeObjectURL(url)
  }

  const canSubmit = name.trim().length > 0 && selectedLocation !== null

  const stay = useCallback(() => setConfirmingLeave(false), [])
  const goBackFromDrop = () => {
    // Mid-drop the haunt is already on its way; there is nothing to walk out on.
    if (isBusy) return
    if (started) setConfirmingLeave(true)
    else goBack()
  }
  usePhoneBack((started || isBusy) && dropped === null, goBackFromDrop, BACK.step)
  usePhoneBack(drawingSymbol, () => setDrawingSymbol(false))
  usePhoneBack(confirmingLeave, stay)

  const drop = async (): Promise<boolean> => {
    if (!canSubmit || isBusy) return false

    const hasAudioNote = arrivalNoteAudioUrl !== null
    const typedNote = arrivalNote.trim()
    const draft: HauntDraft = {
      name: name.trim(),
      sigilPath: symbol === -1 ? customSymbol : HAUNT_SYMBOLS[symbol].path,
      vibeTags: vibes,
      bestTimeTags: [],
      // A voice note replaces a typed one rather than sitting alongside it.
      arrivalNoteKind: hasAudioNote ? 'audio' : typedNote ? 'text' : null,
      arrivalNote: hasAudioNote ? '' : typedNote,
      arrivalNoteAudioUrl: arrivalNoteAudioUrl ?? undefined,
      arrivalNoteAudioDuration: hasAudioNote ? arrivalNoteAudioDuration : undefined,
      zone: {
        ...zonePoint,
        radiusM: radius,
        lat: selectedLocation?.lat,
        lng: selectedLocation?.lng,
      },
      lifespan: 'lasting',
      // Shared on arrival rather than kept private: a haunt nobody can see does
      // nothing, and an alpha with an empty map reads as broken rather than
      // quiet. Everyone outside the circle still only sees fog.
      audience: 'circle',
      photoGradient: GRADIENT_SWATCHES[0],
      photoUrls,
      foundedWith: whosHere,
    }

    // Hand the object URLs over before awaiting: once the drop lands they belong
    // to the new haunt, and this screen's cleanup would otherwise revoke photos
    // the haunt is now showing.
    submittedRef.current = true
    const [haunt] = await Promise.all([dropHaunt(draft), wait(ENGULFED_DWELL_MS)])
    if (!haunt) {
      // Refused, so the photos are ours to clean up again — and reporting the
      // failure unwinds the ritual, retreating the fog off a form that still has
      // everything that was typed into it.
      submittedRef.current = false
      return false
    }
    setDropped(haunt)
    return true
  }

  return (
    <HoldWave
      source={holdButtonRef}
      channel={waveChannel}
      after={dropped && (
        <Aftermath
          haunt={dropped}
          canPass={friends.length > 0}
          /* Named destination, not "wherever you came from": this screen is
             also reached from the profile, where going back is not the map. */
          onMap={() => setTab('map')}
          inviteFooter={inviteLabel(user.handle)}
          onOpen={() => navigate({ name: 'haunt', hauntId: dropped.id }, { replace: true })}
          onPass={() => navigate({ name: 'pass', hauntId: dropped.id }, { replace: true })}
        />
      )}
    >
      <div
        ref={scrollRef}
        className="drop-screen drop-screen-notes screen-in no-scrollbar h-full overflow-y-auto pb-[calc(1.25rem+var(--safe-bottom))]"
        /* Under fog the form is still there and still scrollable, which would let
           a stray touch or a tab press wander into a screen nobody can see. */
        inert={dropped !== null || drawingSymbol || confirmingLeave}
        data-dropped={dropped !== null || undefined}
      >
        <header className="drop-ink-header">
          <button type="button" className="drop-ink-back" onClick={goBackFromDrop} aria-label="back">
            <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <path d="M20 2 C30 1 38 9 38 20 S30 38 20 38 C10 39 2 31 2 21 S9 3 20 2 Z M24 14 L17 20 L24 26 M17 20 L29 20" />
            </svg>
          </button>
          <h1>Leave a haunt</h1>
        </header>

        <main className="notes-compose px-4 pb-6">
          {import.meta.env.DEV && config.dataSource === 'mock' && (
            <button
              type="button"
              className="mb-4 min-h-10 w-full rounded-xl border border-white/25 text-[12px] text-white/70"
              onClick={async () => {
                setName('The boulevard at dusk')
                setVibes(['quiet', 'water'])
                setArrivalNote('Stay until the lights come on.')
                setManualLocation({ lat: 9.3015, lng: 123.3054 })
                if (photoUrlsRef.current.length === 0) {
                  const response = await fetch(samplePhoto)
                  if (response.ok) {
                    const url = URL.createObjectURL(await response.blob())
                    photoUrlsRef.current = [url]
                    setPhotoUrls([url])
                  }
                }
              }}
            >
              fill sample haunt (local only)
            </button>
          )}
          <section className="notes-section notes-place-section" aria-labelledby="place-heading">
            <h2 id="place-heading" className="sr-only">
              Photo and place name
            </h2>
            <div className="notes-place-row">
              <label
                className="notes-photo-slot pressable cursor-pointer"
                title="Add photo"
                aria-label="Add photo"
                data-count={photoUrls.length}
              >
                {photoUrls.length === 0 ? (
                  <span className="notes-photo-slot-skeleton" aria-hidden="true">
                    <svg viewBox="0 0 70 90" className="notes-photo-drawing" fill="none" aria-hidden="true">
                      <path d="M9 12 L60 10 L62 77 L8 79 Z M13 16 L57 15 L58 72 L13 74 Z" />
                      <path d="M16 64 L28 48 L37 56 L44 47 L56 62 M42 29 a4 4 0 1 0 0 .01 M16 68 L54 67" />
                      <path d="M15 20 L15 32 M17 24 L17 35 M53 50 L56 53 M20 72 L31 72" />
                    </svg>
                  </span>
                ) : (
                  <span className="notes-photo-slot-media" aria-hidden="true">
                    {photoUrls.map((url, index) => (
                      <span key={url} className={`notes-photo-thumb notes-photo-thumb-${index + 1}`}>
                        <img src={url} alt="" />
                      </span>
                    ))}
                  </span>
                )}
                <span className="notes-photo-slot-plus" aria-hidden="true">
                  <Plus size={15} strokeWidth={1.8} />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(event) => {
                    choosePhotos(event.currentTarget.files)
                    event.currentTarget.value = ''
                  }}
                />
              </label>

              <input
                value={name}
                aria-label="name this place"
                aria-required="true"
                maxLength={MAX_NAME_LENGTH}
                onChange={(event) => setName(event.target.value.slice(0, MAX_NAME_LENGTH))}
                placeholder="name this place"
                className="notes-name-input"
              />
            </div>
            {photoUrls.length > 0 && (
              <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="photos on this haunt">
                {photoUrls.map((url, index) => (
                  <li key={url}>
                    <button
                      type="button"
                      onClick={() => removePhoto(url)}
                      aria-label={`remove photo ${index + 1}`}
                      className="pressable relative h-14 w-14 cursor-pointer overflow-hidden rounded-[14px] border border-white/[0.12]"
                      style={{ backgroundImage: `url(${url})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }}
                    >
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white/90 opacity-0 transition-opacity duration-200 hover:opacity-100 focus-visible:opacity-100">
                        <X size={15} strokeWidth={1.8} />
                      </span>
                      <span className="absolute right-1 bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white/90">
                        <X size={10} strokeWidth={2.2} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photoError && <p className="notes-error">{photoError}</p>}
          </section>

          <section className="notes-section notes-main-note-section" aria-labelledby="arrival-heading">
            <svg className="notes-note-outline" viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true">
              <path vectorEffect="non-scaling-stroke" d="M9 5 C35 3 56 6 83 4 S129 6 157 4 S204 6 231 4 S283 6 309 4 S340 5 350 5 Q357 5 356 13 C355 32 358 48 356 67 S358 105 356 124 Q357 140 355 149 Q355 155 349 155 C321 154 303 157 278 155 S230 157 205 155 S159 157 132 155 S78 157 51 155 S21 157 10 155 Q4 155 5 148 C6 128 3 110 5 91 S3 55 5 36 Q3 19 5 12 Q5 6 9 5 Z" />
              <path vectorEffect="non-scaling-stroke" d="M11 9 C37 7 62 10 93 8 M267 8 Q300 10 345 8 M10 151 Q35 149 60 153 M274 151 Q310 154 347 151" />
            </svg>
            <div className="notes-main-note-heading">
              <div>
                <h2 id="arrival-heading" className="notes-section-label notes-main-note-title">
                  note
                </h2>
                <p className="notes-main-note-subtext">optional · opens on arrival</p>
              </div>
              <LockKeyhole size={14} strokeWidth={1.45} aria-hidden="true" />
            </div>
            <div className="notes-main-note-field">
              <ArrivalNoteComposer
                value={arrivalNote}
                audioUrl={arrivalNoteAudioUrl}
                audioDuration={arrivalNoteAudioDuration}
                onTextChange={(value) => {
                  setArrivalNoteAudioUrl(null)
                  setArrivalNoteAudioDuration(0)
                  setArrivalNote(value)
                }}
                onAudioChange={(url, duration) => {
                  setArrivalNote('')
                  setArrivalNoteAudioUrl(url)
                  setArrivalNoteAudioDuration(duration)
                }}
              />
            </div>
          </section>

          <fieldset className="notes-section haunt-symbol-picker">
            <legend className="notes-section-label">symbol</legend>
            <div className="haunt-symbol-options">
              {HAUNT_SYMBOLS.map((option, index) => (
                <label key={option.name} className="haunt-symbol-option" data-selected={symbol === index}>
                  <input type="radio" name="haunt-symbol" value={option.name} checked={symbol === index} onChange={() => setSymbol(index)} />
                  <HauntSymbol path={option.path} />
                  <span>{option.name}</span>
                </label>
              ))}
              <button
                type="button"
                className="haunt-symbol-option"
                data-selected={symbol === -1}
                aria-label={customSymbol.length ? 'edit your drawn symbol' : 'draw your own symbol'}
                aria-pressed={symbol === -1}
                onClick={() => setDrawingSymbol(true)}
              >
                {customSymbol.length ? <HauntSymbol path={customSymbol} /> : <Pencil size={23} strokeWidth={1.25} aria-hidden="true" />}
                <span>draw</span>
              </button>
            </div>
          </fieldset>

          <section className="notes-section notes-feelings-section" aria-labelledby="feelings-heading">
            <div className="notes-section-heading">
              <h2 id="feelings-heading" className="notes-section-label">
                feelings
              </h2>
              <span className="notes-section-count">{vibes.length} / {MAX_VIBES}</span>
            </div>
            <div className="notes-vibe-grid">
              {VIBE_TAGS.map((tag) => (
                <VibePill key={tag} label={tag} active={vibes.includes(tag)} onClick={() => toggleVibe(tag)} />
              ))}
            </div>
          </section>

          <section className="notes-section notes-zone-section" aria-labelledby="zone-heading">
            <div className="notes-zone-row">
              {selectedLocation && !(zoneEditing || !location) && (
                <span
                  className="notes-zone-thumb"
                  style={zoneTileStyle({ ...zonePoint, lat: selectedLocation?.lat, lng: selectedLocation?.lng })}
                  aria-hidden="true"
                >
                  <MapPin size={15} strokeWidth={1.55} />
                </span>
              )}
              <span className="notes-zone-copy">
                <span id="zone-heading" className="notes-zone-title">
                  {manualLocation ? 'place chosen' : location ? 'where you are' : 'choose a place'} · {radius} m radius
                </span>
                <span className="notes-zone-subtext">
                  {radius < TIGHT_ZONE_RADIUS_M
                    ? 'this tight, friends can nearly see the exact spot'
                    : 'friends see the area, not the exact spot'}
                </span>
              </span>
              <button
                type="button"
                className="notes-inline-edit pressable"
                aria-expanded={zoneEditing}
                onClick={() => setZoneEditing((editing) => !editing)}
              >
                {zoneEditing ? 'done' : 'change'}
              </button>
            </div>
            {(!location || zoneEditing) && (
              <>
                <Suspense
                  fallback={
                    <p className="mt-3 text-[11px] text-white/34">loading the map…</p>
                  }
                >
                  <LocationPickerMap
                    location={selectedLocation}
                    radius={radius}
                    onChange={setManualLocation}
                  />
                </Suspense>
                {location && manualLocation && (
                  <button
                    type="button"
                    className="notes-inline-edit pressable mt-1"
                    onClick={() => setManualLocation(null)}
                  >
                    use where I am instead
                  </button>
                )}
              </>
            )}
            {zoneEditing && (
              <div className="notes-zone-editor">
                <div className="notes-zone-editor-heading">
                  <span>radius</span>
                  <strong>{radius} m</strong>
                </div>
                <input
                  type="range"
                  min={MIN_ZONE_RADIUS_M}
                  max={MAX_ZONE_RADIUS_M}
                  step={10}
                  value={radius}
                  aria-label="zone radius in metres"
                  onChange={(event) => setRadius(Number(event.target.value))}
                />
                <div className="notes-zone-editor-scale" aria-hidden="true">
                  <span>{MIN_ZONE_RADIUS_M} m</span>
                  <span>{MAX_ZONE_RADIUS_M} m</span>
                </div>
              </div>
            )}
          </section>

          <section className="notes-group-section">
            <button
              type="button"
              className="notes-group-link pressable"
              aria-expanded={askGroup}
              onClick={() => setAskGroup((open) => !open)}
            >
              <Users size={14} strokeWidth={1.45} aria-hidden="true" />
              <span>found with friends</span>
              <ChevronDown
                size={14}
                strokeWidth={1.45}
                className={`notes-group-chevron ${askGroup ? 'is-open' : ''}`}
                aria-hidden="true"
              />
            </button>
            {askGroup && (
              <div className="notes-group-panel">
                <p className="notes-group-helper">
                  {friends.length === 0
                    ? 'no friends here yet, so this one is just yours'
                    : 'choose who was there'}
                </p>
                <div className="notes-group-list">
                  {friends.map((friend) => {
                    const selected = whosHere.includes(friend.handle)
                    return (
                      <button
                        type="button"
                        key={friend.handle}
                        onClick={() =>
                          setWhosHere((current) =>
                            selected
                              ? current.filter((handle) => handle !== friend.handle)
                              : [...current, friend.handle],
                          )
                        }
                        aria-pressed={selected}
                        className={`notes-group-person pressable ${selected ? 'is-selected' : ''}`}
                      >
                        <span>{friend.handle}</span>
                        <span className="notes-group-check" aria-hidden="true">
                          {selected ? (
                            <Check size={14} strokeWidth={1.9} />
                          ) : (
                            <span className="notes-group-empty-check" />
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <button
                  type="button"
                  className="notes-group-done pressable"
                  onClick={() => setAskGroup(false)}
                >
                  {whosHere.length > 0
                    ? `founding with ${whosHere.length} friend${whosHere.length === 1 ? '' : 's'}`
                    : 'just me'}
                </button>
              </div>
            )}
          </section>

          <div className="notes-action-dock">
            <HoldToRelease
              buttonRef={holdButtonRef}
              onProgress={reportHold}
              disabled={!canSubmit || isBusy}
              onRelease={drop}
              actionLabel="hold to add the haunt"
              releasedLabel="added"
              disabledLabel={name.trim().length === 0 ? 'name the place first' : 'choose a place first'}
              actionAriaLabel="Press and hold to add this haunt"
              disabledAriaLabel={
                name.trim().length === 0
                  ? 'Name the place first to add this haunt'
                  : 'Choose a place first to add this haunt'
              }
            />
          </div>
        </main>
      </div>
      {confirmingLeave && <LeaveDraft onStay={stay} onDiscard={goBack} />}
      {drawingSymbol && (
        <SymbolDrawScreen
          initial={customSymbol}
          onCancel={() => setDrawingSymbol(false)}
          onSave={(points) => { setCustomSymbol(points); setSymbol(-1); setDrawingSymbol(false) }}
        />
      )}
    </HoldWave>
  )
}

/**
 * What the fog lifts onto.
 *
 * Sits above the shroud instead of replacing it: the place is left, the screen
 * is still under fog, and what is left to do is hand it to someone, look at it,
 * or go. It renders the haunt the backend handed back rather than looking one
 * up, so it can only ever show a place that really landed — photos included,
 * which is why the fanned stack from the form above reappears here.
 */
function Aftermath({
  haunt,
  canPass,
  inviteFooter,
  onMap,
  onOpen,
  onPass,
}: {
  haunt: Haunt
  canPass: boolean
  inviteFooter: string
  onMap: () => void
  onOpen: () => void
  onPass: () => void
}) {
  const photos = haunt.photoUrls
  const { waiting } = useApp()
  const unsent = waiting.some(({ change }) => 'hauntId' in change && change.hauntId === haunt.id)
  return (
    <div className="drop-aftermath no-scrollbar absolute inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto px-9 py-8 text-center">
      {photos.length > 0 ? (
        <div
          className="notes-photo-slot notes-photo-slot-static note-reveal"
          data-count={photos.length}
          role="img"
          aria-label={
            photos.length === 1
              ? 'the photo you left with this haunt'
              : `the ${photos.length} photos you left with this haunt`
          }
        >
          <span className="notes-photo-slot-media" aria-hidden="true">
            {photos.map((url, index) => (
              <span key={url} className={`notes-photo-thumb notes-photo-thumb-${index + 1}`}>
                <img src={url} alt="" />
              </span>
            ))}
          </span>
        </div>
      ) : (
        <div className="glass-panel note-reveal flex h-16 w-16 items-center justify-center rounded-full">
          <MapPin size={22} strokeWidth={1.5} className="text-white" />
        </div>
      )}

      <h1 className="mt-7 text-[30px] font-semibold tracking-[-0.045em] text-ink">
        left in the fog
      </h1>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
        <span className="text-ink">{haunt.name}</span>{' '}
        {unsent
          ? 'is saved on this phone. It goes on the map for others once you’re back online.'
          : `is here. Friends see its name in a ${haunt.zone.radiusM} m area. Others see fog.`}
      </p>
      {haunt.arrivalNoteKind && (
        <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
          your note opens on arrival
        </p>
      )}

      <button
        type="button"
        onClick={onOpen}
        className="pressable mt-3 min-h-11 px-3 text-[13px] text-ink-2 underline decoration-white/30 underline-offset-4 hover:text-ink"
      >
        see haunt ↗
      </button>
      {canPass && (
        <div className="mt-5 w-full">
          <DrawnButton onClick={onPass}>pass it on</DrawnButton>
          <p className="mt-2 text-[12px] text-ink-3">or pass it on later</p>
        </div>
      )}
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onMap}
          className="pressable min-h-11 cursor-pointer px-2 text-[13px] text-ink-3 transition-colors duration-200 hover:text-ink-2"
        >
          back to the map
        </button>
        <ShareStory
          card={{
            title: haunt.name,
            caption: haunt.vibeTags.slice(0, 3).join(' / '),
            footer: inviteFooter,
            seed: stringSeed(haunt.id),
          }}
          name={`haunt-${haunt.id.slice(0, 8)}`}
          className="pressable inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-white/30 px-3 text-[12px] text-ink-2 transition-colors hover:border-white/60 hover:text-ink disabled:opacity-50"
        >
          <Share2 size={13} strokeWidth={1.5} aria-hidden="true" />
          share story
        </ShareStory>
      </div>
      {!canPass && (
        <p className="mt-5 text-[11px] leading-relaxed text-ink-3">
          you can pass it on when you have friends here
        </p>
      )}
    </div>
  )
}
