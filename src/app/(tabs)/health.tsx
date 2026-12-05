import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { listAppointments, listRecords, listVitals } from '@/db/repo';
import { recordKindLabel, type HealthRecord } from '@/domain/records';
import { RecordThumb } from '@/ui/RecordThumb';
import { upcomingAppointments, type Appointment } from '@/domain/appointments';
import { ageFrom } from '@/domain/health';
import { formatDay, formatTime12, parseDateKey, parseSlot } from '@/domain/time';
import { classifyVital, FLAG_LABEL, formatVital, VITALS, type Vital } from '@/domain/vitals';
import { onDataChanged } from '@/state/events';
import { useAppData } from '@/state/useData';
import { Button, Card, Pill, Screen, SectionLabel, Title, type IconName } from '@/ui/components';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { FLAG_COLORS } from '@/ui/labels';
import { colors, radius, space, type } from '@/ui/theme';


export default function HealthTab() {
  const { data } = useAppData(1);
  const [vitals, setVitals] = useState<Vital[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const profileId = data?.profile?.id;

  const load = useCallback(async () => {
    if (!profileId) return;
    const [v, a, r] = await Promise.all([listVitals(profileId), listAppointments(profileId), listRecords(profileId)]);
    setVitals(v);
    setAppts(a);
    setRecords(r);
  }, [profileId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  if (!data || !data.profile) return <Screen>{null}</Screen>;
  const p = data.profile;
  const age = ageFrom(p.birthDate, data.now);
  const upcoming = upcomingAppointments(appts, data.now).slice(0, 3);

  return (
    <Screen>
      <Title sub={data.profiles.length > 1 ? `For ${p.name}` : undefined}>Health</Title>
      {data.profiles.length > 1 ? <ProfileSwitcher profiles={data.profiles} activeId={p.id} /> : null}

      <Card onPress={() => router.push(`/emergency/${p.id}`)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={styles.cross}>
            <Ionicons name="medical" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.h3}>Emergency card</Text>
            <Text style={type.small} numberOfLines={2}>
              {[
                age != null ? `${age} yrs` : null,
                p.bloodGroup ? `Blood ${p.bloodGroup}` : null,
                p.allergies.length ? `Allergic: ${p.allergies.join(', ')}` : 'No allergies listed',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
        </View>
      </Card>
      <Button title="Edit health card" icon="create-outline" kind="ghost" small onPress={() => router.push(`/health/${p.id}`)} style={{ alignSelf: 'flex-start' }} />

      <SectionLabel right={<Text style={styles.link} onPress={() => router.push('/vitals/add')}>Log a reading</Text>}>Vitals</SectionLabel>
      <View style={styles.grid}>
        {VITALS.map((m) => {
          const latest = vitals.find((v) => v.kind === m.kind);
          const flag = latest ? classifyVital(latest) : null;
          return (
            <Pressable
              key={m.kind}
              onPress={() => router.push(latest ? `/vitals/${m.kind}` : `/vitals/add?kind=${m.kind}`)}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`${m.label}${latest ? `, last ${formatVital(latest)} ${m.unit}` : ', no readings yet'}`}
            >
              <Ionicons name={m.icon as IconName} size={20} color={colors.primary} />
              <Text style={styles.tileLabel}>{m.label}</Text>
              {latest ? (
                <>
                  <Text style={styles.tileValue}>
                    {formatVital(latest)} <Text style={styles.tileUnit}>{m.unit}</Text>
                  </Text>
                  {flag && flag !== 'normal' ? <Pill label={FLAG_LABEL[flag]} fg={FLAG_COLORS[flag].fg} bg={FLAG_COLORS[flag].bg} /> : null}
                </>
              ) : (
                <Text style={[type.small, { color: colors.primary }]}>Add</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <SectionLabel right={<Text style={styles.link} onPress={() => router.push('/records/add')}>Add</Text>}>Records</SectionLabel>
      {records.length === 0 ? (
        <Card onPress={() => router.push('/records/add')}>
          <Text style={type.small}>Photograph lab reports, prescriptions and scans so they are always with you.</Text>
        </Card>
      ) : (
        <>
          {records.slice(0, 3).map((r) => (
            <Card key={r.id} onPress={() => router.push(`/records/${r.id}`)} style={{ padding: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <RecordThumb r={r} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={type.h3} numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text style={type.small}>
                    {recordKindLabel(r.kind)} · {formatDay(parseDateKey(r.date))}
                  </Text>
                </View>
              </View>
            </Card>
          ))}
          <Button title={`All records (${records.length})`} kind="ghost" small onPress={() => router.push('/records')} style={{ alignSelf: 'flex-start' }} />
        </>
      )}

      <SectionLabel right={<Text style={styles.link} onPress={() => router.push('/appointment/edit')}>Add</Text>}>Appointments</SectionLabel>
      {upcoming.length === 0 ? (
        <Card onPress={() => router.push('/appointment/edit')}>
          <Text style={type.small}>No upcoming visits. Add one and Medic reminds you the evening before and 2 hours before.</Text>
        </Card>
      ) : (
        upcoming.map((a) => (
          <Card key={a.id} onPress={() => router.push(`/appointment/edit?id=${a.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={styles.dateBox}>
                <Text style={styles.dateDay}>{parseSlot(a.at).getDate()}</Text>
                <Text style={styles.dateMon}>{formatDay(parseSlot(a.at)).split(' ').pop()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.h3}>{a.title}</Text>
                <Text style={type.small}>
                  {formatDay(parseSlot(a.at))}, {formatTime12(a.at.slice(11))}
                  {a.doctor ? ` · ${a.doctor}` : ''}
                </Text>
                {a.place ? <Text style={type.small}>{a.place}</Text> : null}
              </View>
            </View>
          </Card>
        ))
      )}
      {appts.length > upcoming.length ? (
        <Button title="All appointments" kind="ghost" small onPress={() => router.push('/appointments')} style={{ alignSelf: 'flex-start' }} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cross: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  link: { color: colors.primary, fontWeight: '600', fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: 4,
    minHeight: 104,
  },
  tileLabel: { fontSize: 13, fontWeight: '600', color: colors.inkSoft },
  tileValue: { fontSize: 22, fontWeight: '700', color: colors.ink },
  tileUnit: { fontSize: 13, fontWeight: '600', color: colors.inkSoft },
  dateBox: { width: 52, paddingVertical: 6, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center' },
  dateDay: { fontSize: 20, fontWeight: '800', color: colors.primary },
  dateMon: { fontSize: 12, fontWeight: '700', color: colors.primary },
});
