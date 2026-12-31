/** Stands in for the web app's `src/config.ts`, which reads Vite's environment. */

// Expo inlines these by exact name, so they can't be looked up dynamically.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''

/** Where an invitation leads: the web app, which works on any phone. */
export const webUrl = process.env.EXPO_PUBLIC_WEB_URL || 'https://haunt-alpha.vercel.app'

export const config = {
  dataSource: 'supabase',
  mock: { latencyMs: 0, failureRate: 0 },
  supabase: { url, anonKey },
} as const

export function isSupabaseConfigured(): boolean {
  return Boolean(url && anonKey)
}
