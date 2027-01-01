import assert from 'node:assert/strict'
import test from 'node:test'
import './resolve.mjs'

const { createSessionStore } = await import('../src/platform/sessionStore.ts')
const shelf = (held = {}) => ({
  held,
  getItem: (key) => held[key] ?? null,
  setItem: (key, value) => void (held[key] = value),
  removeItem: (key) => void delete held[key],
})

test('a session from an older version moves over, and leaves the plain file', () => {
  const safe = shelf()
  const plain = shelf({ token: 'mika' })
  assert.equal(createSessionStore(safe, plain).getItem('token'), 'mika')
  assert.equal(plain.getItem('token'), null)
  assert.equal(createSessionStore(safe, plain).getItem('token'), 'mika')
})

test('a fresh install does not find the last owner still signed in', () => {
  const safe = shelf({ token: 'someone else' })
  const store = createSessionStore(safe, shelf())
  assert.equal(store.getItem('token'), null)
  store.setItem('token', 'mika')
  assert.equal(store.getItem('token'), 'mika')
})

test('signing out leaves nothing to read', () => {
  const safe = shelf()
  const store = createSessionStore(safe, shelf())
  store.setItem('token', 'mika')
  store.removeItem('token')
  assert.equal(store.getItem('token'), null)
  assert.equal(safe.held.token, '')
})
