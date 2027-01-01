/**
 * One haunt, and the note waiting inside it.
 *
 * What it shows follows how far its viewer has got: `locked` is a zone and a
 * promise, `arrived` unseals the note, `visited` keeps it. A friend of a friend
 * learns only that something is there.
 */
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import * as Haptics from 'expo-haptics'
import Animated, { FadeIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isGroupFounded } from '@haunt/domain'
import type { Haunt } from '@haunt/domain'
import { GonePlace } from '../components/GonePlace'
import { Header } from '../components/Header'
import { ArrowIcon, CalendarIcon, FootprintsIcon, LockIcon, MoreIcon, PeopleIcon, PersonIcon } from '../components/icons'
import { Avatar, InkButton, Line, Pill } from '../components/ink'
import { PressableRow } from '../components/PressableRow'
import { FormNote, RoundButton } from '../components/ui'
import { AddStory } from '../haunt/AddStory'
import { EditWords } from '../haunt/EditWords'
import { Hero } from '../haunt/Hero'
import { Note } from '../haunt/Note'
import { PlaceHealth } from '../haunt/PlaceHealth'
import { isHidden } from '../map/places'
import { useFogClock } from '../map/useFogClock'
import type { Screens } from '../navigation'
import { choose, confirmBlock } from '../safety/menu'
import { useApp } from '../state/AppState'
import { useArrival } from '../state/useArrival'
import { color, column, mono } from '../theme'

const AUDIENCE = {
  self: { Icon: LockIcon, words: 'only you can see this' },
  wanderers: { Icon: FootprintsIcon, words: 'anyone nearby may come across this' },
  circle: { Icon: PeopleIcon, words: 'shared with your circle' },
} as const

/** Midday, so no time zone tips it into the day before. */
const lastDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export default function HauntScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Haunt'>) {
  const { snapshot } = useApp()
  const haunt = snapshot?.haunts.find(({ id }) => id === route.params.id)
  if (!snapshot || !haunt) return <GonePlace onBack={navigation.goBack} />
  // An alert or an invite can swap the place on this page for another.
  return <Place key={haunt.id} haunt={haunt} viewer={snapshot.user.handle} opening={route.params.opening} editing={route.params.editing} navigation={navigation} />
}

