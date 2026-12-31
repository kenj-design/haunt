/** Who a place can be passed to, and when something is waiting for you. */
import type { AppSnapshot } from '@haunt/data/dataSource'
import type { Friend, Haunt } from '@haunt/domain'

/** Friends who aren't on the chain already: the others keep this place too. */
export function whoCanGo(haunt: Pick<Haunt, 'finderHandle' | 'founders' | 'lineage'>, friends: Friend[]): Friend[] {
  const been = new Set(
    [haunt.finderHandle, ...haunt.founders, ...haunt.lineage.map(({ handle }) => handle)].map((handle) => handle.toLowerCase()),
  )
  return friends.filter(({ handle }) => !been.has(handle.toLowerCase()))
}

export const hasNews = ({ notificationsUnread, friendRequests }: Pick<AppSnapshot, 'notificationsUnread' | 'friendRequests'>) =>
  notificationsUnread || friendRequests.some(({ direction }) => direction === 'incoming')

export const cleanHandle = (text: string) => text.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase().slice(0, 30)

/** The web app reads `add` and asks for you once they have a name of their own. */
export const inviteLink = (site: string, handle: string) => `${site}/?add=${encodeURIComponent(handle.replace(/^@/, ''))}`
