/**
 * Whether this device is one visit away from forgetting its saved session.
 *
 * iOS deletes script-writable storage — including the one localStorage key the
 * session lives in — after seven days without a visit to the site. The username
 * and password can restore a session after that, but adding the web app to the
 * Home Screen keeps Safari from clearing its saved session during that period.
 *
 * Nothing here can trigger the install — no browser exposes it — so the app can
 * only say where the button is.
 */

/** iPhone or iPad, including iPadOS which reports itself as a Mac. */
function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
}

/** Already running from the Home Screen rather than inside the browser. */
function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const legacy = (navigator as Navigator & { standalone?: boolean }).standalone
  return legacy === true || window.matchMedia('(display-mode: standalone)').matches
}

/** True only when saying something about the Home Screen would be useful. */
export function shouldSuggestHomeScreen(): boolean {
  return isIos() && !isStandalone()
}
