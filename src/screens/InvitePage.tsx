/**
 * Where a haunt's invite link lands: who sent it, what it's called, and the ways
 * in. Shown before anything else loads, and to people with no account.
 *
 * A page can't tell whether the app is installed, so it offers rather than
 * guesses. The store button only exists once the app is in that store.
 */
import { useCallback, useEffect, useState } from 'react'
import DrawnButton from '../components/DrawnButton'
import PhoneFrame from '../components/PhoneFrame'
import Stamp from '../components/Stamp'
import { PrimaryButton } from '../components/ui'
import { config, isSupabaseConfigured } from '../config'
import type { Invite } from '../data/supabase/supabaseInvites'
import { hauntAppLink, playStoreLink } from '../lib/hauntInvite'

type State = { status: 'loading' | 'failed' } | { status: 'read'; invite: Invite }

const isAndroid = /Android/i.test(navigator.userAgent)
const isPhone = isAndroid || /iPhone|iPod/i.test(navigator.userAgent)

export default function InvitePage({ code, onContinue }: {
  code: string
  /** Into the web app. `keep` when the invite should be waiting there. */
  onContinue: (keep: boolean) => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const read = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      if (!isSupabaseConfigured()) throw new Error('invites need the Supabase backend')
      const { createSupabaseInvites } = await import('../data/supabase/supabaseInvites')
      setState({ status: 'read', invite: await createSupabaseInvites().read(code) })
    } catch {
      setState({ status: 'failed' })
    }
  }, [code])
  useEffect(() => {
    void read()
  }, [read])

  const store = isAndroid ? config.stores.android : isPhone ? config.stores.ios : ''
  const download = () => {
    // The App Store carries nothing across, so an iPhone takes the link along
    // itself: opening it again works too. Copying is allowed only from a tap.
    if (!isAndroid) void navigator.clipboard?.writeText(window.location.href).catch(() => undefined)
    window.location.href = isAndroid ? playStoreLink(store, code) : store
  }

  const invite = state.status === 'read' ? state.invite : null
  const open = invite !== null && invite !== 'used'
  const over = state.status === 'failed'
    ? { title: 'That didn’t load.', why: 'Check your connection and try again. The invite is still yours.' }
    : invite === 'used'
      ? { title: 'Someone got here first.', why: 'Each invite opens for one person. Ask whoever sent it for another.' }
      : { title: 'This invite has closed.', why: 'It ran out, or the place has gone. Ask whoever sent it for another.' }

  // The same page as the phone app's `InviteScreen`, so a link looks like itself wherever it opens.
  return (
    <PhoneFrame>
      <main className="ink-surface no-scrollbar relative flex h-full flex-col overflow-y-auto px-5 pt-[max(28px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]" style={{ background: '#000' }}>
        {state.status === 'loading' ? (
          <p role="status" className="m-auto text-[13px] text-white/50">opening your invite…</p>
        ) : (
          <div className="onboarding-step flex flex-1 flex-col">
            <div className="flex min-h-[150px] flex-1 items-center justify-center pb-5">
              {open
                ? <Stamp slot="onboardInvite" eager tilt={-1.6} className="w-[min(300px,80%)]" />
                : <Stamp slot="dark" eager tilt={-1.4} className="w-[min(240px,32vh)]" />}
            </div>
            {open ? (
              <>
                <h1 className="text-[min(44px,12.5vw)] font-bold leading-[1.07] tracking-[-0.045em] text-white">You’re invited.</h1>
                <section className="premium-card mt-6 p-5 before:-inset-x-[1.4%]! before:-inset-y-[3%]!">
                  <p className="text-[13px] leading-[19px] text-white/70"><span className="font-mono">{invite.from}</span> kept a place for you</p>
                  <h2 className="mt-2 break-words text-[24px] font-semibold leading-[29px] tracking-[-0.025em] text-white">{invite.name}</h2>
                  {invite.note && <p className="mt-3 break-words text-[15px] leading-[22px] text-white/85 italic">“{invite.note}”</p>}
                </section>
              </>
            ) : (
              <>
                <h1 className="text-[32px] font-semibold leading-[35px] tracking-[-0.045em] text-white">{over.title}</h1>
                <p className="mt-3 text-[15px] leading-[22px] text-white/60">{over.why}</p>
              </>
            )}

            <div className="mt-6 flex flex-col gap-1">
              {state.status === 'failed' ? (
                <DrawnButton onClick={() => void read()}>try again</DrawnButton>
              ) : open ? (
                <>
                  {store ? (
                    <>
                      <DrawnButton onClick={download}>get Haunt</DrawnButton>
                      <p className="mt-1 text-center text-[12px] leading-[18px] text-white/60">
                        {isAndroid
                          ? 'This place will be waiting when you open the app.'
                          : 'Once it’s installed, tap this link again, or paste it in the app. We’ll copy it for you.'}
                      </p>
                      <PrimaryButton variant="ghost" onClick={() => onContinue(true)}>open it in the browser</PrimaryButton>
                    </>
                  ) : (
                    <DrawnButton onClick={() => onContinue(true)}>{isPhone ? 'open it in the browser' : 'open it'}</DrawnButton>
                  )}
                  {isPhone && (
                    <PrimaryButton variant="ghost" onClick={() => { window.location.href = hauntAppLink(code) }}>I already have the app</PrimaryButton>
                  )}
                  <p className="mt-2 text-center text-[12px] leading-[18px] text-white/50">
                    Opening it also asks <span className="font-mono">{invite.from}</span> to be friends.
                  </p>
                </>
              ) : (
                <DrawnButton onClick={() => onContinue(false)}>go to Haunt</DrawnButton>
              )}
            </div>
          </div>
        )}
      </main>
    </PhoneFrame>
  )
}
