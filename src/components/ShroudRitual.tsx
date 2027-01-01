/**
 * Leaving a haunt as something you do, not something you submit.
 *
 * `HoldToRelease` is the drop control: press and hold while the fog gathers, and
 * let go to release the place into the world. A hold rather than a tap because
 * this is the one irreversible act in the app, and the delay is the point.
 *
 * `ShroudSculptor` lets a finder draw the shroud's shape by hand, normalized to
 * 0–1 so it replays at any size. It is not wired into a flow yet — the drop
 * screen seeds a shape instead.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { RotateCcw, Sparkles } from 'lucide-react'
import type { NormalizedPoint, ShroudTemperament } from '../domain'
import { emptySeal, sealMark } from '../lib/sealMark'
import HauntShader from './HauntShader'
import { HauntSymbol } from './HauntSymbol'
import { ShroudEngulfShader } from './ShroudEngulfShader'


const MAX_SHROUD_POINTS = 56
const RELEASE_DURATION = 2200
/**
 * The beat of solid fog between the hold finishing and the action running.
 *
 * The screen is fully engulfed by then, so this is the pause where nothing is
 * visible and the place is simply gone — long enough to feel like a threshold,
 * short enough not to read as a hang.
 */
const ENGULFED_PAUSE = 600

function makeSuggestedShroud(): NormalizedPoint[] {
  const phase = Math.random() * Math.PI * 2
  return Array.from({ length: 24 }, (_, index) => {
    const t = index / 23
    return {
      x: 0.18 + t * 0.64 + Math.sin(t * 8.2 + phase) * 0.045,
      y: 0.55 + Math.sin(t * 4.4 + phase) * 0.18 + Math.cos(t * 9.7) * 0.035,
    }
  })
}

