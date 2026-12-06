import React, { useCallback, useMemo, useState } from 'react';
import { Alert, LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { logDose, logDoses, snoozeDose, snoozeDoses, undoDose, undoDoses, updateSettings } from '@/db/repo';
import { getEmergencyContacts } from '@/domain/health';
import { groupOpenByTime, indexLogs, isLowStock, occurrencesOnDay, occurrenceState } from '@/domain/schedule';
import type { DoseLog, DoseOccurrence, Medicine, OccurrenceState } from '@/domain/types';
import { addDays, dateKey, formatDay, formatTime12, parseSlot, timeOf } from '@/domain/time';
import { upcomingAppointments } from '@/domain/appointments';
import { notifyLowStock } from '@/notify/reminders';
import { useAppData } from '@/state/useData';
import { Button, Card, Dot, Empty, Pill, Screen, SectionLabel, UndoBar } from '@/ui/components';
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
  const [doneOpen, setDoneOpen] = useState(false);
  const [toggledSlot, setToggledSlot] = useState<string | null | undefined>(undefined);
  const [undoState, setUndoState] = useState<{ key: string; message: string; logIds: string[] } | null>(null);

  const dismissUndo = useCallback(() => setUndoState(null), []);

  const view = useMemo(() => {
    if (!data) return null;
    const { medicines, logs, now, settings } = data;
    const occ = occurrencesOnDay(medicines, now, logs);
    const byKey = indexLogs(logs);
    const items = occ.map((o) => {
      const log = byKey.get(o.key);
      return { occ: o, log, state: occurrenceState(o, log, now, settings.missedAfterMinutes) };
    });
    const openItems = items.filter((i) => i.state === 'upcoming' || i.state === 'due' || i.state === 'missed');
    const groups = groupOpenByTime(openItems);
    const doneItems = items.filter((i) => i.state === 'taken' || i.state === 'skipped');
    const medById = new Map(medicines.map((m) => [m.id, m]));
    const asNeeded = medicines.filter((m) => m.frequency === 'as_needed' && !m.paused);
    const today = dateKey(now);
    const prnToday = logs.filter((l) => !l.scheduledFor && dateKey(new Date(l.loggedAt)) === today && !l.deletedAt);
    const low = medicines.filter((m) => !m.paused && isLowStock(m));
    const done = items.filter((i) => i.state === 'taken').length;
    const nextUp = items.find((i) => i.state === 'due' || i.state === 'upcoming');
    const tomorrow = dateKey(addDays(now, 1));
    const soonAppt = upcomingAppointments(data.appointments, now).find((a) => a.at.slice(0, 10) <= tomorrow) ?? null;
    return { items, openItems, groups, doneItems, medById, asNeeded, prnToday, low, done, nextUp, soonAppt };
  }, [data]);

  if (!data || !view) return <Screen>{null}</Screen>;
  const { profile, profiles, now, settings } = data;

  const animateList = () => {
    LayoutAnimation.configureNext({
      duration: 200,
      create: { type: 'easeInEaseOut', property: 'opacity' },
      update: { type: 'easeInEaseOut' },
      delete: { type: 'easeInEaseOut', property: 'opacity' },
    });
  };

  const defaultOpenSlot = view.groups.find((g) => g.items.length > 1)?.scheduledFor ?? null;
  const openSlot =
    toggledSlot === undefined || (toggledSlot !== null && !view.groups.some((g) => g.scheduledFor === toggledSlot))
      ? defaultOpenSlot
      : toggledSlot;

  const act = async (o: DoseOccurrence, what: 'taken' | 'skipped' | 'snooze') => {
    setBusyKey(o.key);
    try {
      if (what === 'snooze') {
        const until = await snoozeDose(o.medicineId, o.scheduledFor, settings.snoozeMinutes);
        Haptics.selectionAsync().catch(() => undefined);
        Alert.alert('Snoozed', `We will remind you again at ${formatTime12(timeOf(until))}.`);
      } else {
        animateList();
        const r = await logDose(o.medicineId, o.scheduledFor, what);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        const medName = view.medById.get(o.medicineId)?.name ?? 'Dose';
        setUndoState({
          key: r.log.id,
          message: `${medName} ${what === 'taken' ? 'taken' : 'skipped'}`,
          logIds: [r.log.id],
        });
        if (r.lowStock) await notifyLowStock(r.lowStock);
      }
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyKey(null);
    }
  };

  const takeAll = async (slot: string, slotItems: typeof view.openItems) => {
    setBusyKey(slot);
    try {
      animateList();
      const r = await logDoses(
        slotItems.map((i) => ({ medicineId: i.occ.medicineId, scheduledFor: i.occ.scheduledFor })),
        'taken',
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setUndoState({
        key: r.logs[0]?.id ?? slot,
        message: `${slotItems.length} medicines taken`,
        logIds: r.logs.map((l) => l.id),
      });
      for (const m of r.lowStock) await notifyLowStock(m);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyKey(null);
    }
  };

  const snoozeAll = async (slot: string, slotItems: typeof view.openItems) => {
    setBusyKey(slot);
    try {
      const until = await snoozeDoses(
        slotItems.map((i) => i.occ.medicineId),
        slot,
        settings.snoozeMinutes,
      );
      Haptics.selectionAsync().catch(() => undefined);
      Alert.alert('Snoozed', `We will remind you again at ${formatTime12(timeOf(until))}.`);
    } catch (e) {
      Alert.alert('Could not snooze', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyKey(null);
    }
  };

  const undo = (log: DoseLog) => {
    animateList();
    void undoDose(log.id);
    if (undoState?.logIds.includes(log.id)) setUndoState(null);
  };

  const takePrn = async (m: Medicine) => {
    const r = await logDose(m.id, null, 'taken');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (r.lowStock) await notifyLowStock(r.lowStock);
  };

  const total = view.items.length;
  const pct = total ? Math.round((view.done / total) * 100) : 0;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
      <View style={{ paddingRight: 56 }}>
        <Text style={type.small}>{formatDay(now)}</Text>
        <Text style={[type.title, { marginBottom: space.md }]}>
          {greeting(now)}
          {profile ? `, ${profile.name.split(' ')[0]}` : ''}
        </Text>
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

          {profile && getEmergencyContacts(profile).length === 0 && settings.emergencyPromptDismissals < 3 ? (
            <Card style={{ paddingVertical: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Ionicons name="call-outline" size={20} color={colors.danger} />
                <Text style={[type.body, { flex: 1, fontWeight: '600' }]}>Add an emergency contact</Text>
                <Button title="Add" small kind="secondary" onPress={() => router.push(`/health/${profile.id}`)} />
                <Pressable
                  onPress={() => void updateSettings({ emergencyPromptDismissals: settings.emergencyPromptDismissals + 1 })}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss"
                  style={{ padding: 4 }}
                >
                  <Ionicons name="close" size={18} color={colors.inkSoft} />
                </Pressable>
              </View>
            </Card>
          ) : null}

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
          {total > 0 && view.openItems.length === 0 ? (
            <Text style={[type.small, { marginBottom: space.md }]}>All done for today</Text>
          ) : null}
          {view.groups.map((group) => {
            if (group.items.length === 1) {
              const { occ, state } = group.items[0];
              const med = view.medById.get(occ.medicineId);
              if (!med) return null;
              const c = STATE_COLORS[state];
              return (
                <Card key={occ.key} style={state === 'due' ? { borderColor: '#F3D9B5', borderWidth: 1.5 } : undefined}>
                  <Pressable onPress={() => router.push(`/medicine/${med.id}`)} style={styles.doseHead}>
                    <Text style={styles.time}>{formatTime12(group.time)}</Text>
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
                </Card>
              );
            }

            const expanded = openSlot === group.scheduledFor;
            const c = STATE_COLORS[group.state];
            return (
              <Card
                key={group.scheduledFor}
                style={group.state === 'due' ? { borderColor: '#F3D9B5', borderWidth: 1.5 } : undefined}
              >
                <View style={styles.doseHead}>
                  <Text style={styles.time}>{formatTime12(group.time)}</Text>
                  <Text style={[type.h3, { flex: 1 }]}>{group.items.length} medicines</Text>
                  <Pill label={STATE_LABEL[group.state]} fg={c.fg} bg={c.bg} />
                </View>
                <View style={styles.actions}>
                  <Button
                    title="Take all"
                    icon="checkmark-done"
                    small
                    onPress={() => void takeAll(group.scheduledFor, group.items)}
                    loading={busyKey === group.scheduledFor}
                    style={{ flex: 1 }}
                  />
                  {expanded && group.state !== 'upcoming' ? (
                    <Button
                      title="Snooze all"
                      kind="secondary"
                      small
                      onPress={() => void snoozeAll(group.scheduledFor, group.items)}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  <Button
                    title={expanded ? 'Fold' : 'Open'}
                    kind={expanded ? 'ghost' : 'secondary'}
                    small
                    onPress={() => {
                      animateList();
                      setToggledSlot(expanded ? null : group.scheduledFor);
                    }}
                    style={expanded ? undefined : { flex: 1 }}
                  />
                </View>
                {expanded ? (
                  <View style={{ marginTop: space.md, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm }}>
                    {group.items.map(({ occ, state }, idx) => {
                      const med = view.medById.get(occ.medicineId);
                      if (!med) return null;
                      return (
                        <View
                          key={occ.key}
                          style={[
                            { paddingVertical: space.sm },
                            idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                          ]}
                        >
                          <Pressable onPress={() => router.push(`/medicine/${med.id}`)} style={styles.doseHead}>
                            <Dot color={med.color} />
                            <View style={{ flex: 1 }}>
                              <Text style={type.h3} numberOfLines={1}>
                                {med.name}
                                {med.strength ? ` ${med.strength}` : ''}
                              </Text>
                              <Text style={type.small}>
                                {doseLabel(med)}
                                {med.food !== 'any' ? ` · ${foodLabel(med.food)}` : ''}
                              </Text>
                            </View>
                          </Pressable>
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
                              <Button
                                title="Snooze"
                                kind="secondary"
                                small
                                onPress={() => void act(occ, 'snooze')}
                                style={{ flex: 1 }}
                              />
                            ) : null}
                            <Button
                              title="Skip"
                              kind="ghost"
                              small
                              onPress={() => void act(occ, 'skipped')}
                              style={{ flex: 1 }}
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </Card>
            );
          })}

          {view.doneItems.length > 0 ? (
            <View style={{ marginTop: space.md, marginBottom: space.md }}>
              <Pressable
                onPress={() => {
                  animateList();
                  setDoneOpen((v) => !v);
                }}
                style={styles.doneHeader}
                accessibilityRole="button"
                accessibilityState={{ expanded: doneOpen }}
              >
                <Text style={type.label}>Done today ({view.doneItems.length})</Text>
                <Ionicons name={doneOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.inkSoft} />
              </Pressable>
              {doneOpen ? (
                <Card style={{ paddingVertical: space.sm }}>
                  {view.doneItems.map(({ occ, log }, idx) => {
                    const med = view.medById.get(occ.medicineId);
                    if (!med || !log) return null;
                    return (
                      <View
                        key={occ.key}
                        style={[
                          styles.doneRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                        ]}
                      >
                        <Text style={styles.doneTime}>{formatTime12(occ.scheduledFor.slice(11))}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[type.body, { fontWeight: '600' }]} numberOfLines={1}>
                            {med.name}
                            {med.strength ? ` ${med.strength}` : ''}
                          </Text>
                          <Text style={type.small}>
                            {log.status === 'taken' ? 'Taken' : 'Skipped'} at {formatTime12(timeOf(new Date(log.loggedAt)))}
                          </Text>
                        </View>
                        <Pressable onPress={() => undo(log)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Undo ${med.name}`}>
                          <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Undo</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </Card>
              ) : null}
            </View>
          ) : null}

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
      <UndoBar
        message={undoState?.message ?? null}
        actionKey={undoState?.key}
        onUndo={() => {
          if (!undoState) return;
          animateList();
          void undoDoses(undoState.logIds);
          setUndoState(null);
        }}
        onDismiss={dismissUndo}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  progressLabel: { color: '#CDEAE5', fontSize: 13, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  progressBig: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginTop: 4 },
  progressSub: { color: '#E3F2EF', fontSize: 14, marginTop: space.sm },
  barTrack: { height: 8, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: radius.pill, marginTop: space.md, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#FFFFFF', borderRadius: radius.pill },
  doseHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  time: { width: 70, fontSize: 15, fontWeight: '700', color: colors.ink },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  logged: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line },
  doneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
  },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  doneTime: { width: 68, fontSize: 13, fontWeight: '600', color: colors.inkSoft },
});
