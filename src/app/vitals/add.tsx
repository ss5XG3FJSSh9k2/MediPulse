import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { addVital, getSettings, listProfiles } from '@/db/repo';
import type { Profile } from '@/domain/types';
import { dateKey, timeOf } from '@/domain/time';
import {
  classifyVital,
  FLAG_LABEL,
  SUGAR_CONTEXTS,
  validateVital,
  vitalMeta,
  VITALS,
  type SugarContext,
  type VitalKind,
} from '@/domain/vitals';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, Pill, Screen, TimeButton } from '@/ui/components';
import { FLAG_COLORS } from '@/ui/labels';
import { colors, space, type } from '@/ui/theme';

function num(s: string): number {
  const t = s.trim().replace(',', '.');
  return t ? Number(t) : NaN;
}

export default function AddVital() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const initial = VITALS.some((v) => v.kind === params.kind) ? (params.kind as VitalKind) : 'bp';
  const [kind, setKind] = useState<VitalKind>(initial);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [context, setContext] = useState<SugarContext>('fasting');
  const [day, setDay] = useState(dateKey(new Date()));
  const [time, setTime] = useState(timeOf(new Date()));
  const [note, setNote] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([getSettings(), listProfiles()]).then(([s, ps]) => {
      setProfiles(ps);
      setProfileId(s.activeProfileId ?? ps[0]?.id ?? '');
    });
  }, []);

  const m = vitalMeta(kind);
  const v1 = num(a);
  const v2 = kind === 'bp' ? num(b) : null;
  const err = a ? validateVital(kind, v1, v2) : null;
  const flag = a && !err ? classifyVital({ kind, value1: v1, value2: v2, context: kind === 'sugar' ? context : '' }) : null;

  const save = async () => {
    const e = validateVital(kind, v1, v2);
    if (e) {
      Alert.alert('Check the reading', e);
      return;
    }
    const [h, mi] = time.split(':').map(Number);
    const [y, mo, d] = day.split('-').map(Number);
    const takenAt = new Date(y, mo - 1, d, h, mi);
    if (takenAt.getTime() > Date.now() + 5 * 60_000) {
      Alert.alert('Check the time', 'The reading is in the future.');
      return;
    }
    setSaving(true);
    try {
      await addVital({
        profileId,
        kind,
        value1: v1,
        value2: kind === 'bp' ? v2 : null,
        context: kind === 'sugar' ? context : '',
        takenAt: takenAt.toISOString(),
        note,
      });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: 'Log a reading' }} />
      <Screen edges={['bottom']} footer={<Button title="Save reading" onPress={save} loading={saving} disabled={!a || !profileId} />}>
        {profiles.length > 1 ? (
          <>
            <FieldLabel>For</FieldLabel>
            <ChipRow>
              {profiles.map((p) => (
                <Chip key={p.id} label={p.name} selected={profileId === p.id} color={p.color} onPress={() => setProfileId(p.id)} />
              ))}
            </ChipRow>
          </>
        ) : null}
        <FieldLabel>What</FieldLabel>
        <ChipRow>
          {VITALS.map((v) => (
            <Chip
              key={v.kind}
              label={v.label}
              selected={kind === v.kind}
              onPress={() => {
                setKind(v.kind);
                setA('');
                setB('');
              }}
            />
          ))}
        </ChipRow>

        {kind === 'bp' ? (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field label="Upper (systolic)" placeholder="120" keyboardType="number-pad" value={a} onChangeText={setA} autoFocus />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Lower (diastolic)" placeholder="80" keyboardType="number-pad" value={b} onChangeText={setB} />
            </View>
          </View>
        ) : (
          <Field
            label={`${m.label} (${m.unit})`}
            placeholder={kind === 'sugar' ? '110' : kind === 'weight' ? '68.5' : kind === 'pulse' ? '72' : kind === 'spo2' ? '98' : '98.6'}
            keyboardType="decimal-pad"
            value={a}
            onChangeText={setA}
            autoFocus
          />
        )}
        {err ? <Text style={[type.small, { color: colors.danger, marginTop: -space.sm, marginBottom: space.md }]}>{err}</Text> : null}
        {flag ? (
          <View style={{ marginTop: -space.sm, marginBottom: space.lg }}>
            <Pill label={FLAG_LABEL[flag]} fg={FLAG_COLORS[flag].fg} bg={FLAG_COLORS[flag].bg} />
            {flag !== 'normal' ? (
              <Text style={[type.small, { marginTop: 6 }]}>
                Outside the usual range for most adults. If this keeps happening, or you feel unwell, talk to your doctor.
              </Text>
            ) : null}
          </View>
        ) : null}

        {kind === 'sugar' ? (
          <>
            <FieldLabel>When</FieldLabel>
            <ChipRow>
              {SUGAR_CONTEXTS.map((c) => (
                <Chip key={c.value} label={c.label} selected={context === c.value} onPress={() => setContext(c.value)} />
              ))}
            </ChipRow>
          </>
        ) : null}

        <FieldLabel>Taken</FieldLabel>
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg, flexWrap: 'wrap' }}>
          <DateButton value={day} onChange={setDay} />
          <TimeButton value={time} onChange={setTime} />
        </View>
        <Field label="Note (optional)" placeholder="e.g. after a walk" value={note} onChangeText={setNote} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
