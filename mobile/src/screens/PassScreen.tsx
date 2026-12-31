/**
 * Passing a haunt to one person: who, then why. Someone who isn't on Haunt yet
 * gets a link instead, which becomes a pass once they have an account.
 *
 * A pass made without a signal says it is still on the phone. A pass always
 * carries a note, and the server refuses one without.
 */
import { useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { useNavigation, usePreventRemove } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import * as Haptics from 'expo-haptics'
import Animated, { FadeIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { AppSnapshot } from '@haunt/data/dataSource'
import type { Haunt } from '@haunt/domain'
import { hauntInviteLink } from '@haunt/lib/hauntInvite'
import { bench } from '../art/generated'
import { Empty } from '../components/Empty'
import { GonePlace } from '../components/GonePlace'
import { Header } from '../components/Header'
import { SendIcon, ShareIcon } from '../components/icons'
import { InkButton, Panel } from '../components/ink'
import { FormNote } from '../components/ui'
import { Artwork } from '../map/HauntArt'
import type { Navigation, Screens } from '../navigation'
import { webUrl } from '../platform/config'
import { PersonRow } from '../people/PersonRow'
import { whoCanGo } from '../people/rules'
import { useApp } from '../state/AppState'
import { color, column, mono } from '../theme'

const LONGEST = 180
/** Chosen in place of a friend. No handle has a space in it. */
const BY_LINK = 'by link'
const WHY = {
  circle: 'Choose someone from your circle. One person, one quiet invitation.',
  wanderers: 'It can find wanderers on its own, or you can guide one person there.',
  self: 'One friend. That’s how a haunt begins to travel.',
} as const

/** What the server shows someone who has been passed a place, before they go. */
const seen = ({ photoUrls, story }: Haunt) =>
  ['its name', 'the zone', photoUrls.length > 0 && 'its photos', !!story && 'its story'].filter(Boolean).join(', ')

export default function PassScreen({ route, navigation }: NativeStackScreenProps<Screens, 'Pass'>) {
  const { snapshot } = useApp()
  const haunt = snapshot?.haunts.find(({ id }) => id === route.params.id)
  // Kept from when it opened, so passing it on can't pull the screen away.
  const [first] = useState(haunt)
  const place = haunt ?? first
  if (!snapshot || !place) return <GonePlace onBack={navigation.goBack} />
  return <Pass haunt={place} snapshot={snapshot} />
}

function Pass({ haunt, snapshot }: { haunt: Haunt; snapshot: AppSnapshot }) {
  const { passHaunt, makeInvite, waiting } = useApp()
  const navigation = useNavigation<Navigation>()
  const insets = useSafeAreaInsets()
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  const [step, setStep] = useState<'who' | 'why' | 'done'>('who')
  const [to, setTo] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { friends, user } = snapshot
  const free = whoCanGo(haunt, friends)
  const been = friends.length - free.length

  const back = () => {
    setError(null)
    setStep('who')
  }
  // Going back from the note returns to the people, with the note kept.
  usePreventRemove(step === 'why', () => {
    if (!busy) back()
  })

  const byLink = to === BY_LINK
  const share = (url: string) =>
    void Share.share({ message: `I kept a place for you on Haunt: ${haunt.name}. ${url}` }).catch(() => undefined)

  const pass = async () => {
    if (!to || !note.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      if (byLink) {
        const url = hauntInviteLink(webUrl, await makeInvite(haunt.id, note.trim()))
        setLink(url)
        share(url)
      } else await passHaunt(haunt.id, to, note.trim())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setStep('done')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'couldn’t pass that haunt')
    } finally {
      setBusy(false)
    }
  }

  const outsider = (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel="someone not on Haunt yet"
      accessibilityState={{ checked: byLink }}
      onPress={() => {
        void Haptics.selectionAsync()
        setTo(BY_LINK)
      }}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Panel style={[styles.outsider, byLink && styles.on]}>
        <View style={styles.badge}><ShareIcon size={16} /></View>
        <View style={styles.fill}>
          <Text style={styles.name}>someone not on Haunt yet</Text>
          <Text style={styles.small}>send them a link to this place</Text>
        </View>
        <View style={[styles.mark, byLink && styles.marked]} />
      </Panel>
    </Pressable>
  )
  const onward = (
    <InkButton
      disabled={!to}
      onPress={() => {
        setStep('why')
        page.current?.scrollTo({ y: 0, animated: false })
      }}
    >
      continue
    </InkButton>
  )

  if (step === 'done') {
    const unsent = waiting.some(({ change }) => change.kind === 'pass' && change.hauntId === haunt.id && change.toHandle === to)
    return (
      <View style={[styles.page, styles.done]}>
        <Animated.View entering={FadeIn.duration(480)} style={[column, styles.middle]} accessibilityLiveRegion="polite">
          <View style={styles.sent}><SendIcon size={24} tint={color.ink} /></View>
          <Text style={styles.big} accessibilityRole="header">{link ? 'your link is ready' : `passed to ${to}`}</Text>
          <Text style={[styles.words, styles.center]}>
            {link
              ? `It opens ${haunt.name} for the first person to use it, any time in the next 30 days. They’ll also ask to be your friend.`
              : unsent
              ? `Saved on this phone. ${haunt.name} reaches them once you’re back online.`
              : `${haunt.name} is theirs to find now. They can see ${seen(haunt)} and your note. The exact spot, and the note waiting there, stay sealed until they make it.`}
          </Text>
          <View style={styles.wide}>
            {link && <InkButton onPress={() => share(link)}>send the link</InkButton>}
            <InkButton quiet={!!link} onPress={() => navigation.popTo('Map')}>back to the map</InkButton>
          </View>
        </Animated.View>
      </View>
    )
  }

  return (
    <View style={styles.page}>
      <Header title="Pass this haunt" onBack={step === 'why' ? () => !busy && back() : navigation.goBack}>
        <Text style={styles.count} accessibilityLabel={step === 'who' ? 'step 1 of 2' : 'step 2 of 2'}>{step === 'who' ? 1 : 2}/2</Text>
      </Header>
      <ScrollView
        ref={page}
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[column, styles.body, { paddingBottom: insets.bottom + 28 }]}
      >
        {step === 'who' ? (
          <>
            <Panel style={styles.place}>
              <Artwork haunt={haunt} hidden={false} width={48} height={48} style={styles.thumb} />
              <View style={styles.fill}>
                <Text style={styles.name} numberOfLines={1}>{haunt.name}</Text>
                <Text style={styles.small}>found by <Text style={styles.mono}>{haunt.finderHandle}</Text></Text>
              </View>
            </Panel>
            {free.length > 0 ? (
              <>
                <Text style={styles.words}>{WHY[haunt.audience]}</Text>
                <View style={styles.people} accessibilityRole="radiogroup">
                  {free.map((friend) => (
                    <PersonRow
                      key={friend.handle}
                      friend={friend}
                      chosen={to === friend.handle}
                      onPress={() => {
                        void Haptics.selectionAsync()
                        setTo(friend.handle)
                      }}
                    />
                  ))}
                  {outsider}
                </View>
                {been > 0 && (
                  <Text style={styles.small}>{been === 1 ? 'one friend has' : `${been} friends have`} already been here, so they’re not on this list.</Text>
                )}
                {onward}
              </>
            ) : (
              <>
                <Empty art={bench}>{friends.length === 0 ? 'there’s no one to pass this to yet.' : 'everyone you know has already been here.'}</Empty>
                {outsider}
                {onward}
                <InkButton quiet onPress={() => navigation.popTo('Profile')}>{friends.length === 0 ? 'find a friend' : 'ask someone new'}</InkButton>
              </>
            )}
          </>
        ) : (
          <>
            <View>
              <Text style={styles.label}>Tell {byLink ? 'them' : <Text style={styles.mono}>{to}</Text>} why</Text>
              <Panel style={styles.note}>
                <TextInput
                  autoFocus
                  multiline
                  scrollEnabled={false}
                  value={note}
                  onChangeText={setNote}
                  maxLength={LONGEST}
                  editable={!busy}
                  placeholder="what should they know before they go?"
                  placeholderTextColor="rgba(235,235,238,0.48)"
                  accessibilityLabel={byLink ? 'note for them' : `note for ${to}`}
                  selectionColor={color.unvisited}
                  keyboardAppearance="dark"
                  style={styles.input}
                />
              </Panel>
              <Text style={[styles.small, styles.right]}>{note.length} / {LONGEST}</Text>
            </View>
            <View>
              <Text style={styles.label}>What they’ll receive</Text>
              <Panel style={styles.preview}>
                <View style={styles.place}>
                  {/* Their side of it: the photo, or fog. Your sign shows only once they’ve been. */}
                  <Artwork haunt={{ ...haunt, status: 'locked' }} hidden={false} width={48} height={48} style={styles.thumb} />
                  <View style={styles.fill}>
                    <Text style={styles.name} numberOfLines={1}>{haunt.name}</Text>
                    <Text style={styles.small}>passed by <Text style={styles.mono}>{user.handle}</Text> · zone only, no exact spot</Text>
                  </View>
                </View>
                {!!note.trim() && <Text style={styles.quote}>“{note.trim()}”</Text>}
              </Panel>
            </View>
            <View>
              <InkButton busy={busy} disabled={!note.trim()} onPress={() => void pass()}>{byLink ? 'make the link' : 'let them in'}</InkButton>
              <FormNote error={error} hint={note.trim() ? null : 'a pass always carries a note'} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { flex: 1, backgroundColor: color.page },
  body: { paddingHorizontal: 20, paddingTop: 10, gap: 20 },
  count: { color: color.ink3, fontFamily: mono, fontSize: 13 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  thumb: { borderRadius: 14 },
  pressed: { opacity: 0.7 },
  outsider: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 12 },
  on: { backgroundColor: '#232326' },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color.inkLine },
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  marked: { borderWidth: 6, borderColor: '#fff' },
  name: { color: color.ink, fontSize: 16, fontWeight: '500' },
  small: { color: color.ink3, fontSize: 12, lineHeight: 18 },
  mono: { fontFamily: mono },
  words: { color: color.ink2, fontSize: 15, lineHeight: 23 },
  center: { textAlign: 'center' },
  people: { gap: 10 },
  label: { color: color.ink2, fontSize: 15, fontWeight: '500' },
  note: { marginTop: 12 },
  input: { minHeight: 104, padding: 16, color: color.ink, fontSize: 16, lineHeight: 24, textAlignVertical: 'top' },
  right: { marginTop: 8, textAlign: 'right' },
  preview: { marginTop: 12 },
  quote: { marginHorizontal: 16, marginBottom: 16, borderLeftWidth: 1, borderLeftColor: 'rgba(200,196,238,0.7)', paddingLeft: 12, color: color.ink2, fontSize: 14, lineHeight: 21, fontStyle: 'italic' },
  done: { justifyContent: 'center', paddingHorizontal: 32 },
  middle: { alignItems: 'center' },
  sent: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color.inkLine },
  big: { marginTop: 26, marginBottom: 12, color: color.ink, fontSize: 28, fontWeight: '600', letterSpacing: -1, textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 28 },
})
