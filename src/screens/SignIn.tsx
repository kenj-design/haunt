import { useState } from 'react'
import { ArrowLeft, KeyRound } from 'lucide-react'
import { PrimaryButton } from '../components/ui'
import Stamp from '../components/Stamp'
import { BACK, usePhoneBack } from '../lib/phoneBack'
import { formatRecoveryCode, isRecoveryCodeComplete, normalizeRecoveryCode } from '../lib/recoveryCode'
import { isValidUsername } from '../lib/username'

type Mode = 'sign-in' | 'sign-up' | 'recovery'

export default function SignIn({
  onCreateAccount,
  onSignIn,
  onRecoverWithCode,
  /* Only the design tour passes this. The real screen is the way into the app
     and has nowhere behind it, but a preview pushed onto the stack does. */
  onBack,
}: {
  onCreateAccount: (username: string, password: string) => Promise<void>
  onSignIn: (username: string, password: string) => Promise<void>
  onRecoverWithCode: (code: string) => Promise<void>
  onBack?: () => void
}) {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ready = mode === 'recovery'
    ? isRecoveryCodeComplete(code)
    : isValidUsername(username) && password.length >= (mode === 'sign-up' ? 8 : 1) &&
      (mode !== 'sign-up' || password === confirmation)

  /*
   * Why the button is dark, said out loud. A disabled control with no reason
   * beside it is the most common way one of these screens strands someone:
   * they can see the form is complete and have no idea what it objects to.
   */
  const hint = (() => {
    if (ready || busy) return null
    if (mode === 'recovery') {
      return code.length > 0 ? 'a recovery code is sixteen characters long' : null
    }
    if (username.length > 0 && !isValidUsername(username)) {
      return 'letters, numbers, dots and underscores — three to thirty of them'
    }
    if (mode === 'sign-up') {
      if (password.length > 0 && password.length < 8) return 'eight characters or more'
      if (confirmation.length > 0 && password !== confirmation) return 'those two do not match'
    }
    return null
  })()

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

  /** One entry point, so Enter and the button can never diverge. */
  const submit = () => {
    if (!ready || busy) return
    if (mode === 'recovery') return void run(() => onRecoverWithCode(code))
    if (mode === 'sign-up') return void run(() => onCreateAccount(username, password))
    void run(() => onSignIn(username, password))
  }

  const changeMode = (next: Mode) => {
    setMode(next)
    setError(null)
    // A password typed for one purpose should not silently carry into another.
    setPassword('')
    setConfirmation('')
  }

  usePhoneBack(mode !== 'sign-in' && !busy, () => changeMode('sign-in'), BACK.step)

  return (
    <div className="ink-surface onboarding-shell relative flex h-full flex-col overflow-hidden bg-black px-5 pt-[max(28px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <header className="relative z-20 flex min-h-11 items-center">
        {(mode !== 'sign-in' || onBack) && (
          <button
            type="button"
            onClick={() => (mode === 'sign-in' ? onBack?.() : changeMode('sign-in'))}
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
          submit()
        }}
        className="onboarding-step relative z-10 flex min-h-0 flex-1 flex-col"
      >
        {mode === 'recovery' ? (
          <>
            <div className="onboarding-art onboarding-art-small">
              <Stamp slot="recovery" eager tilt={1.4} className="w-[132px]" />
            </div>
            <h1 className="text-[30px] font-semibold leading-[1.08] tracking-[-0.05em] text-white">
              Bring an older account across.
            </h1>
            <p className="mt-3 text-[14px] leading-[1.5] text-white/50">
              Enter the code you saved when you made that account. You can choose a username
              and password once you are back in.
            </p>
            <div className="onboarding-field mt-7 flex items-center rounded-[24px] px-5 py-4">
              <input
                autoFocus
                value={code}
                aria-label="recovery code"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                placeholder="XXXX-XXXX-XXXX-XXXX"
                onChange={(event) => setCode(formatRecoveryCode(normalizeRecoveryCode(event.target.value)))}
                className="w-full bg-transparent text-center font-mono text-[18px] tracking-[0.08em] text-white placeholder:text-white/22"
              />
            </div>
            <div className="mt-3 min-h-5 text-center">
              {error ? (
                <p className="fade-in text-[12px] text-fof">{error}</p>
              ) : (
                hint && <p className="fade-in text-[12px] text-white/44">{hint}</p>
              )}
            </div>
            <div className="onboarding-actions">
              <PrimaryButton type="submit" disabled={!ready || busy}>
                {busy ? 'looking…' : 'sign in with code'}
              </PrimaryButton>
            </div>
          </>
        ) : (
          <>
            <div className={`onboarding-art ${mode === 'sign-up' ? 'onboarding-art-small' : 'onboarding-art-lamp'}`}>
              {mode === 'sign-up' ? (
                <Stamp slot="onboardName" eager tilt={1.5} className="w-[132px]" />
              ) : (
                <Stamp slot="signIn" eager className="onboarding-lamp" />
              )}
            </div>
            <h1 className="text-[32px] font-semibold leading-[1.06] tracking-[-0.05em] text-white">
              {mode === 'sign-up' ? 'Make an account.' : 'Some places find you.'}
            </h1>
            <p className="mt-3 text-[14px] leading-[1.5] text-white/50">
              {mode === 'sign-up'
                ? 'A username and a password, and nothing else. Keep the password somewhere safe — with no email address on the account, nobody can send you a new one.'
                : 'Your username and password. No email address, no phone number.'}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
                <span className="mr-2 text-[13px] text-white/35">@</span>
                <input
                  autoFocus
                  aria-label="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  spellCheck={false}
                  value={username}
                  onChange={(event) => setUsername(event.target.value.replace(/[^a-zA-Z0-9._]/g, ''))}
                  placeholder="yourname"
                  className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
                />
              </label>
              <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
                <input
                  aria-label="password"
                  type="password"
                  autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="password"
                  className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
                />
              </label>
              {mode === 'sign-up' && (
                <label className="onboarding-field flex items-center rounded-[20px] px-4 py-3.5">
                  <input
                    aria-label="confirm password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                    placeholder="confirm password"
                    className="w-full bg-transparent text-[15px] text-white placeholder:text-white/24"
                  />
                </label>
              )}
            </div>

            <div className="mt-3 min-h-5 text-center">
              {error ? (
                <p className="fade-in text-[12px] text-fof">{error}</p>
              ) : (
                hint && <p className="fade-in text-[12px] text-white/44">{hint}</p>
              )}
            </div>

            <div className="onboarding-actions">
              <PrimaryButton type="submit" disabled={!ready || busy}>
                {busy ? (mode === 'sign-up' ? 'creating…' : 'signing in…') : (mode === 'sign-up' ? 'create account' : 'sign in')}
              </PrimaryButton>
              <PrimaryButton variant="ghost" disabled={busy} onClick={() => changeMode(mode === 'sign-up' ? 'sign-in' : 'sign-up')}>
                {mode === 'sign-up' ? 'already have an account? sign in' : 'new here? create an account'}
              </PrimaryButton>
              {mode === 'sign-in' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeMode('recovery')}
                  className="pressable mt-1 inline-flex cursor-pointer items-center justify-center gap-2 py-2 text-[11px] text-white/38 transition-colors hover:text-white/70"
                >
                  <KeyRound size={13} strokeWidth={1.5} />
                  use an old recovery code
                </button>
              )}
            </div>
          </>
        )}
      </form>
    </div>
  )
}
