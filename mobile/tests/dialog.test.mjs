import assert from 'node:assert/strict'
import test from 'node:test'
import { answer, hush, openWindow, say, showing, stay, topWindow } from '../src/dialog/say.ts'

test('one pop-up shows at a time, and a second waits its turn', () => {
  say({ title: 'first' })
  say({ title: 'second' })
  assert.equal(showing().title, 'first')
  answer(showing().id)
  assert.equal(showing().title, 'second')
  answer(showing().id)
  assert.equal(showing(), null)
})

test('a double tap answers once, and never the next question', () => {
  let times = 0
  say({ title: 'delete?' })
  say({ title: 'next' })
  const { id } = showing()
  answer(id, () => times++)
  answer(id, () => times++)
  assert.equal(times, 1)
  assert.equal(showing().title, 'next')
  hush()
})

test('an answer can ask something else', () => {
  say({ title: 'block?' })
  answer(showing().id, () => say({ title: 'that failed' }))
  assert.equal(showing().title, 'that failed')
  hush()
})

test('going away counts as staying, so nobody is left waiting', () => {
  let stayed = 0
  say({ title: 'a', onStay: () => stayed++ })
  say({ title: 'b', onStay: () => stayed++ })
  hush()
  assert.equal(stayed, 2)
  assert.equal(showing(), null)
})

test('the phone’s back button answers by changing nothing', () => {
  let stayed = 0
  assert.equal(stay(), false)
  say({ title: 'a', onStay: () => stayed++ })
  assert.equal(stay(), true)
  assert.equal(stayed, 1)
  assert.equal(showing(), null)
})

test('a page in a window of its own draws the pop-up, until it closes', () => {
  const [one, two] = [{}, {}]
  const closeOne = openWindow(one)
  const closeTwo = openWindow(two)
  assert.equal(topWindow(), two)
  closeOne()
  assert.equal(topWindow(), two)
  closeTwo()
  assert.equal(topWindow(), null)
})
