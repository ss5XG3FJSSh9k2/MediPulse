import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';

import { getProfile, getSettings, listMedicines, updateHealth } from '@/db/repo';
import {
  BLOOD_GROUPS,
  COMMON_ALLERGIES,
  COMMON_CONDITIONS,
  hasListItem,
  joinList,
  parseList,
  toggleListItem,
} from '@/domain/health';
import type { Profile } from '@/domain/types';
import { dateKey, isValidDateKey } from '@/domain/time';
import { softCheckList, validateBirthDate, validatePersonName, validatePhone } from '@/domain/validate';
import { pinEmergencyCard } from '@/notify/reminders';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, type InputRef, Screen, SectionLabel, ToggleRow } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

export default function HealthCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<Profile | null>(null);
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [hasBirth, setHasBirth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [phoneChoice, setPhoneChoice] = useState<{
    target: 'doctor' | 'emergency';
    name: string;
    phones: { label?: string; number: string }[];
  } | null>(null);
  const conditionsRef = useRef<InputRef>(null);
  const doctorNameRef = useRef<InputRef>(null);
  const doctorPhoneRef = useRef<InputRef>(null);
  const emergencyNameRef = useRef<InputRef>(null);
  const emergencyPhoneRef = useRef<InputRef>(null);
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
  const emergencyNameError = validatePersonName(p.emergencyName);
  const emergencyPhoneError = validatePhone(p.emergencyPhone);
  const hasErrors = Boolean(birthError || doctorNameError || doctorPhoneError || emergencyNameError || emergencyPhoneError);

  const allergyWarning = softCheckList(allergies);
  const conditionWarning = softCheckList(conditions);

  const applyContact = (target: 'doctor' | 'emergency', name: string, number: string) => {
    setP((x) => {
      if (!x) return x;
      if (target === 'doctor') {
        return { ...x, doctorName: name || x.doctorName, doctorPhone: number || x.doctorPhone };
      }
      return { ...x, emergencyName: name || x.emergencyName, emergencyPhone: number || x.emergencyPhone };
    });
  };

  const pickContact = async (target: 'doctor' | 'emergency') => {
    try {
      const current = await getPermissionsAsync();
      if (current.status !== 'granted') {
        const res = await requestPermissionsAsync();
        if (res.status !== 'granted') return;
      }
      const picked = await Contact.presentPicker();
      if (!picked) return;
      const details = await picked.getDetails([
        ContactField.FULL_NAME,
        ContactField.GIVEN_NAME,
        ContactField.FAMILY_NAME,
        ContactField.PHONES,
      ]);
      const fullName =
        details.fullName?.trim() ||
        [details.givenName, details.familyName].filter(Boolean).join(' ').trim();
      const phones = (details.phones ?? [])
        .map((ph) => ({ label: ph.label ?? undefined, number: ph.number?.trim() ?? '' }))
        .filter((ph) => ph.number.length > 0);
      if (phones.length === 0) {
        if (fullName) applyContact(target, fullName, '');
        return;
      }
      if (phones.length === 1) {
        applyContact(target, fullName, phones[0].number);
        return;
      }
      setPhoneChoice({ target, name: fullName, phones });
    } catch (e) {
      Alert.alert('Could not open contacts', e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    if (hasErrors) return;
    const health = {
      birthDate: hasBirth && p.birthDate && isValidDateKey(p.birthDate) ? p.birthDate : null,
      bloodGroup: p.bloodGroup,
      allergies: parseList(allergies),
      conditions: parseList(conditions),
      doctorName: p.doctorName.trim(),
      doctorPhone: p.doctorPhone.trim(),
      emergencyName: p.emergencyName.trim(),
      emergencyPhone: p.emergencyPhone.trim(),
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
              onPress={() => void pickContact('doctor')}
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
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emergencyNameRef.current?.focus()}
        />

        <SectionLabel
          right={
            <Button
              title="Pick from contacts"
              icon="person-outline"
              kind="ghost"
              small
              onPress={() => void pickContact('emergency')}
            />
          }
        >
          Emergency contact
        </SectionLabel>
        <Field
          ref={emergencyNameRef}
          label="Name"
          placeholder="e.g. Saheel (son)"
          value={p.emergencyName}
          onChangeText={(t) => set('emergencyName', t)}
          error={emergencyNameError}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emergencyPhoneRef.current?.focus()}
        />
        <Field
          ref={emergencyPhoneRef}
          label="Phone"
          placeholder="e.g. 9876543210"
          keyboardType="phone-pad"
          value={p.emergencyPhone}
          onChangeText={(t) => set('emergencyPhone', t)}
          error={emergencyPhoneError}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => notesRef.current?.focus()}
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
                  applyContact(phoneChoice.target, phoneChoice.name, ph.number);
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
