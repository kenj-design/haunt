import assert from 'node:assert/strict'
import test from 'node:test'
import './resolve.mjs'

const { toDataErrorFrom } = await import('../../src/data/supabase/errors.ts')

Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
const read = (code, message) => {
  const { code: kind, message: words } = toDataErrorFrom({ code, message, details: '', hint: '', name: '' }, 'that didn’t work')
  return [kind, words]
}

test('the server’s own words reach the screen, and nobody else’s', () => {
  assert.deepEqual(read('42501', 'you are still about 150 m away'), ['not-permitted', 'you are still about 150 m away'])
  assert.deepEqual(read('23505', 'you have already asked them'), ['conflict', 'you have already asked them'])
  assert.deepEqual(read('23505', 'duplicate key value violates unique constraint "x"'), ['conflict', 'that didn’t work'])
  assert.deepEqual(read('42501', 'new row violates row-level security policy'), ['not-permitted', 'that didn’t work'])
  assert.deepEqual(read('57014', 'canceling statement due to statement timeout'), ['unknown', 'that didn’t work'])
  assert.deepEqual(read('PGRST116', 'JSON object requested, multiple (or no) rows returned'), ['not-found', 'that didn’t work'])
})

test('a session that is over is told apart from a broken rule', () => {
  for (const [code, message] of [
    ['PGRST301', 'JWT expired'],
    ['28000', 'not authenticated'],
    ['42501', 'permission denied for function arrive_at_haunt'],
  ]) assert.equal(read(code, message)[0], 'signed-out')
})

test('no connection is never taken for a refusal', () => {
  assert.equal(read('', 'TypeError: Network request failed')[0], 'network')
})
