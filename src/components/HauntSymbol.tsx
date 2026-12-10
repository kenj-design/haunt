import type { NormalizedPoint } from '../domain'

const points = (pairs: [number, number][]): NormalizedPoint[] => pairs.map(([x, y]) => ({ x, y }))

export const HAUNT_SYMBOLS = [
  { name: 'star', path: points([[.5,.12],[.58,.34],[.86,.5],[.59,.59],[.5,.87],[.4,.59],[.13,.5],[.4,.4],[.5,.12]]) },
  { name: 'moon', path: points([[.68,.15],[.49,.12],[.3,.21],[.2,.39],[.2,.6],[.32,.78],[.52,.86],[.7,.8],[.79,.69],[.6,.7],[.44,.61],[.37,.47],[.4,.31],[.51,.2],[.68,.15]]) },
  { name: 'leaf', path: points([[.2,.79],[.3,.57],[.38,.34],[.61,.19],[.8,.16],[.81,.38],[.73,.62],[.55,.74],[.3,.72],[.2,.79],[.63,.35]]) },
  { name: 'mountain', path: points([[.11,.75],[.34,.31],[.45,.48],[.59,.18],[.89,.76],[.11,.75],[.34,.31],[.4,.42],[.33,.39],[.28,.43]]) },
  { name: 'cloud', path: points([[.23,.7],[.15,.65],[.12,.55],[.16,.44],[.27,.4],[.33,.26],[.45,.2],[.57,.23],[.64,.33],[.74,.32],[.84,.4],[.88,.51],[.84,.63],[.75,.69],[.23,.7]]) },
  { name: 'flower', path: points([[.5,.42],[.4,.27],[.42,.17],[.5,.13],[.58,.17],[.6,.27],[.5,.42],[.69,.29],[.79,.32],[.83,.4],[.79,.48],[.69,.49],[.5,.42],[.7,.56],[.71,.68],[.65,.74],[.56,.73],[.5,.6],[.44,.73],[.35,.74],[.29,.68],[.3,.56],[.5,.42],[.31,.49],[.21,.48],[.17,.4],[.21,.32],[.31,.29],[.5,.42],[.5,.6],[.5,.88]]) },
  { name: 'heart', path: points([[.5,.8],[.36,.68],[.22,.55],[.16,.42],[.19,.3],[.27,.24],[.38,.25],[.5,.36],[.61,.25],[.72,.24],[.81,.3],[.84,.42],[.78,.55],[.64,.68],[.5,.8]]) },
] as const

export function HauntSymbol({ path = HAUNT_SYMBOLS[0].path, halo = false }: { path?: NormalizedPoint[]; halo?: boolean }) {
  const line = path.map(({ x, y, move }, index) => `${index === 0 || move ? 'M' : 'L'} ${x * 40} ${y * 40}`).join(' ')
  return (
    <svg className="haunt-memory-sketch" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      {halo && <path d="M20.3 3.8c8.2-.4 15.2 6.5 15.5 14.7.4 8.5-6 15.9-14.5 16.5C12.9 35.6 5.2 29.4 4.5 21 3.7 12.7 10.1 5 18.4 4.2" stroke="currentColor" strokeWidth=".8" strokeLinecap="round" opacity=".65" />}
      <path d={line} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
