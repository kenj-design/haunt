import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { createOutbox } = await import('../src/state/outbox.ts')
const { sendWaiting } = await import('../src/state/sendWaiting.ts')
const { sentences, PAGES, timing } = await import('../src/welcome/pages.ts')
const { DataError } = await import('../../src/data/dataSource.ts')

const ME = 'me'
function phone() {
  const kept = new Map()
  const shelf = new Map()
  const storage = { full: false, getItem: (key) => kept.get(key) ?? null, setItem(key, value) {
    if (this.full) throw new Error('disk is full')
    kept.set(key, value)
  } }
  const photos = {
    root: '/v1',
    keep: async (id, uris) => (shelf.set(id, uris), uris.map((_, index) => `${index}.jpg`)),
    find: (id, names) => names.map((name) => `${photos.root}/${id}/${name}`),
    forget: (id) => void shelf.delete(id),
  }
  return { storage, shelf, photos, box: createOutbox(storage, photos) }
}
const visit = (hauntId) => ({ kind: 'visit', hauntId })
const arrive = (hauntId) => ({ kind: 'arrive', hauntId, fix: null })
const drop = (hauntId) => ({ kind: 'drop', hauntId, draft: { name: 'far bench', photoUrls: ['file:///tmp/a.jpg'] } })
const snapshot = (haunts = [], more = {}) => ({ user: { handle: '@me' }, haunts, friends: [], keepsakes: [], friendRequests: [], missedVisitId: null, ...more })

test('changes come back in order, for the account that made them', async () => {
  const { box } = phone()
  await box.keep(ME, arrive('a'))
  await box.keep(ME, visit('a'))
  await box.keep('someone else', visit('b'))
  assert.deepEqual(box.all(ME).map(({ change }) => change.kind), ['arrive', 'visit'])
})

test('a waiting place finds its photos after the app has moved', async () => {
  const { box, photos, shelf } = phone()
  await box.keep(ME, drop('new'))
  photos.root = '/v2'
  const [item] = box.all(ME)
  assert.deepEqual(item.change.draft.photoUrls, [`/v2/${item.id}/0.jpg`])
  box.forget(ME, [item.id])
  assert.equal(shelf.size, 0)
  assert.deepEqual(box.all(ME), [])
})

test('a phone that will not keep it says so, and leaves no photos behind', async () => {
  const { box, storage, shelf } = phone()
  storage.full = true
  await assert.rejects(box.keep(ME, drop('new')))
  assert.equal(shelf.size, 0)
})

test('trying again takes the place of what was refused, and frees what followed', async () => {
  const { box } = phone()
  await box.keep(ME, arrive('a'))
  await box.keep(ME, visit('a'))
  box.refuse(ME, box.all(ME)[0].id, 'you are still about 40 m away')
  await box.keep(ME, arrive('a'))
  const items = box.all(ME)
  assert.deepEqual(items.map(({ change }) => change.kind), ['arrive', 'visit'])
  assert.equal(items[0].refused, undefined)
})

/** Runs the queue against a pretend server. */
async function run(box, source, fresh, ids = new Set(box.all(ME).map(({ id }) => id))) {
  const patches = []
  const ended = await sendWaiting({
    source, fresh, ids,
    waiting: () => box.all(ME),
    settle: (id, patch) => { box.forget(ME, [id]); patches.push(patch) },
    refuse: (id, why) => box.refuse(ME, id, why),
  })
  return { ended, patches }
}

test('what already landed is not sent again', async () => {
  const { box } = phone()
  await box.keep(ME, visit('a'))
  const source = { logVisit: () => assert.fail('sent twice') }
  const { ended } = await run(box, source, snapshot([{ id: 'a', status: 'visited' }]))
  assert.equal(ended, 'done')
  assert.equal(box.all(ME).length, 0)
})

test('losing the connection midway keeps the rest in order', async () => {
  const { box } = phone()
  await box.keep(ME, visit('a'))
  await box.keep(ME, visit('b'))
  const source = { logVisit: async (id) => {
    if (id === 'b') throw new DataError('network', 'gone')
    return { haunt: { id, status: 'visited' }, keepsake: null, user: {} }
  } }
  const { ended } = await run(box, source, snapshot([{ id: 'a', status: 'arrived' }, { id: 'b', status: 'arrived' }]))
  assert.equal(ended, 'offline')
  assert.deepEqual(box.all(ME).map(({ change }) => change.hauntId), ['b'])
})

test('a refused arrival holds its visit back, and other places still go', async () => {
  const { box } = phone()
  await box.keep(ME, arrive('a'))
  await box.keep(ME, visit('a'))
  await box.keep(ME, visit('b'))
  const sent = []
  const source = {
    arriveAtHaunt: async () => { throw new DataError('not-permitted', 'you are still about 40 m away') },
    logVisit: async (id) => (sent.push(id), { haunt: { id, status: 'visited' }, keepsake: null, user: {} }),
  }
  await run(box, source, snapshot([{ id: 'a', status: 'locked' }, { id: 'b', status: 'arrived' }]))
  assert.deepEqual(sent, ['b'])
  assert.deepEqual(box.all(ME).map(({ refused }) => refused), ['you are still about 40 m away', undefined])
})

test('a place for one person counts as visited though it has gone', async () => {
  const { box } = phone()
  await box.keep(ME, visit('a'))
  const source = {
    logVisit: async () => { throw new DataError('not-found', 'no haunt') },
    loadSnapshot: async () => snapshot([], { keepsakes: [{ id: 'k', hauntId: 'a' }] }),
  }
  await run(box, source, snapshot([{ id: 'a', status: 'arrived' }]))
  assert.equal(box.all(ME).length, 0)
})

test('something done after the server was asked waits for the next round', async () => {
  const { box } = phone()
  await box.keep(ME, visit('a'))
  const source = { logVisit: () => assert.fail('too soon to tell') }
  await run(box, source, snapshot([{ id: 'a', status: 'arrived' }]), new Set())
  assert.equal(box.all(ME).length, 1)
})

test('every sentence of the welcome is shown, once', () => {
  for (const { body } of PAGES) assert.equal(sentences(body).join(''), body)
  const at = timing(true, 3)
  assert.ok(at.title < at.body && at.body + 2 * at.gap < at.hint)
})
