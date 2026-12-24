/**
 * The phone's own back button, and the browser's.
 *
 * Navigation here is a stack in memory, so the browser never hears about it and
 * its back button used to leave the app from three screens deep. Rather than
 * mirror the whole stack into history, this keeps exactly one spare entry there
 * for as long as anything on screen can be backed out of. Pressing back spends
 * that entry and runs whatever is on top; if there is still something to back
 * out of, another is laid down.
 */
import { useEffect, useRef } from 'react'

/** What closes first: a layer over a screen, then a step inside it, then the screen. */
export const BACK = { screen: 0, step: 1, overlay: 2 } as const

type Entry = { level: number; run: () => void }

const entries: Entry[] = []
/** Whether the spare entry is the one the browser is standing on. */
let armed = typeof window !== 'undefined' && window.history.state?.hauntBack === true
/** Set while our own `history.back()` is in flight, so it isn't taken for a press. */
let retiring = false
let timer: number | undefined

function top(): Entry | undefined {
  return entries.reduce<Entry | undefined>(
    (best, entry) => (!best || entry.level >= best.level ? entry : best),
    undefined,
  )
}

/** After the dust settles: one screen's cleanup and the next one's setup are one change. */
function settle() {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    if (retiring) return
    if (entries.length > 0 && !armed) {
      window.history.pushState({ hauntBack: true }, '')
      armed = true
    } else if (entries.length === 0 && armed) {
      armed = false
      retiring = true
      window.history.back()
    }
  }, 40)
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (retiring) {
      retiring = false
    } else if (window.history.state?.hauntBack === true) {
      // Forward, onto a spare entry left over from before. Nothing to redo.
      armed = true
    } else if (armed) {
      armed = false
      top()?.run()
    }
    settle()
  })
}

/** While `active`, the phone's back button runs `run` instead of leaving the app. */
export function usePhoneBack(active: boolean, run: () => void, level: number = BACK.overlay) {
  const latest = useRef(run)
  useEffect(() => {
    latest.current = run
  })
  useEffect(() => {
    if (!active) return
    const entry: Entry = { level, run: () => latest.current() }
    entries.push(entry)
    settle()
    return () => {
      entries.splice(entries.indexOf(entry), 1)
      settle()
    }
  }, [active, level])
}
