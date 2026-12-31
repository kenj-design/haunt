import { alreadyLanded, isQuiet, sendChange } from '@haunt/data/changes'
import type { Patch } from '@haunt/data/changes'
import { toDataError } from '@haunt/data/dataSource'
import type { AppSnapshot, HauntDataSource } from '@haunt/data/dataSource'
import { sortWaiting } from '@haunt/data/outbox'
import type { WaitingChange } from '@haunt/data/outbox'

/**
 * Sends what is waiting, oldest first.
 *
 * `fresh` is the server's state read after everything in `ids` was made, which is
 * what lets a change that landed before its answer got lost be recognised rather
 * than sent twice. Anything newer is left for the next round.
 */
export async function sendWaiting({ source, fresh, ids, waiting, settle, refuse }: {
  source: HauntDataSource
  fresh: AppSnapshot
  ids: Set<string>
  /** Asked again each time. Null once somebody else is signed in. */
  waiting: () => WaitingChange[] | null
  settle: (id: string, patch?: Patch) => void
  refuse: (id: string, why: string) => void
}): Promise<'done' | 'offline' | 'signed-out'> {
  let server = fresh
  for (;;) {
    const next = sortWaiting(waiting() ?? []).ready.find(({ id }) => ids.has(id))
    if (!next) return 'done'
    const { change, id } = next
    if (alreadyLanded(change, server)) {
      settle(id)
      continue
    }
    try {
      const { patch } = await sendChange(source, change)
      if (!waiting()) return 'done'
      server = { ...server, ...patch(server) }
      settle(id, patch)
    } catch (cause) {
      let failure = toDataError(cause, 'couldn’t send that')
      if (change.kind === 'visit' && failure.code === 'not-found') {
        // A place meant for one person is gone the moment their visit is saved,
        // so reading it back fails even though the visit counted.
        try {
          server = await source.loadSnapshot()
        } catch (again) {
          failure = toDataError(again, 'couldn’t send that')
        }
        if (waiting() && alreadyLanded(change, server)) {
          const seen = server
          settle(id, () => seen)
          continue
        }
      }
      if (!waiting()) return 'done'
      if (failure.code === 'network') return 'offline'
      if (failure.code === 'signed-out') return 'signed-out'
      if (isQuiet(change)) settle(id)
      else {
        const gone = failure.code === 'not-found' && (change.kind === 'arrive' || change.kind === 'visit')
        refuse(id, gone ? 'that place isn’t there any more' : failure.message)
      }
    }
  }
}
