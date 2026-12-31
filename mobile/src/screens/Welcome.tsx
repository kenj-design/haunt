/**
 * The way in: a short prologue about why Haunt exists, then six steps.
 *
 * Nothing here is pretend. The name is claimed for real on its own step, and the
 * people listed are asked once it is theirs, so the asking comes from it.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { AccessibilityInfo, Alert, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isValidUsername } from '@haunt/lib/username'
import * as art from '../art/welcome'
import { AddPersonIcon, BackIcon, CheckIcon, CloseIcon, ShareIcon } from '../components/icons'
import { Avatar, InkButton, Panel } from '../components/ink'
import { PressableRow } from '../components/PressableRow'
import { Field, FormNote, RoundButton } from '../components/ui'
import { cleanHandle, inviteLink } from '../people/rules'
import { webUrl } from '../platform/config'
import { useApp } from '../state/AppState'
import { blockedBySettings } from '../state/useArrival'
import { color, column, mono } from '../theme'
import { Atmosphere } from '../welcome/Atmosphere'
import { InkArt } from '../welcome/InkArt'
import { PAGES } from '../welcome/pages'
import { Prologue } from '../welcome/Prologue'
import { welcome } from '../welcome/styles'

const STEPS = 6
const FIRST = 1
/** Prologue pages count down to nought, so one number says where someone is. */
const OPENING = FIRST - PAGES.length
const NAMING = 4
/** How far a sideways drag has to go to turn a page. */
const TURN = 60

const reason = (cause: unknown) => (cause instanceof Error ? cause.message : 'that didn’t go through')

