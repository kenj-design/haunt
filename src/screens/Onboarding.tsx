/**
 * The way in: a short prologue about why Haunt exists, then six steps from
 * cold open to a claimed handle.
 *
 * The prologue is the feeling before the mechanics. A hometown is full of small
 * ghosts — a light in a friend's old window, the wall you sat on all summer,
 * someone who knew you small — and they are proof you were there. Each one gets
 * its own engraving. It can be skipped, and it is not counted in the steps.
 *
 * Every step is laid out the same way — a fixed art zone, copy that begins at
 * the same height on all six, actions pinned to the bottom — so advancing does
 * not move the furniture around. The two narrative steps get the art at full
 * size; the three that ask for something get a smaller mark, so a form still has
 * room to be a form.
 *
 * Nothing here mimes an interaction. The handle is claimed for real, the
 * invitations become real friend requests once it is. Location is requested only
 * after its purpose is explained, from the CTA on its own step.
 *
 * `?onboarding=1` replays this without clearing anything else, for looking at it
 * again without resetting the app.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Image as ImageIcon,
  Link2,
  UserRoundPlus,
  X,
} from 'lucide-react'
import { useApp } from '../context/appState'
import Stamp from '../components/Stamp'
import { BACK, usePhoneBack } from '../lib/phoneBack'
import DrawnButton from '../components/DrawnButton'
import ShareStory from '../components/ShareStory'
import { inviteLabel, inviteLink } from '../lib/invite'
import { isValidUsername } from '../lib/username'
import { stringSeed } from '../lib/seed'
import type { ArtSlot } from '../lib/art'

/**
 * Why Haunt exists, one small ghost at a time. Written in the voice of the
 * letter the app started as: plain, close, nothing explained that a person
 * would already feel.
 */
const PROLOGUE: {
  slot?: ArtSlot
  width?: number
  tilt?: number
  title: string
  body: string
}[] = [
  {
    title: 'Some places keep a little of you.',
    body: 'This is about those.',
  },
  {
    slot: 'ghostWall',
    width: 236,
    tilt: -1.4,
    title: 'Every town you’ve lived in is haunted.',
    body: 'Not by anything frightening. By you. The wall you all sat on every summer — walk past it now and you are all still there, sitting on it.',
  },
  {
    slot: 'ghostWindow',
    width: 236,
    tilt: 1.6,
    title: 'A light on in her window.',
    body: 'Years after she moved away. You still look up every time you pass by.',
  },
  {
    slot: 'ghostBeach',
    width: 236,
    tilt: -1.4,
    title: 'The boulevard after school.',
    body: 'Uniform still on, walking by the sea until the lamps came on. There’s sea everywhere you go now. It just isn’t that one.',
  },
  {
    slot: 'ghostLeaving',
    width: 236,
    tilt: -1.2,
    title: 'Then you leave.',
    body: 'And it’s strange. Too many ghosts back there, and not enough anywhere else.',
  },
  {
    slot: 'ghostMark',
    width: 236,
    tilt: 1.5,
    title: 'A haunting doesn’t have to be sad.',
    body: 'It’s proof you were here. A mark you left on the world, however small — and somebody, somewhere, who would know it when they saw it.',
  },
]

/* Location is a real browser permission, so it has to be requested from a user
 * gesture. Keeping this step in the narrative makes the privacy tradeoff legible
 * before the browser's own modal appears. */
const TOTAL_STEPS = 6

function initialStep() {
  if (typeof window === 'undefined') return 1
  const value = Number(new URLSearchParams(window.location.search).get('step'))
  return Number.isInteger(value) && value >= 1 && value <= TOTAL_STEPS ? value : 1
}

/** Splits a paragraph into its sentences, so they can arrive one at a time. */
function sentences(text: string) {
  return text.match(/[^.!?]+[.!?]+[’”]?\s*/g) ?? [text]
}

/**
 * When each part of a prologue page arrives, in ms: the drawing first and left
 * to finish, then the title, then the words a sentence at a time, then the
 * quiet prompt to go on. Slow on purpose — this is the part people should feel.
 */
