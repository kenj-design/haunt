/**
 * Keeps whoever is signed in inside the phone's Keychain (Keystore on Android),
 * which is encrypted and left out of backups, instead of a plain file.
 */
type Shelf = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Lives in the app's own files, so it goes when the app is deleted. The Keychain doesn't. */
const MARK = 'haunt-session-kept-safe'

export function createSessionStore(safe: Shelf, plain: Shelf & { removeItem(key: string): void }) {
  return {
    getItem(key: string): string | null {
      // Older versions kept it in the plain file. Moved over once, so nobody is signed out.
      const old = plain.getItem(key)
      if (old !== null) {
        safe.setItem(key, old)
        plain.setItem(MARK, '1')
        plain.removeItem(key)
        return old
      }
      // A fresh install must not walk into the account of whoever had the app before.
      if (!plain.getItem(MARK)) {
        safe.setItem(key, '')
        plain.setItem(MARK, '1')
        return null
      }
      return safe.getItem(key) || null
    },
    setItem(key: string, value: string) {
      safe.setItem(key, value)
      plain.setItem(MARK, '1')
      plain.removeItem(key)
    },
    /** Emptied rather than deleted: deleting is slow enough to take the next sign-in with it. */
    removeItem(key: string) {
      safe.setItem(key, '')
      plain.removeItem(key)
    },
  }
}