export default function Welcome({ onDone }: { onDone: (leaveFirst: boolean) => void }) {
  const { location, locate, claimHandle, askToKnow, signOut } = useApp()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const [at, setAt] = useState(OPENING)
  const [name, setName] = useState('')
  /** Whether that name is already theirs: going back doesn't claim it twice. */
  const [claimed, setClaimed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [invites, setInvites] = useState<string[]>([])

  const go = useCallback((next: number) => {
    Keyboard.dismiss()
    setError(null)
    setAt(Math.min(STEPS, Math.max(OPENING, next)))
  }, [])
  const back = useCallback(() => {
    if (busy || at === OPENING) return false
    go(at - 1)
    return true
  }, [at, busy, go])
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', back)
    return () => pressed.remove()
  }, [back])

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-20, 20])
    .failOffsetY([-14, 14])
    .onEnd(({ translationX }) => {
      if (translationX > TURN) back()
      // The steps ask for things, so only the letter turns forward by hand.
      else if (translationX < -TURN && at < FIRST - 1) go(at + 1)
    })

  const findMe = async () => {
    if (location) return go(NAMING)
    setBusy(true)
    setError(null)
    try {
      if (await locate()) return go(NAMING)
      setError((await blockedBySettings())
        ? 'location is off for Haunt. you can turn it on later in Settings, and you can still pick places by hand on the map.'
        : 'your phone didn’t get a position. try again in a moment, or carry on without it.')
    } catch (cause) {
      setError(reason(cause))
    } finally {
      setBusy(false)
    }
  }

  const valid = isValidUsername(name)
  const claim = async () => {
    if (!valid || busy) return
    if (claimed === name) return go(NAMING + 1)
    setBusy(true)
    setError(null)
    try {
      await claimHandle(name)
      setClaimed(name)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      go(NAMING + 1)
    } catch (cause) {
      setError(reason(cause))
      AccessibilityInfo.announceForAccessibility(reason(cause))
    } finally {
      setBusy(false)
    }
  }

  const canAdd = isValidUsername(typed) && typed !== name.toLowerCase() && !invites.includes(typed)
  const add = () => {
    if (!canAdd) return
    setInvites((now) => [...now, typed])
    setTyped('')
  }

  const finish = (leaveFirst: boolean) => {
    onDone(leaveFirst)
    void (async () => {
      const missed: string[] = []
      // One at a time: a name that doesn't exist should say so on its own.
      for (const invite of invites) await askToKnow(`@${invite}`).catch((cause) => missed.push(`@${invite}: ${reason(cause)}`))
      if (missed.length) Alert.alert(missed.length === 1 ? 'One person wasn’t asked' : 'Some people weren’t asked', `${missed.join('\n')}\n\nYou can ask again from your profile.`)
    })()
  }

  const large = Math.max(120, Math.min(240, height * 0.29))
  const small = Math.max(72, Math.min(112, height * 0.13))

  return (
    <View style={styles.page}>
      <Atmosphere />
      <View style={[styles.bar, { paddingTop: insets.top + 6, paddingRight: Math.max(16, insets.right) }]}>
        {at > OPENING ? <RoundButton label="back" onPress={back}><BackIcon size={18} /></RoundButton> : <View />}
        {at < FIRST ? (
          <Pressable accessibilityRole="button" accessibilityLabel="skip the introduction" hitSlop={8} onPress={() => go(FIRST)} style={styles.skip}>
            <Text style={welcome.small}>skip</Text>
          </Pressable>
        ) : (
          <Text style={styles.count} accessibilityLabel={`step ${at} of ${STEPS}`}>{at}/{STEPS}</Text>
        )}
      </View>
      <GestureDetector gesture={swipe}>
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View
            key={at}
            entering={(at < FIRST ? FadeIn.duration(900) : FadeInDown.duration(280)).delay(at < FIRST ? 200 : 60)}
            exiting={FadeOut.duration(at < FIRST ? 220 : 60)}
            style={[styles.fill, { paddingBottom: Math.max(20, insets.bottom) }]}
          >
            {at < FIRST && <Prologue page={at - OPENING} artHeight={large} onNext={() => go(at + 1)} />}

            {at === 1 && (
              <Step
                art={<InkArt art={art.bottle} height={large * 0.8} tilt={-1.9} />}
                title={'Save a place.\nGive it to a friend.'}
                body="A haunt is a place that stays with you — a bench, a rooftop, a stretch of shore. Keep yours on a private map, leave a note at one, and whoever you pass it to has to go there to read it."
              >
                <InkButton onPress={() => go(2)}>start haunting</InkButton>
              </Step>
            )}

            {at === 2 && (
              <Step
                art={<InkArt art={art.fogmap} height={large} tilt={1.7} />}
                title="Nobody gets the exact spot."
                body="A place shows on the map as fog, usually a few hundred metres wide. Friends see its name; everyone else sees only the fog. The note stays shut until you are actually standing in it."
              >
                <InkButton onPress={() => go(3)}>got it</InkButton>
              </Step>
            )}

            {at === 3 && (
              <Step
                art={<InkArt art={art.zone} height={small} tilt={-1.4} />}
                title="Let Haunt find the places around you."
                body="Haunt needs to know where you are to show what is near you, and to notice when you have walked into a fogged zone. Your exact position stays private — friends only ever see the area around a place."
                note={error && <Text style={[welcome.small, welcome.after]} accessibilityLiveRegion="polite">{error}</Text>}
              >
                <InkButton busy={busy} onPress={() => void findMe()}>{location ? 'location is on' : 'use my location'}</InkButton>
                {!location && <InkButton quiet disabled={busy} onPress={() => go(NAMING)}>not now</InkButton>}
              </Step>
            )}

            {at === NAMING && (
              <Step
                art={<InkArt art={art.nameplate} height={small * 0.62} tilt={1.5} />}
                title="What should friends call you?"
                body="This is how you show up when a place is passed along. Your login username is private and can be different."
                note={
                  <View style={styles.form}>
                    <Field
                      prefix="@"
                      accessibilityLabel="handle"
                      placeholder="yourname"
                      value={name}
                      onChangeText={(text) => {
                        if (busy) return
                        setName(text.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 30))
                        setError(null)
                      }}
                      returnKeyType="go"
                      submitBehavior="submit"
                      onSubmitEditing={() => void claim()}
                    />
                    <FormNote error={error} hint={name && !valid ? 'three to thirty letters, numbers, dots or underscores, starting and ending on a letter or number' : null} />
                  </View>
                }
              >
                <InkButton busy={busy} disabled={!valid} onPress={() => void claim()}>claim this name</InkButton>
                {!claimed && <InkButton quiet disabled={busy} onPress={() => void signOut()}>sign out</InkButton>}
              </Step>
            )}

            {at === 5 && (
              <Step
                art={<InkArt art={art.passedNote} height={small * 0.85} tilt={-1.6} />}
                title="Start alone. Bring a friend when you’re ready."
                body="A place only travels if there is someone to hand it to. Send your link, or add someone already here by their handle. Or skip this — nothing waits on it."
                note={
                  <View style={styles.form}>
                    <PressableRow
                      label="share your invite link"
                      onPress={() => void Share.share({ message: `I leave places for friends on Haunt. Come find them: ${inviteLink(webUrl, name)}` }).catch(() => undefined)}
                    >
                      <Text style={styles.share}>share your invite link</Text>
                      <ShareIcon size={17} />
                    </PressableRow>
                    <View style={styles.adding}>
                      <View style={styles.fill}>
                        <Field
                          prefix="@"
                          accessibilityLabel="their handle"
                          placeholder="their handle, exactly"
                          value={typed}
                          onChangeText={(text) => setTyped(cleanHandle(text))}
                          returnKeyType="done"
                          submitBehavior="submit"
                          onSubmitEditing={() => (typed ? add() : Keyboard.dismiss())}
                        />
                      </View>
                      <View style={!canAdd && styles.off}><RoundButton label="add this handle" onPress={add}><AddPersonIcon size={18} /></RoundButton></View>
                    </View>
                    {invites.map((invite) => (
                      <Animated.View key={invite} entering={FadeInDown.duration(200)}>
                        <Panel style={styles.invite}>
                          <Avatar handle={invite} />
                          <View style={styles.fill}>
                            <Text style={styles.handle} numberOfLines={1}>@{invite}</Text>
                            <Text style={styles.tiny}>asked as soon as you finish here</Text>
                          </View>
                          <RoundButton label={`don’t ask @${invite}`} onPress={() => setInvites((now) => now.filter((item) => item !== invite))}><CloseIcon size={15} /></RoundButton>
                        </Panel>
                      </Animated.View>
                    ))}
                    <Text style={styles.tiny}>Handles are exact and there is no directory to search. That is also why nobody can look you up.</Text>
                  </View>
                }
              >
                <InkButton onPress={() => go(6)}>{invites.length ? `ask ${invites.length} ${invites.length === 1 ? 'person' : 'people'}` : 'continue'}</InkButton>
                {invites.length > 0 && (
                  <InkButton quiet onPress={() => {
                    setInvites([])
                    go(6)
                  }}>don’t ask anyone yet</InkButton>
                )}
              </Step>
            )}

            {at === 6 && (
              <Step
                art={<InkArt art={art.doorway} height={large} tilt={-1.2} />}
                chip={
                  <View style={styles.chip}>
                    <CheckIcon size={13} tint="#dedee2" weight={2} />
                    <Text style={styles.chipText}><Text style={{ fontFamily: mono }}>@{name}</Text> · you are in</Text>
                  </View>
                }
                title="That is the whole app."
                body="Leave a place you already know, or open the map and see what is near you that somebody else kept."
              >
                <InkButton onPress={() => finish(true)}>leave my first haunt</InkButton>
                <InkButton quiet onPress={() => finish(false)}>explore the map first</InkButton>
              </Step>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureDetector>
    </View>
  )
}

