/** Keeps marks on the map out of each other's way. Pure, and shared with the phone app. */

export interface Mark {
  x: number
  y: number
  width: number
  height: number
}

/** Across the one mark that stands for several places. */
export const GROUP_SIZE = 74
/** Fog never gets smaller than this to make room, or it stops reading as a place. */
const LEAST = 64
/** Fog is thin at its edge, so two may come a little closer than they measure. */
const TOUCHING = 1.15

const middle = (group: string[], marks: Record<string, Mark>) => {
  const all = group.map((id) => marks[id])
  return {
    x: all.reduce((sum, mark) => sum + mark.x, 0) / all.length,
    y: all.reduce((sum, mark) => sum + mark.y, 0) / all.length,
  }
}

/**
 * Draws fog in until it stops short of its neighbours.
 *
 * Two places a street apart share most of their ground, however far in the map
 * is. The fog keeps its middle, so walking to what is shown still arrives.
 */
export function makeRoom<T extends Mark>(marks: Record<string, T>, groups: string[][]): Record<string, T> {
  const next = { ...marks }
  const placed = groups
    .map((group) => group.filter((id) => marks[id]))
    .filter((group) => group.length)
    .map((group) => ({ group, ...middle(group, marks), width: group.length > 1 ? GROUP_SIZE : marks[group[0]].width }))
  for (const one of placed) {
    if (one.group.length > 1) continue
    let fit = 1
    for (const other of placed) {
      if (other === one) continue
      const apart = Math.hypot(one.x - other.x, one.y - other.y)
      fit = Math.min(fit, (apart * TOUCHING * 2) / (one.width + other.width))
    }
    fit = Math.min(1, Math.max(fit, LEAST / one.width))
    const [id] = one.group
    next[id] = { ...marks[id], width: marks[id].width * fit, height: marks[id].height * fit }
  }
  return next
}

/** Half of what a mark covers, for keeping names off it. */
const MARK_HALF = 20
const NAME_HEIGHT = 28

/**
 * Which names there is room to show. Earlier ones win, so put those that matter
 * first. `below` is how far under a mark's middle its name starts.
 */
export function namesWithRoom(
  named: { id: string; name: string }[],
  marks: Record<string, Mark>,
  groups: string[][],
  screen: { width: number; longest: number; below: (mark: Mark) => number },
): string[] {
  const taken = groups
    .map((group) => group.filter((id) => marks[id]))
    .filter((group) => group.length)
    .map((group) => {
      const { x, y } = middle(group, marks)
      const half = group.length > 1 ? MARK_HALF + 4 : MARK_HALF
      return { owner: group.length > 1 ? '' : group[0], left: x - half, right: x + half, top: y - half, bottom: y + half }
    })
  const shown: string[] = []
  for (const { id, name } of named) {
    const mark = marks[id]
    if (!mark) continue
    const half = Math.min(screen.longest, 24 + name.length * 6.4) / 2
    // Names slide in from the edge of the screen instead of running off it.
    const x = half * 2 > screen.width ? mark.x : Math.min(Math.max(mark.x, half), screen.width - half)
    const top = mark.y + screen.below(mark)
    const box = { owner: id, left: x - half, right: x + half, top, bottom: top + NAME_HEIGHT }
    const clash = taken.some((other) =>
      other.owner !== id && box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)
    if (clash) continue
    taken.push(box)
    shown.push(id)
  }
  return shown
}
