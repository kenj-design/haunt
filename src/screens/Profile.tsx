/**
 * A profile, yours or a friend's.
 *
 * The two variants differ by more than styling: your own carries counters,
 * keepsakes, the friends list, and any pending request, while a friend's shows
 * their vibe and how many people you share — and no list of their places. Their
 * haunts reach you by being passed, never by being browsed.
 */
import { useMemo, useState } from 'react'
import { Bell, Check, Clock, KeyRound, LayoutGrid, LogOut, RefreshCw, Share, UserRoundPlus, X } from 'lucide-react'
import { useApp } from '../context/appState'
import { Avatar, ScreenHeader, VibePill } from '../components/ui'
import Stamp from '../components/Stamp'
import MemoryCollage from '../components/MemoryCollage'
import { shouldSuggestHomeScreen } from '../lib/install'

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="premium-card flex flex-1 flex-col items-center rounded-[24px] py-5">
      <span className="text-[30px] font-semibold tracking-[-0.04em] text-ink">{value}</span>
      <span className="mt-1 text-[10px] font-medium tracking-[-0.01em] text-ink-2">
        {label}
      </span>
    </div>
  )
}

export default function Profile({
  variant,
  handle,
}: {
  variant: 'own' | 'friend'
  handle?: string
}) {
  const {
    user,
    haunts,
    friends,
    keepsakes,
    friendRequests,
    notificationsUnread,
    acceptRequest,
    ignoreRequest,
    goBack,
    navigate,
    hasAccounts,
    accountUsername,
    sendFriendRequest,
    signOut,
    isBusy,
    waiting,
  } = useApp()
  const [askHandle, setAskHandle] = useState('')
  // Signing out throws away every place cached on this device, so it asks once
  // rather than firing on a mis-tap at the bottom of a long screen.
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  // Nothing can trigger the install, so this row can only point at the button.
  const suggestHomeScreen = useMemo(shouldSuggestHomeScreen, [])
  const incoming = friendRequests.filter((request) => request.direction === 'incoming')
  const outgoing = friendRequests.filter((request) => request.direction === 'outgoing')
  const ownHaunts = haunts.filter((haunt) => haunt.finderHandle === user.handle).reverse()

  const ask = async () => {
    const handle = askHandle.trim()
    if (!handle || isBusy) return
    if (await sendFriendRequest(handle)) setAskHandle('')
  }

  const replayOnboarding = () => {
    const params = new URLSearchParams(window.location.search)
    params.set('onboarding', '1')
    window.location.assign(`${window.location.pathname}?${params.toString()}${window.location.hash}`)
  }
  const friend = variant === 'friend' ? friends.find((f) => f.handle === handle) : null

  /*
   * A friend who is no longer on the list — removed, or a stale screen left on
   * the stack. Without this the fallback below quietly renders *your* vibes and
   * join date under their handle, which reads as their profile and is not.
   */
  if (variant === 'friend' && !friend) {
    return (
      <div className="profile-ink screen-in h-full overflow-y-auto no-scrollbar">
        <ScreenHeader title="" onBack={goBack} />
        <div className="flex flex-col items-center px-10 pt-24 text-center">
          <Avatar handle={handle ?? '?'} role="anon" size={72} />
          <h1 className="mt-5 text-[20px] font-semibold tracking-[-0.03em] text-ink">
            {handle ?? 'this person'}
          </h1>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
            you don't know each other any more, so there is nothing here to show.
          </p>
        </div>
      </div>
    )
  }

  // A friend's join date isn't on the friend list, so a friend's profile simply
  // doesn't claim one. It used to show a hardcoded "March 2025" for everybody,
  // which is worse than saying nothing: it reads as a fact about that person.
  const shown = friend
    ? { handle: friend.handle, vibes: friend.vibes, memberSince: null }
    : { handle: user.handle, vibes: user.vibes, memberSince: user.memberSince }

  return (
    // own profile is a tab switch (frequent — no entrance); friend profile is pushed
    <div
      className={`profile-ink relative ${variant === 'friend' ? 'screen-in' : ''} no-scrollbar h-full overflow-y-auto pb-[calc(8rem+var(--safe-bottom))]`}
    >
      {variant === 'friend' && <ScreenHeader title="" onBack={goBack} />}
      {variant === 'own' && (
        <button
          type="button"
          className="profile-news pressable"
          onClick={() => navigate({ name: 'notifications' })}
          aria-label={notificationsUnread ? 'Quiet News, unread notifications' : 'Quiet News'}
        >
          <svg className="profile-news-outline" viewBox="0 0 44 44" fill="none" aria-hidden="true">
            <path d="M22 2 C33 1 42 10 42 22 C43 33 34 42 22 42 C10 43 2 34 2 22 C1 11 10 3 22 2 Z" />
          </svg>
          <Bell size={17} strokeWidth={1.5} aria-hidden="true" />
          {notificationsUnread && <span className="profile-news-unread" aria-hidden="true" />}
        </button>
      )}

      <div className="profile-identity flex flex-col items-center pt-[calc(2.5rem+var(--safe-top))]">
        <div className="rounded-full border border-white/15 bg-white/[0.05] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,.28)] backdrop-blur-xl">
          <Avatar handle={shown.handle} role={variant === 'own' ? 'you' : 'passer'} size={72} />
        </div>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.04em] text-ink">{shown.handle}</h1>
        {shown.memberSince && (
          <p className="mt-1 text-[12px] text-ink-3">haunting since {shown.memberSince}</p>
        )}
      </div>

      {variant === 'own' ? (
        <>
          <div className="profile-stats mt-8 flex gap-2.5 px-5">
            <Stat value={user.hauntsDropped} label="dropped" />
            <Stat value={user.hauntsVisited} label="visited" />
            <Stat value={user.hauntsPassedOn} label="passed on" />
          </div>

          <MemoryCollage
            haunts={ownHaunts}
            onOpen={(hauntId) => navigate({ name: 'haunt', hauntId })}
            onCreate={() => navigate({ name: 'drop' })}
          />

          <div className="mt-8 px-5">
            <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Your vibe</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {shown.vibes.map((v) => (
                <VibePill key={v} label={v} tone="indigo" />
              ))}
            </div>
          </div>

          {incoming.length > 0 && (
            <div className="mt-8 px-5">
              <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">
                Wants to know your places
              </p>
              <div className="mt-3 flex flex-col gap-2">
                {incoming.map((request) => (
                  <div
                    key={request.handle}
                    className="glass-panel flex items-center gap-3 rounded-[22px] p-4"
                  >
                    <Avatar handle={request.handle} role="visitor" size={34} />
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">
                      {request.handle}
                    </span>
                    <button
                      onClick={() => void acceptRequest(request.handle)}
                      disabled={isBusy}
                      className="flex h-9 w-9 pressable cursor-pointer items-center justify-center rounded-full border border-white bg-white text-black transition-colors duration-200 hover:bg-white/90 disabled:opacity-50"
                      aria-label={`accept ${request.handle}`}
                    >
                      <Check size={14} strokeWidth={2} />
                    </button>
                    <button
                      onClick={() => void ignoreRequest(request.handle)}
                      disabled={isBusy}
                      className="glass-control flex h-9 w-9 pressable cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors duration-200 hover:text-white disabled:opacity-50"
                      aria-label={`ignore ${request.handle}`}
                    >
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/*
            Asking is by exact handle and nothing else — no directory, no search,
            no suggestions. If you don't already know what someone is called, you
            can't find them, which is the same rule the map runs on.
          */}
          <div className="mt-8 px-5">
            <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Know someone?</p>
            <p className="mt-1 text-[11px] leading-[1.45] text-ink-3">
              Type their handle exactly. There's no list to browse.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <div className="glass-control flex flex-1 items-center rounded-[20px] px-4 py-3">
                <span className="font-mono text-[13px] text-ink-3">@</span>
                <input
                  value={askHandle.replace(/^@/, '')}
                  onChange={(event) =>
                    setAskHandle(event.target.value.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase())
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void ask()
                  }}
                  aria-label="handle to ask"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="theirname"
                  className="ml-1 w-full bg-transparent font-mono text-[13px] text-ink placeholder:text-ink-3"
                />
              </div>
              <button
                type="button"
                onClick={() => void ask()}
                disabled={askHandle.trim().length === 0 || isBusy}
                aria-label="ask to know them"
                className="ink-person-action pressable flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.16] bg-white/[0.08] text-white transition-colors hover:bg-white/[0.13] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <UserRoundPlus size={16} strokeWidth={1.6} />
              </button>
            </div>

            {outgoing.length > 0 && (
              <div className="mt-3 flex flex-col gap-1.5">
                {outgoing.map((request) => (
                  <div
                    key={request.handle}
                    className="flex items-center gap-2 px-1 text-[11px] text-ink-3"
                  >
                    <Clock size={11} strokeWidth={1.6} />
                    <span className="font-mono">{request.handle}</span>
                    <span>hasn't answered yet</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-8 px-5">
            <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">
              Friends <span className="text-ink-3">· {friends.length}</span>
            </p>
            {friends.length === 0 ? (
              <div className="mt-3 flex flex-col items-center premium-card px-4 py-7">
                <Stamp slot="friendsEmpty" className="w-[168px]" />
                <p className="mt-4 text-center text-[12px] leading-relaxed text-ink-3">
                  no one yet. haunts travel through people, so this is where the map
                  starts filling in.
                </p>
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {friends.map((f) => (
                  <button
                    key={f.handle}
                    onClick={() => navigate({ name: 'friend', handle: f.handle })}
                    className="premium-card flex pressable cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-white/[0.09]"
                  >
                    <Avatar handle={f.handle} role="passer" size={32} />
                    <div className="flex-1">
                      <p className="font-mono text-[13px] text-ink">{f.handle}</p>
                      <p className="text-[11px] text-ink-3">{f.vibes.join(' · ')}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-8 px-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Keepsakes</p>
              <span className="text-[11px] text-ink-3">{keepsakes.length}</span>
            </div>
            {keepsakes.length === 0 && (
              <div className="mt-3 flex flex-col items-center premium-card px-4 py-7">
                <Stamp slot="keepsakesEmpty" className="w-[168px]" />
                <p className="mt-4 text-center text-[12px] leading-relaxed text-ink-3">
                  nothing kept yet. each place you log a visit to leaves one here.
                </p>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {keepsakes.map((keepsake) => (
                <button
                  key={keepsake.id}
                  type="button"
                  onClick={() => navigate({ name: 'haunt', hauntId: keepsake.hauntId })}
                  className="keepsake-ink pressable"
                >
                  <svg className="keepsake-ink-art" viewBox="0 0 120 70" fill="none" aria-hidden="true">
                    <path d="M23 53 C30 52 36 54 43 53 M48 55 C62 54 76 56 91 54 M33 59 Q59 57 85 59" />
                    <path d="M60 8 C73 8 83 18 83 31 C83 44 73 53 60 53 C47 53 37 44 37 31 C37 18 47 8 60 8 Z" />
                    <path d="M60 15 C54 15 50 20 50 26 C50 32 56 38 60 44 C64 38 70 32 70 26 C70 20 66 15 60 15 Z M60 21 a4 4 0 1 0 0 8 a4 4 0 1 0 0 -8" />
                    <path d="M41 17 L44 14 M45 15 L48 12 M74 43 L77 40 M76 46 L80 42 M18 49 L25 48 M95 49 L101 48" />
                  </svg>
                  <span className="keepsake-ink-copy">
                    <span className="keepsake-ink-name">{keepsake.name}</span>
                    <span className="keepsake-ink-date">{keepsake.collectedAt}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Only shown on a backend that has user accounts. */}
          {hasAccounts && (
            <div className="mt-8 px-5">
              <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Account</p>
              <button
                type="button"
                onClick={() => navigate({ name: 'credentials' })}
                className="premium-card mt-3 flex w-full pressable cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-white/[0.09]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.055] text-white/68">
                  <KeyRound size={14} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink">Username and password</span>
                  <span className="mt-0.5 block text-[10px] text-ink-3">
                    change your sign-in details
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-ink-3">change →</span>
              </button>

              {suggestHomeScreen && (
                <div className="premium-card mt-2 flex items-center gap-3 rounded-[22px] px-4 py-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.055] text-white/68">
                    <Share size={14} strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-ink">Keep this device signed in</p>
                    <p className="mt-0.5 text-[10px] leading-[1.4] text-ink-3">
                      Share → Add to Home Screen. Safari forgets a website after a
                      week away; the Home Screen copy stays signed in.
                    </p>
                  </div>
                </div>
              )}

              {confirmSignOut ? (
                <div className="premium-card mt-2 rounded-[22px] px-4 py-3.5">
                  <p className="text-[13px] font-medium text-ink">Sign out of this device?</p>
                  <p className="mt-0.5 text-[10px] leading-[1.4] text-ink-3">
                    Your places stay where they are. Coming back takes your username
                    and password — there is no other way in.
                    {waiting.length > 0 &&
                      ' What hasn’t been sent yet stays on this phone and goes when you sign back in here.'}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="pressable flex-1 cursor-pointer rounded-full border border-white/[0.16] bg-white/[0.08] px-3 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-white/[0.13]"
                    >
                      sign out
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSignOut(false)}
                      className="pressable flex-1 cursor-pointer rounded-full px-3 py-2.5 text-[12px] font-semibold text-ink-3 transition-colors hover:text-ink"
                    >
                      stay signed in
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(true)}
                  className="premium-card mt-2 flex w-full pressable cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-white/[0.09]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.055] text-white/68">
                    <LogOut size={14} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-ink">Sign out</span>
                    <span className="mt-0.5 block text-[10px] text-ink-3">
                      {accountUsername ? `signed in as @${accountUsername}` : 'end the session on this device'}
                    </span>
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="mt-8 px-5">
            <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Experience</p>
            <button
              type="button"
              onClick={replayOnboarding}
              className="premium-card mt-3 flex w-full pressable cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-white/[0.09]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.055] text-white/68">
                <RefreshCw size={14} strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink">Replay onboarding</span>
                <span className="mt-0.5 block text-[10px] text-ink-3">
                  walk through the intro again without clearing your places
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-ink-3">open →</span>
            </button>
            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => navigate({ name: 'design' })}
                className="premium-card mt-2 flex w-full pressable cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors duration-200 hover:bg-white/[0.09]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.055] text-white/68">
                  <LayoutGrid size={14} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink">Screen tour</span>
                  <span className="mt-0.5 block text-[10px] text-ink-3">
                    inspect every flow and illustration state
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-ink-3">open →</span>
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="mt-8 px-5">
            <p className="text-[14px] font-medium tracking-[-0.015em] text-ink-2">Their vibe</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {shown.vibes.map((v) => (
                <VibePill key={v} label={v} tone="indigo" />
              ))}
            </div>
          </div>
          <div className="premium-card mx-5 mt-8 rounded-[22px] px-4 py-3.5">
            <p className="text-[12px] text-ink-2">
              {(friend?.mutualCount ?? 0) === 1
                ? '1 mutual friend'
                : `${friend?.mutualCount ?? 0} mutual friends`}
            </p>
          </div>
          <p className="mt-10 px-10 text-center text-[12px] leading-relaxed text-ink-3">
            their haunts reach you through trust, not a list.
          </p>
        </>
      )}
    </div>
  )
}
