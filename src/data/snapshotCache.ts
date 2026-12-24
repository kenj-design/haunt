import type { AppSnapshot } from './dataSource'
import type { AuthSession } from './auth'

const DATABASE = 'haunt-offline-v1'
const STORE = 'snapshots'
let writes: Promise<void> = Promise.resolve()

function queueWrite(action: () => Promise<unknown>): Promise<void> {
  writes = writes.then(async () => { await action() })
  return writes
}

function openCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await openCache()
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = action(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onerror = () => { db.close(); reject(tx.error) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    })
  } catch {
    // Private browsing or storage limits must never prevent online use.
    return undefined
  }
}

export async function readSnapshot(account: string): Promise<AppSnapshot | undefined> {
  await writes
  return withStore('readonly', (store) => store.get(account))
}

export async function writeSnapshot(account: string, snapshot: AppSnapshot): Promise<void> {
  await queueWrite(() => withStore('readwrite', (store) => store.put(snapshot, account)))
}

export async function removeSnapshot(account: string): Promise<void> {
  await queueWrite(() => withStore('readwrite', (store) => store.delete(account)))
}

// The last account contains no token; it only selects that account's cached data offline.
export async function readCachedSession(): Promise<AuthSession | undefined> {
  await writes
  return withStore('readonly', (store) => store.get('__session__'))
}

export async function writeCachedSession(session: AuthSession): Promise<void> {
  await queueWrite(() => withStore('readwrite', (store) => store.put(session, '__session__')))
}

export async function removeCachedSession(): Promise<void> {
  await queueWrite(() => withStore('readwrite', (store) => store.delete('__session__')))
}
