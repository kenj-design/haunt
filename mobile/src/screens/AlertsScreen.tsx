/** What Haunt may interrupt for. Both are off until someone turns them on here. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { chooseNear, chosen, keepNews, keepWatch, nearBlockedBy, newsReady, stopNews } from '../alerts/phone'
import { worthWatching } from '../alerts/rules'
import type { Watched } from '../alerts/rules'
import { Header } from '../components/Header'
import { Panel } from '../components/ink'
import { say } from '../dialog/say'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'

const offerSettings = (why: string) =>
  say({
    title: 'Your phone won’t allow that yet',
    why,
    choices: [{ text: 'open Settings', onPress: () => void Linking.openSettings() }],
    stay: 'not now',
  })

export default function AlertsScreen({ navigation }: NativeStackScreenProps<Screens, 'Alerts'>) {
  const { snapshot, location, savePushToken, forgetPushToken } = useApp()
  const insets = useSafeAreaInsets()
  const [on, setOn] = useState(chosen)
  const [busy, setBusy] = useState(false)
  const [stopped, setStopped] = useState<string | null>(null)

  // Permission can be taken away in Settings while the switch here stays on.
  const places = useRef<Watched[]>([])
  places.current = snapshot ? worthWatching(snapshot.haunts, snapshot.user.handle, location) : []
  const check = useCallback(async () => {
    const why = chosen().near ? await nearBlockedBy(false) : null
    setStopped(why)
    // It may just have been allowed, with no signal to refresh the map by.
    await keepWatch(places.current).catch((cause: unknown) => {
      if (!why) setStopped(cause instanceof Error ? cause.message : 'Try again in a moment.')
    })
  }, [])
  useEffect(() => {
    const quietly = () => void check().catch(() => undefined)
    quietly()
    const back = AppState.addEventListener('change', (state) => state === 'active' && quietly())
    return () => back.remove()
  }, [check])

  const change = async (work: () => Promise<string | null>) => {
    if (busy) return
    setBusy(true)
    try {
      const why = await work()
      if (why) offerSettings(why)
    } catch (cause) {
      say({ title: 'That didn’t work', why: cause instanceof Error ? cause.message : undefined })
    } finally {
      setOn(chosen())
      await check()
      setBusy(false)
    }
  }
  const near = (wanted: boolean) => change(async () => {
    if (!wanted) return chooseNear(false).then(() => null)
    // Kept on even if a permission is missing, so allowing it in Settings is
    // all that is left to do.
    await chooseNear(true)
    await nearBlockedBy(true)
    // What is missing shows under the switch, and goes once it is allowed.
    return null
  })
  const news = (wanted: boolean) => change(async () => {
    if (wanted) return keepNews(savePushToken, true)
    await stopNews(forgetPushToken)
    return null
  })

  return (
    <View style={styles.page}>
      <Header title="Alerts" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 32 }]}>
        <Choice title="When I’m near a place" on={on.near} busy={busy} onChange={near} stopped={stopped}>
          Haunt uses your location in the background, even when the app is closed, to tell you when you walk into the area around a
          place a friend left. Your phone works it out by itself. Where you are isn’t sent to anyone.
        </Choice>
        {newsReady && (
          <Choice title="When something happens" on={on.news} busy={busy} onChange={news} stopped={null}>
            Someone reaches one of your places, passes you theirs, or wants to know you.
          </Choice>
        )}
        <Text style={styles.small}>
          Once a day for each place at most, only for places you haven’t been to, and never for ones you haven’t been let into.
        </Text>
      </ScrollView>
    </View>
  )
}

function Choice({ title, on, busy, stopped, onChange, children }: {
  title: string
  on: boolean
  busy: boolean
  /** Why it is on, but not working. */
  stopped: string | null
  onChange: (wanted: boolean) => void
  children: string
}) {
  return (
    <Panel style={styles.choice}>
      <View style={styles.row}>
        <Text style={styles.title}>{title}</Text>
        <Switch
          accessibilityLabel={title}
          value={on}
          disabled={busy}
          onValueChange={onChange}
          trackColor={{ true: '#7d78b8', false: '#343438' }}
          ios_backgroundColor="#343438"
          thumbColor="#f7f7f8"
        />
      </View>
      <Text style={styles.small}>{children}</Text>
      {on && stopped && (
        <Text style={styles.stopped} accessibilityRole="button" onPress={() => void Linking.openSettings()}>
          Not working. {stopped}
        </Text>
      )}
    </Panel>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { gap: 14, paddingHorizontal: 20, paddingTop: 10 },
  choice: { gap: 10, paddingHorizontal: 18, paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { flex: 1, color: color.ink, fontSize: 15, fontWeight: '500' },
  small: { color: color.ink3, fontSize: 13, lineHeight: 19 },
  stopped: { color: color.fof, fontSize: 13, lineHeight: 19 },
})
