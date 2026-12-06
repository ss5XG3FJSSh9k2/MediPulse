import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { deleteVital, getSettings, listVitals, recordsByVital } from '@/db/repo';
import type { HealthRecord } from '@/domain/records';
import { Ionicons } from '@expo/vector-icons';
import { addDays, formatDay, formatTime12, timeOf } from '@/domain/time';
import { classifyVital, FLAG_LABEL, formatVital, SUGAR_CONTEXTS, vitalMeta, vitalStats, VITALS, type Vital, type VitalKind } from '@/domain/vitals';
import { onDataChanged } from '@/state/events';
import { Button, Card, Chip, ChipRow, Empty, Pill, Screen, SectionLabel } from '@/ui/components';
import { FLAG_COLORS } from '@/ui/labels';
import { colors, radius, space, type } from '@/ui/theme';

const RANGES = [7, 30, 90];

export default function VitalHistory() {
  const params = useLocalSearchParams<{ kind: string }>();
  const kind = (VITALS.some((v) => v.kind === params.kind) ? params.kind : 'bp') as VitalKind;
  const m = vitalMeta(kind);
  const [range, setRange] = useState(30);
  const [list, setList] = useState<Vital[]>([]);
  const [photos, setPhotos] = useState<Map<string, HealthRecord>>(new Map());

  const load = useCallback(async () => {
    const s = await getSettings();
    if (!s.activeProfileId) return;
    const all = await listVitals(s.activeProfileId, addDays(new Date(), -range).toISOString());
    setList(all.filter((v) => v.kind === kind));
    setPhotos(await recordsByVital(s.activeProfileId));
  }, [kind, range]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  const stats = vitalStats(list);
  const chart = [...list].reverse().slice(-20); // oldest -> newest, last 20
  const values = chart.flatMap((v) => (v.value2 != null ? [v.value1, v.value2] : [v.value1]));
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 1;
  const pad = Math.max(1, (hi - lo) * 0.15);
  const scale = (x: number) => ((x - (lo - pad)) / (hi + pad - (lo - pad))) * 100;

  const remove = (v: Vital) =>
    Alert.alert('Delete this reading?', `${formatVital(v)} ${m.unit}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteVital(v.id) },
    ]);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: m.label }} />
      <ChipRow>
        {RANGES.map((r) => (
          <Chip key={r} label={`${r} days`} selected={range === r} onPress={() => setRange(r)} />
        ))}
      </ChipRow>

      {list.length === 0 ? (
        <Empty icon="analytics-outline" title="No readings in this period" body={`Log your ${m.label.toLowerCase()} to see the trend.`} />
      ) : (
        <>
          <Card>
            <Text style={type.label}>Average</Text>
            <Text style={type.title}>
              {kind === 'bp' ? `${Math.round(stats.avg1 ?? 0)}/${Math.round(stats.avg2 ?? 0)}` : stats.avg1}{' '}
              <Text style={type.small}>{m.unit}</Text>
            </Text>
            <Text style={type.small}>
              {stats.count} reading{stats.count === 1 ? '' : 's'} · lowest {stats.min1} · highest {stats.max1}
            </Text>
            <View style={styles.chart} accessibilityLabel={`Trend of the last ${chart.length} readings`}>
              {chart.map((v) => {
                const f = classifyVital(v);
                return (
                  <View key={v.id} style={styles.col}>
                    <View style={[styles.dot, { bottom: `${scale(v.value1)}%`, backgroundColor: FLAG_COLORS[f].fg }]} />
                    {v.value2 != null ? (
                      <View style={[styles.dot, styles.dot2, { bottom: `${scale(v.value2)}%` }]} />
                    ) : null}
                  </View>
                );
              })}
            </View>
            {kind === 'bp' ? <Text style={type.small}>Big dots: upper number. Small dots: lower number.</Text> : null}
          </Card>

          <SectionLabel>Readings</SectionLabel>
          {list.map((v) => {
            const f = classifyVital(v);
            const d = new Date(v.takenAt);
            return (
              <Pressable key={v.id} onLongPress={() => remove(v)} accessibilityHint="Long press to delete">
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <View style={{ flex: 1 }}>
                      <Text style={type.h3}>
                        {formatVital(v)} {m.unit}
                      </Text>
                      <Text style={type.small}>
                        {formatDay(d)}, {formatTime12(timeOf(d))}
                        {v.context ? ` · ${SUGAR_CONTEXTS.find((c) => c.value === v.context)?.label}` : ''}
                        {v.note ? ` · ${v.note}` : ''}
                      </Text>
                    </View>
                    {photos.has(v.id) ? (
                      <Pressable
                        onPress={() => router.push(`/records/${photos.get(v.id)?.id}`)}
                        hitSlop={8}
                        accessibilityLabel="Open the photo of this reading"
                      >
                        <Ionicons name="camera" size={20} color={colors.primary} />
                      </Pressable>
                    ) : null}
                    {kind !== 'weight' ? <Pill label={FLAG_LABEL[f]} fg={FLAG_COLORS[f].fg} bg={FLAG_COLORS[f].bg} /> : null}
                  </View>
                </Card>
              </Pressable>
            );
          })}
          <Text style={[type.small, { textAlign: 'center' }]}>Long-press a reading to delete it.</Text>
        </>
      )}
      <Button title="Log a reading" icon="add" onPress={() => router.push(`/vitals/add?kind=${kind}`)} style={{ marginTop: space.lg }} />
      {kind === 'bp' || kind === 'sugar' ? (
        <Button
          title="Scan the machine"
          icon="scan-outline"
          kind="secondary"
          onPress={() => router.push(`/vitals/scan?kind=${kind}`)}
          style={{ marginTop: space.sm }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    height: 140,
    marginTop: space.md,
    marginBottom: space.sm,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    paddingHorizontal: space.sm,
  },
  col: { flex: 1, position: 'relative' },
  dot: { position: 'absolute', left: '50%', width: 10, height: 10, marginLeft: -5, marginBottom: -5, borderRadius: 5 },
  dot2: { width: 6, height: 6, marginLeft: -3, marginBottom: -3, borderRadius: 3, backgroundColor: colors.inkFaint },
});
