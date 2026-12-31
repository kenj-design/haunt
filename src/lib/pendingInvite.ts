/**
 * An invite somebody has opened but not yet accepted.
 *
 * Accepting needs an account and a name, which can be several screens and a
 * reload away, so it waits here in between.
 */
import type { DataErrorCode } from '../data/dataSource'

const KEY = 'haunt-invite'

/** The server's answer was no, rather than there being none: asking again can't help. */
export const isFinal = (code: DataErrorCode) => code === 'not-found' || code === 'not-permitted' || code === 'conflict'

export function pendingInvite(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function keepInvite(code: string) {
  try {
    localStorage.setItem(KEY, code)
  } catch {
    // Storage is off. The link still works once they have an account.
  }
}

export function dropInvite() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}
