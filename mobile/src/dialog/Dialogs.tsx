/**
 * Draws whatever `say` was asked for, over everything else.
 *
 * It is part of the page and not a window of the phone's own, because several
 * answers open one (the camera, the photos, Settings) and two can't come and go
 * at once.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { AccessibilityInfo, BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { InkArt } from '../components/InkArt'
import { InkButton, Panel } from '../components/ink'
import { useApp } from '../state/AppState'
import { color } from '../theme'
import { answer, hush, openWindow, showing, topWindow, watch } from './say'

export function Dialogs({ children }: { children: ReactNode }) {
  const { status } = useApp()
  const above = useSyncExternalStore(watch, topWindow)
  const asked = useSyncExternalStore(watch, showing)
  const saying = above ? null : asked
  // A question about someone's places means nothing once they're signed out.
  useEffect(() => {
    if (status === 'signed-out') hush()
  }, [status])
  return (
    <View style={styles.fill}>
      <View style={styles.fill} accessibilityElementsHidden={!!saying} importantForAccessibility={saying ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {saying && <Dialog key={saying.id} {...saying} />}
    </View>
  )
}

/** Goes last inside a `Modal`, which covers the page and any pop-up drawn on it. */
export function DialogsInside() {
  const [me] = useState(() => ({}))
  useEffect(() => openWindow(me), [me])
  const above = useSyncExternalStore(watch, topWindow)
  const saying = useSyncExternalStore(watch, showing)
  return above === me && saying ? <Dialog key={saying.id} {...saying} /> : null
}

function Dialog({ id, title, why, art, choices = [], stay = 'ok', onStay }: NonNullable<ReturnType<typeof showing>>) {
  const insets = useSafeAreaInsets()
  const heading = useRef<ComponentRef<typeof Text>>(null)
  const leave = () => answer(id, onStay)
  const leaving = useRef(leave)
  const still = useReducedMotion()
  const low = useSharedValue(still ? 0 : 1)
  useEffect(() => {
    low.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) })
  }, [low])
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: low.value * 22 }] }))
  leaving.current = leave
  useEffect(() => {
    Keyboard.dismiss()
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leaving.current()
      return true
    })
    const settled = setTimeout(() => {
      const at = findNodeHandle(heading.current)
      if (at) AccessibilityInfo.setAccessibilityFocus(at)
    }, 350)
    return () => {
      back.remove()
      clearTimeout(settled)
    }
  }, [])

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(140)}
      accessibilityViewIsModal
      onAccessibilityEscape={leave}
      style={[StyleSheet.absoluteFill, styles.over, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={leave} accessible={false} importantForAccessibility="no" />
      {/* Never collapsed: once it has risen the phone would fold this view away, and moving the canvas inside it empties the drawing for good. */}
      <Animated.View collapsable={false} style={[styles.place, rise]}>
        <Panel cut style={styles.card}>
          <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.inside}>
            {art && <View style={styles.art}><InkArt art={art} height={118} width={190} tilt={-1.4} /></View>}
            <Text ref={heading} style={styles.title} accessibilityRole="header">{title}</Text>
            {!!why && <Text style={styles.why}>{why}</Text>}
            <View style={styles.actions}>
              {choices.map(({ text, onPress, harm }) => (
                <InkButton key={text} harm={harm} onPress={() => answer(id, onPress)}>{text}</InkButton>
              ))}
              <InkButton quiet={choices.length > 0} onPress={leave}>{stay}</InkButton>
            </View>
          </ScrollView>
        </Panel>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  over: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, backgroundColor: 'rgba(3,4,6,0.78)' },
  place: { width: '100%', maxWidth: 380, flexShrink: 1 },
  card: { flexShrink: 1 },
  inside: { padding: 22, paddingBottom: 14 },
  art: { alignItems: 'center', marginTop: 4, marginBottom: 20 },
  title: { color: color.ink, fontSize: 22, lineHeight: 27, fontWeight: '600', letterSpacing: -0.6 },
  why: { marginTop: 8, color: color.ink2, fontSize: 15, lineHeight: 22 },
  actions: { marginTop: 20, gap: 8 },
})
