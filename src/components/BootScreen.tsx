import PhoneFrame from './PhoneFrame'
import { PrimaryButton } from './ui'
import Stamp from './Stamp'

/**
 * What the app shows before there is anything to show.
 *
 * `AppProvider` renders this in place of the app until the first snapshot
 * arrives, so no screen ever has to cope with half-loaded data. It carries the
 * same phone frame as the app shell, so nothing jumps when it swaps out.
 *
 * It also carries the same mark and the same drifting fog as the inline splash
 * in `index.html`, which is what the browser paints before any of this exists.
 * The two are deliberately the same picture: boot is one continuous image that
 * gains a status line, rather than a handoff between two different screens.
 *
 * With the mock backend answering instantly this is usually invisible. Set
 * `VITE_MOCK_LATENCY_MS` and `VITE_MOCK_FAILURE_RATE` to see both states.
 */
export default function BootScreen({
  status,
  error,
  onRetry,
}: {
  status: 'loading' | 'error'
  error: string | null
  onRetry: () => void
}) {
  const failed = status === 'error'

  return (
    <PhoneFrame>
      {/* The onboarding atmosphere, which the splash also borrows. Hidden on
          the failure state: a screen reporting that nothing loaded should not
          be the prettiest one in the app. */}
      {!failed && (
        <div className="onboarding-atmosphere pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="onboarding-fog onboarding-fog-one" />
          <span className="onboarding-fog onboarding-fog-two" />
          <span className="onboarding-grain" />
        </div>
      )}

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-10 text-center">
        {failed ? (
          <Stamp slot="dark" eager className="w-[216px]" />
        ) : (
          <span className="boot-orb zone-breathe" aria-hidden="true" />
        )}

        {failed ? (
          <>
            <h1 className="mt-8 text-[22px] font-semibold tracking-[-0.035em] text-ink">
              the map stayed dark
            </h1>
            <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{error}</p>
            <div className="mt-9 w-full">
              <PrimaryButton onClick={onRetry}>try again</PrimaryButton>
            </div>
          </>
        ) : (
          <>
            <p className="app-title mt-[26px] text-[34px] text-ink">Haunt</p>
            <p className="mt-3 text-[12px] text-ink-3" role="status">
              finding your places…
            </p>
          </>
        )}
      </div>
    </PhoneFrame>
  )
}
