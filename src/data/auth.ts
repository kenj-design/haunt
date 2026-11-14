/**
 * Accounts, kept separate from data.
 *
 * The mock backend has no accounts at all — it is a single imaginary person —
 * so `createAuthGateway()` returns `null` there and the app skips the whole
 * step. Anything that gates on a session has to cope with its absence.
 *
 * Supabase Auth accepts email or phone identifiers for password sign-in. The
 * app maps usernames to private .invalid email aliases so no email is needed.
 */

import { config } from '../config'

export interface AuthSession {
  userId: string
  username: string | null
  needsCredentials: boolean
}

export interface AuthGateway {
  /** The session on this device, or `null`. Never throws for "signed out". */
  currentSession(): Promise<AuthSession | null>

  createAccount(username: string, password: string): Promise<AuthSession>
  signInWithUsernamePassword(username: string, password: string): Promise<AuthSession>
  setCredentials(username: string, password: string, currentPassword?: string): Promise<AuthSession>

  /**
   * Supports accounts created before username/password sign-in.
   *
   * Whatever was on this device before is left behind, not merged — see
   * `supabaseAuthGateway.ts` for why merging is not on the table.
   */
  signInWithRecoveryCode(code: string): Promise<AuthSession>

  signOut(): Promise<void>
}

/**
 * Builds the gateway for the configured backend, or `null` if it has no accounts.
 *
 * `config` is imported statically on purpose: Vite inlines the environment at
 * build time, so a static read lets it fold this branch away entirely and leave
 * the Supabase client out of a mock build. A dynamic import here would defeat
 * that and ship a couple of hundred kilobytes nothing ever fetches.
 */
export async function createAuthGateway(): Promise<AuthGateway | null> {
  if (config.dataSource !== 'supabase') return null
  const { createSupabaseAuthGateway } = await import('./supabase/supabaseAuthGateway')
  return createSupabaseAuthGateway()
}
