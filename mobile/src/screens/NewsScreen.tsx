/** Quiet news: someone reached a place, or handed one on. Nothing else speaks here. */
import { useEffect } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { envelope } from '../art/generated'
import { Empty } from '../components/Empty'
import { Header } from '../components/Header'
import { FootprintsIcon, MailIcon, PinIcon } from '../components/icons'
import { Avatar, Panel } from '../components/ink'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'

const ICON = { visit: FootprintsIcon, pass: MailIcon, anon: PinIcon }

export default function NewsScreen({ navigation }: NativeStackScreenProps<Screens, 'News'>) {
  const { snapshot, markNewsRead } = useApp()
  const insets = useSafeAreaInsets()
  const unread = !!snapshot?.notificationsUnread
  // Opening this is what reads it. If that doesn't get through, the dot stays.
  useEffect(() => {
    if (unread) void markNewsRead().catch(() => undefined)
  }, [])

  const news = snapshot?.notifications ?? []
  return (
    <View style={styles.page}>
      <Header title="Quiet news" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 32 }]}>
        {news.length === 0 && (
          <Empty art={envelope}>nothing yet. this fills in when someone reaches one of your places, or hands one on.</Empty>
        )}
        {news.map(({ id, kind, text, time, hauntId, actorHandle }) => {
          const Icon = ICON[kind]
          // The place may have gone since, and then there is nowhere to go.
          const here = snapshot?.haunts.some((haunt) => haunt.id === hauntId)
          return (
            <Pressable
              key={id}
              accessibilityRole={here ? 'button' : undefined}
              disabled={!here}
              // A pass is about the place. A visit is about its chain growing.
              onPress={() => navigation.navigate(kind === 'pass' ? 'Haunt' : 'Lineage', { id: hauntId })}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Panel style={styles.row}>
                <Avatar handle={actorHandle ?? '?'} role={actorHandle ? 'visitor' : 'anon'} size={38} />
                <View style={styles.fill}>
                  <Text style={styles.text}>{text}</Text>
                  <Text style={styles.small}>{time}</Text>
                </View>
                <Icon size={16} tint={kind === 'pass' ? color.noteInk : color.ink3} />
              </Panel>
            </Pressable>
          )
        })}
        <Text style={[styles.small, styles.end]}>haunt only speaks when something happened in the real world</Text>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { gap: 10, paddingHorizontal: 20, paddingTop: 10 },
  pressed: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  fill: { flex: 1, minWidth: 0 },
  text: { color: color.ink, fontSize: 14, lineHeight: 20 },
  small: { marginTop: 3, color: color.ink3, fontSize: 12, lineHeight: 18 },
  end: { marginTop: 24, textAlign: 'center' },
})
