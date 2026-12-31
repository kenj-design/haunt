/**
 * Everyone you know, everyone who has asked, and a way to ask.
 *
 * Asking is by exact handle and nothing else. There is no list to browse: if
 * you don't know what someone is called, you can't find them.
 */
import { useRef, useState } from 'react'
import { Pressable, Share, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import type { AppSnapshot } from '@haunt/data/dataSource'
import { bench } from '../art/generated'
import { Empty } from '../components/Empty'
import { AddPersonIcon, CheckIcon, ClockIcon, CloseIcon, ShareIcon } from '../components/icons'
import { Avatar, Line, Panel } from '../components/ink'
import { PressableRow } from '../components/PressableRow'
import { Field, FormNote, RoundButton } from '../components/ui'
import type { FieldRef } from '../components/ui'
import { webUrl } from '../platform/config'
import { useApp } from '../state/AppState'
import { color, mono } from '../theme'
import { PersonRow } from './PersonRow'
import { cleanHandle, inviteLink } from './rules'

const reason = (cause: unknown) => (cause instanceof Error ? cause.message : 'that didn’t go through')

export function People({ snapshot, onFriend }: { snapshot: AppSnapshot; onFriend: (handle: string) => void }) {
  const { askToKnow, answerRequest } = useApp()
  const { friends, friendRequests, user } = snapshot
  const incoming = friendRequests.filter(({ direction }) => direction === 'incoming')
  const outgoing = friendRequests.filter(({ direction }) => direction === 'outgoing')
  const field = useRef<FieldRef>(null)
  const [handle, setHandle] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<string | null>(null)
  const [answering, setAnswering] = useState<string | null>(null)

  const run = async (action: () => Promise<void>, fail: (words: string | null) => void) => {
    if (busy) return
    setBusy(true)
    fail(null)
    try {
      await action()
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (cause) {
      fail(reason(cause))
    } finally {
      setBusy(false)
    }
  }
  const ask = () => {
    if (!handle) {
      field.current?.focus()
      return
    }
    void run(async () => {
      await askToKnow(handle)
      setHandle('')
      field.current?.blur()
    }, setAsking)
  }
  const invite = () => {
    // One field on each system: iPhones would otherwise share the link twice.
    void Share.share({ message: `I leave places for friends on Haunt. Come find them: ${inviteLink(webUrl, user.handle)}` }).catch(() => undefined)
  }

  return (
    <>
      {(incoming.length > 0 || answering) && (
        <View style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">Wants to know your places</Text>
          {incoming.map((request) => (
            <Panel key={request.handle} style={styles.request}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${request.handle}, report or block`} onPress={() => onFriend(request.handle)} style={({ pressed }) => [styles.asker, pressed && styles.pressed]}>
                <Avatar handle={request.handle} />
                <Text style={[styles.handle, styles.fill]} numberOfLines={1}>{request.handle}</Text>
              </Pressable>
              <RoundButton label={`accept ${request.handle}`} onPress={() => void run(() => answerRequest(request.handle, true), setAnswering)}>
                <CheckIcon size={18} tint={color.ink} weight={2} />
              </RoundButton>
              <RoundButton label={`ignore ${request.handle}`} onPress={() => void run(() => answerRequest(request.handle, false), setAnswering)}>
                <CloseIcon size={18} />
              </RoundButton>
            </Panel>
          ))}
          {answering && <FormNote error={answering} hint={null} />}
        </View>
      )}

      <View style={styles.section}>
        <View>
          <Text style={styles.title} accessibilityRole="header">Know someone?</Text>
          <Text style={styles.small}>Type their handle exactly. There’s no list to browse.</Text>
        </View>
        <View style={styles.ask}>
          <View style={styles.fill}>
            <Field
              ref={field}
              prefix="@"
              accessibilityLabel="handle to ask"
              placeholder="theirname"
              value={handle}
              onChangeText={(text) => {
                setHandle(cleanHandle(text))
                setAsking(null)
              }}
              editable={!busy}
              returnKeyType="send"
              onSubmitEditing={ask}
            />
          </View>
          <RoundButton label="ask to know them" onPress={ask}><AddPersonIcon size={18} tint={handle ? color.ink : color.ink3} /></RoundButton>
        </View>
        {asking && <FormNote error={asking} hint={null} />}
        {outgoing.map((request) => (
          <Line key={request.handle} Icon={ClockIcon}><Text style={styles.mono}>{request.handle}</Text> hasn’t answered yet</Line>
        ))}
        <PressableRow label="invite someone who isn’t here yet" onPress={invite}>
          <View style={styles.fill}>
            <Text style={styles.handleless}>Not here yet?</Text>
            <Text style={styles.small}>send them a link that asks for you</Text>
          </View>
          <ShareIcon size={17} />
        </PressableRow>
      </View>

      <View style={styles.section}>
        <Text style={styles.title} accessibilityRole="header">Friends <Text style={styles.count}>· {friends.length}</Text></Text>
        {friends.length === 0 && (
          <Empty art={bench}>no one yet. haunts travel through people, so this is where the map starts filling in.</Empty>
        )}
        {friends.map((friend) => <PersonRow key={friend.handle} friend={friend} onPress={() => onFriend(friend.handle)} />)}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  section: { gap: 10 },
  title: { color: color.ink2, fontSize: 15, fontWeight: '500' },
  small: { marginTop: 3, color: color.ink3, fontSize: 12, lineHeight: 17 },
  count: { color: color.ink3 },
  mono: { fontFamily: mono },
  request: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  asker: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.7 },
  handle: { color: color.ink, fontFamily: mono, fontSize: 14 },
  handleless: { color: color.ink, fontSize: 14, fontWeight: '500' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 10 },
})
