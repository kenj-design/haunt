/**
 * Changes made without a connection, kept on the phone until they can be sent.
 *
 * The only record of something a person did, so a failed write here is thrown,
 * never swallowed. The web app's `src/data/outbox.ts` is its counterpart, and
 * decides (in `sortWaiting`) what may go and what has to wait.
 */
import type { Change } from '@haunt/data/changes'
import type { WaitingChange } from '@haunt/data/outbox'

/** Where a waiting place's photos live. The picker's own copies can vanish at any time. */
export interface PhotoShelf {
  keep(id: string, uris: string[]): Promise<string[]>
  /** Built afresh each time: the app's folder moves whenever it is updated. */
  find(id: string, names: string[]): string[]
  forget(id: string): void
}

type Stored = WaitingChange & { photos?: string[] }

const keyFor = (account: string) => `haunt-outbox-v1:${account}`

/** What a change is about, whatever its words: a retry may carry an edited note. */
export const subjectOf = (change: Change) =>
  [change.kind, 'hauntId' in change && change.hauntId, 'toHandle' in change && change.toHandle, 'handle' in change && change.handle].join(' ')

export function createOutbox(storage: Pick<Storage, 'getItem' | 'setItem'>, shelf: PhotoShelf) {
  const stored = (account: string): Stored[] => {
    try {
      return JSON.parse(storage.getItem(keyFor(account)) ?? '[]') as Stored[]
    } catch {
      return []
    }
  }
  const save = (account: string, items: Stored[]) => storage.setItem(keyFor(account), JSON.stringify(items))
  const revive = ({ photos, ...item }: Stored): WaitingChange =>
    item.change.kind === 'drop' && photos
      ? { ...item, change: { ...item.change, draft: { ...item.change.draft, photoUrls: shelf.find(item.id, photos) } } }
      : item

  return {
    /** This account's changes, oldest first. */
    all: (account: string) => stored(account).map(revive),

    /** Doing the same thing again takes the place of the first try, in its turn. */
    async keep(account: string, change: Change): Promise<void> {
      const id = crypto.randomUUID()
      const item: Stored = { id, account, madeAt: Date.now(), change }
      if (change.kind === 'drop') {
        item.photos = await shelf.keep(id, change.draft.photoUrls)
        item.change = { ...change, draft: { ...change.draft, photoUrls: [] } }
      }
      const items = stored(account)
      const earlier = items.findIndex((other) => subjectOf(other.change) === subjectOf(change))
      if (earlier >= 0) {
        shelf.forget(items[earlier].id)
        items[earlier] = item
      } else items.push(item)
      try {
        save(account, items)
      } catch (cause) {
        shelf.forget(id)
        throw cause
      }
    },

    forget(account: string, ids: string[]) {
      save(account, stored(account).filter(({ id }) => !ids.includes(id)))
      ids.forEach((id) => shelf.forget(id))
    },

    /** Records why the server said no, or clears it so the change is tried again. */
    refuse(account: string, id: string, reason: string | undefined) {
      save(account, stored(account).map((item) => (item.id === id ? { ...item, refused: reason } : item)))
    },
  }
}
export type Outbox = ReturnType<typeof createOutbox>
