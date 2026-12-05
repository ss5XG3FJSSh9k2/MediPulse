import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { getSettings, listRecords } from '@/db/repo';
import { RECORD_KINDS, recordKindLabel, type HealthRecord, type RecordKind } from '@/domain/records';
import { formatDay, parseDateKey } from '@/domain/time';
import { RecordThumb } from '@/ui/RecordThumb';
import { onDataChanged } from '@/state/events';
import { Button, Chip, ChipRow, Empty, Screen, type IconName } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

export default function Records() {
  const [list, setList] = useState<HealthRecord[]>([]);
  const [filter, setFilter] = useState<RecordKind | 'all'>('all');

  const load = useCallback(async () => {
    const s = await getSettings();
    setList(s.activeProfileId ? await listRecords(s.activeProfileId) : []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  const shown = filter === 'all' ? list : list.filter((r) => r.kind === filter);
  const kindsPresent = RECORD_KINDS.filter((k) => list.some((r) => r.kind === k.value));

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Records' }} />
      <Button title="Add a record" icon="add" onPress={() => router.push('/records/add')} style={{ marginBottom: space.md }} />
      {kindsPresent.length > 1 ? (
        <ChipRow>
          <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
          {kindsPresent.map((k) => (
            <Chip key={k.value} label={k.label} selected={filter === k.value} onPress={() => setFilter(k.value)} />
          ))}
        </ChipRow>
      ) : null}
      {list.length === 0 ? (
        <Empty
          icon="folder-open-outline"
          title="No records yet"
          body="Keep photos of lab reports, prescriptions and scans here, so they are with you at every doctor visit."
        />
      ) : null}
      {shown.map((r) => {
        const kind = RECORD_KINDS.find((k) => k.value === r.kind);
        return (
          <Pressable key={r.id} onPress={() => router.push(`/records/${r.id}`)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
            <RecordThumb r={r} />
            <View style={{ flex: 1 }}>
              <Text style={type.h3} numberOfLines={1}>
                {r.title}
              </Text>
              <Text style={type.small}>
                {recordKindLabel(r.kind)} · {formatDay(parseDateKey(r.date))}
              </Text>
              {r.notes ? (
                <Text style={type.small} numberOfLines={1}>
                  {r.notes}
                </Text>
              ) : null}
            </View>
            <Ionicons name={(kind?.icon ?? 'folder-outline') as IconName} size={18} color={colors.inkFaint} />
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    marginBottom: space.sm,
  },
});
