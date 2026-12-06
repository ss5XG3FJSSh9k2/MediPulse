import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { updateSettings } from '@/db/repo';
import type { Profile } from '@/domain/types';
import { Avatar } from './components';
import { colors, radius, space } from './theme';

/** Row of people to switch between. Shown only when there is more than one, plus an "Add" chip. */
export function ProfileSwitcher({
  profiles,
  activeId,
  onSelect,
}: {
  profiles: Profile[];
  activeId: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {profiles.map((p) => {
        const active = p.id === activeId;
        return (
          <Pressable
            key={p.id}
            onPress={() => (onSelect ? onSelect(p.id) : void updateSettings({ activeProfileId: p.id }))}
            style={[styles.chip, active && { borderColor: p.color, backgroundColor: colors.surface }]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Show medicines for ${p.name}`}
          >
            <Avatar name={p.name} color={p.color} size={26} />
            <Text style={[styles.name, active && { color: colors.ink }]}>{p.name}</Text>
          </Pressable>
        );
      })}
      <Pressable onPress={() => router.push('/profiles')} style={styles.chip} accessibilityLabel="Add or manage people">
        <Ionicons name="person-add-outline" size={18} color={colors.primary} />
        <Text style={[styles.name, { color: colors.primary }]}>{profiles.length > 1 ? 'Manage' : 'Add family'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm, paddingBottom: space.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: 6,
    paddingRight: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    minHeight: 40,
  },
  name: { fontSize: 14, fontWeight: '600', color: colors.inkSoft },
});
