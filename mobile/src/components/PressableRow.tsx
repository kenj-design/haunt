import type { ReactNode } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { Panel } from './ink'

/** A drawn card that goes somewhere. */
export function PressableRow({ label, expanded, onPress, children }: { label: string; expanded?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }} onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      <Panel style={styles.row}>{children}</Panel>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
  pressed: { opacity: 0.7 },
})
