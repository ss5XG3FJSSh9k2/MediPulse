import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { deleteMedicine, getMedicine, getSettings, listLogs, setMedicinePaused, setMedicineStock } from '@/db/repo';
import { adherence } from '@/domain/adherence';
import { daysLeftText, daysOfStockLeft, isCourseOver, isLowStock, scheduleSummary } from '@/domain/schedule';
import type { DoseLog, Medicine, Settings } from '@/domain/types';
import { addDays, formatDay, formatTime12, parseDateKey, parseSlot, startOfDay, timeOf } from '@/domain/time';
import { onDataChanged } from '@/state/events';
import { Button, Card, Dot, Field, Pill, Screen, SectionLabel } from '@/ui/components';
import { doseLabel, foodLabel, formLabel, stockLabel } from '@/ui/labels';
import { colors, space, type } from '@/ui/theme';

export default function MedicineDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [med, setMed] = useState<Medicine | null | undefined>(undefined);
  const [logs, setLogs] = useState<DoseLog[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [refillText, setRefillText] = useState('');

  const load = useCallback(async () => {
    const [m, s] = await Promise.all([getMedicine(id), getSettings()]);
    setMed(m && !m.deletedAt ? m : null);
    setSettings(s);
    if (m) {
      const all = await listLogs(startOfDay(addDays(new Date(), -29)).toISOString(), m.profileId);
      setLogs(all.filter((l) => l.medicineId === m.id));
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  if (med === undefined || !settings) return <Screen edges={['bottom']}>{null}</Screen>;
  if (med === null) {
    return (
      <Screen edges={['bottom']}>
        <Text style={type.body}>This medicine was deleted.</Text>
        <Button title="Back" onPress={() => router.back()} style={{ marginTop: space.lg }} />
      </Screen>
    );
  }

  const now = new Date();
  const stats = adherence([med], logs, now, 30, settings.missedAfterMinutes);
  const days = daysOfStockLeft(med);
  const recent = [...logs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)).slice(0, 10);

  const confirmDelete = () =>
    Alert.alert(`Delete ${med.name}?`, 'Its reminders stop. Past doses stay in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteMedicine(med.id);
          router.back();
        },
      },
    ]);

  const addStock = async () => {
    const n = Number(refillText.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) {
      Alert.alert('Enter how many you bought', 'For example 30.');
      return;
    }
    await setMedicineStock(med.id, (med.stock ?? 0) + n);
    setRefillText('');
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: med.name }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm }}>
        <Dot color={med.color} size={16} />
        <Text style={[type.title, { flex: 1 }]}>
          {med.name}
          {med.strength ? ` ${med.strength}` : ''}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg, flexWrap: 'wrap' }}>
        <Pill label={formLabel(med.form)} fg={colors.primary} bg={colors.primarySoft} />
        {med.paused ? <Pill label="Paused" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
        {isCourseOver(med, now) ? <Pill label="Course finished" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
        {isLowStock(med) ? <Pill label="Refill soon" fg={colors.due} bg={colors.dueSoft} /> : null}
      </View>

      <Card>
        <Text style={type.h3}>{doseLabel(med)}{med.food !== 'any' ? `, ${foodLabel(med.food).toLowerCase()}` : ''}</Text>
        <Text style={[type.small, { marginTop: 4 }]}>{scheduleSummary(med, formatTime12)}</Text>
        <Text style={[type.small, { marginTop: 4 }]}>
          From {formatDay(parseDateKey(med.startDate))}
          {med.endDate ? ` to ${formatDay(parseDateKey(med.endDate))}` : ', ongoing'}
        </Text>
        {med.notes ? <Text style={[type.body, { marginTop: space.md }]}>{med.notes}</Text> : null}
      </Card>

      {med.frequency !== 'as_needed' ? (
        <Card>
          <Text style={type.label}>Last 30 days</Text>
          <Text style={[type.title, { marginTop: 4 }]}>{stats.totals.percent == null ? '–' : `${stats.totals.percent}%`}</Text>
          <Text style={type.small}>
            {stats.totals.taken} taken · {stats.totals.skipped} skipped · {stats.totals.missed} missed
          </Text>
        </Card>
      ) : null}

      <SectionLabel>Stock</SectionLabel>
      <Card>
        {med.stock != null ? (
          <>
            <Text style={type.h3}>{stockLabel(med)}</Text>
            {days != null ? (
              <Text style={type.small}>{days < 1 ? 'Less than a day left' : `Enough for ${daysLeftText(days)}`}</Text>
            ) : null}
            {med.refillAt != null ? <Text style={type.small}>Refill reminder at {med.refillAt}</Text> : null}
          </>
        ) : (
          <Text style={type.small}>Not tracked. Add how many you have to get refill reminders.</Text>
        )}
        <View style={{ marginTop: space.md }}>
          <Field
            label="Bought more?"
            placeholder="How many"
            keyboardType="decimal-pad"
            value={refillText}
            onChangeText={setRefillText}
          />
          <Button title="Add to stock" kind="secondary" small onPress={addStock} />
        </View>
      </Card>

      {recent.length > 0 ? (
        <>
          <SectionLabel>Recent doses</SectionLabel>
          <Card>
            {recent.map((l) => (
              <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={type.body}>
                  {l.scheduledFor
                    ? `${formatDay(parseSlot(l.scheduledFor))}, ${formatTime12(l.scheduledFor.slice(11))}`
                    : `${formatDay(new Date(l.loggedAt))} (when needed)`}
                </Text>
                <Text style={[type.small, { color: l.status === 'taken' ? colors.taken : colors.skipped, fontWeight: '600' }]}>
                  {l.status === 'taken' ? `Taken ${formatTime12(timeOf(new Date(l.loggedAt)))}` : 'Skipped'}
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Button title="Edit" icon="create-outline" onPress={() => router.push(`/medicine/edit?id=${med.id}`)} />
        <Button
          title="Add another like this"
          icon="copy-outline"
          kind="secondary"
          onPress={() => router.push(`/medicine/edit?copyFrom=${med.id}`)}
        />
        <Button
          title={med.paused ? 'Resume reminders' : 'Pause reminders'}
          icon={med.paused ? 'play-outline' : 'pause-outline'}
          kind="secondary"
          onPress={() => void setMedicinePaused(med.id, !med.paused)}
        />
        <Button title="Delete medicine" icon="trash-outline" kind="danger" onPress={confirmDelete} />
      </View>
    </Screen>
  );
}
