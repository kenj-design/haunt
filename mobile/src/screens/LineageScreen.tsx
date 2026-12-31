/**
 * The haunting: everyone a place has passed through, oldest first.
 *
 * People who founded it together share one card at the top. Someone outside the
 * viewer's circle still counts, but isn't named.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isGroupFounded } from '@haunt/domain'
import type { LineageEntry } from '@haunt/domain'
import { archway } from '../art/generated'
import { InkArt } from '../components/InkArt'
import { GonePlace } from '../components/GonePlace'
import { Header } from '../components/Header'
import { Avatar, Panel } from '../components/ink'
import { Artwork } from '../map/HauntArt'
import { isHidden } from '../map/places'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { color, column, mono } from '../theme'

export default function LineageScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Lineage'>) {
  const { snapshot } = useApp()
  const insets = useSafeAreaInsets()
  const haunt = snapshot?.haunts.find(({ id }) => id === route.params.id)
  if (!snapshot || !haunt || isHidden(haunt, snapshot.user.handle)) return <GonePlace onBack={navigation.popToTop} />

  const person = ({ handle, role }: LineageEntry) => role !== 'anon' && handle !== snapshot.user.handle
  const together = (action: string) => isGroupFounded(haunt) && action === 'founded together'
  const founding = haunt.lineage.filter(({ action }) => together(action))
  const chain = haunt.lineage.filter(({ action }) => !together(action))

  return (
    <View style={styles.page}>
      <Header title="The Haunting" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 32 }]}>
        <Panel style={styles.place}>
          <Artwork haunt={haunt} hidden={false} width={48} height={48} style={styles.thumb} />
          <View style={styles.fill}>
            <Text style={styles.name} numberOfLines={1}>{haunt.name}</Text>
            <Text style={styles.small}>{haunt.visitorCount} {haunt.visitorCount === 1 ? 'person has' : 'people have'} made it</Text>
          </View>
        </Panel>

        {founding.length > 0 && (
          <Panel style={styles.founding}>
            <Text style={styles.did}>founded together</Text>
            <View style={styles.founders}>
              {founding.map((entry) => <Avatar key={entry.handle} handle={entry.handle} role={entry.role} />)}
            </View>
            <Text style={[styles.did, styles.handle]}>{founding.map(({ handle }) => handle).join(' · ')}</Text>
            {founding.filter(({ note }) => note).map((entry) => (
              <Text key={entry.handle} style={styles.note}>“{entry.note}” <Text style={styles.handle}>{entry.handle}</Text></Text>
            ))}
            <Text style={styles.small}>{founding[0].time}</Text>
          </Panel>
        )}

        <View>
          {chain.map((entry, index) => (
            <View key={index} style={styles.entry}>
              <View style={styles.rail}>
                <Avatar handle={entry.handle} role={entry.role} />
                {index < chain.length - 1 && <View style={styles.thread} />}
              </View>
              <View style={[styles.fill, styles.words]}>
                <Text style={styles.did}>
                  <Text
                    style={[styles.handle, styles.who]}
                    // Their note may be the problem, so there has to be a way from here to them.
                    accessibilityRole={person(entry) ? 'link' : undefined}
                    onPress={person(entry) ? () => navigation.navigate('Friend', { handle: entry.handle }) : undefined}
                  >{entry.handle}</Text> {entry.action}
                </Text>
                <Text style={styles.small}>{entry.time}</Text>
                {!!entry.note && <Panel style={styles.noteCard}><Text style={styles.note}>“{entry.note}”</Text></Panel>}
              </View>
            </View>
          ))}
          {haunt.lineage.length === 0 && (
            <View style={styles.empty}>
              <InkArt art={archway} height={112} tilt={-1.4} />
              <Text style={styles.small}>this chain hasn’t started yet</Text>
            </View>
          )}
        </View>
        <Text style={[styles.small, styles.end]}>a haunt travels only as far as people are willing to go</Text>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { flex: 1, backgroundColor: color.page },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 26 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  thumb: { borderRadius: 14 },
  name: { color: color.ink, fontSize: 16, fontWeight: '500' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 18 },
  founding: { padding: 20, gap: 12 },
  founders: { flexDirection: 'row', gap: 8 },
  entry: { flexDirection: 'row', gap: 16 },
  rail: { alignItems: 'center' },
  thread: { flex: 1, width: 1, marginVertical: 4, backgroundColor: color.line },
  words: { paddingTop: 5, paddingBottom: 28 },
  did: { color: color.ink2, fontSize: 14, lineHeight: 20 },
  who: { color: color.ink },
  handle: { fontFamily: mono, fontStyle: 'normal' },
  noteCard: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 12 },
  note: { color: color.noteInk, fontSize: 14, lineHeight: 21 },
  empty: { alignItems: 'center', gap: 16, paddingVertical: 24 },
  end: { textAlign: 'center' },
})
