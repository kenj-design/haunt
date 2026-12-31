/** Invites to one place, for someone who isn't on Haunt yet. The rules are in migration 0019. */
import type { SupabaseClient } from '@supabase/supabase-js'
import { DataError } from '../dataSource'
import { getSupabaseClient } from './client'
import { toDataErrorFrom } from './supabaseDataSource'

/** What a link says before anyone has signed in. `null` when there is nothing left to open. */
export type Invite = { from: string; name: string; note: string } | 'used' | null

type Row = { from_handle: string | null; haunt_name: string | null; note: string | null; used: boolean }

export function createSupabaseInvites(supabase: SupabaseClient = getSupabaseClient()) {
  async function call<T>(name: string, args: Record<string, unknown>, fallback: string): Promise<T> {
    const { data, error } = await supabase.rpc(name, args)
    // The function isn't there: the app is ahead of the database.
    if (error?.code === 'PGRST202') throw new DataError('unknown', 'this isn’t ready yet. try again another day', { cause: error })
    if (error) throw toDataErrorFrom(error, fallback)
    return data as T
  }

  return {
    /** Resolves with the code for the link. */
    make: (hauntId: string, note: string) => call<string>('make_invite', { p_haunt: hauntId, p_note: note }, "couldn't make that invite"),
    async read(code: string): Promise<Invite> {
      const [row] = await call<Row[]>('read_invite', { p_code: code }, "couldn't open that invite")
      if (!row) return null
      return row.used ? 'used' : { from: row.from_handle ?? '', name: row.haunt_name ?? '', note: row.note ?? '' }
    },
    /** Makes the place theirs, and resolves with its id. */
    accept: (code: string) => call<string>('accept_invite', { p_code: code }, "couldn't open that invite"),
  }
}
export type Invites = ReturnType<typeof createSupabaseInvites>