function prologueTiming(hasArt: boolean, count: number) {
  const title = hasArt ? 1500 : 500
  const body = title + 1100
  const gap = 1000
  const hint = body + count * gap + 600
  return { title, body, gap, hint }
}

/** The prologue opens a fresh run; `?step=` jumps straight past it. */
function initialIntro() {
  if (typeof window === 'undefined') return 0
  return new URLSearchParams(window.location.search).has('step') ? null : 0
}

export default function Onboarding() {
  const {
    claimOnboardingHandle,
    completeOnboarding,
    navigate,
    sendFriendRequest,
    requestLocation,
    location,
  } = useApp()
  const [step, setStep] = useState(initialStep)
  /** Which prologue page is showing, or null once it is behind us. */
  const [intro, setIntro] = useState<number | null>(initialIntro)
  const [handle, setHandle] = useState('')
  const [query, setQuery] = useState('')
  /** Handles to ask about, sent for real once this handle is actually claimed. */
  const [invites, setInvites] = useState<string[]>([])
  const [shareStatus, setShareStatus] = useState('')
  const [locationBusy, setLocationBusy] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')
  const [handleBusy, setHandleBusy] = useState(false)
  const [handleError, setHandleError] = useState('')

  // The same rule the backend applies, so "valid handle format" is not a lie
  // that only turns into an error after the round trip.
  const claimed = isValidUsername(handle)
  // `?add=` is read back on boot and turned into a real request to know them.
  const invite = useMemo(() => inviteLink(handle), [handle])

  const typedHandle = query.trim().replace(/^@/, '').toLowerCase()
  const canInvite =
    typedHandle.length >= 3 &&
    typedHandle !== handle.trim().toLowerCase() &&
    !invites.includes(typedHandle)

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(invite)
    } catch {
      const textArea = document.createElement('textarea')
      textArea.value = invite
      textArea.style.position = 'fixed'
      textArea.style.opacity = '0'
      document.body.appendChild(textArea)
      textArea.select()
      document.execCommand('copy')
      textArea.remove()
    }
    setShareStatus('invite link copied')
  }


  const finish = async (dropFirst: boolean) => {
    // Only send someone to the drop screen once the handle is actually theirs;
    // otherwise they'd be leaving a haunt under a name that never landed.
    const handleClaimed = await completeOnboarding('@' + handle.trim())
    if (!handleClaimed) return
    // And only now do the invitations go out, so they arrive from the claimed
    // name rather than from the placeholder the account was created with. One at
    // a time: a handle that doesn't exist should say so on its own.
    for (const invite of invites) {
      await sendFriendRequest('@' + invite)
    }
    if (dropFirst) navigate({ name: 'drop' })
  }

  const claimHandle = async () => {
    if (!claimed || handleBusy) return
    setHandleBusy(true)
    setHandleError('')
    const error = await claimOnboardingHandle('@' + handle.trim())
    setHandleBusy(false)
    if (error) {
      setHandleError(error)
      return
    }
    setStep(5)
  }

  const allowLocation = async () => {
    if (location) {
      setStep(4)
      return
    }
    setLocationBusy(true)
    setLocationMessage('')
    const allowed = await requestLocation()
    setLocationBusy(false)
    if (allowed) {
      setStep(4)
    } else {
      setLocationMessage('your browser said no. you can turn it on later in its settings — and you can still pick places by hand on the map.')
    }
  }

  // A page is "settled" once everything on it has arrived; until then, a tap
  // shows the rest instead of turning the page out from under someone reading.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (intro === null) return
    setSettled(false)
    const current = PROLOGUE[intro]
    const { hint } = prologueTiming(Boolean(current.slot), sentences(current.body).length)
    const timer = window.setTimeout(() => setSettled(true), hint)
    return () => window.clearTimeout(timer)
  }, [intro])

  // Leaving a prologue page takes a moment too: it fades, then the next begins.
  // The timer rather than animationend, so a hidden tab can't strand a page.
  const [leavingTo, setLeavingTo] = useState<{ page: number | null } | null>(null)
  useEffect(() => {
    if (!leavingTo) return
    const timer = window.setTimeout(() => {
      setIntro(leavingTo.page)
      setLeavingTo(null)
    }, 260)
    return () => window.clearTimeout(timer)
  }, [leavingTo])
  const leaveTo = (next: number | null) => setLeavingTo((current) => current ?? { page: next })

  const turnPage = () => {
    if (intro === null || leavingTo) return
    if (!settled) {
      setSettled(true)
      return
    }
    if (intro + 1 < PROLOGUE.length) leaveTo(intro + 1)
  }

  const goBack = () => {
    if (intro !== null) leaveTo(Math.max(0, intro - 1))
    else if (step === 1) setIntro(PROLOGUE.length - 1)
    else setStep((current) => Math.max(1, current - 1))
  }
  usePhoneBack(intro !== 0, goBack, BACK.step)
  const page = intro !== null ? PROLOGUE[intro] : null

  return (
    <div className="onboarding-shell relative flex h-full flex-col overflow-hidden bg-black px-5 pt-[max(28px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <MysticAtmosphere />

      <header className="relative z-20 flex min-h-11 items-center justify-between">
        <div className="flex min-w-11 items-center">
          {(intro !== null ? intro > 0 : true) && (
            <button
              type="button"
              onClick={goBack}
              className="onboarding-icon-button pressable flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-white/74"
              aria-label="go back"
            >
              <ArrowLeft size={17} strokeWidth={1.6} />
            </button>
          )}
        </div>
        {page ? (
          <button
            type="button"
            onClick={() => leaveTo(null)}
            className="pressable min-h-10 w-11 cursor-pointer text-right text-[11px] text-white/38 transition-colors duration-200 hover:text-white/64"
          >
            skip
          </button>
        ) : (
          <p className="w-11 text-right font-mono text-[10px] text-white/36">
            {step}/{TOTAL_STEPS}
          </p>
        )}
      </header>

      <main className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain no-scrollbar">
        {page && intro !== null && (() => {
          const lines = sentences(page.body)
          const timing = prologueTiming(Boolean(page.slot), lines.length)
          const last = intro === PROLOGUE.length - 1
          const at = (ms: number) => ({ '--at': `${ms}ms` }) as React.CSSProperties
          return (
            <section
              key={`intro-${intro}`}
              role="button"
              tabIndex={0}
              aria-label={last ? undefined : 'continue'}
              onClick={turnPage}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
                  event.preventDefault()
                  turnPage()
                }
              }}
              className={`prologue-page flex min-h-full cursor-pointer flex-col outline-none ${
                settled ? 'prologue-settled' : ''
              } ${leavingTo ? 'is-leaving' : ''} ${page.slot ? '' : 'justify-center'}`}
            >
              {page.slot && (
                <div className="onboarding-art">
                  <div className="onboarding-stamp-print max-w-full" style={{ width: page.width }}>
                    <Stamp key={page.slot} slot={page.slot} eager tilt={page.tilt} className="w-full" />
                  </div>
                </div>
              )}
              <h1
                className={`prologue-reveal max-w-[330px] text-[16px] font-normal leading-[1.6] tracking-normal text-white/86 ${
                  ''
                }`}
                style={at(timing.title)}
              >
                {page.title}
              </h1>
              <p className="mt-4 max-w-[318px] text-[16px] leading-[1.6] text-white/86">
                {lines.map((line, i) => (
                  <span key={i} className="prologue-reveal" style={at(timing.body + i * timing.gap)}>
                    {line}
                  </span>
                ))}
              </p>
              <div className={`onboarding-actions ${page.slot ? '' : 'mt-14'}`}>
                {last ? (
                  <div className="prologue-reveal" style={at(timing.hint)}>
                    <DrawnButton onClick={(event) => {
                      event.stopPropagation()
                      leaveTo(null)
                    }}>keep yours</DrawnButton>
                  </div>
                ) : (
                  <p
                    className="prologue-reveal prologue-hint text-center text-[12px] text-white/34"
                    style={at(timing.hint)}
                  >
                    tap to keep going
                  </p>
                )}
                <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
                  {PROLOGUE.map((_, i) => (
                    <span
                      key={i}
                      className={`h-[3px] rounded-full transition-all duration-700 ${
                        i === intro ? 'w-3 bg-white/50' : 'w-[3px] bg-white/16'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </section>
          )
        })()}

        {!page && step === 1 && (
          <OnboardingStep key={1}>
            <div className="onboarding-art">
              <div className="onboarding-stamp-print">
                <Stamp slot="onboardOpen" eager tilt={-1.9} className="w-[250px]" />
              </div>
            </div>
            <h1 className="max-w-[335px] text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              Save a place.<br />Give it to a<br />friend.
            </h1>
            <p className="mt-4 max-w-[318px] text-[16px] leading-[1.6] text-white/86">
              A haunt is a place that stays with you — a bench, a rooftop, a stretch
              of shore. Keep yours on a private map, leave a note at one, and whoever
              you pass it to has to go there to read it.
            </p>
            <div className="onboarding-actions">
              <DrawnButton onClick={() => setStep(2)}>start haunting</DrawnButton>
            </div>
          </OnboardingStep>
        )}

        {!page && step === 2 && (
          <OnboardingStep key={2}>
            <div className="onboarding-art">
              <div className="onboarding-stamp-print">
                <Stamp slot="onboardPassed" tilt={1.7} className="w-[244px]" />
              </div>
            </div>
            <h1 className="text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              Nobody gets the exact spot.
            </h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-white/86">
              A place shows on the map as fog, usually a few hundred metres wide.
              Friends see its name; everyone else sees only the fog. The note stays
              shut until you are actually standing in it.
            </p>
            <div className="onboarding-actions">
              <DrawnButton onClick={() => setStep(3)}>got it</DrawnButton>
            </div>
          </OnboardingStep>
        )}

        {!page && step === 3 && (
          <OnboardingStep key={3}>
            <div className="onboarding-art onboarding-art-small">
              <div className="onboarding-stamp-print">
                <Stamp slot="zone" eager tilt={-1.4} className="w-[92px]" />
              </div>
            </div>
            <h1 className="text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              Let Haunt find the places around you.
            </h1>
            <p className="mt-3 text-[16px] leading-[1.6] text-white/86">
              Haunt needs to know where you are to show what is near you, and to
              notice when you have walked into a fogged zone. While you use it,
              your position goes to our server to work that out. Friends aren’t shown where
              you are, and see only the area around a place until they reach it.
            </p>
            {locationMessage && (
              <p className="mt-4 text-[11px] leading-[1.45] text-white/44">{locationMessage}</p>
            )}
            <div className="onboarding-actions">
              <DrawnButton onClick={() => void allowLocation()} disabled={locationBusy}>
                {locationBusy ? 'finding you…' : location ? 'location is on' : 'use my location'}
              </DrawnButton>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="pressable min-h-10 w-full cursor-pointer text-[12px] text-white/38 transition-colors duration-200 hover:text-white/64"
              >
                not now
              </button>
            </div>
          </OnboardingStep>
        )}

        {!page && step === 4 && (
          <OnboardingStep key={4}>
            <div className="onboarding-art onboarding-art-small">
              <div className="onboarding-stamp-print">
                <Stamp slot="onboardName" tilt={1.5} className="w-[140px]" />
              </div>
            </div>
            <h1 className="text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              What should friends call you?
            </h1>
            <p className="mt-3 text-[16px] leading-[1.6] text-white/86">
              This is how you show up when a place is passed along. Your login
              username is private and can be different.
            </p>
            <div className="onboarding-field mt-7 flex items-center rounded-[24px] px-5 py-4">
              <span className="font-mono text-[17px] text-white/38">@</span>
              <input
                autoFocus
                aria-label="handle"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                maxLength={30}
                value={handle}
                onChange={(event) => {
                  setHandle(event.target.value.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30))
                  setHandleError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void claimHandle()
                  }
                }}
                placeholder="yourname"
                className="ml-1 w-full bg-transparent text-[17px] font-medium text-white placeholder:text-white/26"
              />
            </div>
            <div className="mt-3 min-h-5">
              {handleError ? (
                <p className="fade-in text-[12px] text-fof">{handleError}</p>
              ) : claimed ? (
                <p className="fade-in flex items-center gap-1.5 text-[12px] text-white/42">
                  <Check size={13} strokeWidth={2} /> valid handle format
                </p>
              ) : (
                handle.length > 0 && (
                  <p className="fade-in text-[12px] text-white/44">
                    three to thirty letters, numbers, dots or underscores — and it has to
                    start and end on a letter or number
                  </p>
                )
              )}
            </div>
            <div className="onboarding-actions">
              <DrawnButton onClick={() => void claimHandle()} disabled={!claimed || handleBusy}>
                {handleBusy ? 'checking…' : 'claim this name'}
              </DrawnButton>
            </div>
          </OnboardingStep>
        )}

        {!page && step === 5 && (
          <OnboardingStep key={5}>
            <div className="onboarding-art onboarding-art-small">
              <div className="onboarding-stamp-print">
                <Stamp slot="onboardInvite" tilt={-1.6} className="w-[160px]" />
              </div>
            </div>
            <h1 className="text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              Start alone. Bring a friend when you’re ready.
            </h1>
            <p className="mt-3 text-[16px] leading-[1.6] text-white/86">
              A place only travels if there is someone to hand it to. Send your link,
              or add someone already here by their handle. Or skip this — nothing
              waits on it.
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <InviteAction icon={Link2} label="copy invite link" onClick={copyInvite} />
              <ShareStory
                card={{
                  title: 'Some places find you.',
                  caption: `@${handle.trim() || 'you'}`,
                  footer: inviteLabel(handle),
                  seed: stringSeed(handle || 'haunt'),
                }}
                name={`haunt-invite-${handle.trim() || 'you'}`}
                className="onboarding-invite-action pressable flex min-h-[68px] w-full cursor-pointer items-center gap-3 rounded-[20px] px-4 text-left text-[12px] font-semibold text-white/82"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/76">
                  <ImageIcon size={16} strokeWidth={1.6} />
                </span>
                share to a story
              </ShareStory>
            </div>
            <div className="h-6 pt-2 text-center">
              {shareStatus && <p className="fade-in text-[11px] text-visited">{shareStatus}</p>}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (!canInvite) return
                setInvites((current) => [...current, typedHandle])
                setQuery('')
              }}
              className="onboarding-field mt-2 flex items-center gap-2 rounded-[22px] px-4 py-3.5"
            >
              <span className="font-mono text-[14px] text-white/38">@</span>
              <input
                value={query}
                onChange={(event) =>
                  setQuery(event.target.value.replace(/[^a-zA-Z0-9._]/g, ''))
                }
                aria-label="their handle"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="their handle, exactly"
                className="w-full bg-transparent text-[13px] text-white placeholder:text-white/32"
              />
              <button
                type="submit"
                disabled={!canInvite}
                aria-label="add this handle"
                className={`ink-person-action pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                  canInvite
                    ? 'cursor-pointer border-white/16 bg-white/[0.1] text-white'
                    : 'cursor-not-allowed border-white/[0.07] bg-white/[0.03] text-white/26'
                }`}
              >
                <UserRoundPlus size={14} strokeWidth={1.7} />
              </button>
            </form>
            <p className="mt-2 px-1 text-[10px] leading-[1.45] text-white/34">
              Handles are exact and there is no directory to search. That is also why
              nobody can look you up.
            </p>

            <div className="onboarding-stagger mt-3 flex flex-col gap-2">
              {invites.map((invite) => (
                <InviteRow
                  key={invite}
                  handle={invite}
                  onRemove={() =>
                    setInvites((current) => current.filter((item) => item !== invite))
                  }
                />
              ))}
            </div>
            <div className="onboarding-actions">
              <DrawnButton onClick={() => setStep(6)}>
                {invites.length > 0
                  ? `ask ${invites.length} ${invites.length === 1 ? 'person' : 'people'}`
                  : 'continue'}
              </DrawnButton>
              {/* Only once there is something to skip. It used to sit under a
                  "continue" that did the same thing, and still sent the asks. */}
              {invites.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInvites([])
                    setStep(6)
                  }}
                  className="pressable min-h-10 w-full cursor-pointer text-[12px] text-white/38 transition-colors duration-200 hover:text-white/64"
                >
                  don’t ask anyone yet
                </button>
              )}
            </div>
          </OnboardingStep>
        )}

        {!page && step === 6 && (
          <OnboardingStep key={6}>
            <div className="onboarding-art">
              <div className="onboarding-stamp-print">
                <Stamp slot="onboardWaiting" tilt={-1.2} className="w-[200px]" />
              </div>
            </div>
            <div className="onboarding-handle-chip">@{handle || 'you'} · you are in</div>
            <h1 className="mt-5 text-[16px] font-normal leading-[1.6] tracking-normal text-white/86">
              That is the whole app.
            </h1>
            <p className="mt-3 text-[16px] leading-[1.6] text-white/86">
              Leave a place you already know, or open the map and see what is near you
              that somebody else kept.
            </p>
            <div className="onboarding-actions">
              <DrawnButton onClick={() => void finish(true)}>
                drop my first haunt
              </DrawnButton>
              <button type="button" className="pressable min-h-10 w-full cursor-pointer text-[12px] text-white/38 transition-colors duration-200 hover:text-white/64" onClick={() => void finish(false)}>
                explore the map first
              </button>
            </div>
          </OnboardingStep>
        )}
      </main>

    </div>
  )
}

/**
 * Fog, and nothing else.
 *
 * Drifting banks and two slow wisps over the grain. There were also a pair of
 * small bright orbs parked in the corners of every step; they read as stray
 * bubbles sitting on top of the artwork rather than as weather, so they are
 * gone. Anything added here has to look like the air in the illustrations.
 */

function MysticAtmosphere() {
  return (
    <div className="onboarding-atmosphere pointer-events-none absolute inset-0" aria-hidden="true">
      <span className="onboarding-fog onboarding-fog-one" />
      <span className="onboarding-fog onboarding-fog-two" />
      <span className="onboarding-wisp onboarding-wisp-one" />
      <span className="onboarding-wisp onboarding-wisp-two" />
      <span className="onboarding-grain" />
    </div>
  )
}

function OnboardingStep({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  return <section className={`onboarding-step flex min-h-full flex-col ${className}`}>{children}</section>
}


function InviteAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Link2
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="onboarding-invite-action pressable flex min-h-[68px] cursor-pointer items-center gap-3 rounded-[20px] px-4 text-left"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/76">
        <Icon size={16} strokeWidth={1.6} />
      </span>
      <span className="text-[12px] font-semibold text-white/82">{label}</span>
    </button>
  )
}

/**
 * One handle waiting to be asked.
 *
 * Nothing has been sent at this point: the requests go out in `finish`, once the
 * handle doing the asking actually belongs to this account.
 */
function InviteRow({ handle, onRemove }: { handle: string; onRemove: () => void }) {
  return (
    <div className="onboarding-contact-row flex items-center gap-3 rounded-[20px] px-3.5 py-3">
      <div className="onboarding-contact-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white/88">
        {handle.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[12px] font-medium text-white/88">@{handle}</p>
        <p className="truncate text-[10px] text-white/38">asked as soon as you finish here</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`don't ask @${handle}`}
        className="pressable flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.055] px-3 text-[10px] font-semibold text-white/64 transition-colors duration-200 hover:text-white"
      >
        <X size={12} strokeWidth={2} />
        remove
      </button>
    </div>
  )
}
