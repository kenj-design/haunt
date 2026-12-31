/**
 * The letter before the steps, read at its own pace.
 *
 * A tap brings the rest of a page in at once; only the next one turns it, so
 * nothing is pulled away from someone still reading.
 */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import * as art from '../art/welcome'
import { InkButton } from '../components/ink'
import { column } from '../theme'
import { InkArt } from './InkArt'
import { PAGES, sentences, timing } from './pages'
import { welcome } from './styles'

/** Fades its contents in at `at` ms, or straight away once the page is settled. */
function Reveal({ at, settled, over, children }: { at: number; settled: boolean; over?: boolean; children: ReactNode }) {
  const shown = useSharedValue(0)
  useEffect(() => {
    if (shown.value === 1) return
    const easing = Easing.out(Easing.cubic)
    shown.value = settled ? withTiming(1, { duration: 500, easing }) : withDelay(at, withTiming(1, { duration: 1400, easing }))
  }, [at, settled, shown])
  const style = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 5 }] }))
  return <Animated.View style={[over && StyleSheet.absoluteFill, style]}>{children}</Animated.View>
}

export function Prologue({ page, artHeight, onNext }: { page: number; artHeight: number; onNext: () => void }) {
  const { art: picture, tilt, lean, title, body } = PAGES[page]
  const lines = sentences(body)
  const at = timing(!!picture, lines.length)
  const last = page === PAGES.length - 1
  const still = useReducedMotion()
  const [settled, setSettled] = useState(still)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), at.hint)
    // Someone listening shouldn't have to wait for words they can't see arrive.
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => on && setSettled(true))
    return () => clearTimeout(timer)
  }, [at.hint])

  const tap = () => {
    if (!settled) setSettled(true)
    else if (!last) onNext()
  }

  return (
    <ScrollView alwaysBounceVertical={false} contentContainerStyle={[column, welcome.content]}>
      <Pressable
        accessible={false}
        onPress={tap}
        style={[styles.page, !picture && styles.bare]}
      >
        {picture && <View style={[welcome.art, { height: artHeight }]}><InkArt art={art[picture]} height={artHeight} tilt={tilt} lean={lean} /></View>}
        <View accessible accessibilityLabel={`${title} ${body}`}>
          <Reveal at={at.title} settled={settled}><Text style={welcome.words}>{title}</Text></Reveal>
          {/* Each sentence is laid out as part of the whole paragraph, with the rest unseen. */}
          <View style={styles.body}>
            {lines.map((_, shown) => (
              <Reveal key={shown} at={at.body + shown * at.gap} settled={settled} over={shown > 0}>
                <Text style={welcome.words}>
                  {lines.map((line, index) => <Text key={index} style={index !== shown && styles.unseen}>{line}</Text>)}
                </Text>
              </Reveal>
            ))}
          </View>
        </View>
        <View style={[welcome.actions, !picture && styles.close]}>
          <Reveal at={at.hint} settled={settled}>
            {last ? (
              <InkButton onPress={onNext}>keep yours</InkButton>
            ) : (
              <Text accessibilityRole="button" accessibilityLabel="keep going" onPress={tap} style={styles.hint}>tap to keep going</Text>
            )}
          </Reveal>
          <View style={styles.dots} accessible accessibilityLabel={`page ${page + 1} of ${PAGES.length}`}>
            {PAGES.map((_, index) => <View key={index} style={[styles.dot, index === page && styles.dotOn]} />)}
          </View>
        </View>
      </Pressable>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  bare: { justifyContent: 'center' },
  body: { marginTop: 16 },
  unseen: { color: 'transparent' },
  close: { marginTop: 56 },
  hint: { paddingVertical: 18, color: 'rgba(255,255,255,0.5)', fontSize: 13, textAlign: 'center' },
  dots: { marginTop: 10, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotOn: { width: 12, backgroundColor: 'rgba(255,255,255,0.55)' },
})
