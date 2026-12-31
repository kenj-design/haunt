/** Why Haunt exists, one small ghost at a time, and when each part arrives. */
import type * as art from '../art/welcome'
import type { Lean } from './InkArt'

export const PAGES: { art?: keyof typeof art; tilt?: number; lean?: Lean; title: string; body: string }[] = [
  { title: 'Some places keep a little of you.', body: 'This is about those.' },
  {
    art: 'wall',
    tilt: -1.4,
    title: 'Every town you’ve lived in is haunted.',
    body: 'Not by anything frightening. By you. The wall you all sat on every summer — walk past it now and you are all still there, sitting on it.',
  },
  {
    art: 'window',
    tilt: 1.6,
    title: 'A light on in her window.',
    body: 'Years after she moved away. You still look up every time you pass by.',
  },
  {
    art: 'boulevard',
    tilt: -1.4,
    title: 'The boulevard after school.',
    body: 'Uniform still on, walking by the sea until the lamps came on. There’s sea everywhere you go now. It just isn’t that one.',
  },
  {
    art: 'leaving',
    tilt: -1.2,
    title: 'Then you leave.',
    body: 'And it’s strange. Too many ghosts back there, and not enough anywhere else.',
  },
  {
    art: 'carving',
    // The heart someone cut into it.
    lean: { x: 77.5, y: 99, scale: 2.7 },
    tilt: 1.5,
    title: 'A haunting doesn’t have to be sad.',
    body: 'It’s proof you were here. A mark you left on the world, however small — and somebody, somewhere, who would know it when they saw it.',
  },
]

/** A paragraph's sentences, so they can arrive one at a time. */
export const sentences = (text: string) => text.match(/[^.!?]+[.!?]+[’”]?\s*/g) ?? [text]

/** In ms. Slow on purpose: this is the part people should feel. */
export function timing(hasArt: boolean, count: number) {
  const title = hasArt ? 1500 : 500
  const body = title + 1100
  const gap = 1000
  return { title, body, gap, hint: body + count * gap + 600 }
}
