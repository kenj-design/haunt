/**
 * Every illustration in the app, by the slot each one fills.
 *
 * Screens name a slot and never a file, so replacing a picture is a change
 * here and nowhere else.
 *
 * The style is a postage-stamp or postcard engraving, in whites and greys on a
 * transparent ground. Every picture is generated as SVG by
 * `scripts/gen-art.py` into `src/art/drawn`, which is what lets each one draw
 * itself in the way the splash does — contours traced, masses flooded, shadow
 * cut line by line. See `docs/illustrations.md`.
 *
 * The raster plates the onboarding scenes were redrawn from are kept, unshipped,
 * in `reference/art/`.
 */
export const DRAWN = {
  /** The onboarding prologue — why Haunt exists, before what it does. The small
   *  ghosts a hometown keeps of you, one vignette each, drawn the way the splash is. */
  ghostWall: 'wall',
  ghostWindow: 'window-light',
  ghostBeach: 'boulevard',
  ghostShop: 'welcome',
  ghostLeaving: 'bus-stop',
  ghostMark: 'carved-tree',
  /** Onboarding 1 — save a place: a note in a bottle, washed up on a
   *  foggy shore. */
  onboardOpen: 'bottle',
  /** Sign-in: a jetty into the fog, a note pinned to its last post. */
  signIn: 'jetty',
  /** Onboarding 2 — nobody gets the exact spot. */
  onboardPassed: 'fogmap',
  /** Onboarding 3 — location: a pin in its zone, the area shared. */
  zone: 'zone',
  /** Onboarding 4 and sign-up — what friends call you. */
  onboardName: 'nameplate',
  /** Onboarding 5 — bring a friend. */
  onboardInvite: 'passed-note',
  /** Onboarding 6 — that is the whole app. */
  onboardWaiting: 'doorway',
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
} as const

export type ArtSlot = keyof typeof DRAWN
