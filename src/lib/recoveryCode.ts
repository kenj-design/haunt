/** Parsing and credential derivation for accounts created by the legacy flow. */
const CODE_LENGTH = 16
const GROUP_SIZE = 4
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CONFUSABLE: Record<string, string> = { I: '1', L: '1', O: '0', U: 'V' }

export function formatRecoveryCode(code: string): string {
  return (code.match(new RegExp(`.{1,${GROUP_SIZE}}`, 'g')) ?? []).join('-')
}

export function normalizeRecoveryCode(input: string): string {
  return [...input.toUpperCase().replace(/[^0-9A-Z]/g, '')]
    .map((character) => CONFUSABLE[character] ?? character)
    .join('')
}

export function isRecoveryCodeComplete(input: string): boolean {
  const normalized = normalizeRecoveryCode(input)
  return (
    normalized.length === CODE_LENGTH &&
    [...normalized].every((character) => ALPHABET.includes(character))
  )
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export interface DerivedCredentials {
  email: string
  password: string
}

/** Kept so users can still sign in with codes issued before the auth change. */
export async function deriveCredentials(code: string): Promise<DerivedCredentials> {
  const digest = await sha256Hex(`haunt.recovery.v1:${normalizeRecoveryCode(code)}`)
  return {
    email: `${digest.slice(0, 32)}@haunt.invalid`,
    password: digest.slice(32, 64),
  }
}
