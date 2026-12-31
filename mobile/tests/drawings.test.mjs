import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import './resolve.mjs'
import { compile } from '../scripts/ink.mjs'

const { pose } = await import('../src/art/motion.ts')
const folder = new URL('../../src/art/drawn/', import.meta.url)
const files = (await readdir(folder)).filter((name) => name.endsWith('.svg'))
const flat = (marks) => marks.flatMap((mark) => [mark, ...flat(mark.k ?? [])])

test('every drawing keeps every mark, and how it moves', async () => {
  for (const file of files) {
    const svg = await readFile(new URL(file, folder), 'utf8')
    const marks = flat(compile(svg).marks)
    const shapes = svg.replace(/<defs>[\s\S]*?<\/defs>/g, '').match(/<(path|circle|ellipse)\b/g).length
    assert.equal(marks.filter(({ d }) => d).length, shapes, file)
    const traced = svg.match(/class="ink-trace/g)?.length ?? 0
    assert.equal(marks.filter(({ a }) => a?.some(([kind]) => kind === 'trace')).length, traced, file)
    // Nothing may be written as moving without something here to move it.
    for (const { a = [] } of marks) for (const move of a) assert.ok(move.slice(1).every(Number.isFinite), `${file} ${move}`)
  }
})

test('a drawing starts empty, is whole within seven seconds, and keeps moving', async () => {
  for (const file of files) {
    const marks = flat(compile(await readFile(new URL(file, folder), 'utf8')).marks)
    const drawn = marks.flatMap(({ a = [] }) => a).filter(([kind]) => ['trace', 'soak', 'fogIn', 'lightOn'].includes(kind))
    for (const move of drawn) {
      const [before, after] = [pose(move, 0, false), pose(move, 6600, false)]
      assert.equal(move[0] === 'trace' ? before.length : before.alpha, 0, `${file} ${move}`)
      assert.equal(move[0] === 'trace' ? after.length : after.alpha, 1, `${file} ${move}`)
    }
  }
})

test('a line shivers between three places, and holds still when asked', () => {
  const boil = ['boil', 1000, 0.2, -0.1, 480]
  const places = new Set([1000, 1170, 1330, 1480].map((t) => `${pose(boil, t, false).x} ${pose(boil, t, false).y}`))
  assert.equal(places.size, 3)
  assert.deepEqual(pose(boil, 1170, true), pose(boil, 0, false))
})
