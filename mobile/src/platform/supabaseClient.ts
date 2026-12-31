/** Stands in for the web app's `src/data/supabase/client.ts`. */

import { AppState } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { config, isSupabaseConfigured } from './config'

export const MEDIA_BUCKET = 'haunt-media'
export const SIGNED_URL_TTL_SECONDS = 60 * 60

let client: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient {
  if (client) return client
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase details are missing. Copy mobile/.env.example to mobile/.env.local.')
  }
  const created = createClient(config.supabase.url, config.supabase.anonKey, {
    auth: {
      // Named outright: with no `document`, the library would otherwise keep the
      // session in memory and sign everyone out whenever the app closes.
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  // Timers stop while an app is in the background, so refreshing follows it.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void created.auth.startAutoRefresh()
    else void created.auth.stopAutoRefresh()
  })
  client = created
  return created
}

/**
 * Drops whatever session is still on the phone.
 *
 * Without a connection the library reports that signing out failed and keeps the
 * session, so the next launch would walk straight back into the account.
 */
export function forgetSession(): void {
  const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
  for (const key of keys) if (key?.startsWith('sb-')) localStorage.removeItem(key)
}
