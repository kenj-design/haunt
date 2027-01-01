import type { MouseEventHandler, ReactNode } from 'react'

export default function DrawnButton({ children, onClick, disabled, solid }: {
  children: ReactNode
  onClick: MouseEventHandler<HTMLButtonElement>
  disabled?: boolean
  /** Filled in: the one thing a page is for. */
  solid?: boolean
}) {
  return (
    <button type="button" className="prologue-keep" data-solid={solid || undefined} onClick={onClick} disabled={disabled}>
      <svg className="prologue-keep-outline" viewBox="0 0 320 56" preserveAspectRatio="none" aria-hidden="true">
        <g className="prologue-keep-frame">
          <path d="M28 3 C68 1 96 4 132 3 S205 2 244 3 S301 1 311 13 C321 25 318 43 307 50 C295 57 263 52 231 53 S165 55 128 53 S62 55 30 53 C12 52 3 44 3 29 C2 16 10 4 28 3 Z" />
          <path d="M30 5 C72 3 99 5 136 5 M187 4 C230 5 274 2 300 5 M14 48 C32 56 71 51 105 54 M178 52 C220 54 266 51 299 52" />
        </g>
        <g className="prologue-keep-frame">
          <path d="M28 4 C65 2 99 2 132 4 S206 1 244 4 S300 2 312 14 C319 25 319 42 306 51 C294 55 262 53 231 52 S164 54 128 54 S61 52 30 52 C13 53 4 43 4 28 C3 15 11 5 28 4 Z" />
          <path d="M31 5 C70 4 100 4 135 6 M189 5 C229 3 275 4 300 6 M15 49 C33 54 71 53 105 52 M179 54 C221 52 265 53 298 51" />
        </g>
        <g className="prologue-keep-frame">
          <path d="M28 3 C65 4 97 1 132 3 S204 4 244 2 S300 3 310 13 C320 26 317 42 307 49 C293 55 264 54 231 54 S166 52 128 53 S63 56 30 53 C11 51 2 43 3 28 C4 14 10 3 28 3 Z" />
          <path d="M29 5 C69 5 99 3 136 4 M187 6 C232 4 273 3 299 5 M15 47 C32 54 70 52 104 54 M180 52 C220 55 264 52 299 53" />
        </g>
      </svg>
      <span>{children}</span>
    </button>
  )
}
