import { StyleSheet, Text } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { color } from '../theme'
import { Panel } from './ink'

/** A drawing and a line of words, where a list has nothing in it yet. */
export function Empty({ art, children }: { art: string; children: string }) {
  return (
    <Panel style={styles.panel}>
      <SvgXml xml={art} width={164} height={118} />
      <Text style={styles.words}>{children}</Text>
    </Panel>
  )
}

const styles = StyleSheet.create({
  panel: { alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingVertical: 26 },
  words: { color: color.ink3, fontSize: 13, lineHeight: 20, textAlign: 'center' },
})
