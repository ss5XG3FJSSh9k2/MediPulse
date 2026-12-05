import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { logDose, snoozeDose, undoDose } from '@/db/repo';
import { indexLogs, isLowStock, occurrencesOnDay, occurrenceState } from '@/domain/schedule';
import type { DoseLog, DoseOccurrence, Medicine, OccurrenceState } from '@/domain/types';
import { addDays, dateKey, formatDay, formatTime12, parseSlot, timeOf } from '@/domain/time';
import { upcomingAppointments } from '@/domain/appointments';
import { notifyLowStock } from '@/notify/reminders';
import { useAppData } from '@/state/useData';
import { Button, Card, Dot, Empty, Pill, Screen, SectionLabel } from '@/ui/components';
import { doseLabel, foodLabel, STATE_LABEL, stockLabel } from '@/ui/labels';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { colors, radius, space, type } from '@/ui/theme';

const STATE_COLORS: Record<OccurrenceState, { fg: string; bg: string }> = {
  upcoming: { fg: colors.inkSoft, bg: colors.skippedSoft },
  due: { fg: colors.due, bg: colors.dueSoft },
  taken: { fg: colors.taken, bg: colors.takenSoft },
  skipped: { fg: colors.skipped, bg: colors.skippedSoft },
  missed: { fg: colors.missed, bg: colors.missedSoft },
};

