/**
 * The shell: a phone frame, a two-tab rail, and a switch over the current screen.
 *
 * Navigation is a stack in `AppContext` rather than a router. The prototype has
 * no URLs to speak of and every screen is reached from the map or the profile,
 * so a stack models it honestly and skips the dependency.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { List, Map as MapIcon, User, X } from 'lucide-react'
import AppProvider from './context/AppProvider'
import { useApp } from './context/appState'
import Onboarding from './screens/Onboarding'
import HauntDetail from './screens/HauntDetail'
import Lineage from './screens/Lineage'
import PassHaunt from './screens/PassHaunt'
import Profile from './screens/Profile'
import Notifications from './screens/Notifications'
import PhoneFrame from './components/PhoneFrame'
import InvitePage from './screens/InvitePage'
import SignIn from './screens/SignIn'
import AccountCredentials from './screens/AccountCredentials'
import WaitingChanges from './components/WaitingChanges'
import { readInviteCode } from './lib/hauntInvite'
import { keepInvite } from './lib/pendingInvite'

/*
 * Two screens are split out of the main bundle because of what they drag in,
 * not because of their own size. The map carries MapLibre — the largest single
 * dependency here, and dead weight for anyone who only ever sees onboarding or
 * the sign-in screen. The design tour is a development aid that was shipping
 * to everyone.
 */
const MapScreen = lazy(() => import('./screens/MapScreen'))
const DesignPreview = lazy(() => import('./screens/DesignPreview'))
/*
 * Leaving a place carries the distortion wave, a WebGL effect about as heavy as
 * every other screen put together, and nobody needs it until they tap drop. It
 * is split out like the map, then fetched in the background once the map is up
 * so the tap still opens it straight away.
 */
const loadDropHaunt = () => import('./screens/DropHaunt')
const DropHaunt = lazy(loadDropHaunt)

/**
 * Fetch the screens that were split out, once the phone has a quiet moment —
 * during onboarding too, so the map is already here when it ends.
 */
function usePrefetchScreens() {
  useEffect(() => {
    const run = () => {
      void import('./screens/MapScreen')
      void loadDropHaunt()
    }
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = globalThis.setTimeout(run, 1500)
    return () => globalThis.clearTimeout(id)
  }, [])
}

/** What a split screen shows while it arrives: the ground it will land on. */
function ScreenFallback() {
  return <div className="h-full w-full bg-black" aria-hidden="true" />
}

function TabBar({ openNearby, closeNearby }: { openNearby: () => void; closeNearby: () => void }) {
  const { tab, setTab, screen } = useApp()
  if (screen.name !== 'map' && screen.name !== 'profile') return null
  return (
    <nav
      className={`app-tab-surface pointer-events-none absolute left-1/2 z-[55] -translate-x-1/2 rounded-full p-1.5 bottom-[calc(1.25rem+var(--safe-bottom))]`}
      aria-label="primary navigation"
    >
      <div className="pointer-events-auto flex items-center gap-1">
        <button
          type="button"
          onClick={() => { closeNearby(); setTab('map') }}
          aria-current={tab === 'map' ? 'page' : undefined}
          title="Map"
          className={`app-tab-floater-item pressable ${tab === 'map' ? 'is-active' : ''}`}
        >
          <MapIcon size={17} strokeWidth={tab === 'map' ? 1.8 : 1.45} />
          <span className="sr-only">Map</span>
        </button>
        <button
          type="button"
          onClick={() => { setTab('map'); openNearby() }}
          aria-label="Nearby places"
          aria-controls={screen.name === 'map' ? 'nearby-haunts' : undefined}
          title="Nearby places"
          className="app-tab-floater-item pressable"
        >
          <List size={18} strokeWidth={1.45} />
        </button>
        <button
          type="button"
          onClick={() => { closeNearby(); setTab('profile') }}
          aria-current={tab === 'profile' ? 'page' : undefined}
          title="Profile"
          className={`app-tab-floater-item pressable ${tab === 'profile' ? 'is-active' : ''}`}
        >
          <User size={18} strokeWidth={tab === 'profile' ? 1.8 : 1.45} />
          <span className="sr-only">Profile</span>
        </button>
      </div>
    </nav>
  )
}

/** How long a failure stays up if nobody touches it. */
const TOAST_MS = 6000

/**
 * Surfaces a failed action without interrupting what the person was doing.
 *
 * Mutations don't roll the UI back on failure — the cached snapshot simply
 * never took the change, so the screen still shows the truth and this explains
 * why nothing moved.
 *
 * It behaves the way a good toast does. It leaves on its own after a few
 * seconds, but the clock only runs while someone could be reading it — paused
 * while the tab is hidden, while the pointer rests on it, while it has focus.
 * It leaves the way it came, quicker than it arrived, whether it timed out,
 * was dismissed, or was cleared by the next action going through. A newer
 * failure replaces it with a fresh clock.
 */
