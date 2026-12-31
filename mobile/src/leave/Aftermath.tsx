/**
 * What the fog lifts onto once a place has been left.
 *
 * A place left without a signal says so: nobody else can see it yet.
 */
import { useEffect } from 'react'
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { FadeIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Haunt } from '@haunt/domain'
import { InkButton } from '../components/ink'
import { Sign } from '../map/HauntArt'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'
import { PhotoFan } from './Photos'
import type { Photo } from './Photos'

export function Aftermath({ haunt, photos, onPass, onOpen, onMap }: {
  haunt: Haunt
  photos: Photo[]
  /** Left out when there is nobody to pass it to. */
  onPass?: () => void
  onOpen: () => void
  onMap: () => void
}) {
  const insets = useSafeAreaInsets()
  const { waiting } = useApp()
  const unsent = waiting.some(({ change }) => change.kind === 'drop' && change.hauntId === haunt.id)
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    AccessibilityInfo.announceForAccessibility(`left in the fog. ${haunt.name} is here`)
  }, [haunt.name])
  return (
    <Animated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(720)}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={[column, styles.middle]}>
          {photos.length > 0 ? (
            <View accessible accessibilityRole="image" accessibilityLabel={photos.length === 1 ? 'the photo you left with this haunt' : `the ${photos.length} photos you left with this haunt`}>
              <PhotoFan photos={photos} />
            </View>
          ) : (
            <Sign path={haunt.sigilPath} size={96} weight={0.8} />
          )}
          <Text style={styles.title} accessibilityRole="header">left in the fog</Text>
          <Text style={styles.words}>
            <Text style={styles.name}>{haunt.name}</Text> {unsent
              ? 'is saved on this phone. It goes on the map for others once you’re back online.'
              : `is here. Friends see its name in a ${haunt.zone.radiusM} m area. Others see fog.`}
          </Text>
          {haunt.arrivalNoteKind && <Text style={styles.small}>your note opens on arrival</Text>}
          <View style={styles.next}>
            {onPass && <InkButton onPress={onPass}>pass it on</InkButton>}
            <InkButton quiet={!!onPass} onPress={onOpen}>see haunt</InkButton>
            <InkButton quiet onPress={onMap}>back to the map</InkButton>
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 32 },
  middle: { alignItems: 'center' },
  title: { marginTop: 26, color: color.ink, fontSize: 32, fontWeight: '600', letterSpacing: -1.3, textAlign: 'center' },
  words: { marginTop: 12, color: color.ink2, fontSize: 15, lineHeight: 23, textAlign: 'center' },
  name: { color: color.ink, fontWeight: '500' },
  small: { marginTop: 8, color: color.ink3, fontSize: 13 },
  next: { alignSelf: 'stretch', marginTop: 26 },
})