function greeting(d: Date): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Today() {
  const { data } = useAppData(1);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const view = useMemo(() => {
    if (!data) return null;
    const { medicines, logs, now, settings } = data;
    const occ = occurrencesOnDay(medicines, now);
    const byKey = indexLogs(logs);
    const items = occ.map((o) => {
      const log = byKey.get(o.key);
      return { occ: o, log, state: occurrenceState(o, log, now, settings.missedAfterMinutes) };
    });
    const medById = new Map(medicines.map((m) => [m.id, m]));
    const asNeeded = medicines.filter((m) => m.frequency === 'as_needed' && !m.paused);
    const today = dateKey(now);
    const prnToday = logs.filter((l) => !l.scheduledFor && dateKey(new Date(l.loggedAt)) === today && !l.deletedAt);
    const low = medicines.filter((m) => !m.paused && isLowStock(m));
    const done = items.filter((i) => i.state === 'taken').length;
    const nextUp = items.find((i) => i.state === 'due' || i.state === 'upcoming');
    const tomorrow = dateKey(addDays(now, 1));
    const soonAppt = upcomingAppointments(data.appointments, now).find((a) => a.at.slice(0, 10) <= tomorrow) ?? null;
    return { items, medById, asNeeded, prnToday, low, done, nextUp, soonAppt };
  }, [data]);

  if (!data || !view) return <Screen>{null}</Screen>;
  const { profile, profiles, now, settings } = data;

  const act = async (o: DoseOccurrence, what: 'taken' | 'skipped' | 'snooze') => {
    setBusyKey(o.key);
    try {
      if (what === 'snooze') {
        const until = await snoozeDose(o.medicineId, o.scheduledFor, settings.snoozeMinutes);
        Haptics.selectionAsync().catch(() => undefined);
        Alert.alert('Snoozed', `We will remind you again at ${formatTime12(timeOf(until))}.`);
      } else {
        const r = await logDose(o.medicineId, o.scheduledFor, what);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        if (r.lowStock) await notifyLowStock(r.lowStock);
      }
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyKey(null);
    }
  };

  const undo = (log: DoseLog) => {
    Alert.alert('Undo this?', 'The dose will go back to not taken.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Undo', style: 'destructive', onPress: () => void undoDose(log.id) },
    ]);
  };

  const takePrn = async (m: Medicine) => {
    const r = await logDose(m.id, null, 'taken');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (r.lowStock) await notifyLowStock(r.lowStock);
  };

  const total = view.items.length;
  const pct = total ? Math.round((view.done / total) * 100) : 0;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={type.small}>{formatDay(now)}</Text>
          <Text style={[type.title, { marginBottom: space.md }]}>
            {greeting(now)}
            {profile ? `, ${profile.name.split(' ')[0]}` : ''}
          </Text>
        </View>
        {profile ? (
          <Pressable
            onPress={() => router.push(`/emergency/${profile.id}`)}
            style={styles.sos}
            accessibilityLabel={`Emergency card for ${profile.name}`}
            hitSlop={8}
          >
            <Ionicons name="medical" size={22} color={colors.danger} />
          </Pressable>
        ) : null}
      </View>

      <ProfileSwitcher profiles={profiles} activeId={profile?.id ?? null} />

      {data.medicines.length === 0 ? (
        <Empty
          icon="medkit-outline"
          title="No medicines yet"
          body={`Add ${profile && profiles.length > 1 ? `${profile.name}'s` : 'your'} first medicine and Medic will remind you at the right time.`}
          action={<Button title="Add a medicine" icon="add" onPress={() => router.push('/medicine/edit')} />}
        />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary }}>
            <Text style={styles.progressLabel}>Today</Text>
            <Text style={styles.progressBig}>
              {total === 0 ? 'Nothing scheduled' : `${view.done} of ${total} doses taken`}
            </Text>
            {total > 0 ? (
              <View style={styles.barTrack} accessibilityLabel={`${pct} percent of today's doses taken`}>
                <View style={[styles.barFill, { width: `${pct}%` }]} />
              </View>
            ) : null}
            {view.nextUp ? (
              <Text style={styles.progressSub}>
                Next: {view.medById.get(view.nextUp.occ.medicineId)?.name} at{' '}
                {formatTime12(view.nextUp.occ.scheduledFor.slice(11))}
              </Text>
            ) : total > 0 ? (
              <Text style={styles.progressSub}>All done for today.</Text>
            ) : null}
          </Card>

          {view.soonAppt ? (
            <Card onPress={() => router.push(`/appointment/edit?id=${view.soonAppt?.id}`)} style={{ backgroundColor: colors.primarySoft, borderColor: '#BFE3DC' }}>
              <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                <Ionicons name="calendar-outline" size={22} color={colors.primary} />
                <Text style={[type.body, { flex: 1 }]}>
                  {dateKey(parseSlot(view.soonAppt.at)) === dateKey(now) ? 'Today' : 'Tomorrow'} at {formatTime12(view.soonAppt.at.slice(11))}:{' '}
                  {view.soonAppt.title}
                  {view.soonAppt.doctor ? ` with ${view.soonAppt.doctor}` : ''}
                </Text>
              </View>
            </Card>
          ) : null}

          {view.low.length > 0 ? (
            <Card style={{ backgroundColor: colors.dueSoft, borderColor: '#F3D9B5' }} onPress={() => router.push(`/medicine/${view.low[0].id}`)}>
              <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                <Ionicons name="alert-circle-outline" size={22} color={colors.due} />
                <Text style={[type.body, { flex: 1 }]}>
                  Running low: {view.low.map((m) => `${m.name} (${stockLabel(m)})`).join(', ')}
                </Text>
              </View>
            </Card>
          ) : null}

          {total > 0 ? <SectionLabel>Schedule</SectionLabel> : null}
          {view.items.map(({ occ, log, state }) => {
            const med = view.medById.get(occ.medicineId);
            if (!med) return null;
            const c = STATE_COLORS[state];
            const open = state === 'upcoming' || state === 'due' || state === 'missed';
            return (
              <Card key={occ.key} style={state === 'due' ? { borderColor: '#F3D9B5', borderWidth: 1.5 } : undefined}>
                <Pressable onPress={() => router.push(`/medicine/${med.id}`)} style={styles.doseHead}>
                  <Text style={styles.time}>{formatTime12(occ.scheduledFor.slice(11))}</Text>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <Dot color={med.color} />
                      <Text style={type.h3} numberOfLines={1}>
                        {med.name}
                        {med.strength ? ` ${med.strength}` : ''}
                      </Text>
                    </View>
                    <Text style={[type.small, { marginTop: 2 }]}>
                      {doseLabel(med)}
                      {med.food !== 'any' ? ` · ${foodLabel(med.food)}` : ''}
                    </Text>
                  </View>
                  <Pill label={STATE_LABEL[state]} fg={c.fg} bg={c.bg} />
                </Pressable>
                {open ? (
                  <View style={styles.actions}>
                    <Button
                      title="Take"
                      icon="checkmark"
                      small
                      onPress={() => void act(occ, 'taken')}
                      loading={busyKey === occ.key}
                      style={{ flex: 1 }}
                    />
                    {state !== 'upcoming' ? (
                      <Button title="Snooze" kind="secondary" small onPress={() => void act(occ, 'snooze')} style={{ flex: 1 }} />
                    ) : null}
                    <Button title="Skip" kind="ghost" small onPress={() => void act(occ, 'skipped')} style={{ flex: 1 }} />
                  </View>
                ) : log ? (
                  <Pressable onPress={() => undo(log)} style={styles.logged} accessibilityLabel="Undo">
                    <Text style={type.small}>
                      {log.status === 'taken' ? 'Taken' : 'Skipped'} at {formatTime12(timeOf(new Date(log.loggedAt)))}
                    </Text>
                    <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Undo</Text>
                  </Pressable>
                ) : null}
              </Card>
            );
          })}

          {view.asNeeded.length > 0 ? (
            <>
              <SectionLabel>When needed</SectionLabel>
              {view.asNeeded.map((m) => {
                const count = view.prnToday.filter((l) => l.medicineId === m.id).length;
                return (
                  <Card key={m.id}>
                    <View style={styles.doseHead}>
                      <Dot color={m.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={type.h3}>
                          {m.name}
                          {m.strength ? ` ${m.strength}` : ''}
                        </Text>
                        <Text style={type.small}>
                          {doseLabel(m)} · {count === 0 ? 'not taken today' : `taken ${count}× today`}
                        </Text>
                      </View>
                      <Button title="Took one" small kind="secondary" onPress={() => void takePrn(m)} />
                    </View>
                  </Card>
                );
              })}
            </>
          ) : null}

          <Button
            title="Add a medicine"
            icon="add"
            kind="secondary"
            onPress={() => router.push('/medicine/edit')}
            style={{ marginTop: space.lg }}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sos: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FDECEC',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  progressLabel: { color: '#CDEAE5', fontSize: 13, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  progressBig: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginTop: 4 },
  progressSub: { color: '#E3F2EF', fontSize: 14, marginTop: space.sm },
  barTrack: { height: 8, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: radius.pill, marginTop: space.md, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#FFFFFF', borderRadius: radius.pill },
  doseHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  time: { width: 70, fontSize: 15, fontWeight: '700', color: colors.ink },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  logged: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line },
});
