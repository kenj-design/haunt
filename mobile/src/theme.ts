import { Platform } from 'react-native'

/** The web app's tokens. `../src/index.css` is where they are decided. */
export const color = {
  bg: '#000000',
  page: '#090a0d',
  panel: '#0e0f12',
  noteInk: '#ecebf2',
  surface: '#171719',
  line: '#343438',
  ink: '#f7f7f8',
  ink2: '#c8c8cc',
  ink3: '#85858c',
  visited: '#b7d2c6',
  unvisited: '#c8c4ee',
  fof: '#dfbea4',
  card: '#0b0c0f',
  /** What a box says before anything is typed in it. */
  hint: 'rgba(235,235,238,0.46)',
  inkLine: 'rgba(234,234,237,0.5)',
  glass: 'rgba(17,19,24,0.86)',
  glassLine: 'rgba(255,255,255,0.13)',
} as const

/** How handles are set. */
export const mono = Platform.select({ ios: 'ui-monospace', default: 'monospace' })

/** The widest a page reads well. Unfolded phones get margins, not longer lines. */
export const COLUMN = 480
export const column = { width: '100%', maxWidth: COLUMN, alignSelf: 'center' } as const
/** The margin either side of something floating over the map, 12 on an ordinary phone. */
export const floatMargin = (screenWidth: number) => Math.max(12, (screenWidth - COLUMN) / 2)
