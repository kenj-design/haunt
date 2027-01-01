import { test } from 'node:test'
import assert from 'node:assert/strict'
import './resolve.mjs'

const { gather, mappable, nearbyList, tapped, zoomThroughTilt } = await import('../src/map/places.ts')
const { footprint, openingView, projectTo } = await import('../src/map/camera.ts')
const { metresPerPixel } = await import('@haunt/lib/geo')

const haunt = (over) => ({
  id: 'a', name: 'The steps', finderHandle: '@maya', audience: 'circle', retired: false,
  status: 'locked', visibility: 'friend', zone: { x: 0, y: 0, radiusM: 60, lat: 9.3, lng: 123.3 }, ...over,
})

test('the nearby list leaves strangers out and puts your own last', () => {
  const list = nearbyList([
    haunt({ id: 'mine', finderHandle: '@me' }),
    haunt({ id: 'stranger', visibility: 'fof' }),
    haunt({ id: 'friend' }),
  ], '@me', null)
  assert.deepEqual(list.map(({ id }) => id), ['friend', 'mine'])
})

test('the nearby list starts with the nearest, and ends with what has no position', () => {
  const at = (id, lat, over) => haunt({ id, zone: { x: 0, y: 0, radiusM: 60, lat, lng: lat && 123.3 }, ...over })
  const haunts = [at('lost'), at('far', 9.4), at('mine', 9.3, { finderHandle: '@me' }), at('lost too'), at('near', 9.301), at('middle', 9.28)]
  const order = (from) => nearbyList(haunts, '@me', from).map(({ id }) => id)
  assert.deepEqual(order({ lat: 9.3, lng: 123.3 }), ['near', 'middle', 'far', 'lost', 'lost too', 'mine'])
  // With no position yet, nothing is nearer than anything else.
  assert.deepEqual(order(null), ['lost', 'far', 'lost too', 'near', 'middle', 'mine'])
})

test('private, retired and unplaced haunts stay off the map', () => {
  const shown = mappable([
    haunt({ id: 'ok' }),
    haunt({ id: 'private', audience: 'self' }),
    haunt({ id: 'mine', audience: 'self', finderHandle: '@me' }),
    haunt({ id: 'gone', retired: true }),
    haunt({ id: 'nowhere', zone: { x: 1, y: 1, radiusM: 60 } }),
  ], '@me')
  assert.deepEqual(shown.map(({ id }) => id), ['ok', 'mine'])
})

const flat = { center: [123.3, 9.3], zoom: 15, bearing: 0, pitch: 0, width: 400, height: 800 }

test('fog matches the web map’s ground scale', () => {
  const box = footprint(flat, [9.3, 123.3], 60)
  const web = 120 / metresPerPixel(9.3, 16)
  assert.ok(Math.abs(box.width - web) < web * 0.01 && Math.abs(box.height - web) < web * 0.015)
  assert.deepEqual([box.x, box.y], [200, 400])
})

test('leaning the camera squashes fog, and more so further back', () => {
  const lean = { ...flat, pitch: 47 }
  const near = footprint(lean, [9.298, 123.3], 60)
  const far = footprint(lean, [9.305, 123.3], 60)
  assert.ok(near.height < near.width)
  assert.ok(far.width < near.width && far.y < near.y)
  assert.equal(projectTo(lean, 123.3, 8), null)
})

const at = (x, y, size = 40) => ({ x, y, width: size, height: size })

test('places gather when close, and hold on a little before parting', () => {
  const near = { a: at(0, 0), b: at(100, 0), c: at(400, 0) }
  assert.deepEqual(gather(near, []), [['a', 'b'], ['c']])
  const apart = { ...near, b: at(125, 0) }
  assert.deepEqual(gather(apart, [['a', 'b'], ['c']]), [['a', 'b'], ['c']])
  assert.deepEqual(gather(apart, []), [['a'], ['b'], ['c']])
})

test('a tap opens the nearest mark, or the fog it landed in', () => {
  const boxes = { a: at(100, 100), b: at(300, 100, 200) }
  const groups = [['a'], ['b']]
  assert.deepEqual(tapped([110, 100], groups, boxes), ['a'])
  assert.deepEqual(tapped([370, 100], groups, boxes), ['b'])
  assert.equal(tapped([100, 200], groups, boxes), null)
  assert.deepEqual(tapped([200, 100], [['a', 'b']], boxes), ['a', 'b'])
})

test('zoom is only corrected when the tilt changes', () => {
  assert.equal(zoomThroughTilt(15, 47, 47), 15)
  assert.ok(Math.abs(zoomThroughTilt(15, 0, 60) - 16) < 1e-9)
  assert.ok(Math.abs(zoomThroughTilt(15, 60, 0) - 14) < 1e-9)
})

test('opening a group keeps every place on screen, and never lands between them', () => {
  const lean = { ...flat, pitch: 47 }
  const near = [[9.3, 123.3], [9.3012, 123.3008], [9.299, 123.2992]]
  const open = openingView(lean, near, 18)
  assert.ok(open.zoom > lean.zoom + 0.5)
  for (const [lat, lng] of near) {
    const [x, y] = projectTo({ ...lean, ...open }, lng, lat)
    assert.ok(x > 0 && x < 400 && y > 0 && y < 800)
  }
  assert.equal(openingView(lean, [[9.3, 123.3], [9.3, 123.3]], 18).zoom, 17.25)
  assert.equal(openingView(lean, [[9.3, 123.3], [9.3, 123.3]], 15.2).zoom, 15.2)
  const strung = [[9.3, 123.28], [9.3, 123.3], [9.3, 123.321]]
  assert.deepEqual(openingView(lean, strung, 18), { center: [123.3, 9.3], zoom: 16 })
})

const { makeRoom, namesWithRoom } = await import('@haunt/lib/mapMarks')
const mark = (x, y, width = 130) => ({ x, y, width, height: width * 0.7 })

test('fog stops short of its neighbour, keeps its middle, and is never lost', () => {
  const marks = { a: mark(100, 200, 400), b: mark(240, 200, 400), far: mark(900, 900) }
  const made = makeRoom(marks, [['a'], ['b'], ['far']])
  assert.ok((made.a.width + made.b.width) / 2 <= 140 * 1.15 + 0.01)
  assert.deepEqual([made.a.x, made.a.y], [100, 200])
  assert.ok(Math.abs(made.a.height / made.a.width - 0.7) < 1e-9)
  assert.equal(made.far.width, 130)
  assert.equal(makeRoom({ a: mark(0, 0), b: mark(1, 0) }, [['a'], ['b']]).a.width.toFixed(3), '64.000')
  // Already smaller than that: left as it is, never grown.
  assert.equal(makeRoom({ a: mark(0, 0, 20), b: mark(1, 0, 20) }, [['a'], ['b']]).a.width, 20)
})

test('a name gives way to an earlier one, and to another mark', () => {
  const screen = { width: 400, longest: 190, below: () => 26 }
  const named = (...ids) => ids.map((id) => ({ id, name: 'Somewhere by the sea' }))
  const marks = { a: mark(150, 200), b: mark(270, 205), c: mark(200, 600) }
  assert.deepEqual(namesWithRoom(named('a', 'b', 'c'), marks, [['a'], ['b'], ['c']], screen), ['a', 'c'])
  assert.deepEqual(namesWithRoom(named('b', 'a'), marks, [['a'], ['b']], screen), ['b'])
  const under = { a: mark(150, 200), b: mark(150, 245) }
  assert.deepEqual(namesWithRoom(named('a', 'b'), under, [['a'], ['b']], screen), ['b'])
})
