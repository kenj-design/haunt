import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSnapshot, writeSnapshot, removeSnapshot, readCachedSession, writeCachedSession, removeCachedSession } from '../src/data/snapshotCache.ts'

function fakeIndexedDB() {
  const records = new Map()
  return {
    open() {
      const request = {}
      request.result = {
        createObjectStore() {},
        close() {},
        transaction() {
          const tx = {
            objectStore() {
              const finish = (value) => {
                const result = { result: value }
                queueMicrotask(() => tx.oncomplete?.())
                return result
              }
              return {
                get: (key) => finish(structuredClone(records.get(key))),
                put: (value, key) => { records.set(key, structuredClone(value)); return finish(key) },
                delete: (key) => { records.delete(key); return finish(undefined) },
              }
            },
          }
          return tx
        },
      }
      queueMicrotask(() => { request.onupgradeneeded?.(); request.onsuccess?.() })
      return request
    },
  }
}

test('snapshots stay scoped to their account and later writes win', async () => {
  globalThis.indexedDB = fakeIndexedDB()
  await Promise.all([
    writeSnapshot('account-a', { user: { handle: '@a' }, haunts: [1] }),
    writeSnapshot('account-a', { user: { handle: '@a' }, haunts: [1, 2] }),
    writeSnapshot('account-b', { user: { handle: '@b' }, haunts: [] }),
  ])
  assert.deepEqual((await readSnapshot('account-a')).haunts, [1, 2])
  assert.equal((await readSnapshot('account-b')).user.handle, '@b')
  await removeSnapshot('account-a')
  assert.equal(await readSnapshot('account-a'), undefined)
  assert.equal((await readSnapshot('account-b')).user.handle, '@b')
})

test('offline session selector is removable, and unavailable storage is harmless', async () => {
  globalThis.indexedDB = fakeIndexedDB()
  const session = { userId: 'account-a', username: 'a', needsCredentials: false }
  await writeCachedSession(session)
  assert.deepEqual(await readCachedSession(), session)
  await removeCachedSession()
  assert.equal(await readCachedSession(), undefined)
  delete globalThis.indexedDB
  assert.equal(await readSnapshot('account-a'), undefined)
  await writeSnapshot('account-a', {})
})
