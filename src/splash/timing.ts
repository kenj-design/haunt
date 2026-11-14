/**
 * When the splash's drawing has finished, in ms of page time.
 *
 * The last beats are the lamp coming on (ends at 2720ms) and the third fog
 * streak sliding in (1800ms delay + 1000ms slide = 2800ms). A short beat after
 * that so the last stroke is seen to land, not just reached. Changing the
 * delays in scripts/gen-art.py or the durations in splash.css means
 * changing this too — `AppProvider` holds the app back until this moment.
 * gen-art.py prints when the splash drawing lands; keep it at or under this.
 */
export const SPLASH_DRAWN_MS = 2850

/** How long the splash takes to fade off whatever is beneath it. */
export const SPLASH_EXIT_MS = 460

/**
 * Whether there is a drawing to wait for at all. With reduced motion the scene
 * is whole from its first frame, so holding the app back would be a delay with
 * nothing to show for it.
 */
export function splashAnimates(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
