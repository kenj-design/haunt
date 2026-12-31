/** A drawing, a headline and a form, laid out to survive the keyboard. */
import { useEffect, useRef } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { color, column } from '../theme'
import { BackIcon } from './icons'
import { InkArt } from './InkArt'
import { RoundButton } from './ui'

export default function FormScreen({
  art,
  tilt = 0,
  title,
  big = false,
  body,
  onBack,
  children,
}: {
  art: string
  tilt?: number
  title: string
  /** For a screen that is mostly its headline. */
  big?: boolean
  body?: string
  onBack?: () => void
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  // With the keyboard up, the button matters more than the drawing.
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => page.current?.scrollToEnd({ animated: true }))
    return () => shown.remove()
  }, [])
  const artHeight = Math.max(88, Math.min(260, height * 0.42 - 128))

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        contentContainerStyle={[
          column,
          styles.content,
          { paddingTop: Math.max(28, insets.top) + (onBack ? 58 : 0), paddingBottom: Math.max(24, insets.bottom) },
        ]}
      >
        {onBack && (
          <View style={[styles.back, { top: insets.top + 6 }]}>
            <RoundButton label="back" onPress={onBack}><BackIcon size={18} /></RoundButton>
          </View>
        )}
        {/* Keyed, so a page that changes its picture draws the new one from nothing. */}
        <View style={styles.art}><InkArt key={art} art={art} height={artHeight} width={Math.min(width - 72, 300)} tilt={tilt} /></View>
        <Text style={[styles.title, big && styles.big]} accessibilityRole="header">
          {title}
        </Text>
        {!!body && <Text style={styles.body}>{body}</Text>}
        <View style={styles.form}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.bg },
  back: { position: 'absolute', left: 16 },
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20 },
  // Room to spare goes round the drawing, so the page is full from top to bottom.
  art: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  title: { color: color.ink, fontSize: 32, lineHeight: 35, fontWeight: '600', letterSpacing: -1.4 },
  big: { fontSize: 44, lineHeight: 47, fontWeight: '700', letterSpacing: -2 },
  body: { marginTop: 12, color: 'rgba(255,255,255,0.58)', fontSize: 15, lineHeight: 22 },
  form: { marginTop: 24, gap: 10 },
})
