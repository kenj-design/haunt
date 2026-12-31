import type { ComponentType } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { scribble } from '../art/generated'
import { ListIcon, MapIcon, PersonIcon } from './icons'

type Tab = 'map' | 'nearby' | 'account'
const TABS: { id: Tab; label: string; Icon: ComponentType<{ tint?: string; weight?: number }> }[] = [
  { id: 'map', label: 'map', Icon: MapIcon },
  { id: 'nearby', label: 'nearby places', Icon: ListIcon },
  { id: 'account', label: 'account', Icon: PersonIcon },
]

export function TabBar({ active, onPress }: { active: Tab; onPress: (tab: Tab) => void }) {
  return (
    <View style={styles.bar}>
      {TABS.map(({ id, label, Icon }) => {
        const on = id === active
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => onPress(id)}
            style={({ pressed }) => [styles.item, on && styles.on, pressed && styles.pressed]}
          >
            {on && <SvgXml xml={scribble} width="100%" height="100%" style={StyleSheet.absoluteFill} />}
            <Icon tint={on ? '#ffffff' : 'rgba(240,240,243,0.6)'} weight={on ? 1.8 : 1.5} />
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 4,
    padding: 6,
    borderWidth: 1,
    borderColor: 'rgba(235,235,238,0.48)',
    backgroundColor: 'rgba(8,9,12,0.94)',
    borderTopLeftRadius: 27,
    borderTopRightRadius: 30,
    borderBottomRightRadius: 26,
    borderBottomLeftRadius: 29,
  },
  item: { width: 56, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  on: { borderColor: 'rgba(242,242,244,0.6)', backgroundColor: '#232326' },
  pressed: { transform: [{ scale: 0.97 }] },
})
