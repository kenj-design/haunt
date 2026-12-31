/** Turns the drawings `scripts/build-art.mjs` wrote down into things Skia can draw. */
import { BlendMode, FillType, PaintStyle, Skia, StrokeCap, StrokeJoin, TileMode } from '@shopify/react-native-skia'
import type { SkCanvas, SkPaint, SkPath, SkRect } from '@shopify/react-native-skia'
import { pose } from './motion'
import type { Motion } from './motion'

type Gradient = { x: number; y: number; r: number; stops: [offset: number, color: string, opacity: number][] }
type Step = [kind: 'translate' | 'rotate', ...numbers: number[]]
/** One line or shape, or a group of them. */
type Mark = {
  /** Movements, outermost first. */
  a?: Motion[]
  /** Where it stands before it moves. */
  t?: Step[]
  o?: number
  /** Fades the group's edges. */
  m?: Gradient
  k?: Mark[]
  d?: string
  f?: string | Gradient
  s?: string
  w?: number
  c?: 1
  j?: 1
  e?: 1
  h?: number[]
}

/** The marks laid end to end: a group is an op that says where it finishes. */
type Op = {
  moves: Motion[]
  steps: Step[]
  opacity: number
  /** The middle of it, for anything that grows or turns about itself. */
  cx: number
  cy: number
  path: SkPath | null
  fill: SkPaint | null
  stroke: SkPaint | null
  /** Groups only: the op after its last. */
  end: number
  /** Overlapping marks fade as one, which takes a layer. */
  layer: SkPaint | null
  mask: SkPaint | null
  /** Hatching is drawn stroke by stroke, then kept as one line from here on. */
  whole: { path: SkPath; from: number; stroke: SkPaint } | null
}
export type Drawing = { box: number[]; bounds: SkRect; ops: Op[] }

const NOTHING: Omit<Op, 'moves' | 'steps' | 'opacity' | 'end'> = { cx: 0, cy: 0, path: null, fill: null, stroke: null, layer: null, mask: null, whole: null }

function paintOf(color: string | Gradient, over: SkRect) {
  const paint = Skia.Paint()
  paint.setAntiAlias(true)
  if (typeof color === 'string') {
    paint.setColor(Skia.Color(color))
    return paint
  }
  const colors = color.stops.map(([, value, opacity]) => {
    const [red, green, blue] = Skia.Color(value)
    return Float32Array.of(red, green, blue, opacity)
  })
  // Drawn as a unit circle and stretched, as an SVG gradient is to its shape.
  const stretch = Skia.Matrix().translate(over.x, over.y).scale(over.width, over.height)
  paint.setShader(Skia.Shader.MakeRadialGradient({ x: color.x, y: color.y }, color.r, colors, color.stops.map(([offset]) => offset), TileMode.Clamp, stretch))
  return paint
}

function lay(marks: Mark[], ops: Op[], page: SkRect) {
  for (const mark of marks) {
    const op: Op = { ...NOTHING, moves: mark.a ?? [], steps: mark.t ?? [], opacity: mark.o ?? 1, end: 0 }
    const place = ops.push(op)
    if (mark.k) {
      lay(mark.k, ops, page)
      const within = ops.slice(place)
      const middle = within.find(({ path }) => path)
      op.cx = middle?.cx ?? 0
      op.cy = middle?.cy ?? 0
      const strokes = mark.k.every(({ a, d, f, h, t, o }) => d && !f && !h && !t && o === undefined && a?.length === 1 && a[0][0] === 'trace')
        && new Set(mark.k.map(({ s, w }) => `${s} ${w}`)).size === 1
      const path = strokes && Skia.Path.MakeFromSVGString(mark.k.map(({ d }) => d).join(''))
      if (path) op.whole = { path, from: Math.max(...mark.k.map(({ a }) => a![0][1] + a![0][2])), stroke: within[0].stroke! }
      else if (mark.k.length > 1) op.layer = Skia.Paint()
      if (mark.m) {
        op.layer = Skia.Paint()
        op.mask = paintOf(mark.m, page)
        op.mask.setBlendMode(BlendMode.DstIn)
      }
      op.end = ops.length
      continue
    }
    const read = Skia.Path.MakeFromSVGString(mark.d!)
    if (!read) continue
    const path = mark.e ? Skia.PathBuilder.MakeFromPath(read).setFillType(FillType.EvenOdd).build() : read
    const over = path.getBounds()
    op.path = path
    op.cx = over.x + over.width / 2
    op.cy = over.y + over.height / 2
    if (mark.f) op.fill = paintOf(mark.f, over)
    if (mark.s) {
      op.stroke = paintOf(mark.s, over)
      op.stroke.setStyle(PaintStyle.Stroke)
      op.stroke.setStrokeWidth(mark.w ?? 1)
      if (mark.c) op.stroke.setStrokeCap(StrokeCap.Round)
      if (mark.j) op.stroke.setStrokeJoin(StrokeJoin.Round)
      if (mark.h) op.stroke.setPathEffect(Skia.PathEffect.MakeDash(mark.h))
    }
  }
  return ops
}

