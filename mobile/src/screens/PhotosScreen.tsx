/** Every photo left at a haunt, whole, one at a time. Pinch to look closer on iPhone. */
import { useState } from 'react'
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CloseIcon } from '../components/icons'
import { RoundButton } from '../components/ui'
import type { Screens } from '../navigation'

export default function PhotosScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Photos'>) {
  const { photos, index } = route.params
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [page, setPage] = useState(index)
  const room = height - insets.top - insets.bottom - 128
  return (
    <View style={styles.page}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: index * width, y: 0 }}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => setPage(Math.round(nativeEvent.contentOffset.x / width))}
      >
        {photos.map((photo, at) => (
          <ScrollView
            key={at}
            style={{ width }}
            contentContainerStyle={styles.middle}
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image
              source={{ uri: photo, cache: 'force-cache' }}
              resizeMode="contain"
              accessible
              accessibilityRole="image"
              accessibilityLabel={photos.length === 1 ? 'photo left at this haunt' : `photo ${at + 1} of ${photos.length} left at this haunt`}
              style={{ width: width - 24, height: room }}
            />
          </ScrollView>
        ))}
      </ScrollView>
      <View style={[styles.close, { top: insets.top + 6, right: Math.max(16, insets.right) }]}>
        <RoundButton label="close photos" onPress={navigation.goBack}><CloseIcon size={18} /></RoundButton>
      </View>
      {photos.length > 1 && (
        <View style={[styles.dots, { bottom: insets.bottom + 24 }]} pointerEvents="none">
          {photos.map((_, at) => <View key={at} style={[styles.dot, at === page && styles.on]} />)}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#050608' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute' },
  dots: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 7 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  on: { backgroundColor: '#fff' },
})
