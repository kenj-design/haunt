/**
 * Everything a person can do that writes something, as data.
 *
 * Described this way, a change can be sent now or kept on the phone and sent
 * later, and both go through the same code. Three questions are answered here
 * for each kind: how it is sent, how the app looks while it waits, and how to
 * tell from the server's own state that it already landed.
 */

import { newHauntFromDraft } from '../domain'
import type { Haunt, HauntDraft } from '../domain'
import type { UserLocation } from '../lib/geo'
import type { AppSnapshot, HauntDataSource } from './dataSource'

export type Change =
  /** `fix` is where the phone was when it was tapped, not when it is sent. */
  | { kind: 'arrive'; hauntId: string; fix: UserLocation | null }
  | { kind: 'visit'; hauntId: string }
  /** The id is chosen up front so sending twice can only ever make one place. */
  | { kind: 'drop'; hauntId: string; draft: HauntDraft }
  | { kind: 'share'; hauntId: string; story: string }
  /** Both, as they should read afterwards. Only for a while after leaving. */
  | { kind: 'edit'; hauntId: string; name: string; note: string }
  | { kind: 'pass'; hauntId: string; toHandle: string; note: string }
  | { kind: 'ask'; handle: string }
  | { kind: 'accept'; handle: string }
  | { kind: 'ignore'; handle: string }
  | { kind: 'read' }
  | { kind: 'dismiss'; hauntId: string }

export type Patch = (current: AppSnapshot) => Partial<AppSnapshot>

const withHaunt = (current: AppSnapshot, id: string, next: (haunt: Haunt) => Haunt) =>
  current.haunts.map((haunt) => (haunt.id === id ? next(haunt) : haunt))

const at = (handle: string) => (handle.startsWith('@') ? handle : `@${handle}`)

/** Sends one change. The patch folds in what the server says happened. */
export async function sendChange(
  source: HauntDataSource,
  change: Change,
): Promise<{ patch: Patch; haunt?: Haunt }> {
  switch (change.kind) {
    case 'arrive': {
      const haunt = await source.arriveAtHaunt(change.hauntId, change.fix)
      return {
        haunt,
        patch: (current) => ({
          haunts: withHaunt(current, haunt.id, () => haunt),
          missedVisitId: current.missedVisitId === haunt.id ? null : current.missedVisitId,
        }),
      }
    }
    case 'visit': {
      const { haunt, keepsake, user } = await source.logVisit(change.hauntId)
      return {
        haunt,
        patch: (current) => ({
          haunts: withHaunt(current, haunt.id, () => haunt),
          user,
          keepsakes:
            keepsake && !current.keepsakes.some((item) => item.id === keepsake.id)
              ? [keepsake, ...current.keepsakes]
              : current.keepsakes,
          missedVisitId: current.missedVisitId === haunt.id ? null : current.missedVisitId,
        }),
      }
    }
    case 'drop': {
      const { haunt, user } = await source.dropHaunt(change.draft, change.hauntId)
      return {
        haunt,
        patch: (current) => ({
          haunts: [...current.haunts.filter((existing) => existing.id !== haunt.id), haunt],
          user,
        }),
      }
    }
    case 'share': {
      const haunt = await source.shareHaunt(change.hauntId, change.story)
      return { haunt, patch: (current) => ({ haunts: withHaunt(current, haunt.id, () => haunt) }) }
    }
    case 'edit': {
      const haunt = await source.editHaunt(change.hauntId, change.name, change.note)
      return { haunt, patch: (current) => ({ haunts: withHaunt(current, haunt.id, () => haunt) }) }
    }
    case 'pass': {
      const { haunt, user } = await source.passHaunt(change.hauntId, change.toHandle, change.note)
      return {
        haunt,
        patch: (current) => ({ haunts: withHaunt(current, haunt.id, () => haunt), user }),
      }
    }
    case 'ask': {
      const { requests, friend } = await source.sendFriendRequest(change.handle)
      return {
        patch: (current) => ({
          friendRequests: requests,
          // Non-null when the ask answered a request already waiting from them.
          friends:
            friend && !current.friends.some((existing) => existing.handle === friend.handle)
              ? [...current.friends, friend]
              : current.friends,
        }),
      }
    }
    case 'accept': {
      const friend = await source.acceptFriendRequest(change.handle)
      return {
        patch: (current) => ({
          friends: [...current.friends.filter((f) => f.handle !== friend.handle), friend],
          friendRequests: current.friendRequests.filter((r) => r.handle !== change.handle),
        }),
      }
    }
    case 'ignore':
      await source.ignoreFriendRequest(change.handle)
      return { patch: (current) => showChange(change, current) }
    case 'read':
      await source.markNotificationsRead()
      return { patch: (current) => showChange(change, current) }
    case 'dismiss':
      await source.dismissMissedVisit(change.hauntId)
      return { patch: (current) => showChange(change, current) }
  }
}

/**
 * How the app looks while a change waits.
 *
 * Only what the phone can know for itself. A sealed note was never sent here,
 * so an arrival that is still waiting cannot open one; the screen says so.
 */