function Step({ art: picture, chip, title, body, note, children }: { art: ReactNode; chip?: ReactNode; title: string; body: string; note?: ReactNode; children: ReactNode }) {
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  // With the keyboard up, the button matters more than the drawing.
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => page.current?.scrollToEnd({ animated: true }))
    return () => shown.remove()
  }, [])
  return (
    <ScrollView
      ref={page}
      alwaysBounceVertical={false}
      // Adding someone makes the page longer, which would push the button back under the keyboard.
      onContentSizeChange={() => Keyboard.isVisible() && page.current?.scrollToEnd({ animated: true })}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[column, welcome.content]}
    >
      <View style={welcome.art}>{picture}</View>
      {chip}
      <Text style={welcome.words} accessibilityRole="header">{title}</Text>
      <Text style={[welcome.words, welcome.after]}>{body}</Text>
      {note}
      <View style={welcome.actions}>{children}</View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: '#050609' },
  bar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  count: { color: 'rgba(255,255,255,0.5)', fontFamily: mono, fontSize: 12 },
  form: { marginTop: 20, gap: 10 },
  share: { color: color.ink, fontSize: 14, fontWeight: '600' },
  adding: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  off: { opacity: 0.4 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  handle: { color: color.ink, fontFamily: mono, fontSize: 14 },
  tiny: { color: 'rgba(255,255,255,0.5)', fontSize: 12, lineHeight: 17 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(235,235,238,0.4)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: '#dedee2', fontSize: 12 },
})
