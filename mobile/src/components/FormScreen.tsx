/** A drawing, a headline and a form, laid out to survive the keyboard. */
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SvgXml } from 'react-native-svg'
import { color } from '../theme'

export default function FormScreen({
  art,
  title,
  body,
  children,
}: {
  art: string
  title: string
  body: string
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const artHeight = Math.max(88, Math.min(180, height * 0.36 - 128))

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(28, insets.top), paddingBottom: Math.max(24, insets.bottom) },
        ]}
      >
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
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 20 },
  art: { alignItems: 'center', marginBottom: 22 },
  title: { color: color.ink, fontSize: 32, lineHeight: 35, fontWeight: '600', letterSpacing: -1.4 },
  body: { marginTop: 12, color: 'rgba(255,255,255,0.58)', fontSize: 15, lineHeight: 22 },
  form: { marginTop: 24, gap: 10 },
})
