/** A drawing, a headline and a form, laid out to survive the keyboard. */
import { useEffect, useRef } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import { color, column } from '../theme'
import { BackIcon } from './icons'
import { RoundButton } from './ui'

export default function FormScreen({
  art,
  title,
  body,
  onBack,
  children,
}: {
  art: string
  title: string
  body: string
  onBack?: () => void
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  // With the keyboard up, the button matters more than the drawing.
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => page.current?.scrollToEnd({ animated: true }))
    return () => shown.remove()
  }, [])
  const artHeight = Math.max(88, Math.min(180, height * 0.36 - 128))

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
        <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <SvgXml xml={art} height={artHeight} width="100%" />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.body}>{body}</Text>
        <View style={styles.form}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.bg },
  back: { position: 'absolute', left: 16 },
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20 },
  art: { alignItems: 'center', marginBottom: 22 },
  title: { color: color.ink, fontSize: 32, lineHeight: 35, fontWeight: '600', letterSpacing: -1.4 },
  body: { marginTop: 12, color: 'rgba(255,255,255,0.58)', fontSize: 15, lineHeight: 22 },
  form: { marginTop: 24, gap: 10 },
})
