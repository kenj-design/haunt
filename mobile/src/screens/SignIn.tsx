import { useEffect, useRef, useState } from 'react'
import { isValidUsername } from '@haunt/lib/username'
import { lamp, nameplate } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { Button, Field, FormNote } from '../components/ui'
import type { FieldRef } from '../components/ui'
import { InviteCard, PasteInvite } from '../invites/InviteCard'
import { useApp } from '../state/AppState'

const cleanName = (text: string) => text.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30)

export default function SignIn() {
  const { signIn, createAccount, signedOutNote } = useApp()
  const [creating, setCreating] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const passwordField = useRef<FieldRef>(null)
  const confirmField = useRef<FieldRef>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const ready =
    isValidUsername(username) &&
    // Every account has eight or more, and the shared code refuses fewer.
    password.length >= 8 &&
    (!creating || password === confirmation)

  const hint = (() => {
    if (ready || busy) return null
    if (username.length > 0 && !isValidUsername(username)) {
      return 'letters, numbers, dots and underscores, three to thirty of them'
    }
    if (password.length > 0 && password.length < 8) return 'eight characters or more'
    if (creating && confirmation.length > 0 && password !== confirmation) return 'those two do not match'
    return null
  })()

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await (creating ? createAccount(username, password) : signIn(username, password))
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'something went wrong')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const switchMode = () => {
    setCreating(!creating)
    setError(null)
    setPassword('')
    setConfirmation('')
  }

  return (
    <FormScreen
      art={creating ? nameplate : lamp}
      title={creating ? 'Make an account.' : 'Some places find you.'}
      body={
        creating
          ? 'A username and a password, and nothing else. Keep the password somewhere safe. With no email address on the account, nobody can send you a new one.'
          : signedOutNote ?? 'Your username and password. No email address, no phone number.'
      }
    >
      <InviteCard />
      <Field
        prefix="@"
        accessibilityLabel="username"
        placeholder="yourname"
        autoComplete="username"
        textContentType="username"
        value={username}
        onChangeText={(text) => setUsername(cleanName(text))}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordField.current?.focus()}
      />
      <Field
        ref={passwordField}
        accessibilityLabel="password"
        placeholder="password"
        secureTextEntry
        autoComplete={creating ? 'new-password' : 'current-password'}
        textContentType={creating ? 'newPassword' : 'password'}
        value={password}
        onChangeText={setPassword}
        returnKeyType={creating ? 'next' : 'go'}
        submitBehavior={creating ? 'submit' : 'blurAndSubmit'}
        onSubmitEditing={() => (creating ? confirmField.current?.focus() : void submit())}
      />
      {creating && (
        <Field
          ref={confirmField}
          accessibilityLabel="confirm password"
          placeholder="confirm password"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          value={confirmation}
          onChangeText={setConfirmation}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
      )}
      <FormNote error={error} hint={hint} />
      <Button disabled={!ready || busy} onPress={() => void submit()}>
        {creating ? (busy ? 'creating…' : 'create account') : busy ? 'signing in…' : 'sign in'}
      </Button>
      <Button quiet disabled={busy} onPress={switchMode}>
        {creating ? 'already have an account? sign in' : 'new here? create an account'}
      </Button>
      <PasteInvite />
    </FormScreen>
  )
}
