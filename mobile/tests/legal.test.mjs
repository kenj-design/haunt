import assert from 'node:assert/strict'
import test from 'node:test'
import './resolve.mjs'

const { details } = await import('../../src/legal/details.ts')
const { legalPages } = await import('../../src/legal/pages.ts')

test('the public pages name who runs Haunt, and have no blanks', () => {
  const pages = legalPages({ ...details, operator: 'A & B', email: 'hello@example.com' })
  assert.deepEqual(Object.keys(pages), ['privacy.html', 'terms.html', 'help.html'])
  for (const html of Object.values(pages)) {
    assert.match(html, /A &amp; B|mailto:hello@example\.com/)
    assert.doesNotMatch(html, /undefined|\[[A-Z ]+\]/)
  }
  assert.match(pages['privacy.html'], /under 16/)
})
