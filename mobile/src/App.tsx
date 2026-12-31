import { useEffect } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Button } from './components/ui'
import ClaimHandle from './screens/ClaimHandle'
import MapScreen from './screens/MapScreen'
import SignIn from './screens/SignIn'
import { AppProvider, useApp } from './state/AppState'
import { color } from './theme'

void SplashScreen.preventAutoHideAsync()

function Screens() {
  const { status, snapshot, bootError, retry } = useApp()
  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync()
  }, [status])

  if (status === 'signed-out') return <SignIn />
  if (status === 'needs-handle') return <ClaimHandle />
  if (status === 'ready' && snapshot) return <MapScreen snapshot={snapshot} />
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

export default function App() {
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
