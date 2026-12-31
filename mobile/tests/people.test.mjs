import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { cleanHandle, hasNews, inviteLink, whoCanGo } = await import('../src/people/rules.ts')

const friend = (handle) => ({ handle, vibes: [], mutualCount: 0 })

test('nobody already on the chain is offered the place again', () => {
  const haunt = { finderHandle: '@Maya', founders: ['@maya', '@jo'], lineage: [{ handle: '@tess' }] }
  const left = whoCanGo(haunt, ['@maya', '@jo', '@Tess', '@sam'].map(friend))
  assert.deepEqual(left.map(({ handle }) => handle), ['@sam'])
})

test('only what is waiting for you counts as news', () => {
  assert.equal(hasNews({ notificationsUnread: false, friendRequests: [{ handle: '@jo', direction: 'outgoing' }] }), false)
  assert.equal(hasNews({ notificationsUnread: false, friendRequests: [{ handle: '@jo', direction: 'incoming' }] }), true)
  assert.equal(hasNews({ notificationsUnread: true, friendRequests: [] }), true)
})

test('a pasted handle is tidied into one that can be asked for', () => {
  assert.equal(cleanHandle(' @Jo.Reyes '), 'jo.reyes')
  assert.equal(cleanHandle('x'.repeat(40)).length, 30)
})

test('an invitation carries the bare handle', () => {
  assert.equal(inviteLink('https://haunt.example', '@jo'), 'https://haunt.example/?add=jo')
})
