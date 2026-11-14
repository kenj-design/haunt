/**
 * A stamp pressed straight onto the dark.
 *
 * The art arrives as ink on paper; the paper is keyed out before it ships, so
 * what is left is the impression itself — transparent where the pad ran dry,
 * carrying its carving texture in the alpha channel rather than in a colour. The
 * marks are rendered in pale grey so every stamp reads against Haunt's black
 * ground. See `docs/illustrations.md`.
 *
 * Still hand-pressed, so it keeps a degree or two of tilt. Nothing under it: ink
 * on a black ground casts no shadow.
 *
 * It is drawn in rather than shown: a brush pass crosses the image with a
 * ragged, ink-bled edge, softly at first and then sharp (`.stamp-mark` in
 * index.css). The pass waits for two things — the file has decoded, and the
 * stamp is actually on screen. Before, a timer started the reveal at mount, so
 * a large image still downloading played its whole entrance over nothing and
 * then popped in; and an empty state further down a page finished drawing
 * before anyone had scrolled to it.
 *
 * Decoration only. Every screen that shows one already says in words what it
 * means, so these carry no alt text and are hidden from assistive tech, and a
 * missing file simply doesn't appear.
 */
import { useEffect, useRef, useState } from 'react'
import { artUrl } from '../lib/art'
import type { ArtSlot } from '../lib/art'

const ENGRAVED_ART = new Set<ArtSlot>([
  'onboardOpen',
  'onboardPassed',
  'onboardName',
  'onboardInvite',
  'onboardWaiting',
])

export default function Stamp({
  slot,
  className = '',
  /** Degrees of tilt. A page never lands square. */
  tilt = -1.4,
  /** Load immediately rather than when it scrolls into view. */
  eager = false,
}: {
  slot: ArtSlot
  className?: string
  tilt?: number
  eager?: boolean
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [missing, setMissing] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    // A cached image can finish before React attaches `onLoad`, and then the
    // event never comes. `complete` with a real width is the same news.
    if (node.complete && node.naturalWidth > 0) setLoaded(true)

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setInView(true)
        observer.disconnect()
      },
      // Most of it on screen: a stamp drawn while only its corner shows is a
      // stamp whose drawing nobody saw.
      { threshold: 0.35 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  if (missing) return null

  return (
    <img
      ref={ref}
      src={artUrl(slot)}
      alt=""
      aria-hidden="true"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setMissing(true)}
      data-drawn={loaded && inView ? 'true' : undefined}
      style={{ transform: `rotate(${tilt}deg)` }}
      className={`stamp-mark ${ENGRAVED_ART.has(slot) ? 'stamp-mark-engraved' : ''} ${className}`}
    />
  )
}
