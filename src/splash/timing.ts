/**
 * When the splash's drawing has finished, in ms of page time.
 *
 * The last beats are the mark — a little ghost drifts across "haunt" and the
 * letters write themselves in as it passes, the last by 2800ms, the ghost
 * gone off the end by 3030ms — and the lamp lit and fog in by 2800ms. A
 * short beat after that so it is seen to land. Changing the delays in
 * scripts/gen-art.py or the durations in splash.css means changing this
 * too — `AppProvider` holds the app back until this moment.
 * gen-art.py prints when the splash drawing lands; keep it at or under this.
 */
export const SPLASH_DRAWN_MS = 3100

/**
 * How long the finished splash stays up before the app comes in: long enough
 * to sit with the lamp lit and the mark written, not just to see it land.
 */
export const SPLASH_LINGER_MS = 900

/** When, in page time, the app may come in over a cold-start splash. */
export const SPLASH_HOLD_MS = SPLASH_DRAWN_MS + SPLASH_LINGER_MS

/** How long the splash takes to fade off whatever is beneath it. */
export const SPLASH_EXIT_MS = 700

/**
 * Whether there is a drawing to wait for at all. With reduced motion the scene
 * is whole from its first frame, so holding the app back would be a delay with
 * nothing to show for it.
 */
export function splashAnimates(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
