/**
 * One haunt, and the note waiting inside it.
 *
 * The body is driven entirely by the viewer's own status, which is the shape of
 * the whole product: `locked` shows a zone and a promise, `arrived` unseals the
 * note the finder left, `visited` opens up passing and the chain. A friend of a
 * friend gets none of it — just the fact that something is there.
 *
 * The health panel renders only for the finder. That is a courtesy here, not a
 * defence: on the real backend the numbers are simply never sent to anyone else.
 *
 * Photos are the same set the finder chose on the way in — up to three — so the
 * hero opens a gallery rather than pretending the first one is the only one. A
 * friend of a friend gets none of them; the feed sends an empty list, and this
 * screen refuses to show any it was handed anyway.
 */
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Expand,
  Footprints,
  Images,
  Infinity as InfinityIcon,
  Lock,
  LockKeyhole,
  MessageSquare,
  Pencil,
  UserRound,
  Users,
  Volume2,
} from 'lucide-react'
import { useApp } from '../context/appState'
import GonePlace from '../components/GonePlace'
import {
  Avatar,
  hauntArtworkStyle,
  primaryButtonClass,
  PrimaryButton,
  ScreenHeader,
  VibePill,
} from '../components/ui'
import VisitStamp from '../components/VisitStamp'
import ShareStory from '../components/ShareStory'
import { inviteLabel } from '../lib/invite'
import { stringSeed } from '../lib/seed'
import PhotoGallery from '../components/PhotoGallery'
import { EDIT_MINUTES, editMinutesLeft, isGroupFounded } from '../domain'
import type { Haunt } from '../domain'

const LIFESPAN_DETAILS = {
  lasting: { icon: InfinityIcon, label: 'This haunt stays until its finder removes it.' },
  single: { icon: UserRound, label: 'This haunt vanishes after one person makes it.' },
  dated: { icon: CalendarDays, label: 'This haunt has a last day.' },
} as const

function MiniLineage({ haunt }: { haunt: Haunt }) {
  if (haunt.lineage.length === 0) return null
  return (
    <div className="flex items-center gap-1.5">
      {haunt.lineage.slice(0, 4).map((e, i) => (
        <div key={i} className="flex items-center gap-1.5">
          {i > 0 && <span className="text-[11px] text-ink-3">→</span>}
          <Avatar handle={e.handle} role={e.role} size={22} />
        </div>
      ))}
      {haunt.lineage.length > 4 && (
        <span className="ml-1 text-[11px] text-ink-3">+{haunt.lineage.length - 4}</span>
      )}
    </div>
  )
}

function ArrivalNoteContent({ haunt }: { haunt: Haunt }) {
  const { waiting } = useApp()
  // The note never leaves the server until it agrees you made it, so there is
  // nothing on the phone to show yet. Say when there will be.
  if (waiting.some(({ change }) => change.kind === 'arrive' && change.hauntId === haunt.id)) {
    return (
      <p className="text-[14px] leading-[1.6] text-note-ink/80">
        saved that you made it. the note opens once you’re back online.
      </p>
    )
  }
  return (
    <p className="text-[20px] font-medium leading-[1.5] tracking-[-0.02em] text-note-ink">
      {haunt.arrivalNote || 'no note was left here'}
    </p>
  )
}

