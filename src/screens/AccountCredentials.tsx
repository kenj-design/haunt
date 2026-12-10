import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { PrimaryButton } from '../components/ui'
import Stamp from '../components/Stamp'
import { isValidUsername, normalizeUsername } from '../lib/username'

export default function AccountCredentials({
  variant = 'required',
  initialUsername = '',
  onSave,
  onBack,
}: {
  variant?: 'required' | 'change'
  initialUsername?: string
  onSave: (username: string, password: string, currentPassword?: string) => Promise<void>
  onBack?: () => void
}) {
  const [username, setUsername] = useState(initialUsername)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<'username' | 'both' | null>(null)
  const setup = variant === 'required'

  /*
   * Setting credentials for the first time needs a password. Changing them
   * does not: leaving both password fields empty corrects the username and
   * leaves the password alone, rather than making someone invent a new one
   * they have not written down.
   */
  const changingPassword = setup || password.length > 0 || confirmation.length > 0
  const passwordReady = !changingPassword || (password.length >= 8 && password === confirmation)
  const ready =
    isValidUsername(username) && passwordReady && (setup || currentPassword.length > 0)

  /* Same reasoning as the sign-in screen: name what the form is waiting for
     rather than leaving a dark button to explain itself. */
  const hint = (() => {
    if (ready || busy) return null
    if (username.length > 0 && !isValidUsername(username)) {
      return 'letters, numbers, dots and underscores — three to thirty of them'
    }
    if (changingPassword && password.length > 0 && password.length < 8) {
      return 'eight characters or more'
    }
    if (changingPassword && confirmation.length > 0 && password !== confirmation) {
      return 'those two do not match'
    }
    if (!setup && currentPassword.length === 0) {
      return 'your current password, to prove this is you'
    }
    return null
  })()

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await onSave(
        normalizeUsername(username),
        changingPassword ? password : '',
        setup ? undefined : currentPassword,
      )
      // The setup variant is swapped out by the shell the moment the account is
      // complete, so only the change variant ever renders this.
      setSaved(changingPassword ? 'both' : 'username')
      setBusy(false)
      setCurrentPassword('')
      setPassword('')
      setConfirmation('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "couldn't save your account")
      setBusy(false)
    }
  }

  return (
    <div className="ink-surface onboarding-shell relative flex h-full flex-col overflow-hidden bg-black px-5 pt-[max(28px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <header className="relative z-20 flex min-h-11 items-center">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="onboarding-icon-button pressable flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-white/74"
            aria-label="go back"
          >
            <ArrowLeft size={17} strokeWidth={1.6} />
          </button>
        )}
      </header>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="onboarding-step relative z-10 flex min-h-0 flex-1 flex-col"
      >
        <div className="onboarding-art onboarding-art-small">
          <div className="onboarding-stamp-print">
            <Stamp slot="recovery" eager tilt={-1.2} className="w-[116px]" />
          </div>
        </div>
        <h1 className="text-[30px] font-semibold leading-[1.08] tracking-[-0.05em] text-white">
          {setup ? 'Set your username and password.' : 'Change your sign-in details.'}
        </h1>
        <p className="mt-3 text-[14px] leading-[1.5] text-white/50">
          The username you sign in with is not the handle friends see — it can be
          something else entirely, and nobody is shown it.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          {!setup && (
            <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
              <input
                aria-label="current password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => {
                setCurrentPassword(event.target.value)
                setSaved(null)
              }}
                placeholder="current password"
                className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
              />
            </label>
          )}
          <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
            <span className="mr-2 text-[13px] text-white/35">@</span>
            <input
              autoFocus={setup}
              aria-label="username"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              spellCheck={false}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value.replace(/[^a-zA-Z0-9._]/g, ''))
                setSaved(null)
              }}
              placeholder="yourname"
              className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
            />
          </label>
          <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
            <input
              aria-label="new password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setSaved(null)
              }}
              placeholder={setup ? 'password · eight characters or more' : 'new password · leave empty to keep yours'}
              className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
            />
          </label>
          <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
            <input
              aria-label="confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value)
                setSaved(null)
              }}
              placeholder={setup ? 'confirm password' : 'confirm new password'}
              className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
            />
          </label>
        </div>

        <div className="mt-3 min-h-5 text-center text-[12px]">
          <p className="text-fof" role="alert">{error}</p>
          {!error && hint && <p className="fade-in text-white/44">{hint}</p>}
        </div>
        <p className="mt-1 text-center text-[11px] leading-[1.45] text-white/34">
          There is no email address on this account, so there is no way to send you
          a new password. Keep this one somewhere you will find it.
        </p>

        {saved && (
          <p className="fade-in mt-2 text-center text-[12px] text-visited" role="status">
            {saved === 'both'
              ? `saved — sign in with @${normalizeUsername(username)} and your new password`
              : `saved — your username is now @${normalizeUsername(username)}`}
          </p>
        )}

        <div className="onboarding-actions">
          <PrimaryButton type="submit" disabled={!ready || busy}>
            {busy ? 'saving…' : setup ? 'save sign-in details' : 'update details'}
          </PrimaryButton>
          {saved && onBack && (
            <PrimaryButton variant="ghost" onClick={onBack}>
              done
            </PrimaryButton>
          )}
          {setup && <p className="px-4 text-center text-[10px] leading-[1.45] text-white/30">
            This is how you get back in from now on. The recovery code you were
            given before will stop working.
          </p>}
        </div>
      </form>
    </div>
  )
}
