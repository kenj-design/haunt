/** A short while to fix the words on a place just left, for whoever left it. */
import { useEffect, useState } from 'react'
import { AccessibilityInfo, StyleSheet, Text, TextInput, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { EDIT_MINUTES, editMinutesLeft } from '@haunt/domain'
import type { Haunt } from '@haunt/domain'
import { InkButton, Panel } from '../components/ink'
import { PencilIcon } from '../components/icons'
import { PressableRow } from '../components/PressableRow'
import { FormNote } from '../components/ui'
import { LONGEST_NAME, LONGEST_NOTE } from '../leave/limits'
import { useApp } from '../state/AppState'
import { color } from '../theme'

export function EditWords({ haunt, startOpen = false }: { haunt: Haunt; startOpen?: boolean }) {
  const { editHaunt, waiting } = useApp()
  const [open, setOpen] = useState(startOpen)
  const [name, setName] = useState(haunt.name)
  const [note, setNote] = useState(haunt.arrivalNote)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])
  // The time starts once the place is on the map, so one still on the phone has all of it.
  const unsent = waiting.some(({ change }) => change.kind === 'drop' && change.hauntId === haunt.id)
  const minutes = unsent ? EDIT_MINUTES : editMinutesLeft(haunt, now)
  // Someone mid-sentence keeps their words on screen, even if they're too late.
  if (!open && !minutes) return null

  const title = haunt.arrivalNote ? 'change the note or name' : 'add a note'
  const left = unsent ? `for ${EDIT_MINUTES} minutes once it’s sent` : `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`
  const same = name.trim() === haunt.name && note.trim() === haunt.arrivalNote

  const toggle = () => {
    if (!open) {
      setName(haunt.name)
      setNote(haunt.arrivalNote)
      setError(null)
    }
    setOpen(!open)
  }
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await editHaunt(haunt.id, name.trim(), note.trim())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      AccessibilityInfo.announceForAccessibility('saved')
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t save that')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View>
      <PressableRow label={`${title}, ${left}`} expanded={open} onPress={toggle}>
        <View style={styles.fill}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.small}>{minutes ? left : 'the time to change this is up'}</Text>
        </View>
        <PencilIcon size={16} tint={color.ink3} />
      </PressableRow>
      {open && (
        <View style={styles.editor}>
          <Panel>
            <Text style={styles.label}>note</Text>
            <TextInput
              autoFocus
              multiline
              scrollEnabled={false}
              value={note}
              onChangeText={setNote}
              maxLength={LONGEST_NOTE}
              editable={!busy}
              placeholder="for whoever gets here…"
              placeholderTextColor={color.hint}
              accessibilityLabel="note, opens on arrival"
              selectionColor={color.unvisited}
              keyboardAppearance="dark"
              style={styles.note}
            />
          </Panel>
          <Panel>
            <Text style={styles.label}>name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={LONGEST_NAME}
              editable={!busy}
              placeholder="name this place"
              placeholderTextColor={color.hint}
              accessibilityLabel="name of this place"
              selectionColor={color.unvisited}
              keyboardAppearance="dark"
              returnKeyType="done"
              style={styles.name}
            />
          </Panel>
          <View>
            <FormNote error={error} hint={name.trim() ? `${note.length} / ${LONGEST_NOTE}` : 'it needs a name'} />
            <InkButton busy={busy} disabled={!minutes || !name.trim() || same} onPress={() => void save()}>save</InkButton>
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  title: { color: color.ink, fontSize: 14, fontWeight: '600' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 17 },
  editor: { marginTop: 12, gap: 12 },
  label: { paddingTop: 12, paddingHorizontal: 16, color: color.ink3, fontSize: 12 },
  name: { minHeight: 44, paddingHorizontal: 16, paddingBottom: 6, color: color.ink, fontSize: 17, fontWeight: '600' },
  note: { minHeight: 96, paddingTop: 6, paddingHorizontal: 16, paddingBottom: 14, color: color.ink, fontSize: 16, lineHeight: 24, textAlignVertical: 'top' },
})
