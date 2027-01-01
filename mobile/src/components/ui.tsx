/** Pieces more than one screen uses. */
import { useLayoutEffect, useRef, useState } from 'react'
import type { ComponentRef, ReactNode, Ref } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { color } from '../theme'
import { Panel } from './ink'

export type FieldRef = ComponentRef<typeof TextInput>

/** Drawn like every other box, so a form doesn't look like it came from another app. */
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
  const had = input.value?.length ?? 0
  // A form empties its own boxes once it has saved, which nothing here hears about.
  const pale = filled && had > 0
  const change = (text: string) => {
    if (input.secureTextEntry) setFilled(text.length > 0 && (pale || text.length - had > 7))
    onChangeText?.(text)
  }
  // Return can arrive before the last letter has been drawn, and a form would
  // then send itself without it. A frame later it has the whole text.
  const submit = useRef(onSubmitEditing)
  useLayoutEffect(() => {
    submit.current = onSubmitEditing
  })
  return (
    <Panel bright={focused} style={[styles.field, pale && styles.fieldFilled]}>
      {prefix && <Text style={styles.prefix}>{prefix}</Text>}
      <TextInput
        ref={ref}
        placeholderTextColor={color.hint}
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
        style={[styles.input, pale && styles.inputFilled]}
      />
    </Panel>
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
  field: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 },
  fieldFilled: { backgroundColor: '#d9d9de' },
  inputFilled: { color: '#000' },
  prefix: { color: color.ink3, fontSize: 16, marginRight: 6 },
  input: { flex: 1, color: color.ink, fontSize: 16, paddingVertical: 14 },
  note: { minHeight: 38, paddingTop: 10 },
  noteText: { color: 'rgba(255,255,255,0.55)', fontSize: 13, textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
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
