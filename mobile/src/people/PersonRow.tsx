/** One friend in a list: to look at, or to choose. */
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Friend } from '@haunt/domain'
import { Avatar, Panel } from '../components/ink'
import { color, mono } from '../theme'

export function PersonRow({ friend, chosen, onPress }: {
  friend: Friend
  /** Left out when this isn't a choice. */
  chosen?: boolean
  onPress: () => void
}) {
  const choice = chosen !== undefined
  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityLabel={friend.handle}
      accessibilityState={choice ? { checked: chosen } : undefined}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Panel style={[styles.row, chosen && styles.on]}>
        <Avatar handle={friend.handle} />
        <View style={styles.words}>
          <Text style={styles.handle} numberOfLines={1}>{friend.handle}</Text>
          {friend.vibes.length > 0 && <Text style={styles.small} numberOfLines={1}>{friend.vibes.join(' · ')}</Text>}
        </View>
        {choice && <View style={[styles.mark, chosen && styles.marked]} />}
      </Panel>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 12 },
  on: { backgroundColor: '#232326' },
  words: { flex: 1, minWidth: 0 },
  handle: { color: color.ink, fontFamily: mono, fontSize: 14 },
  small: { marginTop: 3, color: color.ink3, fontSize: 12 },
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  marked: { borderWidth: 6, borderColor: '#fff' },
})
