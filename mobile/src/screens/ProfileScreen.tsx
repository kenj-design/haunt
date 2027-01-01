/** You: what you left, what you kept, who you know, and the account itself. */
import { useState } from 'react'
import type { ComponentType } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import type { Keepsake } from '@haunt/domain'
import { frames, lampDark } from '../art/generated'
import { Empty } from '../components/Empty'
import { BellIcon, BlockIcon, KeyIcon, LocateIcon, MapIcon, SignOutIcon, TrashIcon } from '../components/icons'
import { Avatar, Panel, Pill } from '../components/ink'
import { PressableRow } from '../components/PressableRow'
import { TabBar } from '../components/TabBar'
import { OfflineLine } from '../components/OfflineLine'
import { RoundButton } from '../components/ui'
import { say } from '../dialog/say'
import { Sign } from '../map/HauntArt'
import type { Screens } from '../navigation'
import { People } from '../people/People'
import { hasNews } from '../people/rules'
import { Scrapbook } from '../profile/Scrapbook'
import { useApp } from '../state/AppState'
import { color, column } from '../theme'

const showCredit = () =>
  say({
    title: 'About the map',
    why: 'Haunt draws its own map from OpenStreetMap data, © OpenStreetMap contributors, prepared by OpenMapTiles and OpenFreeMap.',
    choices: [
      { text: 'OpenStreetMap license', onPress: () => void Linking.openURL('https://www.openstreetmap.org/copyright') },
      { text: 'OpenMapTiles', onPress: () => void Linking.openURL('https://www.openmaptiles.org/') },
    ],
    stay: 'done',
  })

export default function ProfileScreen({ navigation }: NativeStackScreenProps<Screens, 'Profile'>) {
  const { snapshot, username, signOut, refresh, waiting } = useApp()
  const insets = useSafeAreaInsets()
  const [refreshing, setRefreshing] = useState(false)
  if (!snapshot) return null
  const { user, haunts, keepsakes, notificationsUnread } = snapshot
  const mine = haunts.filter(({ finderHandle }) => finderHandle === user.handle).reverse()

  const confirmSignOut = () =>
    say({
      title: 'Sign out of this phone?',
      why: 'Your places stay where they are. Coming back takes your username and password. There is no other way in.' + (waiting.length ? ' What hasn’t been sent yet stays on this phone, and goes when you sign back in here.' : ''),
      art: lampDark,
      choices: [{ text: 'sign out', harm: true, onPress: () => void signOut() }],
      stay: 'stay signed in',
    })

  return (
    <View style={styles.page}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[column, styles.body, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 110 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={color.ink3}
            progressViewOffset={insets.top}
            onRefresh={() => {
              setRefreshing(true)
              void refresh().finally(() => setRefreshing(false))
            }}
          />
        }
      >
        <OfflineLine />
        <View style={styles.identity}>
          <View style={[styles.bell, { right: Math.max(0, insets.right - 20) }]}>
            <RoundButton label={notificationsUnread ? 'quiet news, something new' : 'quiet news'} onPress={() => navigation.navigate('News')}>
              <BellIcon size={18} />
              {notificationsUnread && <View style={styles.unread} />}
            </RoundButton>
          </View>
          <Avatar handle={user.handle} role="you" size={80} />
          <Text style={styles.name} accessibilityRole="header">{user.handle}</Text>
          <Text style={styles.small}>haunting since {user.memberSince}</Text>
        </View>

        <View style={styles.stats}>
          <Stat value={user.hauntsDropped} label="dropped" />
          <Stat value={user.hauntsVisited} label="visited" />
          <Stat value={user.hauntsPassedOn} label="passed on" />
        </View>

        <Scrapbook haunts={mine} onOpen={({ id }) => navigation.navigate('Haunt', { id })} onLeave={() => navigation.navigate('Leave')} />

        {user.vibes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.title} accessibilityRole="header">Your vibe</Text>
            <View style={styles.tags}>{user.vibes.map((vibe) => <Pill key={vibe} label={vibe} />)}</View>
          </View>
        )}

        <People snapshot={snapshot} onFriend={(handle) => navigation.navigate('Friend', { handle })} />

        <View style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">Keepsakes <Text style={styles.count}>· {keepsakes.length}</Text></Text>
          {keepsakes.length === 0 && <Empty art={frames}>nothing kept yet. each place you log a visit to leaves one here.</Empty>}
          <View style={styles.shelf}>
            {keepsakes.map((keepsake) => (
              <Kept key={keepsake.id} keepsake={keepsake} gone={!haunts.some(({ id }) => id === keepsake.hauntId)} onPress={() => navigation.navigate('Haunt', { id: keepsake.hauntId })} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">Account</Text>
          <Setting Icon={KeyIcon} title="Username and password" detail="change your sign-in details" onPress={() => navigation.navigate('SignInDetails')} />
          <Setting Icon={LocateIcon} title="Alerts" detail="when you’re near a place a friend left" onPress={() => navigation.navigate('Alerts')} />
          <Setting Icon={BlockIcon} title="Blocked people" detail="who you’ve blocked, and how to undo it" onPress={() => navigation.navigate('Blocked')} />
          <Setting Icon={MapIcon} title="About the map" detail="where the streets come from" onPress={showCredit} />
          <Setting Icon={SignOutIcon} title="Sign out" detail={username ? `signed in with the username ${username}` : 'end the session on this phone'} onPress={confirmSignOut} />
          <Setting Icon={TrashIcon} title="Delete account" detail="everything you made, gone for good" onPress={() => navigation.navigate('DeleteAccount')} />
        </View>
      </ScrollView>

      {/* Keeps what scrolls past from tangling with the clock. */}
      <View style={[styles.clock, { height: insets.top }]} pointerEvents="none" />
      <View style={[styles.dock, { bottom: Math.max(16, insets.bottom) }]} pointerEvents="box-none">
        <TabBar
          active="account"
          news={hasNews(snapshot)}
          onPress={(tab) => {
            if (tab === 'map') navigation.popTo('Map')
            if (tab === 'nearby') navigation.popTo('Map', { nearby: true })
          }}
        />
      </View>
    </View>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.fill} accessible accessibilityLabel={`${value} ${label}`}>
      <Panel style={styles.stat}>
        <Text style={styles.number} maxFontSizeMultiplier={1.4}>{value}</Text>
        <Text style={styles.small} numberOfLines={1} maxFontSizeMultiplier={1.4}>{label}</Text>
      </Panel>
    </View>
  )
}

