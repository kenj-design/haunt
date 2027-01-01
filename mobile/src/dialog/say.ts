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
export function watch(tell: () => void) {
  watching.add(tell)
  return () => void watching.delete(tell)
}
