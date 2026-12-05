import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { getProfile, getSettings, listMedicines, updateHealth } from '@/db/repo';
import { BLOOD_GROUPS, joinList, parseList } from '@/domain/health';
import type { Profile } from '@/domain/types';
import { dateKey, isValidDateKey } from '@/domain/time';
import { pinEmergencyCard } from '@/notify/reminders';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, Screen, SectionLabel, ToggleRow } from '@/ui/components';
import { colors, space, type } from '@/ui/theme';

function cleanPhone(s: string): string {
  return s.replace(/[^\d+]/g, '').slice(0, 16);
}

export default function HealthCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<Profile | null>(null);
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [hasBirth, setHasBirth] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getProfile(id).then((x) => {
      if (!x) return;
      setP(x);
      setAllergies(joinList(x.allergies));
      setConditions(joinList(x.conditions));
      setHasBirth(!!x.birthDate);
    });
  }, [id]);

  if (!p) return <Screen edges={['bottom']}>{null}</Screen>;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => (x ? { ...x, [k]: v } : x));

  const save = async () => {
    const health = {
      birthDate: hasBirth && p.birthDate && isValidDateKey(p.birthDate) ? p.birthDate : null,
      bloodGroup: p.bloodGroup,
      allergies: parseList(allergies),
      conditions: parseList(conditions),
      doctorName: p.doctorName,
      doctorPhone: cleanPhone(p.doctorPhone),
      emergencyName: p.emergencyName,
      emergencyPhone: cleanPhone(p.emergencyPhone),
      healthNotes: p.healthNotes.slice(0, 1000),
    };
    setSaving(true);
    try {
      await updateHealth(p.id, health);
      // Keep a pinned lock-screen card up to date.
      const s = await getSettings();
      if (s.pinnedEmergencyProfileId === p.id) {
        const meds = (await listMedicines(p.id)).filter((m) => !m.paused).map((m) => m.name);
        await pinEmergencyCard({ ...p, ...health }, meds);
      }
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: `${p.name}'s health card` }} />
      <Screen edges={['bottom']} footer={<Button title="Save health card" onPress={save} loading={saving} />}>
        <Text style={[type.small, { marginBottom: space.lg }]}>
          Everything here is optional. It shows on the emergency card and in the doctor report, so others can help in an
          emergency.
        </Text>

        <SectionLabel>Basics</SectionLabel>
        <FieldLabel>Blood group</FieldLabel>
        <ChipRow>
          {BLOOD_GROUPS.map((b) => (
            <Chip key={b} label={b} selected={p.bloodGroup === b} onPress={() => set('bloodGroup', p.bloodGroup === b ? '' : b)} color={colors.danger} />
          ))}
        </ChipRow>
        <ToggleRow
          title="Date of birth"
          sub={hasBirth ? undefined : 'Off'}
          value={hasBirth}
          onChange={(v) => {
            setHasBirth(v);
            if (v && !p.birthDate) set('birthDate', '1990-01-01');
          }}
        />
        {hasBirth && p.birthDate ? (
          <DateButton value={p.birthDate} onChange={(k) => set('birthDate', k > dateKey(new Date()) ? dateKey(new Date()) : k)} />
        ) : null}

        <SectionLabel>Allergies and conditions</SectionLabel>
        <Field
          label="Allergies"
          placeholder="e.g. Penicillin, peanuts"
          value={allergies}
          onChangeText={setAllergies}
          hint="Separate with commas. Medic warns you if a new medicine might match one."
        />
        <Field
          label="Conditions"
          placeholder="e.g. Type 2 diabetes, asthma"
          value={conditions}
          onChangeText={setConditions}
          hint="Separate with commas."
        />

        <SectionLabel>Doctor</SectionLabel>
        <Field label="Doctor's name" placeholder="e.g. Dr. Rao" value={p.doctorName} onChangeText={(t) => set('doctorName', t)} />
        <Field label="Doctor's phone" placeholder="e.g. 9876543210" keyboardType="phone-pad" value={p.doctorPhone} onChangeText={(t) => set('doctorPhone', t)} />

        <SectionLabel>Emergency contact</SectionLabel>
        <Field label="Name" placeholder="e.g. Saheel (son)" value={p.emergencyName} onChangeText={(t) => set('emergencyName', t)} />
        <Field label="Phone" placeholder="e.g. 9876543210" keyboardType="phone-pad" value={p.emergencyPhone} onChangeText={(t) => set('emergencyPhone', t)} />

        <SectionLabel>Notes</SectionLabel>
        <Field
          label="Anything else a doctor should know"
          placeholder="e.g. Pacemaker since 2021. Wears glasses."
          value={p.healthNotes}
          onChangeText={(t) => set('healthNotes', t)}
          multiline
          style={{ minHeight: 90, textAlignVertical: 'top' }}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}
