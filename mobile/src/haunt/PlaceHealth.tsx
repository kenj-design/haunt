/** How a place is doing. Only its finder sees numbers; everyone else sees fog. */
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { Haunt } from '@haunt/domain'
import { PressableRow } from '../components/PressableRow'
import { color } from '../theme'

export function PlaceHealth({ health }: { health: Haunt['health'] }) {
  const [open, setOpen] = useState(false)
  const rows = [
    ['visits', health.velocity, '50%'],
    ['closeness', health.networkDistance, '30%'],
    ['passes that led to visits', health.conversion, '20%'],
  ] as const
  const words = health.score >= 80 ? 'clear and well kept' : health.score >= 50 ? 'resting under a light fog' : 'fading into the fog'
  return (
    <View>
      <PressableRow label={`place health, ${health.score} of 100, ${words}`} expanded={open} onPress={() => setOpen(!open)}>
        <View>
          <Text style={styles.title}>place health</Text>
          <Text style={styles.small}>only you can see this</Text>
        </View>
        <Text style={styles.score}>{health.score}<Text style={styles.small}> / 100</Text></Text>
      </PressableRow>
      {open && (
        <View style={styles.details}>
          <Text style={styles.words}>{words}</Text>
          {rows.map(([label, value, weight]) => (
            <View key={label}>
              <View style={styles.label}>
                <Text style={styles.small}>{label} · {weight}</Text>
                <Text style={styles.small}>{value}</Text>
              </View>
              <View style={styles.track}><View style={[styles.bar, { width: `${Math.min(100, Math.max(0, value))}%` }]} /></View>
            </View>
          ))}
          <Text style={styles.small}>More activity thickens the fog on friends’ maps; quiet clears it.</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  title: { color: color.ink, fontSize: 14, fontWeight: '600' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 17, fontWeight: '400' },
  score: { color: color.ink, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  details: { gap: 14, paddingHorizontal: 18, paddingTop: 14 },
  words: { color: color.ink2, fontSize: 14 },
  label: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { marginTop: 6, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  bar: { height: 3, backgroundColor: '#bcbcc1' },
})
