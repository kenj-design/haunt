/**
 * Every illustration in the app, by the slot each one fills.
 *
 * Screens name a slot and never a file, so replacing a picture — or moving it
 * from one kind to the other — is a change here and nowhere else.
 *
 * Two kinds, one style: a postage-stamp or postcard engraving, in whites and
 * greys on a transparent ground. See `docs/illustrations.md`.
 *
 * - `ART` are the engraved raster plates in `public/art`. They draw in with a
 *   brush pass (`.stamp-mark` in index.css).
 * - `DRAWN` are engravings generated as SVG by `scripts/gen-art.py` into
 *   `src/art/drawn`. Being vector, they draw in the way the splash does —
 *   contours traced, masses flooded, shadow cut in line by line.
 */
export const ART = {
  // The sign-in hillside is the same plate as the first onboarding step. It
  // used to be a lower-resolution, lavender-tinted copy of it.
  signIn: 'onboard-open-mono.png',
  onboardOpen: 'onboard-open-mono.png',
  onboardPassed: 'onboard-privacy-mono.png',
  onboardName: 'onboard-name-mono.png',
  onboardEdge: 'in-onboard-4.png',
  onboardInvite: 'onboard-invite-mono.png',
  onboardWaiting: 'onboard-entry-mono.png',
  // Not shown anywhere yet; the low-resolution placeholders they were cut as.
  arrived: 'moment-arrived.png',
  passed: 'moment-passed.png',
  left: 'moment-left.png',
  sealed: 'moment-sealed.png',
  unknown: 'moment-unknown.png',
} as const

export const DRAWN = {
  /** Legacy recovery and setting sign-in details: a key on a thread, tagged. */
  recovery: 'key',
  /** Boot failure: the splash's lamp, gone out, fog right over it. */
  dark: 'lamp-dark',
  /** Nothing near you: open ground, the ghost of a pin nobody has left. */
  mapEmpty: 'empty-ground',
  /** Quiet News with nothing in it: an envelope, sealed and unopened. */
  newsEmpty: 'envelope',
  /** No keepsakes: three empty frames on a rail. */
  keepsakesEmpty: 'frames',
  /** No friends: an empty bench beside a tree. */
  friendsEmpty: 'bench-tree',
  /** A chain not started: an archway, and a trail out nobody has walked. */
  chainEmpty: 'archway',
  /** Onboarding's location step: a pin in its zone, the area shared. */
  zone: 'zone',
} as const

export type RasterSlot = keyof typeof ART
export type DrawnSlot = keyof typeof DRAWN
export type ArtSlot = RasterSlot | DrawnSlot

export function isDrawn(slot: ArtSlot): slot is DrawnSlot {
  return slot in DRAWN
}

export function artUrl(slot: RasterSlot): string {
  return `/art/${ART[slot]}`
}
