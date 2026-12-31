/**
 * Where a haunt's invite link lands: who sent it, what it's called, and the ways
 * in. Shown before anything else loads, and to people with no account.
 *
 * A page can't tell whether the app is installed, so it offers rather than
 * guesses. The store button only exists once the app is in that store.
 */
import { useCallback, useEffect, useState } from 'react'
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

  return (
    <PhoneFrame>
      <main className="ink-surface onboarding-shell no-scrollbar relative flex h-full flex-col overflow-y-auto bg-black px-5 pt-[max(28px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        {state.status === 'loading' ? (
          <p role="status" className="m-auto text-[13px] text-white/50">opening your invite…</p>
        ) : (
          <div className="onboarding-step flex flex-1 flex-col">
            <div className="onboarding-art">
              <Stamp slot={open ? 'onboardInvite' : 'newsEmpty'} eager tilt={-1.6} className="w-[210px]" />
            </div>
            {open ? (
              <>
                <p className="text-[14px] leading-[1.5] text-white/60"><span className="font-mono">{invite.from}</span> kept a place for you</p>
                <h1 className="mt-2 break-words text-[32px] font-semibold leading-[1.06] tracking-[-0.05em] text-white">{invite.name}</h1>
                <p className="mt-4 break-words border-l border-unvisited/70 pl-3 text-[14px] leading-relaxed text-white/75 italic">“{invite.note}”</p>
                <p className="mt-4 text-[13px] leading-[1.5] text-white/60">
                  Haunt shows you roughly where it is. You find the rest by going. Opening it also asks <span className="font-mono">{invite.from}</span> to be friends.
                </p>
              </>
            ) : (
              <>
                <h1 className="text-[32px] font-semibold leading-[1.06] tracking-[-0.05em] text-white">
                  {state.status === 'failed' ? 'That didn’t load.' : invite === 'used' ? 'Someone got here first.' : 'This invite has closed.'}
                </h1>
                <p className="mt-3 text-[14px] leading-[1.5] text-white/60">
                  {state.status === 'failed'
                    ? 'Check your connection and try again. The invite is still yours.'
                    : invite === 'used'
                      ? 'Each invite opens for one person. Ask whoever sent it for another.'
                      : 'It ran out, or the place has gone. Ask whoever sent it for another.'}
                </p>
              </>
            )}

            <div className="onboarding-actions mt-7 flex flex-col gap-1">
              {state.status === 'failed' ? (
                <PrimaryButton onClick={() => void read()}>try again</PrimaryButton>
              ) : open ? (
                <>
                  {store && (
                    <>
                      <PrimaryButton onClick={download}>get Haunt</PrimaryButton>
                      <p className="mb-1 text-center text-[12px] leading-[1.5] text-white/60">
                        {isAndroid
                          ? 'This place will be waiting when you open the app.'
                          : 'Once it’s installed, tap this link again, or paste it in the app. We’ll copy it for you.'}
                      </p>
                    </>
                  )}
                  <PrimaryButton variant={store ? 'ghost' : 'solid'} onClick={() => onContinue(true)}>open it in the browser</PrimaryButton>
                  {isPhone && (
                    <PrimaryButton variant="ghost" onClick={() => { window.location.href = hauntAppLink(code) }}>I already have the app</PrimaryButton>
                  )}
                </>
              ) : (
                <PrimaryButton onClick={() => onContinue(false)}>go to Haunt</PrimaryButton>
              )}
            </div>
          </div>
        )}
      </main>
    </PhoneFrame>
  )
}
