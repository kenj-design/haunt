import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { begin, extend, finish, undo } = await import('../src/leave/strokes.ts')
const { RADIUS, framingZoom, metresApart, radiusAt, zoneWidth } = await import('../src/leave/zone.ts')

test('a tap leaves a dot that can be seen, even at the edge', () => {
  for (const x of [0.5, 1]) {
    const dot = finish(begin([], x, 0.5))
    assert.equal(dot.length, 2)
    assert.notEqual(dot[0].x, dot[1].x)
    assert.ok(dot[1].x <= 1)
  }
})

test('undo takes back one whole stroke', () => {
  const first = extend(begin([], 0.1, 0.1), 0.3, 0.3)
  const both = extend(begin(first, 0.6, 0.6), 0.9, 0.9)
  assert.deepEqual(undo(both), first)
  assert.deepEqual(undo(first), [])
  assert.deepEqual(undo([]), [])
})

test('a drawing keeps inside its box and under the limit', () => {
  let points = begin([], -3, 9)
  assert.deepEqual(points, [{ x: 0, y: 1, move: true }])
  for (let step = 0; step < 2000; step++) points = extend(points, step % 2, 0.5)
  assert.equal(finish(points).length, 512)
})

test('the slider covers its whole range in even steps', () => {
  assert.equal(radiusAt(-1), RADIUS.least)
  assert.equal(radiusAt(2), RADIUS.most)
  assert.equal(radiusAt(0.5) % RADIUS.step, 0)
})

test('an area is framed at the size asked for', () => {
  for (const lat of [0, 9.3, 60]) assert.ok(Math.abs(zoneWidth(150, lat, framingZoom(150, lat, 200)) - 200) < 0.01)
})

test('metresApart tells standing still from moving', () => {
  const here = { lat: 9.3, lng: 123.3 }
  assert.equal(metresApart(here, here), 0)
  assert.ok(Math.abs(metresApart(here, { lat: 9.301, lng: 123.3 }) - 111) < 1)
})