export function showChange(change: Change, current: AppSnapshot): Partial<AppSnapshot> {
  switch (change.kind) {
    case 'arrive':
      return {
        haunts: withHaunt(current, change.hauntId, (haunt) =>
          haunt.status === 'locked' ? { ...haunt, status: 'arrived' } : haunt,
        ),
        missedVisitId: current.missedVisitId === change.hauntId ? null : current.missedVisitId,
      }
    case 'visit': {
      const haunt = current.haunts.find((candidate) => candidate.id === change.hauntId)
      if (!haunt || haunt.status === 'visited') return {}
      return {
        haunts: withHaunt(current, change.hauntId, () => ({
          ...haunt,
          status: 'visited',
          visitorCount: haunt.visitorCount + 1,
          lineage: [
            ...haunt.lineage,
            { handle: current.user.handle, role: 'you', action: 'made it here', time: 'just now' },
          ],
        })),
        user: { ...current.user, hauntsVisited: current.user.hauntsVisited + 1 },
        missedVisitId: current.missedVisitId === change.hauntId ? null : current.missedVisitId,
      }
    }
    case 'drop':
      if (current.haunts.some((haunt) => haunt.id === change.hauntId)) return {}
      return {
        haunts: [
          ...current.haunts,
          newHauntFromDraft(change.draft, {
            id: change.hauntId,
            finderHandle: current.user.handle,
          }),
        ],
        user: {
          ...current.user,
          hauntsDropped: current.user.hauntsDropped + 1,
          hauntsVisited: current.user.hauntsVisited + 1,
        },
      }
    case 'share':
      return {
        haunts: withHaunt(current, change.hauntId, (haunt) => ({
          ...haunt,
          audience: 'circle',
          visibility: 'friend',
          story: change.story.trim(),
        })),
      }
    case 'edit':
      return {
        haunts: withHaunt(current, change.hauntId, (haunt) => ({
          ...haunt,
          name: change.name.trim(),
          arrivalNote: change.note.trim(),
          arrivalNoteKind: change.note.trim() ? 'text' : null,
        })),
      }
    case 'pass':
      return {
        haunts: withHaunt(current, change.hauntId, (haunt) => ({
          ...haunt,
          lineage: [
            ...haunt.lineage,
            {
              handle: current.user.handle,
              role: 'passer',
              action: `passed it to ${change.toHandle}`,
              time: 'just now',
              note: change.note || undefined,
            },
          ],
        })),
        user: { ...current.user, hauntsPassedOn: current.user.hauntsPassedOn + 1 },
      }
    case 'ask': {
      const handle = at(change.handle)
      if (current.friendRequests.some((request) => request.handle === handle)) return {}
      return { friendRequests: [...current.friendRequests, { handle, direction: 'outgoing' }] }
    }
    case 'accept':
      return {
        friends: current.friends.some((friend) => friend.handle === change.handle)
          ? current.friends
          : [...current.friends, { handle: change.handle, vibes: [], mutualCount: 0 }],
        friendRequests: current.friendRequests.filter((r) => r.handle !== change.handle),
      }
    case 'ignore':
      return { friendRequests: current.friendRequests.filter((r) => r.handle !== change.handle) }
    case 'read':
      return { notificationsUnread: false }
    case 'dismiss':
      return {
        missedVisitId: current.missedVisitId === change.hauntId ? null : current.missedVisitId,
      }
  }
}

/**
 * Whether the server already has this one.
 *
 * A connection that dies after the request lands and before the answer comes
 * back looks exactly like one that never got through. Sending again would log a
 * second visit or tell a friend twice, so the server's own state is asked first.
 */
export function alreadyLanded(change: Change, server: AppSnapshot): boolean {
  const haunt =
    'hauntId' in change ? server.haunts.find((item) => item.id === change.hauntId) : undefined
  switch (change.kind) {
    case 'arrive':
      return haunt !== undefined && haunt.status !== 'locked'
    case 'visit':
      // A place that only takes one visit is gone by now, but its keepsake isn't.
      return (
        haunt?.status === 'visited' ||
        server.keepsakes.some((keepsake) => keepsake.hauntId === change.hauntId)
      )
    case 'drop':
      return haunt !== undefined
    case 'share':
      return haunt !== undefined && haunt.story === change.story.trim()
    case 'edit':
      return (
        haunt !== undefined &&
        haunt.name === change.name.trim() &&
        haunt.arrivalNote === change.note.trim()
      )
    case 'pass':
      return Boolean(
        haunt?.lineage.some(
          (entry) =>
            entry.handle === server.user.handle &&
            entry.action.toLowerCase().endsWith(` ${at(change.toHandle).toLowerCase()}`) &&
            (entry.note ?? '') === change.note.trim(),
        ),
      )
    case 'ask': {
      const handle = at(change.handle).toLowerCase()
      return (
        server.friends.some((friend) => friend.handle.toLowerCase() === handle) ||
        server.friendRequests.some(
          (r) => r.handle.toLowerCase() === handle && r.direction === 'outgoing',
        )
      )
    }
    case 'accept':
    case 'ignore':
      return !server.friendRequests.some(
        (r) => r.handle === change.handle && r.direction === 'incoming',
      )
    case 'read':
      return !server.notificationsUnread
    case 'dismiss':
      return server.missedVisitId !== change.hauntId
  }
}

/** Tidying nobody would miss: if the server refuses, there is nothing to tell. */
export function isQuiet(change: Change): boolean {
  return change.kind === 'read' || change.kind === 'dismiss' || change.kind === 'ignore'
}

/** What a waiting change is called in the list of them. */
export function describeChange(change: Change, haunts: Haunt[]): string {
  const name =
    'hauntId' in change
      ? (haunts.find((haunt) => haunt.id === change.hauntId)?.name ?? 'a place')
      : ''
  switch (change.kind) {
    case 'arrive':
      return `made it to ${name}`
    case 'visit':
      return `logged a visit to ${name}`
    case 'drop':
      return `left ${change.draft.name}`
    case 'share':
      return `wrote the story of ${name}`
    case 'edit':
      return `changed the words at ${name}`
    case 'pass':
      return `passed ${name} to ${change.toHandle}`
    case 'ask':
      return `asked to know ${at(change.handle)}`
    case 'accept':
      return `said yes to ${change.handle}`
    case 'ignore':
      return `ignored ${change.handle}`
    case 'read':
      return 'read your news'
    case 'dismiss':
      return `answered “not this time”`
  }
}
