/** Leaving Haunt for good. Slow on purpose: a password, then one more question. */
import { useState } from 'react'
import { Alert } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { usePreventRemove } from '@react-navigation/native'
import { archway } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { InkButton } from '../components/ink'
import { Field, FormNote } from '../components/ui'
import type { Screens } from '../navigation'
import { useApp } from '../state/AppState'

export default function DeleteAccountScreen({ navigation }: NativeStackScreenProps<Screens, 'DeleteAccount'>) {
  const { snapshot, deleteAccount } = useApp()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  usePreventRemove(busy, () => undefined)

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      // Ends on the sign-in page, taking this screen with it.
      await deleteAccount(password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t delete your account')
      setBusy(false)
    }
  }
  const ask = () => {
    if (password.length < 8 || busy) return
    Alert.alert(`Delete ${snapshot?.user.handle ?? 'your account'} for good?`, 'This can’t be undone, by you or by us.', [
      { text: 'Keep my account', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: () => void remove() },
    ])
  }

  return (
    <FormScreen
      art={archway}
      title="Delete your account."
      body="Everything you made goes with it, straight away: the places you left, their notes and photos, your visits, keepsakes and friends. People you passed a place to lose it too."
      onBack={() => !busy && navigation.goBack()}
    >
      <Field accessibilityLabel="your password" placeholder="your password" secureTextEntry autoComplete="current-password" textContentType="password" editable={!busy} value={password} onChangeText={(text) => { setPassword(text); setError(null) }} returnKeyType="go" onSubmitEditing={ask} />
      <FormNote error={error} hint="your password, to prove this is you" />
      <InkButton busy={busy} disabled={password.length < 8} onPress={ask}>delete my account</InkButton>
    </FormScreen>
  )
}
