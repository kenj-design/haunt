/** Words for a place already left. Friends read them before they go. */
import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import type { Haunt } from '@haunt/domain'
import { InkButton, Panel } from '../components/ink'
import { PencilIcon } from '../components/icons'
import { PressableRow } from '../components/PressableRow'
import { FormNote } from '../components/ui'
import { useApp } from '../state/AppState'
import { color } from '../theme'

const SHORTEST = 20
const LONGEST = 280

export function AddStory({ haunt }: { haunt: Haunt }) {
  const { addStory } = useApp()
  const [open, setOpen] = useState(false)
  const [story, setStory] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const typed = story.trim().length

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      // Once it lands the place has a story, and this whole panel goes.
      await addStory(haunt.id, story.trim())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t save that story')
      setBusy(false)
    }
  }

  return (
    <View>
      <PressableRow label="add a story" expanded={open} onPress={() => setOpen(!open)}>
        <View style={styles.fill}>
          <Text style={styles.title}>add a story</Text>
          {/* The server opens a place to the circle when it gets a story. */}
          <Text style={styles.small}>{haunt.audience === 'circle' ? 'friends read it before they go' : 'saving one opens this place to your circle'}</Text>
        </View>
        <PencilIcon size={16} tint={color.ink3} />
      </PressableRow>
      {open && (
        <View style={styles.editor}>
          <Panel>
            <TextInput
              autoFocus
              multiline
              scrollEnabled={false}
              value={story}
              onChangeText={setStory}
              maxLength={LONGEST}
              editable={!busy}
              placeholder="what makes this place special?"
              placeholderTextColor="rgba(235,235,238,0.48)"
              accessibilityLabel="story about this place"
              selectionColor={color.unvisited}
              keyboardAppearance="dark"
              style={styles.input}
            />
          </Panel>
          <FormNote error={error} hint={typed < SHORTEST ? `${SHORTEST - typed} more to go` : `${story.length} / ${LONGEST}`} />
          <InkButton busy={busy} disabled={typed < SHORTEST} onPress={() => void save()}>save story</InkButton>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  title: { color: color.ink, fontSize: 14, fontWeight: '600' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 17 },
  editor: { marginTop: 12 },
  input: { minHeight: 110, padding: 16, color: color.ink, fontSize: 16, lineHeight: 24, textAlignVertical: 'top' },
})