function ShareHauntPanel({ haunt }: { haunt: Haunt }) {
  const { shareHaunt, isBusy } = useApp()
  const [open, setOpen] = useState(false)
  const [story, setStory] = useState('')
  const canShare = story.trim().length >= 20

  return (
    <section className="notes-share-section notes-detail-share-section premium-card" aria-labelledby="share-haunt-heading">
      <button
        type="button"
        className="notes-share-row pressable"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <span className="notes-share-icon" aria-hidden="true">
          <MessageSquare size={15} strokeWidth={1.45} />
        </span>
        <span className="notes-share-copy">
          <span id="share-haunt-heading" className="notes-share-title">
            add a story
          </span>
        </span>
        <ChevronDown
          size={16}
          strokeWidth={1.45}
          className={`notes-share-chevron ${open ? 'is-open' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="notes-post-share-panel">
          <p className="notes-story-hint">what makes this place special?</p>
          <textarea
            value={story}
            aria-label="story about this place"
            maxLength={280}
            rows={5}
            onChange={(event) => setStory(event.target.value.slice(0, 280))}
            className="notes-story-editor notes-post-share-editor"
          />
          <div className="notes-story-counter" aria-live="polite">
            {story.length < 20 ? `${20 - story.length} more to go` : `${story.length} / 280`}
          </div>
          <button
            type="button"
            disabled={!canShare || isBusy}
            className="notes-post-share-action pressable"
            onClick={() => void shareHaunt(haunt.id, story)}
          >
            <span>{isBusy ? 'saving…' : 'save story'}</span>
            <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  )
}

/** A short while to fix the words on a place just left, for whoever left it. */
function EditWordsPanel({ haunt }: { haunt: Haunt }) {
  const { editHaunt, isBusy, waiting } = useApp()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(haunt.name)
  const [note, setNote] = useState(haunt.arrivalNote)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [])
  // The time starts once the place is on the map, so one still on the phone has all of it.
  const unsent = waiting.some(({ change }) => change.kind === 'drop' && change.hauntId === haunt.id)
  const minutes = unsent ? EDIT_MINUTES : editMinutesLeft(haunt, now)
  // Someone mid-sentence keeps their words on screen, even if they're too late.
  if (!open && !minutes) return null
  const same = name.trim() === haunt.name && note.trim() === haunt.arrivalNote

  return (
    <section className="notes-share-section notes-detail-share-section premium-card mt-4" aria-labelledby="edit-words-heading">
      <button
        type="button"
        className="notes-share-row pressable"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setName(haunt.name)
            setNote(haunt.arrivalNote)
          }
          setOpen(!open)
        }}
      >
        <span className="notes-share-icon" aria-hidden="true">
          <Pencil size={15} strokeWidth={1.45} />
        </span>
        <span className="notes-share-copy">
          <span id="edit-words-heading" className="notes-share-title">
            {haunt.arrivalNote ? 'change the note or name' : 'add a note'}
          </span>
          <span className="notes-share-subtext">
            {unsent
              ? `for ${EDIT_MINUTES} minutes once it’s sent`
              : minutes
                ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`
                : 'the time to change this is up'}
          </span>
        </span>
        <ChevronDown
          size={16}
          strokeWidth={1.45}
          className={`notes-share-chevron ${open ? 'is-open' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="notes-post-share-panel">
          <label className="notes-edit-label">
            note
            <textarea
              value={note}
              placeholder="for whoever gets here…"
              maxLength={280}
              rows={5}
              onChange={(event) => setNote(event.target.value)}
              className="notes-story-editor notes-post-share-editor"
            />
          </label>
          <label className="notes-edit-label">
            name
            <input
              value={name}
              placeholder="name this place"
              maxLength={50}
              onChange={(event) => setName(event.target.value)}
              className="notes-story-editor notes-edit-name"
            />
          </label>
          <div className="notes-story-counter" aria-live="polite">
            {name.trim() ? `${note.length} / 280` : 'it needs a name'}
          </div>
          <button
            type="button"
            disabled={!minutes || !name.trim() || same || isBusy}
            className="notes-post-share-action pressable"
            onClick={() => void editHaunt(haunt.id, name.trim(), note.trim()).then((saved) => saved && setOpen(false))}
          >
            <span>{isBusy ? 'saving…' : 'save'}</span>
            <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  )
}

/** Only the finder ever sees the score as numbers; everyone else
 *  just watches the zone fade on the map. */
function ScoreBreakdown({ haunt }: { haunt: Haunt }) {
  const [isOpen, setIsOpen] = useState(false)

  const rows = [
    { label: 'visits', value: haunt.health.velocity },
    { label: 'closeness', value: haunt.health.networkDistance },
    { label: 'passes that led to visits', value: haunt.health.conversion },
  ]

  const healthStatus = haunt.health.score >= 80
    ? 'clear and well kept'
    : haunt.health.score >= 50
      ? 'resting under a light fog'
      : 'fading into the fog'

  return (
    <section className="ink-score premium-card mt-4">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="score-trigger pressable"
      >
        <span className="score-icon" aria-hidden="true"><LockKeyhole size={15} strokeWidth={1.5} /></span>
        <span className="score-heading">
          <span className="score-title">place health</span>
        </span>
        <span className="score-value">{haunt.health.score}<span> / 100</span></span>
        <span className="score-chevron" aria-hidden="true">
          {isOpen ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
        </span>
      </button>
      {isOpen && (
        <div className="score-details">
          <p className="score-status">{healthStatus}</p>
          <div className="score-rows">
            {rows.map((row) => (
              <div key={row.label}>
                <div className="score-row-label">
                  <span>{row.label}</span>
                  <span>{row.value}</span>
                </div>
                <div className="score-track"><div style={{ transform: `scaleX(${row.value / 100})` }} /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export default function HauntDetail({ hauntId }: { hauntId: string }) {
  const { haunts, goBack, navigate, arrive, logVisit, user, isBusy } = useApp()
  // Which photo the gallery is open on, or null for closed. Declared before the
  // early return below so the hook order survives a haunt going away.
  const [galleryAt, setGalleryAt] = useState<number | null>(null)
  const [heroPhotoIndex, setHeroPhotoIndex] = useState(0)
  const heroPhotoTrackRef = useRef<HTMLDivElement>(null)
  const haunt = haunts.find((h) => h.id === hauntId)
  const isOwn = Boolean(haunt && haunt.finderHandle === user.handle)
  const isFof = Boolean(haunt && haunt.visibility === 'fof' && !isOwn)
  const photos = isFof ? [] : haunt?.photoUrls ?? []
  const activePhotoIndex = Math.min(heroPhotoIndex, Math.max(photos.length - 1, 0))
  const coverPhoto = photos[0]
  const [heroAspectRatio, setHeroAspectRatio] = useState(4 / 5)

  useEffect(() => {
    setHeroPhotoIndex(0)
    heroPhotoTrackRef.current?.scrollTo({ left: 0 })
  }, [hauntId])

  /*
   * The hero is portrait by default so the place feels like a found image,
   * not a generic map banner. Once a real cover photo loads, let its natural
   * orientation decide: landscape photos get a landscape frame, portrait
   * photos keep the portrait treatment.
   */
  useEffect(() => {
    setHeroAspectRatio(4 / 5)
    if (!coverPhoto) return

    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (cancelled || image.naturalHeight === 0) return
      const naturalRatio = image.naturalWidth / image.naturalHeight
      setHeroAspectRatio(
        naturalRatio > 1
          ? Math.min(1.7, Math.max(1.25, naturalRatio))
          : Math.min(0.9, Math.max(0.72, naturalRatio)),
      )
    }
    image.src = coverPhoto

    return () => {
      cancelled = true
      image.onload = null
    }
  }, [coverPhoto])

  if (!haunt) return <GonePlace />
  const audience =
    haunt.audience === 'self'
      ? { icon: Lock, words: 'only you can see this' }
      : haunt.audience === 'wanderers'
        ? { icon: Footprints, words: 'anyone nearby may come across this' }
        : { icon: Users, words: 'shared with your circle' }
  const AudienceIcon = audience.icon
  // Whoever left it has obviously been.
  const stamp = isFof || isOwn || haunt.status === 'locked' ? null : haunt.status === 'visited' ? 'visited' : 'you made it'
  // Belt and braces: a shrouded haunt's photos never arrive, and are not shown
  // even if some other backend hands them over.

  return (
    <div className="ink-surface haunt-detail-ink relative h-full">
      <div
        className="screen-in no-scrollbar h-full overflow-y-auto pb-[calc(2.5rem+var(--safe-bottom))]"
        /* Nothing behind a fullscreen photo should be reachable through it. */
        inert={galleryAt !== null}
      >
        <ScreenHeader title="" onBack={goBack} />

        {/* hero */}
        <div className="haunt-ink-hero mx-4 overflow-hidden rounded-[30px] border border-white/[0.12] shadow-[0_24px_58px_rgba(0,0,0,.34)]">
          <div
            className="relative flex flex-col justify-end p-5 transition-[aspect-ratio] duration-300 [transition-timing-function:var(--ease-out)]"
            style={{ ...hauntArtworkStyle(haunt, true), aspectRatio: heroAspectRatio }}
          >
            {photos.length > 0 && (
              <>
                <div
                  ref={heroPhotoTrackRef}
                  onScroll={(event) => {
                    const track = event.currentTarget
                    if (track.clientWidth === 0) return
                    setHeroPhotoIndex(
                      Math.min(
                        photos.length - 1,
                        Math.max(0, Math.round(track.scrollLeft / track.clientWidth)),
                      ),
                    )
                  }}
                  className="no-scrollbar absolute inset-0 z-0 flex touch-pan-x snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
                  aria-label="haunt photos"
                >
                  {photos.map((photo, index) => (
                    <button
                      key={photo}
                      type="button"
                      onClick={() => setGalleryAt(index)}
                      aria-label={
                        photos.length === 1
                          ? 'open the photo'
                          : `open photo ${index + 1} of ${photos.length}`
                      }
                      className="relative min-w-full snap-center cursor-pointer"
                    >
                      <img
                        src={photo}
                        alt={
                          photos.length === 1
                            ? 'photo left at this haunt'
                            : `photo ${index + 1} of ${photos.length} left at this haunt`
                        }
                        draggable={false}
                        className="absolute inset-0 h-full w-full select-none object-cover"
                      />
                    </button>
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                <span className="glass-control pointer-events-none absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium text-ink">
                  {photos.length > 1 ? (
                    <>
                      <Images size={11} strokeWidth={1.7} aria-hidden="true" />
                      {activePhotoIndex + 1}/{photos.length}
                    </>
                  ) : (
                    <Expand size={11} strokeWidth={1.7} aria-hidden="true" />
                  )}
                </span>
                {photos.length > 1 && (
                  <div className="pointer-events-none absolute top-12 right-4 z-20 flex items-center gap-1.5" aria-hidden="true">
                    {photos.map((photo, index) => (
                      <span
                        key={photo}
                        className={`h-1.5 rounded-full transition-[width,opacity] duration-200 ${
                          index === activePhotoIndex ? 'w-4 bg-white/90' : 'w-1.5 bg-white/45'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <p className="sr-only" aria-live="polite">
                  photo {activePhotoIndex + 1} of {photos.length}
                </p>
              </>
            )}
            {photos.length === 0 && (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
            )}
            {stamp && <VisitStamp key={stamp}>{stamp}</VisitStamp>}
            <div className="relative z-10">
              <h1 className="text-[30px] font-semibold tracking-[-0.045em] text-ink">{isFof ? '???' : haunt.name}</h1>
              <p className="mt-1 text-[12px] text-ink-2">
                {isFof ? (
                  'a friend of a friend keeps this one'
                ) : (
                  <>
                    found by <span className="font-mono">{haunt.finderHandle}</span>
                    {haunt.passedByHandle && (
                      <>
                        {' '}· passed by <span className="font-mono">{haunt.passedByHandle}</span>
                      </>
                    )}
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="px-5">
          {/* tags + lineage */}
          {!isFof && (
            <>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {haunt.vibeTags.map((t) => (
                  <VibePill key={t} label={t} />
                ))}
                {haunt.bestTimeTags.map((t) => (
                  <VibePill key={t} label={t} tone="indigo" />
                ))}
              </div>
              {isOwn && (
                <p className="mt-4 flex items-center gap-2.5 px-1 text-[12px] text-ink-3">
                  <AudienceIcon size={14} strokeWidth={1.5} aria-hidden="true" />
                  {audience.words}
                </p>
              )}
              {/* Until there are words for it. A haunt is shared from the moment
                  it lands now, so this panel is about the story, not the audience. */}
              {isOwn && haunt.status === 'visited' && !haunt.story && (
                <ShareHauntPanel haunt={haunt} />
              )}
              {haunt.lifespan !== 'lasting' && (() => {
                const detail = LIFESPAN_DETAILS[haunt.lifespan]
                const LifespanIcon = detail.icon
                return (
                  <div className="mt-4 flex items-center gap-2.5 px-1 text-[11px] text-ink-3">
                    <LifespanIcon size={13} strokeWidth={1.5} />
                    <span>
                      {detail.label}
                      {haunt.lifespan === 'dated' && haunt.expiresAt ? ` ${haunt.expiresAt}.` : ''}
                    </span>
                  </div>
                )
              })()}
              <button
                onClick={() => navigate({ name: 'lineage', hauntId: haunt.id })}
                className="premium-card mt-4 flex w-full pressable cursor-pointer items-center justify-between rounded-[22px] px-4 py-3.5 transition-colors duration-200 hover:bg-white/[0.09]"
              >
                <MiniLineage haunt={haunt} />
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-3">
                  <Footprints size={12} strokeWidth={1.6} aria-hidden="true" />
                  the haunting
                  <ArrowRight size={12} strokeWidth={1.7} aria-hidden="true" />
                </span>
              </button>
            </>
          )}

          {haunt.audioUrl && haunt.status !== 'locked' && !isFof && (
            <div className="premium-card mt-5 rounded-[24px] p-4">
              <div className="mb-3 flex items-center gap-2 text-[12px] text-ink-2">
                <Volume2 size={14} strokeWidth={1.5} />
                <span>Sound kept here</span>
              </div>
              <audio src={haunt.audioUrl} controls className="h-9 w-full" aria-label="Sound left at this haunt" />
            </div>
          )}

          {/* story */}
          {!isFof && haunt.story ? (
            <div className="mt-5">
              <p className="text-[14px] leading-[1.7] text-ink">{haunt.story}</p>
            </div>
          ) : null}

          {/* status-specific body */}
          {haunt.status === 'locked' && !isFof && (
            <>
              <div className="glass-panel mt-6 flex items-center gap-3 rounded-[24px] p-4">
                <Lock size={15} strokeWidth={1.5} className="shrink-0 text-note-ink/70" />
                <p className="text-[13px] text-note-ink/90">a note waits for you there</p>
              </div>
              <div className="mt-6 flex flex-col gap-3">
                <PrimaryButton
                  variant="green-outline"
                  disabled={isBusy}
                  onClick={() => void arrive(haunt.id)}
                >
                  mark that I’m here
                </PrimaryButton>
                <PrimaryButton disabled>pass this haunt</PrimaryButton>
              </div>
            </>
          )}

          {haunt.status === 'arrived' && (
            <div className="mt-6">
              {haunt.passerNote && (
                <div className="fade-in border-l border-unvisited/70 py-1 pl-4">
                  <p className="text-[11px] text-ink-3">
                    <span className="font-mono">{haunt.passedByHandle ?? haunt.finderHandle}</span> told you
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2 italic">
                    “{haunt.passerNote}”
                  </p>
                </div>
              )}
              <div className="glass-panel note-reveal relative mt-5 overflow-hidden rounded-[26px] p-6">
                <p className="text-[12px] font-medium tracking-[-0.01em] text-note-ink/62">
                  {haunt.finderHandle} left this here
                </p>
                <ArrivalNoteContent haunt={haunt} />
              </div>
              <div className="mt-6 flex flex-col gap-2">
                <PrimaryButton
                  variant="green-outline"
                  disabled={isBusy}
                  onClick={() => void logVisit(haunt.id)}
                >
                  log this visit
                </PrimaryButton>
                <PrimaryButton variant="ghost" onClick={goBack}>
                  maybe later
                </PrimaryButton>
              </div>
            </div>
          )}

          {haunt.status === 'visited' && (
            <div className="mt-6">
              {(!isOwn || haunt.arrivalNote) && (
                <div className="glass-panel relative overflow-hidden rounded-[26px] p-6">
                  {!isOwn && haunt.arrivalNote && haunt.finderHandle !== '???' && (
                    <p className="mb-3 text-[12px] font-medium tracking-[-0.01em] text-note-ink/62">
                      {haunt.finderHandle} left this here
                    </p>
                  )}
                  <ArrivalNoteContent haunt={haunt} />
                </div>
              )}
              {isOwn && <EditWordsPanel key={haunt.id} haunt={haunt} />}
              {isOwn && <ScoreBreakdown haunt={haunt} />}
              {isGroupFounded(haunt) && (
                <div className="premium-card mt-4 flex items-center gap-2.5 rounded-[22px] px-4 py-3.5">
                  <Users size={14} strokeWidth={1.5} className="text-ink-3" />
                  <p className="text-[12px] text-ink-2">
                    founded together by{' '}
                    <span className="font-mono">{haunt.founders.join(', ')}</span>
                  </p>
                </div>
              )}
              <div className="mt-6 flex flex-col gap-3">
                <PrimaryButton
                    variant="green-outline"
                    onClick={() => navigate({ name: 'pass', hauntId: haunt.id })}
                  >
                    pass this haunt
                </PrimaryButton>
                {isOwn && (
                  /* Only your own places. A story is public, and someone else's
                     haunt is not yours to post. */
                  <ShareStory
                    card={{
                      title: haunt.name,
                      caption: haunt.vibeTags.slice(0, 3).join(' / '),
                      footer: inviteLabel(user.handle),
                      seed: stringSeed(haunt.id),
                    }}
                    name={`haunt-${haunt.id.slice(0, 8)}`}
                    className={primaryButtonClass('ghost')}
                  >
                    share to a story
                  </ShareStory>
                )}
              </div>
            </div>
          )}

          {isFof && (
            <div className="mt-6">
              <PrimaryButton disabled>locked until someone lets you in</PrimaryButton>
            </div>
          )}
        </div>
      </div>
      {galleryAt !== null && photos.length > 0 && (
        <PhotoGallery photos={photos} startIndex={galleryAt} onClose={() => setGalleryAt(null)} />
      )}
    </div>
  )
}
