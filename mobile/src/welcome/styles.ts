import { StyleSheet } from 'react-native'
import { color } from '../theme'

/** The same furniture on every page, so moving on doesn't shift it about. */
export const welcome = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 22 },
  art: { marginTop: 'auto', marginBottom: 26, alignItems: 'center', justifyContent: 'center' },
  words: { color: 'rgba(255,255,255,0.88)', fontSize: 17, lineHeight: 27 },
  after: { marginTop: 14 },
  actions: { marginTop: 'auto', paddingTop: 26 },
  small: { color: 'rgba(255,255,255,0.55)', fontSize: 13, lineHeight: 19 },
  error: { color: color.fof, fontSize: 13, lineHeight: 19 },
})
