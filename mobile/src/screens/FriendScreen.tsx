/** A friend. Their places reach you by being passed, so none are listed here. */
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Header } from '../components/Header'
import { Avatar, Panel, Pill } from '../components/ink'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'

export default function FriendScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Friend'>) {
  const { snapshot } = useApp()
  const insets = useSafeAreaInsets()
  const { handle } = route.params
  const friend = snapshot?.friends.find((one) => one.handle === handle)
  return (
    <View style={styles.page}>
      <Header onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 32 }]}>
        <Avatar handle={handle} size={80} />
        <Text style={styles.name} accessibilityRole="header">{handle}</Text>
        {friend ? (
          <>
            {friend.vibes.length > 0 && (
              <View style={styles.wide}>
                <Text style={styles.label}>Their vibe</Text>
                <View style={styles.tags}>{friend.vibes.map((vibe) => <Pill key={vibe} label={vibe} />)}</View>
              </View>
            )}
            <Panel style={styles.mutual}>
              <Text style={styles.words}>{friend.mutualCount === 1 ? '1 mutual friend' : `${friend.mutualCount} mutual friends`}</Text>
            </Panel>
            <Text style={styles.small}>their haunts reach you through trust, not a list.</Text>
          </>
        ) : (
          <Text style={styles.small}>you don’t know each other any more, so there is nothing here to show.</Text>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { alignItems: 'center', gap: 22, paddingHorizontal: 20, paddingTop: 20 },
  name: { marginTop: -4, color: color.ink, fontSize: 24, fontWeight: '500', letterSpacing: -0.4 },
  wide: { alignSelf: 'stretch', gap: 12 },
  label: { color: color.ink2, fontSize: 15, fontWeight: '500' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  mutual: { alignSelf: 'stretch', paddingHorizontal: 18, paddingVertical: 16 },
  words: { color: color.ink2, fontSize: 14 },
  small: { color: color.ink3, fontSize: 13, lineHeight: 20, textAlign: 'center' },
})