const prepared = new Map<string, Drawing>()

/** Once for each drawing: a page that comes back shouldn't build its picture again. */
export function prepare(art: string): Drawing {
  const before = prepared.get(art)
  if (before) return before
  const { box, marks } = JSON.parse(art) as { box: number[]; marks: Mark[] }
  const page = Skia.XYWHRect(box[0], box[1], box[2], box[3])
  // Some things reach past the edge: a glow, a swinging frame, a falling star.
  const spare = box[2] * BLEED
  const drawing = { box, bounds: Skia.XYWHRect(box[0] - spare, box[1] - spare, box[2] + spare * 2, box[3] + spare * 2), ops: lay(marks, [], page) }
  prepared.set(art, drawing)
  return drawing
}
/** How far past its box a drawing may go, as part of its width. */
export const BLEED = 0.14

/** The whole drawing as it is `t` ms in. */
export function draw(canvas: SkCanvas, { ops, bounds }: Drawing, t: number, still: boolean) {
  'worklet'
  const ends: { at: number; op: Op; alpha: number }[] = []
  let alpha = 1
  let index = 0
  while (index < ops.length || ends.length) {
    const last = ends[ends.length - 1]
    if (last && index >= last.at) {
      // Past the page as well, where a zoomed drawing still has to fade.
      if (last.op.mask) canvas.drawRect(bounds, last.op.mask)
      if (last.op.layer) canvas.restore()
      canvas.restore()
      alpha = last.alpha
      ends.pop()
      continue
    }
    const op = ops[index]
    const group = op.end > 0
    const next = group ? op.end : index + 1
    let own = op.opacity
    let length = 1
    canvas.save()
    for (const [kind, a = 0, b = 0, c = 0] of op.steps) {
      if (kind === 'translate') canvas.translate(a, b)
      else canvas.rotate(a, b, c)
    }
    for (const move of op.moves) {
      const at = pose(move, t, still)
      own *= at.alpha
      length = Math.min(length, at.length)
      if (at.x || at.y) canvas.translate(at.x, at.y)
      if (at.turn) canvas.rotate(at.turn, move[0] === 'sway' ? move[3] ?? 0 : op.cx, move[0] === 'sway' ? move[4] ?? 0 : op.cy)
      if (at.scale !== 1) {
        // The zoom is measured from the corner of the page, and light from its own middle.
        const cx = move[0] === 'zoom' ? 0 : op.cx
        const cy = move[0] === 'zoom' ? 0 : op.cy
        canvas.translate(cx, cy)
        canvas.scale(at.scale, at.scale)
        canvas.translate(-cx, -cy)
      }
    }
    if (own <= 0.003 || length <= 0) {
      canvas.restore()
      index = next
      continue
    }
    if (group) {
      if (op.whole && (still || t >= op.whole.from)) {
        op.whole.stroke.setAlphaf(alpha * own)
        canvas.drawPath(op.whole.path, op.whole.stroke)
        canvas.restore()
        index = next
        continue
      }
      const layered = op.layer !== null && (op.mask !== null || alpha * own < 0.997)
      // A layer that isn't needed is still a save, so the way out is the same.
      if (layered) {
        op.layer!.setAlphaf(alpha * own)
        canvas.saveLayer(op.layer!, bounds)
      } else if (op.layer) {
        canvas.save()
      }
      ends.push({ at: op.end, op, alpha })
      alpha = layered ? 1 : alpha * own
      index += 1
      continue
    }
    if (op.path) {
      const path = length < 1 ? Skia.Path.Trim(op.path, 0, length, false) : op.path
      if (path && op.fill) {
        op.fill.setAlphaf(alpha * own)
        canvas.drawPath(op.path, op.fill)
      }
      if (path && op.stroke) {
        op.stroke.setAlphaf(alpha * own)
        canvas.drawPath(path, op.stroke)
      }
    }
    canvas.restore()
    index = next
  }
}
