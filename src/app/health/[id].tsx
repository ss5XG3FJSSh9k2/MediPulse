import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { getProfile, getSettings, listMedicines, updateHealth } from '@/db/repo';
import {
  BLOOD_GROUPS,
  COMMON_ALLERGIES,
  COMMON_CONDITIONS,
  hasListItem,
  joinList,
  parseList,
  syncPrimaryEmergency,
  toggleListItem,
} from '@/domain/health';
import type { Profile } from '@/domain/types';
import { dateKey, isValidDateKey } from '@/domain/time';
import { softCheckList, validateBirthDate, validatePersonName, validatePhone } from '@/domain/validate';
import { pinEmergencyCard } from '@/notify/reminders';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, type InputRef, Screen, SectionLabel, ToggleRow } from '@/ui/components';
import { EmergencyContactsEditor, pickDeviceContact, type PickedContactResult } from '@/ui/EmergencyContactsEditor';
import { colors, radius, space, type } from '@/ui/theme';

export default function HealthCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<Profile | null>(null);
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [hasBirth, setHasBirth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [phoneChoice, setPhoneChoice] = useState<PickedContactResult | null>(null);
  const conditionsRef = useRef<InputRef>(null);
  const doctorNameRef = useRef<InputRef>(null);
  const doctorPhoneRef = useRef<InputRef>(null);
  const notesRef = useRef<InputRef>(null);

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

  const birthError = hasBirth ? validateBirthDate(p.birthDate) : undefined;
  const doctorNameError = validatePersonName(p.doctorName);
  const doctorPhoneError = validatePhone(p.doctorPhone);
  const hasErrors = Boolean(birthError || doctorNameError || doctorPhoneError);

  const allergyWarning = softCheckList(allergies);
  const conditionWarning = softCheckList(conditions);

  const applyDoctorContact = (name: string, number: string) => {
    setP((x) => (x ? { ...x, doctorName: name || x.doctorName, doctorPhone: number || x.doctorPhone } : x));
  };

  const pickDoctorContact = async () => {
    try {
      const res = await pickDeviceContact();
      if (!res) return;
      if (res.phones.length === 0) {
        if (res.name) applyDoctorContact(res.name, '');
        return;
      }
      if (res.phones.length === 1) {
        applyDoctorContact(res.name, res.phones[0].number);
        return;
      }
      setPhoneChoice(res);
    } catch (e) {
      Alert.alert('Could not open contacts', e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    if (hasErrors) return;
    const synced = syncPrimaryEmergency(p.emergencyContacts);
    const health = {
      birthDate: hasBirth && p.birthDate && isValidDateKey(p.birthDate) ? p.birthDate : null,
      bloodGroup: p.bloodGroup,
      allergies: parseList(allergies),
      conditions: parseList(conditions),
      doctorName: p.doctorName.trim(),
      doctorPhone: p.doctorPhone.trim(),
      ...synced,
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
    <>
      <Stack.Screen options={{ title: `${p.name}'s health card` }} />
      <Screen edges={['bottom']} footer={<Button title="Save health card" onPress={save} loading={saving} disabled={hasErrors} />}>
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
          <View style={{ marginBottom: space.sm }}>
            <DateButton value={p.birthDate} onChange={(k) => set('birthDate', k > dateKey(new Date()) ? dateKey(new Date()) : k)} />
            {birthError ? <Text style={[type.small, { color: colors.danger, marginTop: 4 }]}>{birthError}</Text> : null}
          </View>
        ) : null}

        <SectionLabel>Allergies and conditions</SectionLabel>
        <Field
          label="Allergies"
          placeholder="e.g. Penicillin, peanuts"
          value={allergies}
          onChangeText={setAllergies}
          warning={allergyWarning}
          hint="Separate with commas. Medic warns you if a new medicine might match one."
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => conditionsRef.current?.focus()}
        />
        <ChipRow>
          {COMMON_ALLERGIES.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={hasListItem(allergies, item)}
              onPress={() => setAllergies(toggleListItem(allergies, item))}
            />
          ))}
        </ChipRow>
        <Field
          ref={conditionsRef}
          label="Conditions"
          placeholder="e.g. Type 2 diabetes, asthma"
          value={conditions}
          onChangeText={setConditions}
          warning={conditionWarning}
          hint="Separate with commas."
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => doctorNameRef.current?.focus()}
        />
        <ChipRow>
          {COMMON_CONDITIONS.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={hasListItem(conditions, item)}
              onPress={() => setConditions(toggleListItem(conditions, item))}
            />
          ))}
        </ChipRow>

        <SectionLabel
          right={
            <Button
              title="Pick from contacts"
              icon="person-outline"
              kind="ghost"
              small
              onPress={() => void pickDoctorContact()}
            />
          }
        >
          Doctor
        </SectionLabel>
        <Field
          ref={doctorNameRef}
          label="Doctor's name"
          placeholder="e.g. Dr. Rao"
          value={p.doctorName}
          onChangeText={(t) => set('doctorName', t)}
          error={doctorNameError}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => doctorPhoneRef.current?.focus()}
        />
        <Field
          ref={doctorPhoneRef}
          label="Doctor's phone"
          placeholder="e.g. 9876543210"
          keyboardType="phone-pad"
          value={p.doctorPhone}
          onChangeText={(t) => set('doctorPhone', t)}
          error={doctorPhoneError}
          returnKeyType="done"
        />

        <SectionLabel>Emergency contacts</SectionLabel>
        <EmergencyContactsEditor
          contacts={p.emergencyContacts}
          onChange={(next) => setP((x) => (x ? { ...x, ...syncPrimaryEmergency(next) } : x))}
        />

        <SectionLabel>Notes</SectionLabel>
        <Field
          ref={notesRef}
          label="Anything else a doctor should know"
          placeholder="e.g. Pacemaker since 2021. Wears glasses."
          value={p.healthNotes}
          onChangeText={(t) => set('healthNotes', t)}
          multiline
          style={{ minHeight: 90, textAlignVertical: 'top' }}
        />
      </Screen>
      <Modal visible={!!phoneChoice} transparent animationType="fade" onRequestClose={() => setPhoneChoice(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space.xl }}
          onPress={() => setPhoneChoice(null)}
        >
          <Pressable
            style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg }}
            onPress={() => undefined}
          >
            <Text style={type.h3}>Choose a phone number</Text>
            {phoneChoice?.name ? <Text style={[type.small, { marginTop: 2, marginBottom: space.md }]}>{phoneChoice.name}</Text> : null}
            {phoneChoice?.phones.map((ph, idx) => (
              <Pressable
                key={`${ph.number}-${idx}`}
                onPress={() => {
                  applyDoctorContact(phoneChoice.name, ph.number);
                  setPhoneChoice(null);
                }}
                style={{
                  paddingVertical: space.md,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.line,
                }}
              >
                <Text style={type.body}>{ph.number}</Text>
                {ph.label ? <Text style={type.small}>{ph.label}</Text> : null}
              </Pressable>
            ))}
            <Button title="Cancel" kind="ghost" onPress={() => setPhoneChoice(null)} style={{ marginTop: space.sm }} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
