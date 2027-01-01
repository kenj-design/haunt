import type { PostgrestError } from '@supabase/supabase-js'
import { DataError } from '../dataSource'

/** Each browser words a dead connection its own way; Safari's is "Load failed". */
export const NETWORK_FAILURE = /fetch|network|connection|load failed/i

/** What the RPCs raise on purpose, in words meant for whoever caused them. */
const OURS = new Set(['22023', '23505', '23514', '42501', '55000', 'P0001', 'P0002'])
/** Postgres says these itself under some of the same codes, and nobody should read them. */
const ITS_OWN_WORDS = /violates|permission denied/i

/**
 * Nobody is signed in as far as the server is concerned: the session ran out or
 * was ended elsewhere. `28000` is the RPCs' own check. Without a session a call
 * goes out as a stranger's, and strangers may not run these functions at all.
 */
const sessionOver = ({ code, message }: PostgrestError) =>
  code === '28000' ||
  code === 'PGRST301' ||
  code === 'PGRST303' ||
  (code === '42501' && /^permission denied for function/i.test(message))

/**
 * Postgres error codes, translated into something the UI can act on.
 *
 * The RPCs raise these deliberately — `42501` for a rule the caller broke,
 * `P0002` for something that isn't theirs to see. An RLS rejection also surfaces
 * as `42501`, which is the same answer from the app's point of view.
 */
export function toDataErrorFrom(error: PostgrestError | Error, fallback: string): DataError {
  if (!('code' in error)) {
    return new DataError('network', fallback, { cause: error })
  }
  if ((!error.code && NETWORK_FAILURE.test(error.message)) || !navigator.onLine) {
    return new DataError('network', fallback, { cause: error })
  }
  if (sessionOver(error)) {
    return new DataError('signed-out', 'you’ve been signed out. sign in again to carry on', { cause: error })
  }
  const message = OURS.has(error.code) && error.message && !ITS_OWN_WORDS.test(error.message) ? error.message : fallback
  switch (error.code) {
    case 'PGRST116': // no rows where exactly one was expected
    case 'P0002':
      return new DataError('not-found', message, { cause: error })
    case '42501': // insufficient privilege, including an RLS refusal
      return new DataError('not-permitted', message, { cause: error })
    case '23505': // unique violation
    case '23514': // check violation
      return new DataError('conflict', message, { cause: error })
    default:
      return new DataError('unknown', message, { cause: error })
  }
}