function Kept({ keepsake, gone, onPress }: { keepsake: Keepsake; gone: boolean; onPress: () => void }) {
  const name = gone ? 'a place that has gone' : keepsake.name
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${keepsake.collectedAt}`}
      accessibilityState={{ disabled: gone }}
      disabled={gone}
      onPress={onPress}
      style={({ pressed }) => [styles.kept, pressed && styles.pressed]}
    >
      <Panel style={styles.keepsake}>
        <View style={styles.drawing}>
          {keepsake.sigilPath?.length ? <Sign path={keepsake.sigilPath} size={70} weight={0.7} /> : (
            <Svg width="100%" height={76} viewBox="0 0 120 70" fill="none" stroke="#c9c9cd" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" opacity={0.78}>
              <Path d="M23 53 C30 52 36 54 43 53 M48 55 C62 54 76 56 91 54 M33 59 Q59 57 85 59" />
              <Path d="M60 8 C73 8 83 18 83 31 C83 44 73 53 60 53 C47 53 37 44 37 31 C37 18 47 8 60 8 Z" />
              <Path d="M60 15 C54 15 50 20 50 26 C50 32 56 38 60 44 C64 38 70 32 70 26 C70 20 66 15 60 15 Z M60 21 a4 4 0 1 0 0 8 a4 4 0 1 0 0 -8" />
              <Path d="M41 17 L44 14 M45 15 L48 12 M74 43 L77 40 M76 46 L80 42 M18 49 L25 48 M95 49 L101 48" />
            </Svg>
          )}
        </View>
        <Text style={styles.keptName} numberOfLines={2}>{name}</Text>
        <Text style={styles.small}>{keepsake.collectedAt}</Text>
      </Panel>
    </Pressable>
  )
}

function Setting({ Icon, title, detail, onPress }: { Icon: ComponentType<{ size?: number; tint?: string }>; title: string; detail: string; onPress: () => void }) {
  return (
    <PressableRow label={`${title}, ${detail}`} onPress={onPress}>
      <Icon size={18} />
      <View style={styles.fill}>
        <Text style={styles.setting}>{title}</Text>
        <Text style={styles.small}>{detail}</Text>
      </View>
    </PressableRow>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { flex: 1, backgroundColor: color.page },
  body: { gap: 34, paddingHorizontal: 20 },
  pressed: { opacity: 0.7 },
  identity: { alignItems: 'center' },
  name: { marginTop: 16, color: color.ink, fontSize: 24, fontWeight: '500', letterSpacing: -0.4 },
  small: { marginTop: 3, color: color.ink3, fontSize: 12, lineHeight: 17 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { alignItems: 'center', paddingVertical: 15 },
  number: { color: color.ink, fontSize: 24, fontWeight: '500', fontVariant: ['tabular-nums'] },
  section: { gap: 10 },
  title: { color: color.ink2, fontSize: 15, fontWeight: '500' },
  count: { color: color.ink3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  kept: { width: '48.4%' },
  keepsake: { flexGrow: 1, minHeight: 164, padding: 13 },
  drawing: { height: 84, alignItems: 'center', justifyContent: 'center' },
  keptName: { marginTop: 'auto', color: color.ink, fontSize: 14, lineHeight: 19 },
  setting: { color: color.ink, fontSize: 14, fontWeight: '500' },
  bell: { position: 'absolute', top: -20 },
  clock: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: color.page },
  unread: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: color.unvisited },
  dock: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
})
