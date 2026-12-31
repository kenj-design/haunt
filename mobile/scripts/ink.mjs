/** Reads one of `scripts/gen-art.py`'s SVGs into the marks `src/art/ink.ts` describes. */

const attributes = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]))

function parse(svg) {
  const root = { name: 'root', at: {}, kids: [] }
  const open = [root]
  for (const [, close, name, text, empty] of svg.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (close) {
      open.pop()
      continue
    }
    const node = { name, at: attributes(text), kids: [] }
    open.at(-1).kids.push(node)
    if (!empty) open.push(node)
  }
  if (open.length !== 1) throw new Error('unbalanced drawing')
  return root.kids[0]
}

const round = (value) => Math.round(value * 1000) / 1000
const num = (value, otherwise = 0) => (value === undefined ? otherwise : round(parseFloat(value)))

/** What each class in `src/index.css` does, as [kind, ...numbers]. Outermost first. */
function motions({ class: classes = '', style = '' }) {
  const css = Object.fromEntries(style.split(';').filter(Boolean).map((rule) => rule.split(/:(.*)/s).slice(0, 2)))
  const d = num(css['--d'])
  const dur = num(css['--dur'], 640)
  const boil = (from) => ['boil', from, num(css['--bx'], 0.2), num(css['--by'], -0.2), num(css['--bp'], 480)]
  const names = classes.split(' ').filter(Boolean)
  if (names.includes('ink-still')) return [['trace', d, dur]]
  return names.flatMap((name) => {
    switch (name) {
      case 'ink-trace': return [boil(d + dur), ['trace', d, dur]]
      case 'ink-soak': return [boil(d + 600), ['soak', d]]
      case 'ink-shiver': return [boil(d)]
      case 'ink-fog-in': return [['fogIn', d]]
      case 'ink-fog-drift': return [['fogDrift', d + 1000]]
      case 'ink-map-fog': return [['mapFog']]
      case 'ink-star': return [['star', num(css['--star-delay'])]]
      case 'ink-shooting-star': return [['shoot']]
      case 'ink-sway': return [['sway', d, num(css['--sway'], 1), ...css['transform-origin'].split(' ').map((at) => num(at))]]
      case 'ink-reach': return [['reach', d, num(css['--rx'])]]
      case 'ink-hover': return [['hover', d]]
      case 'ink-leaf': return [['leaf', num(css['--wait']), num(css['--dx']), num(css['--dy'])]]
      case 'ink-light-on': return [['lightOn', d]]
      case 'ink-light-breathe': return [['breathe', d + 900]]
      case 'ink-zoom': return [['zoom', d, num(css['--dur'], 1800), num(css['--zs']), num(css['--zx']), num(css['--zy'])]]
      case 'drawn-ink': return []
      default: throw new Error(`no idea how .${name} moves`)
    }
  })
}
/** These set opacity themselves, and on the web that wins over the attribute. */
const SETS_OPACITY = new Set(['soak', 'fogIn', 'star', 'shoot', 'leaf', 'lightOn', 'breathe', 'blink'])

/** `translate(x y) rotate(deg x y)` as steps, in order. */
const steps = (transform = '') => [...transform.matchAll(/(translate|rotate)\(([^)]*)\)/g)].map(([, kind, list]) => [kind, ...list.split(/[\s,]+/).map(Number)])

const seconds = (value) => num(value) * 1000
const animation = ({ name, at }) => {
  if (name === 'animateTransform') {
    const [, to] = at.values.split(';')
    return ['glide', seconds(at.begin), seconds(at.dur), ...to.split(' ').map(Number)]
  }
  if (at.values !== '0;1;0;0' || at.keyTimes !== '0;0.08;0.2;1') throw new Error('a new kind of <animate>')
  return ['blink', seconds(at.begin), seconds(at.dur)]
}

const oval = (cx, cy, rx, ry) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
const PAINT = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'fill-rule']

export function compile(svg) {
  const root = parse(svg)
  const gradients = {}
  const masks = {}
  const collect = (node) => {
    if (node.name === 'radialGradient') {
      gradients[node.at.id] = {
        // Every one is centred on, and as wide as, whatever it fills.
        x: num(node.at.cx) / 100, y: num(node.at.cy) / 100, r: num(node.at.r) / 100,
        stops: node.kids.map(({ at }) => [num(at.offset), at['stop-color'], num(at['stop-opacity'], 1)]),
      }
    }
    if (node.name === 'mask') masks[node.at.id] = node.kids[0].at
    node.kids.forEach(collect)
  }
  collect(root)
  const paint = (value) => (value?.startsWith('url(#') ? gradients[value.slice(5, -1)] : value === 'none' ? undefined : value)

  const visit = (nodes, inherited) => {
    const marks = []
    let last
    for (const node of nodes) {
      if (['defs', 'animate', 'animateTransform'].includes(node.name)) continue
      const { at } = node
      // Neighbours that are masked, zoomed or swung together are one group.
      const kin = node.name === 'g' && (at.mask || /ink-(zoom|sway|reach|hover|map-fog)/.test(at.class ?? '')) && JSON.stringify(at)
      if (kin && last?.kin === kin) {
        last.nodes.push(...node.kids)
        continue
      }
      last = { kin, node, nodes: [...node.kids] }
      marks.push(last)
    }
    return marks.map(({ node, nodes: kids }) => {
      const { at } = node
      const style = { ...inherited, ...Object.fromEntries(PAINT.filter((key) => at[key] !== undefined).map((key) => [key, at[key]])) }
      const moves = [...motions(at), ...node.kids.filter(({ name }) => name.startsWith('animate')).map(animation)]
      const mark = {}
      if (at.transform) mark.t = steps(at.transform)
      if (moves.length) mark.a = moves
      if (at.opacity !== undefined && !moves.some(([kind]) => SETS_OPACITY.has(kind)) && num(at.opacity) !== 1) mark.o = num(at.opacity)
      if (at.mask) {
        const { fill } = masks[at.mask.slice(5, -1)]
        const gradient = gradients[fill.slice(5, -1)]
        // White keeps and black hides, which is opacity by another name.
        mark.m = { ...gradient, stops: gradient.stops.map(([offset, color]) => [offset, '#ffffff', color === '#fff' ? 1 : 0]) }
      }
      if (node.name === 'g') return { ...mark, k: visit(kids, style) }

      const d = node.name === 'path' ? at.d
        : node.name === 'circle' ? oval(num(at.cx), num(at.cy), num(at.r), num(at.r))
        : node.name === 'ellipse' ? oval(num(at.cx), num(at.cy), num(at.rx), num(at.ry))
        : undefined
      if (!d) throw new Error(`can't draw <${node.name}>`)
      mark.d = d
      const fill = paint(style.fill ?? '#000')
      if (fill) mark.f = fill
      const stroke = paint(style.stroke)
      if (stroke) {
        mark.s = stroke
        mark.w = num(style['stroke-width'], 1)
        if (style['stroke-linecap'] === 'round') mark.c = 1
        if (style['stroke-linejoin'] === 'round') mark.j = 1
        // A line being traced is one long dash, whatever it says it is.
        if (style['stroke-dasharray'] && !moves.some(([kind]) => kind === 'trace')) mark.h = style['stroke-dasharray'].split(/[\s,]+/).map(Number)
      }
      if (style['fill-rule'] === 'evenodd') mark.e = 1
      return mark
    })
  }
  return { box: root.at.viewBox.split(' ').map(Number), marks: visit(root.kids, {}) }
}
