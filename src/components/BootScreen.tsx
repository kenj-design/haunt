import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AnimationEvent, CSSProperties } from 'react'
import PhoneFrame from './PhoneFrame'
import { PrimaryButton } from './ui'
import Stamp from './Stamp'
import splashScene from '../splash/splash.html?raw'
import '../splash/splash.css'
import { SPLASH_EXIT_MS } from '../splash/timing'

/**
 * The splash's scene, with the status line this step can honestly report.
 * The only change from what index.html painted is that one sentence, in a
 * slot sized so that swapping it moves nothing above.
 */
const LOADING_SCENE = splashScene
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(
    /(<p[^>]*\bdata-splash-status\b[^>]*)>[^<]*<\/p>/,
    '$1 role="status">finding your places…</p>',
  )

/**
 * What the app shows before there is anything to show.
 *
 * `AppProvider` renders this in place of the app until the first snapshot
 * arrives, so no screen ever has to cope with half-loaded data.
 *
 * While loading it is not a screen of its own: it is the splash from
 * index.html, drawn from the same file (`src/splash/`), carried on from the
 * same moment. `--splash-t` shifts every animation back by however long the
 * page has been open, so if the lamp was halfway drawn when React replaced the
 * inline copy, it is halfway drawn here too. Nothing restarts, nothing jumps;
 * the line under the name simply changes to say what is happening.
 *
 * And it is not cut away when the data lands. `AppProvider` keeps it up until
 * the drawing has finished, then puts the next screen beneath it and passes
 * `leaving`; this fades off and reports back through `onLeft`.
 *
 * With the mock backend answering instantly this is usually invisible. Set
 * `VITE_MOCK_LATENCY_MS` and `VITE_MOCK_FAILURE_RATE` to see both states.
 */
export default function BootScreen({
  status,
  error,
  onRetry,
  leaving = false,
  onLeft,
}: {
  status: 'loading' | 'error'
  error: string | null
  onRetry: () => void
  /** The next screen is underneath; fade off it rather than vanish. */
  leaving?: boolean
  /** Called once the fade is over and this can be unmounted. */
  onLeft?: () => void
}) {
  // Read once: the offset is where the drawing was when this took over.
  const [elapsed] = useState(() => Math.round(performance.now()))

  // The mark's ghost is SMIL, which keeps its own clock from when it was put
  // in the page rather than reading --splash-t: set it to the page's time so
  // it too carries on from where the inline copy had got to.
  const sceneRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const mark = sceneRef.current?.querySelector<SVGSVGElement>('.boot-splash-mark-live')
    mark?.setCurrentTime(elapsed / 1000)
  }, [elapsed])

  // The fade's own end event is the signal, but not the only one: if it never
  // fires — a hidden tab, a stylesheet that failed — the splash must not sit
  // over the app forever. A beat past the fade's length, it goes regardless.
  useEffect(() => {
    if (!leaving || !onLeft) return
    const fallback = window.setTimeout(onLeft, SPLASH_EXIT_MS + 240)
    return () => window.clearTimeout(fallback)
  }, [leaving, onLeft])

  if (status === 'loading') {
    return (
      <div
        id="boot-splash"
        ref={sceneRef}
        data-leaving={leaving || undefined}
        aria-hidden={leaving || undefined}
        style={{ '--splash-t': `-${elapsed}ms` } as CSSProperties}
        onAnimationEnd={(event: AnimationEvent<HTMLDivElement>) => {
          // Every stroke inside bubbles its own end event up to here; only
          // the splash's own exit counts.
          if (event.target === event.currentTarget && event.animationName === 'boot-splash-out') {
            onLeft?.()
          }
        }}
        // Our own static file, not user content.
        dangerouslySetInnerHTML={{ __html: LOADING_SCENE }}
      />
    )
  }

  return (
    <PhoneFrame>
      <div className="flex flex-1 flex-col items-center justify-center px-10 text-center">
        <Stamp slot="dark" eager className="w-[216px]" />
        <h1 className="mt-8 text-[22px] font-semibold tracking-[-0.035em] text-ink">
          the map stayed dark
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{error}</p>
        <div className="mt-9 w-full">
          <PrimaryButton onClick={onRetry}>try again</PrimaryButton>
        </div>
      </div>
    </PhoneFrame>
  )
}
