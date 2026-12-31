/** Changing the username and password. Leaving the new password empty keeps the old one. */
import { useState } from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import * as Haptics from 'expo-haptics'
import { isValidUsername, normalizeUsername } from '@haunt/lib/username'
import { key } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { InkButton } from '../components/ink'
import { Field, FormNote } from '../components/ui'
import type { Screens } from '../navigation'
import { cleanHandle } from '../people/rules'
import { useApp } from '../state/AppState'

export default function SignInDetailsScreen({ navigation }: NativeStackScreenProps<Screens, 'SignInDetails'>) {
  const { username: before, changeSignIn } = useApp()
  const [current, setCurrent] = useState('')
  const [username, setUsername] = useState(before ?? '')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const fresh = password.length > 0 || again.length > 0
  const changed = fresh || normalizeUsername(username) !== before
  const hint = saved ?? (
    username && !isValidUsername(username) ? 'letters, numbers, dots and underscores, three to thirty of them'
      : password.length > 0 && password.length < 8 ? 'eight characters or more'
        : again.length > 0 && password !== again ? 'those two do not match'
          : changed && current.length < 8 ? 'your current password, to prove this is you'
            : null)
  const ready = changed && current.length >= 8 && isValidUsername(username) && (!fresh || (password.length >= 8 && password === again))

  const edit = (set: (text: string) => void) => (text: string) => {
    set(text)
    setSaved(null)
    setError(null)
  }
  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await changeSignIn(normalizeUsername(username), password, current)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setSaved(fresh ? `saved. sign in with ${normalizeUsername(username)} and your new password` : `saved. your username is now ${normalizeUsername(username)}`)
      setCurrent('')
      setPassword('')
      setAgain('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t save that')
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormScreen
      art={key}
      tilt={-1.2}
      title="Change how you sign in."
      body="This is not the name friends see. Keep the password somewhere safe: with no email address on the account, nobody can send you a new one."
      onBack={navigation.goBack}
    >
      <Field accessibilityLabel="current password" placeholder="current password" secureTextEntry autoComplete="current-password" textContentType="password" value={current} onChangeText={edit(setCurrent)} />
      <Field prefix="@" accessibilityLabel="username" placeholder="yourname" autoComplete="username" textContentType="username" value={username} onChangeText={(text) => edit(setUsername)(cleanHandle(text))} />
      <Field accessibilityLabel="new password" placeholder="new password, or empty to keep yours" secureTextEntry autoComplete="new-password" textContentType="newPassword" value={password} onChangeText={edit(setPassword)} />
      {fresh && (
        <Field accessibilityLabel="confirm new password" placeholder="confirm new password" secureTextEntry autoComplete="new-password" textContentType="newPassword" value={again} onChangeText={edit(setAgain)} returnKeyType="go" onSubmitEditing={() => void save()} />
      )}
      <FormNote error={error} hint={hint} />
      <InkButton busy={busy} disabled={!ready} onPress={() => void save()}>save</InkButton>
    </FormScreen>
  )
}
