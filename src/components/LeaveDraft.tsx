import { useEffect, useRef } from 'react'
import DrawnButton from './DrawnButton'

/** Asked before going back throws away a haunt someone has started writing. */
export default function LeaveDraft({ onStay, onDiscard }: { onStay: () => void; onDiscard: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    cardRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onStay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onStay])

  return (
    <div className="leave-draft fade-in" onClick={onStay}>
      <div
        ref={cardRef}
        className="leave-draft-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-draft-title"
        aria-describedby="leave-draft-copy"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="leave-draft-title">discard this haunt?</h2>
        <p id="leave-draft-copy">what you’ve started here won’t be kept.</p>
        <DrawnButton onClick={onStay}>keep going</DrawnButton>
        <button type="button" className="leave-draft-discard pressable" onClick={onDiscard}>
          discard it
        </button>
      </div>
    </div>
  )
}