function Place({ haunt, viewer, opening, editing, navigation }: { haunt: Haunt; viewer: string; opening?: boolean; editing?: boolean } & Pick<NativeStackScreenProps<Screens, 'Haunt'>, 'navigation'>) {
  const insets = useSafeAreaInsets()
  const clock = useFogClock(useIsFocused())
  const own = haunt.finderHandle === viewer
  const hidden = isHidden(haunt, viewer)
  const { status } = haunt
  // Whoever left it has obviously been.
  const stamp = hidden || own || status === 'locked' ? null : status === 'visited' ? 'visited' : 'you made it'
  const { block } = useApp()
  const more = () => {
    const handle = haunt.finderHandle
    choose(haunt.name, [
      { text: 'report this place', onPress: () => navigation.navigate('Report', { handle, hauntId: haunt.id, name: haunt.name }) },
      { text: `block ${handle}`, onPress: () => confirmBlock(handle, () => block(handle), () => navigation.popTo('Map')) },
    ])
  }

  return (
    <View style={styles.page}>
      {/* Up here, so the note doesn't move as it opens. */}
      <Header onBack={navigation.goBack}>
        {!hidden && !own && (
          <View style={styles.right}>
            <RoundButton label="report or block" onPress={more}><MoreIcon size={18} weight={3} /></RoundButton>
          </View>
        )}
      </Header>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={[column, { paddingBottom: insets.bottom + 32 }]}>
        <Hero haunt={haunt} hidden={hidden} clock={clock} stamp={stamp} onOpen={(photos, index) => navigation.navigate('Photos', { photos, index })} />
        <View style={styles.body}>
          {hidden ? (
            <InkButton disabled>locked until someone lets you in</InkButton>
          ) : (
            <>
              {haunt.vibeTags.length + haunt.bestTimeTags.length > 0 && (
                <View style={styles.tags}>
                  {[...new Set([...haunt.vibeTags, ...haunt.bestTimeTags])].map((tag) => <Pill key={tag} label={tag} />)}
                </View>
              )}
              {!!haunt.story && <Text style={styles.story}>{haunt.story}</Text>}
              {(!own || !!haunt.arrivalNote) && <Note haunt={haunt} clock={clock} opening={opening} />}
              {own && <EditWords haunt={haunt} startOpen={editing} />}
              {status === 'arrived' && !!haunt.passerNote && (
                <Animated.View entering={FadeIn.duration(600)} style={styles.told}>
                  <Text style={styles.toldBy}><Text style={styles.handle}>{haunt.passedByHandle ?? haunt.finderHandle}</Text> told you</Text>
                  <Text style={styles.toldText}>“{haunt.passerNote}”</Text>
                </Animated.View>
              )}
              <Actions haunt={haunt} onLater={navigation.goBack} onPass={() => navigation.navigate('Pass', { id: haunt.id })} />

              {haunt.lifespan === 'single' && <Line Icon={PersonIcon}>This haunt vanishes after one person makes it.</Line>}
              {haunt.lifespan === 'dated' && (
                <Line Icon={CalendarIcon}>This haunt has a last day{haunt.expiresAt ? `: ${lastDay(haunt.expiresAt)}` : ''}.</Line>
              )}
              {status === 'visited' && isGroupFounded(haunt) && (
                <Line Icon={PeopleIcon}>founded together by <Text style={styles.handle}>{haunt.founders.join(', ')}</Text></Line>
              )}
              {own && status === 'visited' && !haunt.story && <AddStory haunt={haunt} />}
              {own && <Line Icon={AUDIENCE[haunt.audience].Icon}>{AUDIENCE[haunt.audience].words}</Line>}
              {own && status === 'visited' && <PlaceHealth health={haunt.health} />}
              <PressableRow label="the haunting: everyone this place has passed through" onPress={() => navigation.navigate('Lineage', { id: haunt.id })}>
                <View style={styles.chain}>
                  {haunt.lineage.slice(0, 4).map((entry, index) => (
                    <View key={index} style={styles.chain}>
                      {index > 0 && <Text style={styles.small}>→</Text>}
                      <Avatar handle={entry.handle} role={entry.role} size={24} />
                    </View>
                  ))}
                  {haunt.lineage.length > 4 && <Text style={styles.small}>+{haunt.lineage.length - 4}</Text>}
                </View>
                <View style={styles.chain}>
                  <Text style={styles.small}>the haunting</Text>
                  <ArrowIcon size={14} tint={color.ink3} />
                </View>
              </PressableRow>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  )
}

/** The one thing to do here next. */
function Actions({ haunt, onLater, onPass }: { haunt: Haunt; onLater: () => void; onPass: () => void }) {
  const { logVisit, waiting } = useApp()
  const { attempt, busy, error } = useArrival()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  const log = async () => {
    setSaving(true)
    setFailed(null)
    try {
      await logVisit(haunt.id)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setSaved(true)
    } catch (cause) {
      setFailed(cause instanceof Error ? cause.message : 'couldn’t log that visit')
    } finally {
      setSaving(false)
    }
  }

  if (haunt.status === 'visited') {
    return (
      <View>
        {saved && waiting.some(({ change }) => change.kind === 'visit' && change.hauntId === haunt.id) && <FormNote error={null} hint="saved. the keepsake comes once you’re online" />}
        <InkButton onPress={onPass}>pass this haunt</InkButton>
      </View>
    )
  }
  if (haunt.status === 'arrived') {
    return (
      <View>
        <InkButton busy={saving} onPress={() => void log()}>log this visit</InkButton>
        {(failed || haunt.lifespan === 'single') && <FormNote error={failed} hint="logging it leaves you a keepsake, and this place goes for good" />}
        <InkButton quiet disabled={saving} onPress={onLater}>maybe later</InkButton>
      </View>
    )
  }
  return (
    <View>
      <InkButton busy={busy} onPress={() => void attempt(haunt.id)}>mark that I’m here</InkButton>
      <FormNote error={error} hint={busy ? 'checking where you are' : null} />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  body: { paddingHorizontal: 20, paddingTop: 16, gap: 18 },
  right: { marginLeft: 'auto' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  story: { color: color.ink, fontSize: 16, lineHeight: 26 },
  told: { borderLeftWidth: 1, borderLeftColor: 'rgba(235,235,238,0.6)', paddingLeft: 16, paddingVertical: 4 },
  toldBy: { color: color.ink3, fontSize: 12 },
  toldText: { marginTop: 5, color: color.ink2, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  handle: { fontFamily: mono },
  chain: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  small: { color: color.ink3, fontSize: 12, lineHeight: 17 },
})
