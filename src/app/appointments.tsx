import React, { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';

import { getSettings, listAppointments } from '@/db/repo';
import type { Appointment } from '@/domain/appointments';
import { formatDay, formatTime12, parseSlot } from '@/domain/time';
import { onDataChanged } from '@/state/events';
import { Button, Card, Empty, Pill, Screen, SectionLabel } from '@/ui/components';
import { colors, type } from '@/ui/theme';

export default function Appointments() {
  const [list, setList] = useState<Appointment[]>([]);

  const load = useCallback(async () => {
    const s = await getSettings();
    setList(s.activeProfileId ? await listAppointments(s.activeProfileId) : []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  const now = new Date();
  const upcoming = list.filter((a) => !a.done && parseSlot(a.at) >= now);
  const past = list.filter((a) => a.done || parseSlot(a.at) < now).reverse();

  const row = (a: Appointment) => (
    <Card key={a.id} onPress={() => router.push(`/appointment/edit?id=${a.id}`)}>
      <Text style={type.h3}>{a.title}</Text>
      <Text style={type.small}>
        {formatDay(parseSlot(a.at))}, {formatTime12(a.at.slice(11))}
        {a.doctor ? ` · ${a.doctor}` : ''}
        {a.place ? ` · ${a.place}` : ''}
      </Text>
      {a.done ? <Pill label="Done" fg={colors.taken} bg={colors.takenSoft} /> : null}
    </Card>
  );

  return (
    <Screen edges={['bottom']}>
      <Button title="Add an appointment" icon="add" onPress={() => router.push('/appointment/edit')} />
      {list.length === 0 ? (
        <Empty icon="calendar-outline" title="No appointments" body="Add doctor visits and lab tests to get reminders." />
      ) : null}
      {upcoming.length ? <SectionLabel>Upcoming</SectionLabel> : null}
      {upcoming.map(row)}
      {past.length ? <SectionLabel>Past</SectionLabel> : null}
      {past.map(row)}
    </Screen>
  );
}
