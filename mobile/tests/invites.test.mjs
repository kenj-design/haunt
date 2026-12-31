import assert from 'node:assert/strict'
import { test } from 'node:test'
import './resolve.mjs'

const { hauntInviteLink, hauntAppLink, playStoreLink, readInviteCode } = await import('../../src/lib/hauntInvite.ts')
const { isFinal } = await import('../../src/lib/pendingInvite.ts')
const code = '0123456789abcdef0123456789abcdef'

test('an invite is found however it reaches the phone', () => {
  const link = hauntInviteLink('https://haunt.example', code)
  assert.equal(readInviteCode(link), code)
  assert.equal(readInviteCode(hauntAppLink(code)), code)
  assert.equal(readInviteCode(`I kept a place for you: Steps. ${link}`), code)
  assert.equal(readInviteCode(`${link}?fbclid=abc`), code)
  assert.equal(readInviteCode(link.toUpperCase()), code)
  assert.equal(readInviteCode(`/h/${code}/`), code)
})

test('the Play Store hands the same invite to the app', () => {
  const store = new URL(playStoreLink('https://play.google.com/store/apps/details?id=app.haunt.mobile', code))
  assert.equal(store.searchParams.get('id'), 'app.haunt.mobile')
  const referrer = store.searchParams.get('referrer')
  assert.equal(readInviteCode(referrer), code)
  assert.equal(readInviteCode(encodeURIComponent(referrer)), code)
})

test('anything else is not an invite', () => {
  for (const text of [null, '', 'https://haunt.example/?add=maya', `/h/${code}ff`, `/h/${code.slice(1)}`, 'utm_source=google-play&utm_medium=organic', code]) {
    assert.equal(readInviteCode(text), null, String(text))
  }
})

test('an invite is only let go of when the server says no', () => {
  assert.ok(isFinal('not-found') && isFinal('not-permitted') && isFinal('conflict'))
  assert.ok(!isFinal('network') && !isFinal('unknown') && !isFinal('signed-out'))
})
