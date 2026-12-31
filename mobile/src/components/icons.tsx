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
export const BellIcon = icon(['M10.27 21a2 2 0 0 0 3.46 0', 'M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33'])
export const ClockIcon = icon(['M12 6v6l4 2'], [12, 12, 10])
export const AddPersonIcon = icon(['M2 21a8 8 0 0 1 13.29-6', 'M19 16v6', 'M22 19h-6'], [10, 8, 5])
export const SendIcon = icon(['M14.54 21.69a.5.5 0 0 0 .93-.03l6.5-19a.5.5 0 0 0-.63-.63l-19 6.5a.5.5 0 0 0-.03.93l7.93 3.18a2 2 0 0 1 1.11 1.11z', 'M21.85 2.15 10.91 13.09'])
export const MailIcon = icon(['M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M22 7l-9 5.7a2 2 0 0 1-2 0L2 7'])
export const KeyIcon = icon(['M2.59 17.41A2 2 0 0 0 2 18.83V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.17a2 2 0 0 0 1.42-.59l.81-.81a6.5 6.5 0 1 0-4-4z', 'M16.5 7.5h.01'])
export const SignOutIcon = icon(['M16 17l5-5-5-5', 'M21 12H9', 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'])
export const ShareIcon = icon(['M12 2v13', 'M16 6l-4-4-4 4', 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8'])
export const DownIcon = icon(['M6 9l6 6 6-6'])
export const MoreIcon = icon(['M5 12h.01', 'M12 12h.01', 'M19 12h.01'])
export const BlockIcon = icon(['M4.9 4.9l14.2 14.2'], [12, 12, 10])
export const TrashIcon = icon(['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'])
