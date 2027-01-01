/** Pressed onto a place's picture once you've made it there, like a page in a passport. */
export default function VisitStamp({ children }: { children: string }) {
  return (
    <span className="visit-stamp">
      <svg viewBox="0 0 120 44" preserveAspectRatio="none" fill="none" aria-hidden="true">
        {/* A little dark under the ink, so it still reads on a bright or busy photo. */}
        <path d="M5 4.5 C34 2.6 82 3.8 115.5 3.4 C117.4 14 116.2 29 116.8 39.6 C86 41.8 36 40.2 4 41 C2.6 30 3.6 15 3.2 4.2" fill="#000" stroke="#000" strokeWidth="4" opacity="0.5" />
        <path d="M5 4.5 C34 2.6 82 3.8 115.5 3.4 C117.4 14 116.2 29 116.8 39.6 C86 41.8 36 40.2 4 41 C2.6 30 3.6 15 3.2 4.2" strokeWidth="1.6" strokeDasharray="71 2.5 38 1.5 96 3" />
        <path d="M8.5 8 C38 6.9 84 7.6 112 7 C113 16 112.2 28 112.8 36 C82 37.6 38 36.4 7.6 37.2 C6.8 28 7.4 17 7 8.4" strokeWidth="0.7" strokeDasharray="44 3 88 2" />
      </svg>
      {children}
    </span>
  )
}
