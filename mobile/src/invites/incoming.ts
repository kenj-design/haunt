/**
 * The invite this phone is holding, however it got here: a link opened, one
 * pasted in, or on Android the Play Store passing it along with the install.
 *
 * It is kept until it has been answered, through making an account and the
 * welcome. Started from `index.ts`, so a link that opens the app isn't missed.
 */
import { useSyncExternalStore } from 'react'
import { Linking, Platform } from 'react-native'
import * as Application from 'expo-application'
import { readInviteCode } from '@haunt/lib/hauntInvite'
import { dropInvite, keepInvite, pendingInvite } from '@haunt/lib/pendingInvite'

const REFERRER_READ = 'haunt-referrer-read'
const watching = new Set<() => void>()
const changed = () => watching.forEach((tell) => tell())

/** False when there is no invite in it. */
export function takeInvite(text: string | null | undefined): boolean {
  const code = readInviteCode(text)
  if (!code) return false
  keepInvite(code)
  changed()
  return true
}

export function letInviteGo() {
  dropInvite()
  changed()
}

export const useInvite = () =>
  useSyncExternalStore((tell) => {
    watching.add(tell)
    return () => watching.delete(tell)
  }, pendingInvite)

async function readReferrer() {
  // It says the same thing for weeks, so an invite would otherwise keep coming back.
  if (Platform.OS !== 'android' || localStorage.getItem(REFERRER_READ)) return
  const referrer = await Application.getInstallReferrerAsync()
  localStorage.setItem(REFERRER_READ, '1')
  if (!pendingInvite()) takeInvite(referrer)
}

Linking.addEventListener('url', ({ url }) => takeInvite(url))
void Linking.getInitialURL().then(takeInvite).catch(() => undefined)
void readReferrer().catch(() => undefined)
