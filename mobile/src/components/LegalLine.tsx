/** What making an account agrees to. Shows nothing until the pages are published. */
import { Linking, StyleSheet, Text } from 'react-native'
import { details, legalReady } from '@haunt/legal/details'
import { say } from '../dialog/say'
import { webUrl } from '../platform/config'
import { color } from '../theme'

const open = (page: 'privacy' | 'terms' | 'help') => () => void Linking.openURL(`${webUrl}/${page}`).catch(() => undefined)

export function LegalLine() {
  if (!legalReady) return null
  return (
    <Text style={styles.line}>
      By making an account you say you are {details.minimumAge} or older, and agree to the{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={open('terms')}>terms</Text> and{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={open('privacy')}>privacy policy</Text>.
    </Text>
  )
}

export const showHelp = () =>
  say({
    title: 'Help and privacy',
    why: `Write to ${details.email} about anything, or read how Haunt works with what you leave.`,
    choices: [
      { text: 'get help', onPress: open('help') },
      { text: 'privacy policy', onPress: open('privacy') },
      { text: 'terms', onPress: open('terms') },
    ],
    stay: 'done',
  })

const styles = StyleSheet.create({
  line: { color: color.ink3, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingVertical: 4 },
  link: { color: color.ink, textDecorationLine: 'underline' },
})
