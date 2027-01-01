/** Haunt's own pop-up, asked for from anywhere. `Dialogs` is what draws it. */
export type Choice = {
  text: string
  onPress: () => void
  /** It takes something away. */
  harm?: boolean
}
export type Saying = {
  title: string
  why?: string
  /** One of `art/generated`, for the moments that deserve a picture. */
  art?: string
  choices?: Choice[]
  /** The way out that changes nothing. Tapping outside is the same. */
  stay?: string
  onStay?: () => void
}
type Waiting = Saying & { id: number }

let line: Waiting[] = []
let last = 0
const watching = new Set<() => void>()
const set = (next: Waiting[]) => {
  line = next
  watching.forEach((tell) => tell())
}

/** One at a time: a second waits for the first to be answered. */
export function say(saying: Saying) {
  last += 1
  set([...line, { ...saying, id: last }])
}
/** Answers the one on show, if it still is. A double tap answers once. */
export function answer(id: number, then?: () => void) {
  if (line[0]?.id !== id) return
  set(line.slice(1))
  then?.()
}
/** Whoever was being asked has gone. */
export function hush() {
  const unanswered = line
  if (!unanswered.length) return
  set([])
  unanswered.forEach(({ onStay }) => onStay?.())
}
export const showing = () => line[0] ?? null
/** Answers the one on show by changing nothing. False when there is none. */
export function stay() {
  const now = line[0]
  if (now) answer(now.id, now.onStay)
  return !!now
}

/** Pages in a window of their own, newest last. The pop-up has to be drawn in the top one to be seen. */
let windows: object[] = []
export const topWindow = () => windows.at(-1) ?? null
export function openWindow(one: object) {
  windows = [...windows, one]
  watching.forEach((tell) => tell())
  return () => {
    windows = windows.filter((other) => other !== one)
    watching.forEach((tell) => tell())
  }
}
export function watch(tell: () => void) {
  watching.add(tell)
  return () => void watching.delete(tell)
}
