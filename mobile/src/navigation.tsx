/** The screens past the map, on the phone's own navigation: swipe back included. */
import { useState } from 'react'
import { DarkTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useAlerts } from './alerts/useAlerts'
import { InviteDialog } from './invites/InviteDialog'
import { useInvites } from './invites/useInvites'
import AlertsScreen from './screens/AlertsScreen'
import BlockedScreen from './screens/BlockedScreen'
import DeleteAccountScreen from './screens/DeleteAccountScreen'
import FriendScreen from './screens/FriendScreen'
import HauntScreen from './screens/HauntScreen'
import LeaveScreen from './screens/LeaveScreen'
import LineageScreen from './screens/LineageScreen'
import MapScreen from './screens/MapScreen'
import NewsScreen from './screens/NewsScreen'
import PassScreen from './screens/PassScreen'
import PhotosScreen from './screens/PhotosScreen'
import ProfileScreen from './screens/ProfileScreen'
import ReportScreen from './screens/ReportScreen'
import SignInDetailsScreen from './screens/SignInDetailsScreen'
import { useApp } from './state/AppState'
import { color } from './theme'

export type Screens = {
  /** `show` opens a place's card on the map, such as one just left. */
  Map: { show?: string; nearby?: boolean } | undefined
  Leave: undefined
  /** `opening` when the note was unsealed on the way in, so the fog still lifts. */
  /** `editing` opens the page with its words ready to change. */
  Haunt: { id: string; opening?: boolean; editing?: boolean }
  Lineage: { id: string }
  Pass: { id: string }
  Profile: undefined
  Friend: { handle: string }
  News: undefined
  SignInDetails: undefined
  Alerts: undefined
  Blocked: undefined
  DeleteAccount: undefined
  /** A person, or one of their places when there is a `hauntId`. */
  Report: { handle: string; hauntId?: string; name?: string }
  Photos: { photos: string[]; index: number }
}
export type Navigation = NativeStackNavigationProp<Screens>

const Stack = createNativeStackNavigator<Screens>()
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: color.page, card: color.page } }

function Map() {
  const { snapshot } = useApp()
  return snapshot && <MapScreen snapshot={snapshot} />
}

/** `leaveFirst` opens on leaving a place, with the map behind it to come back to. */
export function Navigator({ leaveFirst }: { leaveFirst: boolean }) {
  const container = useNavigationContainerRef<Screens>()
  const [ready, setReady] = useState(false)
  useAlerts(container, ready)
  const { asking, open, dismiss } = useInvites(container, ready)
  return (
    <>
      <NavigationContainer ref={container} onReady={() => setReady(true)} theme={theme} initialState={leaveFirst ? { index: 1, routes: [{ name: 'Map' }, { name: 'Leave' }] } : undefined}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Map" component={Map} />
          <Stack.Screen name="Leave" component={LeaveScreen} />
          <Stack.Screen name="Haunt" component={HauntScreen} />
          <Stack.Screen name="Lineage" component={LineageScreen} />
          <Stack.Screen name="Pass" component={PassScreen} />
          {/* A tab, not a step deeper, so it doesn't slide in. */}
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ animation: 'fade' }} />
          <Stack.Screen name="Friend" component={FriendScreen} />
          <Stack.Screen name="News" component={NewsScreen} />
          <Stack.Screen name="SignInDetails" component={SignInDetailsScreen} />
          <Stack.Screen name="Alerts" component={AlertsScreen} />
          <Stack.Screen name="Blocked" component={BlockedScreen} />
          <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
          <Stack.Screen name="Report" component={ReportScreen} />
          <Stack.Screen name="Photos" component={PhotosScreen} options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        </Stack.Navigator>
      </NavigationContainer>
      <InviteDialog asking={asking} onOpen={() => void open()} onDismiss={dismiss} />
    </>
  )
}
