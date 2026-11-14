const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase()
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(value))
}

/** Supabase Auth accepts email or phone identifiers, so usernames use a private alias. */
export async function usernameEmail(value: string): Promise<string> {
  const username = normalizeUsername(value)
  if (!isValidUsername(username)) {
    throw new Error('choose a username with 3–30 letters, numbers, dots, or underscores')
  }

  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`haunt.username.v1:${username}`),
  )
  const localPart = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  return `${localPart}@username.haunt.invalid`
}
