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
export const BackIcon = icon(['M14 6l-6 6 6 6', 'M8 12h9'])
export const LockIcon = icon(['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'])
export const CheckIcon = icon(['M20 6 9 17l-5-5'])
export const ArrowIcon = icon(['M5 12h14', 'M13 6l6 6-6 6'])
export const CalendarIcon = icon(['M4 6h16v15H4z', 'M4 10.5h16', 'M8 3v4', 'M16 3v4'])
export const PeopleIcon = icon(['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'], [9, 7, 4])
export const FootprintsIcon = icon([
  'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z',
  'M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z',
  'M16 17h4', 'M4 13h4',
])
export const PlusIcon = icon(['M12 5v14', 'M5 12h14'])
export const PinIcon = icon(['M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0'], [12, 10, 3])
export const PencilIcon = icon(['M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z', 'M15 5l4 4'])
export const UndoIcon = icon(['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'])
export const ClearIcon = icon(['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'])
export const DownIcon = icon(['M6 9l6 6 6-6'])
