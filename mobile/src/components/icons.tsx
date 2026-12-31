/** The web app's line icons (Lucide, ISC license), drawn by hand here to stay small. */
import Svg, { Circle, Path } from 'react-native-svg'
import { color } from '../theme'

function icon(paths: string[], circle?: [number, number, number]) {
  return function Icon({ size = 20, tint = color.ink2, weight = 1.6 }: { size?: number; tint?: string; weight?: number }) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={tint} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
        {circle && <Circle cx={circle[0]} cy={circle[1]} r={circle[2]} />}
        {paths.map((d) => <Path key={d} d={d} />)}
      </Svg>
    )
  }
}

export const MapIcon = icon([
  'M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z',
  'M15 5.764v15', 'M9 3.236v15',
])
export const ListIcon = icon(['M3 5h.01', 'M3 12h.01', 'M3 19h.01', 'M8 5h13', 'M8 12h13', 'M8 19h13'])
export const PersonIcon = icon(['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'], [12, 7, 4])
export const LocateIcon = icon(['M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22'], [12, 12, 6.5])
export const CloseIcon = icon(['M18 6 6 18', 'M6 6l12 12'])
