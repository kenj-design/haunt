/**
 * Username/password accounts on Supabase, without asking anyone for an email.
 *
 * Usernames are hashed into private `.invalid` email aliases because Supabase
 * Auth's password flow takes an email or phone number. The alias is never shown.
 *
 * New accounts are created directly with the alias and password. Old anonymous
 * and recovery-code accounts can add username/password in place, keeping the
 * same user id and all their Haunt data.
 *
 * SETUP: email confirmation must be off because `.invalid` aliases cannot receive
 * mail. See `docs/supabase.md`.
 */

import { DataError } from '../dataSource'
import type { AuthGateway, AuthSession } from '../auth'
import { getSupabaseClient } from './client'
import { deriveCredentials } from '../../lib/recoveryCode'
import { isValidUsername, normalizeUsername, usernameEmail } from '../../lib/username'
import type { User } from '@supabase/supabase-js'

const USERNAME_EMAIL_DOMAIN = '@username.haunt.invalid'
const MIN_PASSWORD_LENGTH = 8

/**
 * Whether this account can sign in by username yet.
 *
 * Keyed on the alias actually stored on the Auth user, not on the username in
 * metadata: the alias is what `signInWithPassword` is handed, so an account
 * whose alias has not landed cannot sign in however complete its profile looks.
 */
function toSession(user: User): AuthSession {
  const username = user.user_metadata?.username
  return {
    userId: user.id,
    username: typeof username === 'string' ? username : null,
    needsCredentials: !user.email?.endsWith(USERNAME_EMAIL_DOMAIN),
  }
}

function validateCredentials(username: string, password: string): string {
  const normalized = normalizeUsername(username)
  if (!isValidUsername(normalized)) {
    throw new DataError('conflict', 'choose a username with 3–30 letters, numbers, dots, or underscores')
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new DataError('conflict', `use a password with at least ${MIN_PASSWORD_LENGTH} characters`)
  }
  return normalized
}

function authFailure(error: { message: string }, fallback: string): DataError {
  if (/already|registered|exists|duplicate/i.test(error.message)) {
    return new DataError('conflict', 'that username is already taken', { cause: error })
  }
  return new DataError('unknown', fallback, { cause: error })
}

export function createSupabaseAuthGateway(): AuthGateway {
  const supabase = getSupabaseClient()

  return {
    async currentSession() {
      const { data, error } = await supabase.auth.getSession()
      if (error && (error.name === 'AuthRetryableFetchError' || !navigator.onLine)) {
        throw new DataError('network', "couldn't reach your account", { cause: error })
      }
      if (error || !data.session) return null
      return toSession(data.session.user)
    },

    async createAccount(username, password) {
      const normalized = validateCredentials(username, password)
      const email = await usernameEmail(normalized)
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username: normalized } },
      })
      if (error) throw authFailure(error, "couldn't create your account")
      if (!data.user || !data.session) {
        throw new DataError(
          'not-permitted',
          'username sign-up needs email confirmations turned off in Supabase',
        )
      }
      return toSession(data.user)
    },

    async signInWithUsernamePassword(username, password) {
      const normalized = validateCredentials(username, password)
      const email = await usernameEmail(normalized)
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.user) {
        throw new DataError('not-found', "that username and password don't match", { cause: error })
      }
      return toSession(data.user)
    },

    /**
     * `password` may be empty, meaning "keep the one I have".
     *
     * Correcting a username should not force someone to invent a new password
     * for it — that is how people end up with a password they have not written
     * down anywhere.
     */
    async setCredentials(username, password, currentPassword) {
      const normalized = normalizeUsername(username)
      if (!isValidUsername(normalized)) {
        throw new DataError(
          'conflict',
          'choose a username with 3–30 letters, numbers, dots, or underscores',
        )
      }
      if (password.length > 0 && password.length < MIN_PASSWORD_LENGTH) {
        throw new DataError('conflict', `use a password with at least ${MIN_PASSWORD_LENGTH} characters`)
      }
      const email = await usernameEmail(normalized)
      const { data, error } = await supabase.auth.updateUser({
        email,
        ...(password ? { password } : {}),
        data: { username: normalized },
        ...(currentPassword ? { current_password: currentPassword } : {}),
      })
      if (error) throw authFailure(error, "couldn't save your username and password")
      if (!data.user) throw new DataError('not-found', 'no signed-in account')

      /*
       * Supabase only applies an email change immediately when confirmations
       * and "Secure email change" are both off; otherwise it parks the new
       * address on `new_email` and leaves `email` as it was. The password did
       * change, but the username alias did not, so signing in by that username
       * would fail — and the app would show this screen again on every boot.
       * Saying so is the only honest outcome: nothing here can confirm an
       * address at a domain that cannot receive mail.
       */
      if (!data.user.email?.endsWith(USERNAME_EMAIL_DOMAIN)) {
        throw new DataError(
          'not-permitted',
          'your password was changed, but this Supabase project needs email ' +
            'confirmations and secure email change turned off before a username ' +
            'can be attached. See docs/supabase.md.',
        )
      }
      return toSession(data.user)
    },

    async signInWithRecoveryCode(code: string) {
      const { email, password } = await deriveCredentials(code)

      // Whatever account is on this device is left behind rather than merged.
      // Merging two histories would mean deciding who found what, and there is
      // no honest answer to that — a haunt has one finder.
      await supabase.auth.signOut()

      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.user) {
        // Supabase cannot distinguish a wrong code from an unused one, and it
        // should not: telling them apart would confirm which codes are real.
        throw new DataError('not-found', "that code doesn't open anything", { cause: error })
      }
      return toSession(data.user)
    },

    async signOut() {
      await supabase.auth.signOut()
    },
  }
}
