/**
 * The last thing the server said, so the app opens at once and without a signal.
 *
 * Only a copy. Losing it costs nothing, so failures here are ignored.
 */
import type { AuthSession } from '@haunt/data/auth'
import type { AppSnapshot } from '@haunt/data/dataSource'

/** Raised whenever `AppSnapshot` changes shape, so an old copy is never read as a new one. */
const KEY = 'haunt-saved-v1'

type Saved = { session: AuthSession; snapshot: AppSnapshot }

export function readSaved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
  } catch {
    return null
  }
}

export function writeSaved(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    // The app works the same without it, only not offline.
  }
}

export const removeSaved = () => localStorage.removeItem(KEY)
