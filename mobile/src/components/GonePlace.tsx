import { StyleSheet, Text, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { archway } from '../art/generated'
import { color } from '../theme'
import { Header } from './Header'
import { InkButton } from './ink'

/**
 * What a screen about one haunt shows when that haunt is no longer there.
 *
 * It can go while someone is looking: a haunt made for one person retires the
 * moment its visit is logged, under the very screen that logged it.
 */
export function GonePlace({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.page}>
      <Header onBack={onBack} />
      <View style={styles.middle}>
        <SvgXml xml={archway} width={164} height={109} />
        <Text style={styles.title} accessibilityRole="header">this place isn’t here any more</Text>
        <Text style={styles.words}>
          some haunts are only for one person, or one season. if you made it, the keepsake stays yours.
        </Text>
        <View style={styles.button}><InkButton onPress={onBack}>back to the map</InkButton></View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingBottom: 96 },
  title: { marginTop: 24, color: color.ink, fontSize: 21, fontWeight: '500', letterSpacing: -0.4, textAlign: 'center' },
  words: { marginTop: 12, color: color.ink3, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 32 },
})
