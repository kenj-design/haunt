/**
 * The link that hands one place to someone who isn't on Haunt yet.
 *
 * Shared by the web page that opens it and the phone app that sends it. The code
 * has to survive an install, which happens three ways: Android passes `invite=`
 * through the Play Store, and on an iPhone the same link is opened again, or
 * pasted. So reading one back accepts any text with a link somewhere in it.
 */
const CODE = '[0-9a-f]{32}'

export const hauntInviteLink = (site: string, code: string) => `${site}/h/${code}`

/** The same invite, aimed at the installed app. */
export const hauntAppLink = (code: string) => `haunt://h/${code}`

export function readInviteCode(text: string | null | undefined): string | null {
  if (!text) return null
  const found = new RegExp(`(?:/h/|\\binvite(?:=|%3D))(${CODE})(?![0-9a-z])`, 'i').exec(text)
  return found ? found[1].toLowerCase() : null
}

/** Google hands `referrer` to the app the first time it opens. */
export const playStoreLink = (store: string, code: string) =>
  `${store}${store.includes('?') ? '&' : '?'}referrer=${encodeURIComponent(`invite=${code}`)}`
