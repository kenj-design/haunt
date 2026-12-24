import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Through Vite because these modules import each other the way the app does.
let vite, changes, outbox, fixtures, mock
before(async () => {
  vite = await createServer({
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  changes = await vite.ssrLoadModule('/src/data/changes.ts')
  outbox = await vite.ssrLoadModule('/src/data/outbox.ts')
  fixtures = await vite.ssrLoadModule('/src/data/fixtures.ts')
  mock = await vite.ssrLoadModule('/src/data/mockDataSource.ts')
})
after(() => vite.close())

const server = () =>
  structuredClone({
    user: fixtures.seedUser,
    friends: fixtures.seedFriends,
    haunts: fixtures.seedHaunts,
    keepsakes: fixtures.seedKeepsakes,
    notifications: fixtures.seedNotifications,
    friendRequests: fixtures.seedFriendRequests,
    missedVisitId: null,
    onboarded: true,
    notificationsUnread: true,
  })

const draft = {
  name: 'far bench', vibeTags: [], bestTimeTags: [], arrivalNote: 'hi', arrivalNoteKind: 'text',
  zone: { x: 1, y: 1, radiusM: 150, lat: 9.3, lng: 123.3 }, lifespan: 'lasting', audience: 'circle',
  photoGradient: '', photoUrls: [], foundedWith: [],
}

/** One of every kind of change, against the fixtures. */
function everyChange(snapshot) {
  const locked = snapshot.haunts.find((h) => h.status === 'locked' && h.visibility === 'friend')
  const visited = snapshot.haunts.find((h) => h.status === 'visited')
  const incoming = snapshot.friendRequests.find((r) => r.direction === 'incoming')
  return [
    { kind: 'arrive', hauntId: locked.id, fix: null },
    { kind: 'visit', hauntId: locked.id },
    { kind: 'drop', hauntId: 'new-one', draft },
    { kind: 'share', hauntId: visited.id, story: ' a story long enough to keep ' },
    { kind: 'pass', hauntId: visited.id, toHandle: snapshot.friends[0].handle, note: 'go slowly' },
    { kind: 'ask', handle: 'someone.new' },
    { kind: 'accept', handle: incoming.handle },
    { kind: 'read' },
  ]
}

test('every change is recognised once it has landed, and not before', async () => {
  for (const [index, change] of everyChange(server()).entries()) {
    const source = mock.createMockDataSource({ persist: false, latencyMs: 0, failureRate: 0 })
    let snapshot = { ...(await source.loadSnapshot()), onboarded: true }
    assert.equal(changes.alreadyLanded(change, snapshot), false, `${change.kind} before`)
    const { patch } = await changes.sendChange(source, change)
    snapshot = { ...snapshot, ...patch(snapshot) }
    assert.equal(changes.alreadyLanded(change, snapshot), true, `${change.kind} after (${index})`)
    assert.equal(
      changes.alreadyLanded(change, await source.loadSnapshot()), true, `${change.kind} on reload`,
    )
  }
})

test('a waiting change looks the way it will once sent', () => {
  const base = server()
  for (const change of everyChange(base)) {
    const shown = { ...base, ...changes.showChange(change, base) }
    assert.equal(changes.alreadyLanded(change, shown), true, change.kind)
    // Laying the same change over a server that has it must not count it twice.
    if (change.kind === 'drop' || change.kind === 'visit') {
      assert.deepEqual(changes.showChange(change, shown), {}, change.kind)
    }
  }
})

test('the same place passed to two people is two passes', () => {
  const base = server()
  const haunt = base.haunts.find((h) => h.status === 'visited')
  const pass = (toHandle) => ({ kind: 'pass', hauntId: haunt.id, toHandle, note: 'same note' })
  const shown = { ...base, ...changes.showChange(pass('@maya'), base) }
  assert.equal(changes.alreadyLanded(pass('@maya'), shown), true)
  assert.equal(changes.alreadyLanded(pass('@aya'), shown), false)
})

test('a refusal holds back only what depended on it', () => {
  const item = (id, change, refused) => ({ id, account: 'a', madeAt: 0, change, refused })
  const sorted = outbox.sortWaiting([
    item('1', { kind: 'arrive', hauntId: 'x', fix: null }, 'too far'),
    item('2', { kind: 'visit', hauntId: 'x' }),
    item('3', { kind: 'visit', hauntId: 'y' }),
    item('4', { kind: 'ask', handle: '@z' }, 'no one by that name'),
    item('5', { kind: 'read' }),
  ])
  const ids = (list) => list.map(({ id }) => id)
  assert.deepEqual(ids(sorted.ready), ['3', '5'])
  assert.deepEqual(ids(sorted.refused), ['1', '4'])
  assert.deepEqual(ids(sorted.held), ['2'])
})
