/** The photos going with a haunt: a fanned stack, and choosing what is in it. */
import { useState } from 'react'
import { ActionSheetIOS, Alert, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { CloseIcon, PlusIcon } from '../components/icons'
import { color } from '../theme'

export interface Photo {
  uri: string
  width: number
  height: number
}

export const MOST_PHOTOS = 3
const ENOUGH = 'up to 3 photos is plenty for one haunt'

/** How each photo sits, back to front, by how many there are. */
const FAN = [
  [{ x: 0, turn: 4 }],
  [{ x: -30, turn: -1 }, { x: 22, turn: 4 }],
  [{ x: -44, turn: -8 }, { x: -8, turn: -4 }, { x: 32, turn: 4 }],
]

export function PhotoFan({ photos }: { photos: Photo[] }) {
  const places = FAN[photos.length - 1] ?? []
  return (
    <View style={styles.fan}>
      {photos.map((photo, index) => {
        // Each photograph decides the shape of its own card.
        const shrink = Math.min(118 / photo.width, 122 / photo.height)
        return (
          <Animated.View key={photo.uri} style={styles.place} entering={FadeIn.duration(280)} exiting={FadeOut.duration(140)}>
            <View style={[styles.card, { transform: [{ translateX: places[index]?.x ?? 0 }, { rotate: `${places[index]?.turn ?? 0}deg` }] }]}>
              <Image source={{ uri: photo.uri }} style={[styles.photo, { width: photo.width * shrink, height: photo.height * shrink }]} />
            </View>
          </Animated.View>
        )
      })}
    </View>
  )
}

/** Asks where the photo should come from. Resolves null if they think better of it. */
function askSource(): Promise<'camera' | 'library' | null> {
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Take a photo', 'Choose from your photos', 'Cancel'], cancelButtonIndex: 2, userInterfaceStyle: 'dark' },
        (choice) => resolve(choice === 0 ? 'camera' : choice === 1 ? 'library' : null),
      )
      return
    }
    Alert.alert('Add a photo', undefined, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      { text: 'Your photos', onPress: () => resolve('library') },
      { text: 'Camera', onPress: () => resolve('camera') },
    ], { cancelable: true, onDismiss: () => resolve(null) })
  })
}

async function pick(room: number): Promise<ImagePicker.ImagePickerResult | null> {
  const source = await askSource()
  if (!source) return null
  // Neither phone needs permission for its own photo picker: Haunt only ever
  // sees the photos that are chosen.
  if (source === 'library') {
    return ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: room > 1, selectionLimit: room, orderedSelection: true })
  }
  const { granted, canAskAgain } = await ImagePicker.requestCameraPermissionsAsync()
  if (granted) return ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
  if (!canAskAgain) {
    Alert.alert('Haunt can’t use the camera', 'Allow the camera for Haunt in Settings, or choose a photo you already have.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => void Linking.openSettings() },
    ])
  }
  return null
}

export function PhotoPicker({ photos, onChange }: { photos: Photo[]; onChange: (photos: Photo[]) => void }) {
  const [error, setError] = useState<string | null>(null)

  const add = async () => {
    const room = MOST_PHOTOS - photos.length
    if (room <= 0) return setError(ENOUGH)
    setError(null)
    try {
      const result = await pick(room)
      if (!result || result.canceled) return
      const known = new Set(photos.map(({ uri }) => uri))
      const chosen = result.assets
        .filter(({ uri, width, height }) => !known.has(uri) && width > 0 && height > 0)
        .map(({ uri, width, height }) => ({ uri, width, height }))
      onChange([...photos, ...chosen.slice(0, room)])
      if (chosen.length > room) setError(ENOUGH)
    } catch {
      setError('that didn’t open. try another photo')
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={photos.length ? `add another photo. ${photos.length} of ${MOST_PHOTOS} added` : 'add a photo'}
        onPress={() => void add()}
        style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
      >
        {photos.length ? (
          <PhotoFan photos={photos} />
        ) : (
          <View style={styles.empty}>
            <Svg width={82} height={106} viewBox="0 0 70 90" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M9 12 L60 10 L62 77 L8 79 Z M13 16 L57 15 L58 72 L13 74 Z" />
              <Path d="M16 64 L28 48 L37 56 L44 47 L56 62 M42 29 a4 4 0 1 0 0 .01 M16 68 L54 67" />
              <Path d="M15 20 L15 32 M17 24 L17 35 M53 50 L56 53 M20 72 L31 72" />
            </Svg>
          </View>
        )}
        {photos.length < MOST_PHOTOS && (
          <View style={[styles.plus, { transform: [{ translateX: [58, 78, 92][photos.length] ?? 58 }] }]}>
            <PlusIcon size={15} tint="#15161a" weight={2} />
          </View>
        )}
      </Pressable>
      {photos.length > 0 && (
        <View style={styles.row}>
          {photos.map((photo, index) => (
            <Animated.View key={photo.uri} layout={LinearTransition.duration(180)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`remove photo ${index + 1}`}
                hitSlop={4}
                onPress={() => {
                  setError(null)
                  onChange(photos.filter(({ uri }) => uri !== photo.uri))
                }}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Image source={{ uri: photo.uri }} style={styles.thumb} />
                <View style={styles.remove}><CloseIcon size={10} tint="#fff" weight={2.4} /></View>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  slot: { height: 164, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  fan: { width: 240, height: 160 },
  place: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  card: {
    padding: 6, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.17)', backgroundColor: '#111216',
    boxShadow: '0 14px 22px rgba(0,0,0,0.42)',
  },
  photo: { borderRadius: 3 },
  empty: {
    width: 104, height: 138, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)', backgroundColor: '#15181e', transform: [{ rotate: '3deg' }],
  },
  plus: {
    position: 'absolute', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#0b0d11', backgroundColor: '#f1f2f5',
  },
  row: { marginTop: 8, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  thumb: { width: 56, height: 56, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  remove: { position: 'absolute', right: 4, bottom: 4, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.75)' },
  error: { marginTop: 10, color: color.fof, fontSize: 13, textAlign: 'center' },
})
