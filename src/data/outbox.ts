/**
 * Changes made without a connection, kept on the phone until they can be sent.
 *
 * Apart from the snapshot cache on purpose. That one is a copy and may be lost
 * without harm; this holds the only record of something a person did, so a
 * failed write here is reported instead of swallowed.
 */

import type { Change } from './changes'

const DATABASE = 'haunt-outbox-v1'
const STORE = 'changes'

export interface WaitingChange {
  id: string
  account: string
  /** When it was made. Changes are sent in this order. */
  madeAt: number
  change: Change
  /** Why the server refused it. Unset while it is simply waiting its turn. */
  refused?: string
}

/** Object URLs die with the page, so a drop's photos are stored as themselves. */
type StoredChange = WaitingChange & { photos?: Blob[] }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = action(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** One set of object URLs per drop, reused so its pictures don't flicker. */
const photoUrls = new Map<string, string[]>()

function revive({ photos, ...waiting }: StoredChange): WaitingChange {
  if (waiting.change.kind !== 'drop' || !photos) return waiting
  let urls = photoUrls.get(waiting.id)
  if (!urls) {
    urls = photos.map((photo) => URL.createObjectURL(photo))
    photoUrls.set(waiting.id, urls)
  }
  return {
    ...waiting,
    change: { ...waiting.change, draft: { ...waiting.change.draft, photoUrls: urls } },
  }
}

/** Throws if the phone will not keep it: the caller has to say so. */
export async function keepChange(account: string, change: Change): Promise<WaitingChange> {
  const stored: StoredChange = {
    id: crypto.randomUUID(),
    account,
    madeAt: Date.now(),
    change,
  }
  if (change.kind === 'drop') {
    stored.photos = await Promise.all(
      change.draft.photoUrls.map((url) => fetch(url).then((response) => response.blob())),
    )
    stored.change = { ...change, draft: { ...change.draft, photoUrls: [] } }
  }
  await run('readwrite', (store) => store.put(stored))
  return revive(stored)
}

/** This account's changes, oldest first. Unreadable storage reads as none. */
export async function waitingChanges(account: string): Promise<WaitingChange[]> {
  try {
    const all = (await run('readonly', (store) => store.getAll())) as StoredChange[]
    return all
      .filter((item) => item.account === account)
      .sort((a, b) => a.madeAt - b.madeAt)
      .map(revive)
  } catch {
    return []
  }
}

export async function forgetChange(id: string): Promise<void> {
  await run('readwrite', (store) => store.delete(id))
  photoUrls.get(id)?.forEach((url) => URL.revokeObjectURL(url))
  photoUrls.delete(id)
}

/** Records a refusal, or clears one so the change is tried again. */
export async function markRefused(id: string, reason: string | undefined): Promise<void> {
  const stored = (await run('readonly', (store) => store.get(id))) as StoredChange | undefined
  if (stored) await run('readwrite', (store) => store.put({ ...stored, refused: reason }))
}

/**
 * Splits the list into what can go and what cannot.
 *
 * A visit logged after an arrival the server refused, or a pass of a place that
 * was never created, has nothing to stand on. Those are held with the change
 * they followed, and leave with it.
 */
export function sortWaiting(waiting: WaitingChange[]): {
  ready: WaitingChange[]
  refused: WaitingChange[]
  held: WaitingChange[]
} {
  const ready: WaitingChange[] = []
  const refused: WaitingChange[] = []
  const held: WaitingChange[] = []
  const stuck = new Set<string>()
  for (const item of waiting) {
    const hauntId = 'hauntId' in item.change ? item.change.hauntId : null
    if (hauntId && stuck.has(hauntId)) held.push(item)
    else if (item.refused !== undefined) {
      refused.push(item)
      if (hauntId && ['drop', 'arrive', 'visit'].includes(item.change.kind)) stuck.add(hauntId)
    } else ready.push(item)
  }
  return { ready, refused, held }
}
