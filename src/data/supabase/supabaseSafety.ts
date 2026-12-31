/**
 * Blocking, reporting, push addresses and deleting an account.
 *
 * Apart from `HauntDataSource` because none of it is part of the map: only the
 * phone app offers these so far, and the rules themselves are in migrations 0017
 * and 0018. What a block hides, the server hides from every client.
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import { DataError } from '../dataSource'
import { getSupabaseClient, MEDIA_BUCKET } from './client'
import { toDataErrorFrom } from './supabaseDataSource'

/** As the `reports` table spells them. */
export type ReportReason = 'hurtful' | 'sexual' | 'child' | 'danger' | 'private' | 'spam' | 'other'
export type ReportSubject = { hauntId: string } | { handle: string }

/** The most storage lists or removes at once. */
const PAGE = 100

export function createSupabaseSafety(supabase: SupabaseClient = getSupabaseClient()) {
  async function call<T>(name: string, args: Record<string, unknown>, fallback: string): Promise<T> {
    const { data, error }: { data: unknown; error: PostgrestError | null } = await supabase.rpc(name, args)
    // The function isn't there: the app is ahead of the database.
    if (error?.code === 'PGRST202') throw new DataError('unknown', 'this isn’t ready yet. try again another day', { cause: error })
    if (error) throw toDataErrorFrom(error, fallback)
    return data as T
  }

  /** Empties the caller's photo folder, which holds one folder for each place. */
  async function removePhotos(userId: string): Promise<void> {
    const files = supabase.storage.from(MEDIA_BUCKET)
    const list = async (folder: string) => {
      const { data, error } = await files.list(folder, { limit: PAGE })
      if (error) throw toDataErrorFrom(error, "couldn't remove your photos")
      return data
    }
    // Always from the top: what was listed before is gone by now. A round that
    // removes nothing means the rest can't be, and must not spin forever.
    for (;;) {
      const paths: string[] = []
      for (const { name } of await list(userId)) {
        for (const file of await list(`${userId}/${name}`)) paths.push(`${userId}/${name}/${file.name}`)
        if (paths.length >= PAGE) break
      }
      if (paths.length === 0) return
      const { data, error } = await files.remove(paths)
      if (error) throw toDataErrorFrom(error, "couldn't remove your photos")
      if (data.length === 0) throw new DataError('unknown', "couldn't remove your photos")
    }
  }

  return {
    block: (handle: string) => call<void>('block_person', { p_handle: handle }, "couldn't block them"),
    unblock: (handle: string) => call<void>('unblock_person', { p_handle: handle }, "couldn't unblock them"),
    /** Only the ones this person blocked. Nobody can learn who blocked them. */
    blocked: async () =>
      (await call<{ handle: string }[]>('blocked_people', {}, "couldn't read who you blocked")).map(({ handle }) => handle),

    report: (subject: ReportSubject, reason: ReportReason, details: string) =>
      'hauntId' in subject
        ? call<void>('report_haunt', { p_haunt: subject.hauntId, p_reason: reason, p_details: details }, "couldn't send that report")
        : call<void>('report_person', { p_handle: subject.handle, p_reason: reason, p_details: details }, "couldn't send that report"),

    savePushToken: (token: string) => call<void>('save_push_token', { p_token: token }, "couldn't turn that on"),
    forgetPushToken: (token: string) => call<void>('forget_push_token', { p_token: token }, "couldn't turn that off"),

    /** Everything, for good: photos first, since only their owner may remove them. */
    async deleteAccount(userId: string): Promise<void> {
      const fallback = "couldn't delete your account"
      // Checks the server can do it while the photos are still there.
      await call<void>('delete_account', { p_really: false }, fallback)
      await removePhotos(userId)
      try {
        await call<void>('delete_account', { p_really: true }, fallback)
      } catch (cause) {
        // The answer may have been lost after the account had already gone.
        const { error } = await supabase.auth.getUser()
        if (error?.code !== 'user_not_found' && error?.code !== 'session_not_found') throw cause
      }
    },
  }
}
export type Safety = ReturnType<typeof createSupabaseSafety>
