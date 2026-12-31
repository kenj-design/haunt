/** Hand-drawn pieces: the web app's `ink-surface` look. */
import type { ComponentType, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import type { LineageRole } from '@haunt/domain'
import { buttonLine, cardLine, pillLine, scribble } from '../art/generated'
import { color } from '../theme'
import { BackIcon } from './icons'
import { RoundButton } from './ui'

/** Stretched to whatever it sits in, as the web's backgrounds are. */
const Drawn = ({ xml }: { xml: string }) => (
  <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <SvgXml xml={xml} width="100%" height="100%" />
  </View>
)

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.panel, style]}>
      {children}
      <View style={styles.edge} pointerEvents="none"><Drawn xml={cardLine} /></View>
    </View>
  )
}

export function InkButton({
  children,
  onPress,
  busy = false,
  disabled = false,
  quiet = false,
}: {
  children: string
  onPress?: () => void
  busy?: boolean
  disabled?: boolean
  quiet?: boolean
}) {
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.button, disabled && styles.faded, pressed && styles.pressed]}
    >
      {!quiet && <Drawn xml={buttonLine} />}
      {busy ? <ActivityIndicator size="small" color={color.ink2} /> : <Text style={[styles.label, quiet && styles.quiet]}>{children}</Text>}
    </Pressable>
  )
}

/** `on` is off only while choosing: a tag a place has is always filled in. */
export function Pill({ label, on = true }: { label: string; on?: boolean }) {
  return (
    <View style={styles.pill}>
      {on && (
        <View style={[StyleSheet.absoluteFill, styles.pillFill]} pointerEvents="none">
          <SvgXml xml={scribble} width="100%" height="100%" />
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, !on && styles.pillEmpty]}><Drawn xml={pillLine} /></View>
      <Text style={[styles.pillText, !on && styles.pillOff]}>{label}</Text>
    </View>
  )
}

export function Avatar({ handle, role = 'visitor', size = 34 }: { handle: string; role?: LineageRole; size?: number }) {
  const anon = role === 'anon'
  return (
    <View
      accessible
      accessibilityLabel={anon ? 'anonymous person' : handle}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Text style={{ color: '#f0f0f2', fontSize: size * 0.4, fontWeight: '500' }} allowFontScaling={false}>
        {anon ? '?' : handle.replace('@', '').charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  )
}

/** The bar above a screen, and the way back. */
export function Header({ title, onBack, children }: { title?: string; onBack: () => void; children?: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6, paddingRight: Math.max(16, insets.right) }]}>
      <RoundButton label="back" onPress={onBack}><BackIcon size={18} /></RoundButton>
      {title && <Text style={styles.title} accessibilityRole="header">{title}</Text>}
      {children}
    </View>
  )
}

/** A small line icon with a line of words beside it. */
export function Line({ Icon, children }: { Icon: ComponentType<{ size?: number; tint?: string }>; children: ReactNode }) {
  return (
    <View style={styles.line}>
      <Icon size={15} tint={color.ink3} />
      <Text style={styles.lineText}>{children}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { backgroundColor: color.panel, borderRadius: 10 },
  // The drawing leaves a margin round its line; this puts the line on the edge.
  edge: { position: 'absolute', left: '-1.2%', right: '-1.2%', top: '-2.4%', bottom: '-3%' },
  button: { minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  faded: { opacity: 0.4 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.985 }] },
  label: { color: '#f2f2f4', fontSize: 16, fontWeight: '500', letterSpacing: -0.2 },
  quiet: { color: '#bdbdc2', fontSize: 15 },
  pill: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 15, paddingVertical: 7 },
  pillFill: { borderRadius: 17, overflow: 'hidden', backgroundColor: '#232326' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '500' },
  pillEmpty: { opacity: 0.55 },
  pillOff: { color: 'rgba(240,240,243,0.7)' },
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(235,235,238,0.46)', backgroundColor: '#1a1a1d' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: color.page },
  title: { flex: 1, color: color.ink, fontSize: 20, fontWeight: '600', letterSpacing: -0.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  lineText: { flex: 1, color: color.ink3, fontSize: 13, lineHeight: 18 },
})
