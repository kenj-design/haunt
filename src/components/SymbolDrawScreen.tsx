import { useRef, useState, type PointerEvent } from 'react'
import { ArrowLeft, Pencil, RotateCcw, Undo2 } from 'lucide-react'
import type { NormalizedPoint } from '../domain'
import DrawnButton from './DrawnButton'

const MAX_POINTS = 512

export default function SymbolDrawScreen({ initial, onCancel, onSave }: {
  initial: NormalizedPoint[]
  onCancel: () => void
  onSave: (points: NormalizedPoint[]) => void
}) {
  const [points, setPoints] = useState<NormalizedPoint[]>(initial)
  const pointsRef = useRef(initial)
  const activePointer = useRef<number | null>(null)
  const update = (next: NormalizedPoint[]) => { pointsRef.current = next; setPoints(next) }
  const pointAt = (event: PointerEvent<SVGSVGElement>): NormalizedPoint => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    }
  }
  const start = (event: PointerEvent<SVGSVGElement>) => {
    if (activePointer.current !== null || pointsRef.current.length >= MAX_POINTS - 1) return
    event.preventDefault()
    activePointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    update([...pointsRef.current, { ...pointAt(event), move: true }])
  }
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (activePointer.current !== event.pointerId || pointsRef.current.length >= MAX_POINTS) return
    const next = pointAt(event)
    const last = pointsRef.current.at(-1)
    if (last && Math.hypot(next.x - last.x, next.y - last.y) < 0.008) return
    update([...pointsRef.current, next])
  }
  const stop = (event: PointerEvent<SVGSVGElement>) => {
    if (activePointer.current !== event.pointerId) return
    const last = pointsRef.current.at(-1)
    if (last?.move && pointsRef.current.length < MAX_POINTS) {
      update([...pointsRef.current, { x: Math.min(1, last.x + 0.002), y: last.y }])
    }
    activePointer.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const undo = () => {
    let lastStroke = pointsRef.current.length - 1
    while (lastStroke >= 0 && !pointsRef.current[lastStroke].move) lastStroke--
    update(lastStroke < 0 ? [] : pointsRef.current.slice(0, lastStroke))
  }
  const line = points.map(({ x, y, move }, index) => `${index === 0 || move ? 'M' : 'L'} ${x * 100} ${y * 100}`).join(' ')
  const drawable = points.length >= 2

  return (
    <section className="symbol-draw-screen" aria-label="draw a symbol">
      <header className="symbol-draw-header">
        <button type="button" onClick={onCancel} aria-label="back to haunt" className="symbol-draw-back"><ArrowLeft size={18} strokeWidth={1.5} /></button>
        <h1>draw a symbol</h1>
      </header>
      <div className="symbol-draw-content">
        <p className="symbol-draw-hint">make a mark for this place</p>
        <div className="symbol-draw-pad">
          <svg viewBox="0 0 100 100" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} aria-label="drawing area" role="img">
            <path d={line} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {!points.length && <span className="symbol-draw-empty"><Pencil size={17} strokeWidth={1.3} /> draw here</span>}
        </div>
        <div className="symbol-draw-tools">
          <button type="button" disabled={!points.length} onClick={undo}><Undo2 size={15} /> undo</button>
          <button type="button" disabled={!points.length} onClick={() => update([])}><RotateCcw size={14} /> clear</button>
        </div>
        <div className="symbol-draw-save"><DrawnButton disabled={!drawable} onClick={() => onSave(points)}>use this symbol</DrawnButton></div>
      </div>
    </section>
  )
}
