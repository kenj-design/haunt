/** What can be done about a place or a person, one tap out of the way. */
import { ActionSheetIOS, Alert, Platform } from 'react-native'

type Choice = { text: string; onPress: () => void }

/** Android's own dialog fits three buttons, so never offer more than two choices. */
export function choose(title: string, choices: [Choice] | [Choice, Choice]) {
  if (Platform.OS !== 'ios') {
    Alert.alert(title, undefined, [{ text: 'Cancel', style: 'cancel' }, ...choices], { cancelable: true })
    return
  }
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title,
      options: [...choices.map(({ text }) => text), 'Cancel'],
      cancelButtonIndex: choices.length,
      destructiveButtonIndex: choices.map((_, index) => index),
      userInterfaceStyle: 'dark',
    },
    (index) => choices[index]?.onPress(),
  )
}

export function confirmBlock(handle: string, block: () => Promise<void>, after: () => void) {
  Alert.alert(
    `Block ${handle}?`,
    'You won’t see each other’s places, names or notes, and you’ll stop being friends. They aren’t told.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => void block().then(after, (cause) =>
          Alert.alert(`${handle} isn’t blocked`, cause instanceof Error ? cause.message : 'That didn’t go through.')),
      },
    ],
  )
}
