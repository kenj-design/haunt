/** Pieces more than one screen uses. */
import { useLayoutEffect, useRef, useState } from 'react'
import type { ComponentRef, ReactNode, Ref } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { color } from '../theme'

export function Button({
  children,
  onPress,
  disabled = false,
  quiet = false,
}: {
  children: string
  onPress: () => void
  disabled?: boolean
  quiet?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        !quiet && styles.solid,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={quiet ? styles.quietLabel : styles.solidLabel}>{children}</Text>
    </Pressable>
  )
}

export type FieldRef = ComponentRef<typeof TextInput>

export function Field({
  prefix,
  ref,
  onSubmitEditing,
  onChangeText,
  ...input
}: TextInputProps & { prefix?: string; ref?: Ref<FieldRef> }) {
  const [focused, setFocused] = useState(false)
  // iOS writes the strong password it offers in black, for a box it expects to be
  // pale. It arrives all at once, where typing comes a letter at a time.
  const [filled, setFilled] = useState(false)
  const change = (text: string) => {
    if (input.secureTextEntry) setFilled((before) => text.length > 0 && (before || text.length - (input.value?.length ?? 0) > 7))
    onChangeText?.(text)
  }
  // Return can arrive before the last letter has been drawn, and a form would
  // then send itself without it. A frame later it has the whole text.
  const submit = useRef(onSubmitEditing)
  useLayoutEffect(() => {
    submit.current = onSubmitEditing
  })
  return (
    <View style={[styles.field, focused && styles.fieldFocused, filled && styles.fieldFilled]}>
      {prefix && <Text style={styles.prefix}>{prefix}</Text>}
      <TextInput
        ref={ref}
        placeholderTextColor="rgba(255,255,255,0.4)"
        selectionColor={color.unvisited}
        keyboardAppearance="dark"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        {...input}
        onChangeText={change}
        onSubmitEditing={onSubmitEditing && ((event) => requestAnimationFrame(() => submit.current?.(event)))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, filled && styles.inputFilled]}
      />
    </View>
  )
}

/** The line under a form: what went wrong, or why the button is dark. */
export function FormNote({ error, hint }: { error: string | null; hint: string | null }) {
  return (
    <View style={styles.note} accessibilityLiveRegion="polite">
      <Text style={[styles.noteText, error ? { color: color.fof } : null]}>{error ?? hint ?? ''}</Text>
    </View>
  )
}

export function RoundButton({
  label,
  onPress,
  children,
}: {
  label: string
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  solid: { backgroundColor: color.ink },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  solidLabel: { color: color.bg, fontSize: 16, fontWeight: '600' },
  quietLabel: { color: 'rgba(255,255,255,0.62)', fontSize: 14 },
  field: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(24,26,32,0.8)',
    paddingHorizontal: 16,
  },
  fieldFocused: { borderColor: 'rgba(226,228,232,0.3)' },
  fieldFilled: { backgroundColor: '#d9d9de' },
  inputFilled: { color: '#000' },
  prefix: { color: 'rgba(255,255,255,0.45)', fontSize: 16, marginRight: 6 },
  input: { flex: 1, color: color.ink, fontSize: 16, paddingVertical: 14 },
  note: { minHeight: 38, paddingTop: 10 },
  noteText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, textAlign: 'center' },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: color.inkLine,
    backgroundColor: 'rgba(8,9,12,0.92)',
  },
})
