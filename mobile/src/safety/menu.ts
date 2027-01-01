/** What can be done about a place or a person, one tap out of the way. */
import { say } from '../dialog/say'

export const choose = (title: string, choices: { text: string; onPress: () => void }[]) =>
  say({ title, choices: choices.map((choice) => ({ ...choice, harm: true })), stay: 'never mind' })

export function confirmBlock(handle: string, block: () => Promise<void>, after: () => void) {
  say({
    title: `Block ${handle}?`,
    why: 'You won’t see each other’s places, names or notes, and you’ll stop being friends. They aren’t told.',
    choices: [{
      text: 'block',
      harm: true,
      onPress: () => void block().then(after, (cause) =>
        say({ title: `${handle} isn’t blocked`, why: cause instanceof Error ? cause.message : 'That didn’t go through.' })),
    }],
    stay: 'never mind',
  })
}
