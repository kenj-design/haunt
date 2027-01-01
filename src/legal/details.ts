/**
 * Who runs Haunt, in one place for the privacy policy, the terms, the help page
 * and the app's links to them.
 *
 * While `operator` or `email` is empty nothing is published and the app shows no
 * links, so a page with a blank in it can never go out. The app stores need both.
 */
export const details = {
  /** Your full legal name, as on the Apple developer account. */
  operator: '',
  /** Shown to everyone. Somebody has to read what arrives there. */
  email: '',
  minimumAge: 16,
  country: 'the Philippines',
  updated: '1 January 2027',
}

export const legalReady = Boolean(details.operator.trim() && details.email.trim())
