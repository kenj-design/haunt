import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { opens, worthWatching } = await import('../src/alerts/rules.ts')

const haunt = (id, more = {}) => ({
  id, name: id, finderHandle: '@maya', status: 'locked', visibility: 'friend', audience: 'circle', lifespan: 'lasting', retired: false,
  zone: { x: 0, y: 0, radiusM: 60, lat: 9.3, lng: 123.3 }, ...more,
})
const at = (lat, radiusM = 60) => ({ zone: { x: 0, y: 0, radiusM, lat, lng: 123.3 } })

test('only watches places that are somewhere new to go', () => {
  const watched = worthWatching([
    haunt('new'),
    haunt('been', { status: 'visited' }),
    haunt('there', { status: 'arrived' }),
    haunt('mine', { finderHandle: '@me' }),
    haunt('gone', { retired: true }),
    haunt('nowhere', { zone: { x: 1, y: 1, radiusM: 60 } }),
  ], '@me', null)
  assert.deepEqual(watched.map(({ id }) => id), ['new'])
})

test('says nothing about a place nobody has let you into', () => {
  assert.deepEqual(worthWatching([haunt('???', { visibility: 'fof', finderHandle: '' })], '@me', null), [])
})

test('takes the twenty closest, none smaller than a phone can notice', () => {
  const many = Array.from({ length: 30 }, (_, index) => haunt(`p${index}`, at(9.3 + (30 - index) / 100, index === 29 ? 60 : 250)))
  const watched = worthWatching(many, '@me', { lat: 9.3, lng: 123.3 })
  assert.equal(watched.length, 20)
  assert.equal(watched[0].id, 'p29')
  assert.equal(watched[0].radiusM, 100)
  assert.equal(watched[1].radiusM, 250)
})

test('an alert opens what it was about, and junk opens nothing', () => {
  assert.deepEqual(opens({ kind: 'near', hauntId: 'a' }), { screen: 'Haunt', id: 'a' })
  assert.deepEqual(opens({ kind: 'visit', hauntId: 'a' }), { screen: 'Lineage', id: 'a' })
  assert.deepEqual(opens({ kind: 'friend' }), { screen: 'Profile' })
  for (const junk of [undefined, null, {}, { kind: 'near' }, { kind: 'near', hauntId: 4 }, { kind: 'x', hauntId: 'a' }]) assert.equal(opens(junk), null)
})
