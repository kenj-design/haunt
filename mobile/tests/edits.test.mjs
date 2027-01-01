import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { editMinutesLeft } = await import('../../src/domain/haunt.ts')
const { alreadyLanded, showChange } = await import('../../src/data/changes.ts')
const { createOutbox } = await import('../src/state/outbox.ts')
const { sendWaiting } = await import('../src/state/sendWaiting.ts')

const left = '2027-01-01T12:00:00.000Z'
const after = (minutes) => editMinutesLeft({ leftAt: left }, new Date(left).getTime() + minutes * 60_000)

test('a place just left can be changed for thirty minutes', () => {
  assert.equal(after(0), 30)
  assert.equal(after(12.5), 18)
  assert.equal(after(29.5), 1)
  assert.equal(after(30), 0)
  assert.equal(after(5_000), 0)
  assert.equal(after(-10), 30) // a phone with a slow clock
  assert.equal(editMinutesLeft({}), 0)
})

const edit = { kind: 'edit', hauntId: 'a', name: ' far bench ', note: 'sit left ' }
const snapshot = (haunts) => ({ user: { handle: '@me' }, haunts, friends: [], keepsakes: [], friendRequests: [], missedVisitId: null })

test('a change shows at once, and is known once the server has it', () => {
  const before = snapshot([{ id: 'a', name: 'bench', arrivalNote: '', arrivalNoteKind: null }])
  assert.equal(alreadyLanded(edit, before), false)
  const shown = { ...before, ...showChange(edit, before) }
  assert.deepEqual(shown.haunts[0], { id: 'a', name: 'far bench', arrivalNote: 'sit left', arrivalNoteKind: 'text' })
  assert.equal(alreadyLanded(edit, shown), true)
  const emptied = showChange({ ...edit, note: ' ' }, shown).haunts[0]
  assert.equal(emptied.arrivalNoteKind, null)
})

test('a place left and then changed offline goes out in that order, with the last words', async () => {
  const kept = new Map()
  const box = createOutbox(
    { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) },
    { keep: async () => [], find: () => [], forget: () => undefined },
  )
  await box.keep('me', { kind: 'drop', hauntId: 'a', draft: { name: 'bench', arrivalNote: '', photoUrls: [] } })
  await box.keep('me', { ...edit, note: 'first try' })
  await box.keep('me', edit)
  const sent = []
  const haunt = { id: 'a', name: 'bench', arrivalNote: '' }
  await sendWaiting({
    source: {
      dropHaunt: async () => (sent.push('drop'), { haunt, user: {} }),
      editHaunt: async (id, name, note) => (sent.push(note), { ...haunt, name, arrivalNote: note }),
    },
    fresh: snapshot([]),
    ids: new Set(box.all('me').map(({ id }) => id)),
    waiting: () => box.all('me'),
    settle: (id) => box.forget('me', [id]),
    refuse: (_, why) => assert.fail(why),
  })
  assert.deepEqual(sent, ['drop', 'sit left '])
  assert.deepEqual(box.all('me'), [])
})