export function ShroudSculptor({
  value,
  onChange,
  temperament = 0,
}: {
  value: NormalizedPoint[]
  onChange: (points: NormalizedPoint[]) => void
  temperament?: ShroudTemperament
}) {
  const surfaceRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef<number | null>(null)
  const valueRef = useRef(value)
  const [animateFormation, setAnimateFormation] = useState(true)
  const rawId = useId()
  const filterId = `shroud-${rawId.replace(/:/g, '')}`
  valueRef.current = value

  const path = useMemo(() => {
    if (value.length === 0) return ''
    const [first, ...rest] = value
    const start = `M ${first.x * 100} ${first.y * 100}`
    if (rest.length === 0) return `${start} l 0.01 0.01`
    return `${start} ${rest.map((point) => `L ${point.x * 100} ${point.y * 100}`).join(' ')}`
  }, [value])

  const pointFromEvent = (event: React.PointerEvent): NormalizedPoint => {
    const bounds = surfaceRef.current?.getBoundingClientRect()
    if (!bounds) return { x: 0.5, y: 0.5 }
    return {
      x: Math.min(0.94, Math.max(0.06, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(0.94, Math.max(0.06, (event.clientY - bounds.top) / bounds.height)),
    }
  }

  const startDrawing = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== null) return
    event.preventDefault()
    setAnimateFormation(true)
    pointerRef.current = event.pointerId
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture can be absent in synthetic browser tests.
    }
    const next = [pointFromEvent(event)]
    valueRef.current = next
    onChange(next)
  }

  const keepDrawing = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = valueRef.current
    if (pointerRef.current !== event.pointerId || current.length >= MAX_SHROUD_POINTS) return
    event.preventDefault()
    const point = pointFromEvent(event)
    const last = current[current.length - 1]
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 0.018) {
      const next = [...current, point]
      valueRef.current = next
      onChange(next)
    }
  }

  const stopDrawing = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== event.pointerId) return
    pointerRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div>
      <div
        ref={surfaceRef}
        role="img"
        aria-label={
          value.length > 3
            ? 'Your hand-drawn cloudy shroud'
            : 'Blank shroud. Drag a finger here to shape it.'
        }
        onPointerDown={startDrawing}
        onPointerMove={keepDrawing}
        onPointerUp={stopDrawing}
        onPointerCancel={stopDrawing}
        className="shroud-sculptor relative mx-auto aspect-square w-full max-w-[248px] touch-none select-none overflow-hidden rounded-[34px] border border-white/[0.1] bg-[#090a0d] shadow-[inset_0_1px_0_rgba(255,255,255,.055),0_24px_60px_rgba(0,0,0,.34)]"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_52%,rgba(123,139,165,.11),transparent_56%)]" />
        {value.length > 3 && (
          <div className={`${animateFormation ? 'shroud-formed' : ''} pointer-events-none absolute inset-0 opacity-90`}>
            <HauntShader seed={13} shape={value} temperament={temperament} />
          </div>
        )}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.025 0.072"
                numOctaves="4"
                seed="13"
                result="noise"
              />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="13" />
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>
          {path && (
            <>
              <path
                d={path}
                fill="none"
                stroke="rgba(166,185,211,.16)"
                strokeWidth="18"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${filterId})`}
              />
              <path
                d={path}
                fill="none"
                stroke="rgba(223,231,241,.08)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>
        {value.length < 4 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <span className="text-[12px] font-medium text-white/72">drag slowly through the dark</span>
            <span className="mt-1 text-[10px] leading-relaxed text-white/34">
              your gesture becomes its shape
            </span>
          </div>
        )}
        <div className="shroud-grain pointer-events-none absolute -inset-8 opacity-55" />
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={(event) => {
            setAnimateFormation(event.detail > 0)
            onChange(makeSuggestedShroud())
          }}
          className="pressable inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 text-[10px] font-medium text-white/62 transition-colors hover:bg-white/[0.09] hover:text-white/84"
        >
          <Sparkles size={11} strokeWidth={1.6} />
          shape one for me
        </button>
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="pressable inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.05] text-white/48 transition-colors hover:text-white/80"
            aria-label="clear shroud and draw again"
          >
            <RotateCcw size={11} strokeWidth={1.6} />
          </button>
        )}
      </div>
    </div>
  )
}

export function HoldToRelease({
  disabled,
  sigil,
  onRelease,
  actionLabel = 'hold to seal',
  releasedLabel = 'sealed',
  disabledLabel = 'not ready',
  actionAriaLabel,
  disabledAriaLabel,
  buttonRef,
  onProgress,
}: {
  disabled?: boolean
  /** The place's own symbol, inked in the middle. */
  sigil?: NormalizedPoint[]
  /**
   * Runs once the fog has closed over the screen.
   *
   * May report back: resolving `false` unwinds the ritual — the fog retreats and
   * the orb returns — so a refused action never leaves the screen sealed under a
   * release that did not happen.
   */
  onRelease: () => void | Promise<boolean>
  shroudPath?: NormalizedPoint[]
  temperament?: ShroudTemperament
  actionLabel?: string
  releasedLabel?: string
  disabledLabel?: string
  disabledSubtext?: string
  actionAriaLabel?: string
  disabledAriaLabel?: string
  buttonRef?: React.Ref<HTMLButtonElement>
  onProgress?: (progress: number) => void
}) {
  const [holding, setHolding] = useState(false)
  const [progress, setProgress] = useState(0)
  const frameRef = useRef<number | null>(null)
  const [released, setReleased] = useState(false)
  const holdTimerRef = useRef<number | null>(null)
  const releaseTimerRef = useRef<number | null>(null)
  const pointerRef = useRef<number | null>(null)
  const releasedRef = useRef(false)

  const cancel = () => {
    if (releasedRef.current) return
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
    holdTimerRef.current = null
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    setProgress(0)
    onProgress?.(0)
    setHolding(false)
  }

  const finish = () => {
    if (releasedRef.current) return
    releasedRef.current = true
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
    holdTimerRef.current = null
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    setProgress(1)
    onProgress?.(1)
    setHolding(false)
    setReleased(true)
    if ('vibrate' in navigator) navigator.vibrate([24, 50, 40])
    releaseTimerRef.current = window.setTimeout(() => {
      void Promise.resolve().then(async () => await onRelease()).catch(() => false).then((landed) => {
        if (landed === false) {
          releasedRef.current = false
          setReleased(false)
          setProgress(0)
          onProgress?.(0)
        }
      })
    }, ENGULFED_PAUSE)
  }

  const begin = () => {
    if (disabled || releasedRef.current || holdTimerRef.current !== null) return
    setHolding(true)
    const started = performance.now()
    const tick = (now: number) => {
      const next = Math.min((now - started) / RELEASE_DURATION, 0.999)
      setProgress(next)
      onProgress?.(next)
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
    holdTimerRef.current = window.setTimeout(finish, RELEASE_DURATION)
  }

  useEffect(
    () => () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      if (releaseTimerRef.current !== null) window.clearTimeout(releaseTimerRef.current)
    },
    [],
  )

  return (
    <div className="mt-4 flex flex-col items-center justify-center select-none">
      <button
        type="button"
        ref={buttonRef}
        disabled={disabled}
        aria-label={
          disabled
            ? disabledAriaLabel ?? 'Complete the note above to leave this haunt'
            : actionAriaLabel ?? 'Press and hold the fog orb to seal this haunt'
        }
        onPointerDown={(event) => {
          if (disabled) return
          pointerRef.current = event.pointerId
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // Pointer capture can be absent in synthetic tests
          }
          begin()
        }}
        onPointerUp={(event) => {
          if (pointerRef.current !== event.pointerId) return
          pointerRef.current = null
          if (!releasedRef.current) cancel()
        }}
        onPointerCancel={() => {
          pointerRef.current = null
          cancel()
        }}
        onKeyDown={(event) => {
          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault()
            begin()
          }
        }}
        onKeyUp={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault()
            if (!releasedRef.current) cancel()
          }
        }}
        onClick={(event) => event.preventDefault()}
        // The hold outlasts a long-press, which on Android opens a context
        // menu partway through and takes the finger with it.
        onContextMenu={(event) => event.preventDefault()}
        data-holding={holding}
        data-released={released}
        className={`mystic-ritual-talisman ritual-seal touch-none outline-none ${disabled ? 'ritual-disabled' : ''}`}
      >
        <span className="ritual-seal-ink" style={{ '--held': progress } as CSSProperties} aria-hidden="true">
          {(disabled ? [emptySeal] : sealMark).map((frame, index) => (
            <span key={index} className={disabled ? undefined : 'ritual-seal-frame'} dangerouslySetInnerHTML={{ __html: frame }} />
          ))}
          <HauntSymbol path={sigil} />
          {!disabled && <svg className="ritual-ink" viewBox="0 0 140 140" aria-hidden="true">
            <circle className="ritual-ink-progress" cx="70" cy="70" r="62" pathLength="1"
              strokeDasharray="1" strokeDashoffset={1 - progress} opacity={Math.min(1, progress * 40)} />
          </svg>}
        </span>
        <span className="ritual-label">
          {released ? releasedLabel : disabled ? disabledLabel : actionLabel}
        </span>
        <ShroudEngulfShader holding={holding} released={released} duration={RELEASE_DURATION} />
      </button>
    </div>
  )
}
