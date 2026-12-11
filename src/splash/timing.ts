/**
 * When the splash's drawing has finished, in ms of page time.
 *
 * The splash is the mark writing itself in, stroke by stroke; gen-art.py
 * prints when the last stroke lands (about 1880ms), and this is a short beat
 * after it so the word is seen to land. Changing the delays in
 * scripts/gen-art.py or the durations in splash.css means changing this
 * too — `AppProvider` holds the app back until this moment.
 */
export const SPLASH_DRAWN_MS = 2000

/**
 * How long the finished splash stays up before the app comes in: long enough
 * to read the word once it is written, not just to see it land.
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
