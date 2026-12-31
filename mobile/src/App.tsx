import { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Button } from './components/ui'
import { Navigator } from './navigation'
import SignIn from './screens/SignIn'
import Welcome from './screens/Welcome'
import { AppProvider, useApp } from './state/AppState'
import { color } from './theme'

void SplashScreen.preventAutoHideAsync()

function Screens() {
  const { status, snapshot, bootError, retry, finishWelcome } = useApp()
  const [leaveFirst, setLeaveFirst] = useState(false)
  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync()
    if (status === 'signed-out') setLeaveFirst(false)
  }, [status])

  if (status === 'signed-out') return <SignIn />
  if (status === 'welcome') {
    return (
      <Welcome
        onDone={(leave) => {
          setLeaveFirst(leave)
          finishWelcome()
        }}
      />
    )
  }
  if (status === 'ready' && snapshot) return <Navigator leaveFirst={leaveFirst} />
  if (status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{bootError}</Text>
        <Button onPress={retry}>try again</Button>
      </View>
    )
  }
  return (
    <View style={styles.center}>
      <ActivityIndicator color={color.ink3} accessibilityLabel="loading" />
    </View>
  )
}

/** False while the phone has only woken the app to deliver a nearby alert. */
function useOpened() {
  const [opened, setOpened] = useState(() => AppState.currentState !== 'background')
  useEffect(() => {
    if (opened) return
    const listener = AppState.addEventListener('change', (state) => state !== 'background' && setOpened(true))
    return () => listener.remove()
  }, [opened])
  return opened
}

export default function App() {
  // In a pocket there is nothing to draw, and no reason to read a position.
  if (!useOpened()) return null
  return (
    <SafeAreaProvider style={{ backgroundColor: color.bg }}>
      <StatusBar style="light" />
      <AppProvider>
        <GestureHandlerRootView style={styles.fill}>
          <Screens />
        </GestureHandlerRootView>
      </AppProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', gap: 20, padding: 32, backgroundColor: color.bg },
  message: { color: color.ink2, fontSize: 16, lineHeight: 23, textAlign: 'center' },
})
