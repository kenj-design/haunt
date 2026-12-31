import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { color } from '../theme'
import { BackIcon } from './icons'
import { OfflineLine } from './OfflineLine'
import { RoundButton } from './ui'

/** The bar above a screen, and the way back. */
export function Header({ title, onBack, children }: { title?: string; onBack: () => void; children?: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.bar}>
      <View style={[styles.header, { paddingTop: insets.top + 6, paddingRight: Math.max(16, insets.right) }]}>
        <RoundButton label="back" onPress={onBack}><BackIcon size={18} /></RoundButton>
        {title && <Text style={styles.title} accessibilityRole="header">{title}</Text>}
        {children}
      </View>
      <OfflineLine style={styles.offline} />
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { backgroundColor: color.page },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 10 },
  title: { flex: 1, color: color.ink, fontSize: 20, fontWeight: '600', letterSpacing: -0.5 },
  offline: { paddingBottom: 10 },
})
