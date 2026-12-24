import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/appState'
import { describeChange } from '../data/changes'
import { sortWaiting } from '../data/outbox'
import { usePhoneBack } from '../lib/phoneBack'
import DrawnButton from './DrawnButton'

const count = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`

/**
 * The line at the top while the phone and the server disagree.
 *
 * Quiet when there is nothing to do about it, and a button the moment there is
 * something to look at: what is still waiting, and anything that was refused.
 */
export default function WaitingChanges() {
  const { offline, waiting, haunts, screen, retryChange, discardChange } = useApp()
  const [open, setOpen] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const { ready, refused, held } = sortWaiting(waiting)
  const shown = open && waiting.length > 0
  // The map and the profile have the tab bar at the bottom and room at the top.
  // Every other screen has a title up there, so the line sits low instead.
  const low = screen.name === 'map' || screen.name === 'profile' ? '' : ' offline-notice-low'

  usePhoneBack(shown, () => setOpen(false))
  useEffect(() => {
    if (waiting.length === 0) setOpen(false)
  }, [waiting.length])
  useEffect(() => {
    if (!shown) return
    cardRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown])

  if (waiting.length === 0) {
    return offline ? (
      <div className={`offline-notice${low}`} role="status">
        offline · showing saved places
      </div>
    ) : null
  }

  const label =
    refused.length > 0
      ? `${count(refused.length)} couldn’t be sent`
      : offline
        ? `offline · ${count(ready.length)} waiting`
        : `sending ${count(ready.length)}…`

  return (
    <>
      <button
        type="button"
        className={`offline-notice${low} offline-notice-button pressable`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span role="status">{label}</span>
      </button>
      {shown && (
        <div className="leave-draft fade-in" onClick={() => setOpen(false)}>
          <div
            ref={cardRef}
            className="leave-draft-card waiting-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="waiting-title"
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="waiting-title">{refused.length > 0 ? 'not everything got through' : 'saved on this phone'}</h2>
            <p>
              {refused.length > 0
                ? 'try again, or let it go.'
                : 'these send themselves once you’re back online.'}
            </p>
            <ul className="waiting-list no-scrollbar">
              {waiting.map((item) => {
                const isRefused = refused.includes(item)
                return (
                  <li key={item.id}>
                    <span>{describeChange(item.change, haunts)}</span>
                    {isRefused && <small>{item.refused}</small>}
                    {held.includes(item) && <small>waiting on the one above</small>}
                    {isRefused && (
                      <div className="waiting-actions">
                        <button type="button" className="pressable" onClick={() => void retryChange(item.id)}>
                          try again
                        </button>
                        <button type="button" className="pressable" onClick={() => void discardChange(item.id)}>
                          let it go
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <DrawnButton onClick={() => setOpen(false)}>close</DrawnButton>
          </div>
        </div>
      )}
    </>
  )
}
