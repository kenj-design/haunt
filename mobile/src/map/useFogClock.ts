import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated'

/** Seconds, for fog to drift by. Thirty frames is plenty. Stops while `active` is false. */
export function useFogClock(active: boolean) {
  const still = useReducedMotion()
  const clock = useSharedValue(11)
  const pending = useSharedValue(0)
  const { setActive } = useFrameCallback(({ timeSincePreviousFrame }) => {
    // Counts its own steps, so fog picks up where it stopped instead of jumping.
    pending.value += Math.min(timeSincePreviousFrame ?? 0, 100) / 1000
    if (pending.value < 0.032) return
    clock.value += pending.value
    pending.value = 0
  }, false)
  useEffect(() => {
    if (still || !active) return
    setActive(true)
    const watch = AppState.addEventListener('change', (state) => setActive(state === 'active'))
    return () => {
      watch.remove()
      setActive(false)
    }
  }, [active, setActive, still])
  return clock
}
