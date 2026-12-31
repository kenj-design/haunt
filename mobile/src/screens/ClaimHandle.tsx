/**
 * The one onboarding step an account cannot do without: a handle.
 *
 * The full welcome comes later. Until then this keeps a new account from
 * reaching the map under the placeholder name the database gave it.
 */
import { useState } from 'react'
import { isValidUsername } from '@haunt/lib/username'
import { nameplate } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { Button, Field, FormNote } from '../components/ui'
import { useApp } from '../state/AppState'

export default function ClaimHandle() {
  const { username, claimHandle, signOut } = useApp()
  const [handle, setHandle] = useState(username ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = isValidUsername(handle)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'something went wrong')
      setBusy(false)
    }
  }
  const claim = () => {
    if (ready && !busy) void run(() => claimHandle(handle))
  }

  return (
    <FormScreen
      art={nameplate}
      title="What do they call you?"
      body="The name friends will see beside the places you leave for them."
    >
      <Field
        prefix="@"
        accessibilityLabel="handle"
        placeholder="yourname"
        value={handle}
        onChangeText={(text) => {
          setHandle(text.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30))
          setError(null)
        }}
        returnKeyType="go"
        onSubmitEditing={claim}
      />
      <FormNote
        error={error}
        hint={handle && !ready ? 'letters, numbers, dots and underscores, three to thirty of them' : null}
      />
      <Button disabled={!ready || busy} onPress={claim}>
        {busy ? 'checking…' : 'claim this name'}
      </Button>
      <Button quiet disabled={busy} onPress={() => void run(signOut)}>
        sign out
      </Button>
    </FormScreen>
  )
}
