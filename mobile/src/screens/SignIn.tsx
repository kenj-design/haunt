import { useEffect, useRef, useState } from 'react'
import { BackHandler } from 'react-native'
import { isValidUsername } from '@haunt/lib/username'
import { lamp, nameplate } from '../art/generated'
import FormScreen from '../components/FormScreen'
import { MailIcon } from '../components/icons'
import { InkButton } from '../components/ink'
import { LegalLine } from '../components/LegalLine'
import { Field, FormNote } from '../components/ui'
import type { FieldRef } from '../components/ui'
import { InviteCard, useHeldInvite } from '../invites/InviteCard'
import { InviteScreen } from '../invites/InviteScreen'
import { useApp } from '../state/AppState'

const cleanName = (text: string) => text.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30)

export default function SignIn() {
  const { signIn, createAccount, signedOutNote } = useApp()
  const { held, invite, over } = useHeldInvite()
  // A link that opened the app is the first thing to see.
  const [atInvite, setAtInvite] = useState(held)
  useEffect(() => {
    if (held) setAtInvite(true)
  }, [held])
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

  const show = (making: boolean) => {
    setAtInvite(false)
    if (making === creating) return
    setCreating(making)
    setError(null)
    setPassword('')
    setConfirmation('')
  }

  const deeper = atInvite || creating
  const back = () => {
    show(false)
    // Making an account began at the invite, so that is where back goes.
    if (!atInvite && held) setAtInvite(true)
  }
  const goBack = useRef(back)
  goBack.current = back
  useEffect(() => {
    if (!deeper) return
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack.current()
      return true
    })
    return () => pressed.remove()
  }, [deeper])

  if (atInvite) return <InviteScreen held={held} invite={invite} over={over} onBack={back} onJoin={() => show(true)} onSignIn={() => show(false)} />

  return (
    <FormScreen
      art={creating ? nameplate : lamp}
      tilt={creating ? 1.5 : -1.4}
      title={creating ? 'Make an account.' : 'Some places find you.'}
      body={creating ? 'Keep your password safe. There’s no email, so nobody can send you a new one.' : signedOutNote ?? undefined}
      onBack={creating && !busy ? back : undefined}
    >
      {held && <InviteCard invite={invite} />}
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
      {creating && <LegalLine />}
      <InkButton alive solid busy={busy} disabled={!ready} onPress={() => void submit()}>{creating ? 'create account' : 'sign in'}</InkButton>
      {!creating && !held && <InkButton Icon={MailIcon} disabled={busy} onPress={() => setAtInvite(true)}>I have an invite</InkButton>}
      {!creating && <InkButton quiet disabled={busy} onPress={() => show(true)}>new here? create an account</InkButton>}
    </FormScreen>
  )
}