function ErrorToast() {
  const { error, dismissError } = useApp()
  const [message, setMessage] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [held, setHeld] = useState(false)
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden')
  const remaining = useRef(TOAST_MS)
  const messageRef = useRef<string | null>(null)
  messageRef.current = message

  useEffect(() => {
    if (error) {
      setMessage(error)
      setLeaving(false)
      remaining.current = TOAST_MS
    } else if (messageRef.current) {
      setLeaving(true)
    }
  }, [error])

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // The clock, which only runs while someone could be reading the message.
  useEffect(() => {
    if (!message || leaving || held || hidden) return
    const started = performance.now()
    const timer = window.setTimeout(() => setLeaving(true), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (performance.now() - started))
    }
  }, [message, leaving, held, hidden])

  const finish = useCallback(() => {
    setMessage(null)
    setLeaving(false)
    setHeld(false)
    if (error) dismissError()
  }, [error, dismissError])

  // The exit's own end event finishes it; this makes sure a background tab,
  // which never runs animation events, can't leave it stuck on screen.
  useEffect(() => {
    if (!leaving) return
    const fallback = window.setTimeout(finish, 320)
    return () => window.clearTimeout(fallback)
  }, [leaving, finish])

  if (!message) return null
  return (
    <div
      role="alert"
      /* Sits at the bottom, above the home indicator: the top of the frame is
         already busy with the map's controls and the missed-visit prompt. */
      className={`ink-notice glass-panel ${leaving ? 'banner-out' : 'banner-in'} absolute inset-x-4 bottom-[calc(1.5rem+var(--safe-bottom))] z-[60] flex items-center gap-3 rounded-[22px] px-4 py-3`}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.animationName === 'banner-out') finish()
      }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <p className="flex-1 text-[12px] leading-snug text-ink">{message}</p>
      <button
        type="button"
        onClick={() => setLeaving(true)}
        aria-label="dismiss"
        className="pressable tap-slop shrink-0 cursor-pointer text-ink-3 transition-colors duration-200 hover:text-ink"
      >
        <X size={14} strokeWidth={1.6} />
      </button>
    </div>
  )
}

/** The profile's route into changing its sign-in details. */
function CredentialsScreen({ preview = false }: { preview?: boolean }) {
  const { setAccountCredentials, accountUsername, user, onboarded, goBack } = useApp()
  const initialUsername = accountUsername ?? (onboarded ? user.handle.replace(/^@/, '') : '')
  return (
    <AccountCredentials
      variant="change"
      initialUsername={initialUsername}
      onSave={preview ? async () => goBack() : setAccountCredentials}
      onBack={goBack}
    />
  )
}

function CredentialsSetupScreen() {
  const { setAccountCredentials, accountUsername, user, onboarded } = useApp()
  const initialUsername = accountUsername ?? (onboarded ? user.handle.replace(/^@/, '') : '')
  return (
    <AccountCredentials
      variant="required"
      initialUsername={initialUsername}
      onSave={setAccountCredentials}
    />
  )
}

function SignInPreviewScreen() {
  const { goBack } = useApp()
  return (
    <SignIn
      onCreateAccount={async () => goBack()}
      onSignIn={async () => goBack()}
      onBack={goBack}
    />
  )
}

function Router({ sheetOpen, setSheetOpen, pendingNearby, showPendingNearby }: { sheetOpen: boolean; setSheetOpen: React.Dispatch<React.SetStateAction<boolean>>; pendingNearby: boolean; showPendingNearby: () => void }) {
  const { screen } = useApp()
  switch (screen.name) {
    case 'map':
      return <MapScreen sheetOpen={sheetOpen} setSheetOpen={setSheetOpen} pendingNearby={pendingNearby} showPendingNearby={showPendingNearby} />
    case 'profile':
      return <Profile variant="own" />
    case 'friend':
      return <Profile variant="friend" handle={screen.handle} />
    case 'haunt':
      return <HauntDetail hauntId={screen.hauntId} />
    case 'lineage':
      return <Lineage hauntId={screen.hauntId} />
    case 'pass':
      return <PassHaunt hauntId={screen.hauntId} />
    case 'drop':
      return <DropHaunt />
    case 'notifications':
      return <Notifications />
    case 'credentials':
      return <CredentialsScreen />
    case 'design':
      return <DesignPreview />
    case 'credentials-preview':
      return <CredentialsScreen preview />
    case 'sign-in-preview':
      return <SignInPreviewScreen />
  }
}

function Shell() {
  const { onboarded, needsCredentials, tab } = useApp()
  usePrefetchScreens()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pendingNearby, setPendingNearby] = useState(false)
  const showPendingNearby = useCallback(() => {
    setPendingNearby(false)
    setSheetOpen(true)
  }, [])
  const closeNearby = useCallback(() => {
    setPendingNearby(false)
    setSheetOpen(false)
  }, [])
  const openNearby = () => {
    if (tab === 'profile') {
      setSheetOpen(false)
      setPendingNearby(true)
    } else {
      setSheetOpen(true)
    }
  }
  return (
    <PhoneFrame>
        {needsCredentials ? (
          <CredentialsSetupScreen />
        ) : !onboarded ? (
          <Onboarding />
        ) : (
          <>
            <div className="relative flex-1 overflow-hidden">
              <div key={tab} className="tab-soft-entry h-full">
                <Suspense fallback={<ScreenFallback />}>
                  <Router sheetOpen={sheetOpen} setSheetOpen={setSheetOpen} pendingNearby={pendingNearby} showPendingNearby={showPendingNearby} />
                </Suspense>
              </div>
            </div>
            <TabBar openNearby={openNearby} closeNearby={closeNearby} />
            <WaitingChanges />
            <span className="pointer-events-none absolute bottom-1.5 left-1/2 z-50 hidden h-1 w-28 sm:block -translate-x-1/2 rounded-full bg-white/75" />
          </>
        )}
        <ErrorToast />
    </PhoneFrame>
  )
}

export default function App() {
  // `/h/<code>` is a place somebody sent, and the only address besides the root.
  const [invite, setInvite] = useState(() => readInviteCode(window.location.pathname))
  if (invite) {
    return (
      <InvitePage
        key={invite}
        code={invite}
        onContinue={(keep) => {
          if (keep) keepInvite(invite)
          window.history.replaceState(null, '', '/')
          setInvite(null)
        }}
      />
    )
  }
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
