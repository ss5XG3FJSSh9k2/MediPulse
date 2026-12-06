import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { createProfile, listProfiles, updateHealth, updateSettings } from '@/db/repo';
import {
  BLOOD_GROUPS,
  COMMON_ALLERGIES,
  COMMON_CONDITIONS,
  hasListItem,
  parseList,
  syncPrimaryEmergency,
  toggleListItem,
} from '@/domain/health';
import { dateKey } from '@/domain/time';
import { EMPTY_HEALTH, type EmergencyContact } from '@/domain/types';
import { softCheckList, validateBirthDate, validatePersonName } from '@/domain/validate';
import { requestExactAlarms, requestPermission, rebuildReminders } from '@/notify/reminders';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, Screen, ToggleRow } from '@/ui/components';
import { EmergencyContactsEditor } from '@/ui/EmergencyContactsEditor';
import { colors, space, type } from '@/ui/theme';

export default function Welcome() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('');
  const [hasBirth, setHasBirth] = useState(false);
  const [birthDate, setBirthDate] = useState('1990-01-01');
  const [bloodGroup, setBloodGroup] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const nameError = validatePersonName(name, { required: true });
  const birthError = hasBirth ? validateBirthDate(birthDate) : undefined;
  const allergyWarning = softCheckList(allergies);
  const conditionWarning = softCheckList(conditions);

  const nextFromStep1 = () => {
    const err = validatePersonName(name, { required: true });
    if (err) {
      setError(err);
      return;
    }
    if (birthError) return;
    setStep(2);
  };

  const finish = async (ask: boolean) => {
    setBusy(true);
    try {
      const existing = await listProfiles();
      const me = existing[0] ?? (await createProfile(name.trim(), 'Me', colors.primary));
      const synced = syncPrimaryEmergency(contacts);
      await updateHealth(me.id, {
        ...EMPTY_HEALTH,
        birthDate: hasBirth ? birthDate : null,
        bloodGroup,
        allergies: parseList(allergies),
        conditions: parseList(conditions),
        ...synced,
      });
      await updateSettings({ activeProfileId: me.id, onboarded: true });
      if (ask) {
        await requestPermission();
        await requestExactAlarms();
      }
      await rebuildReminders();
      router.replace('/');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', marginTop: space.lg, marginBottom: space.xl }}>
        <View
          style={{
            width: 68,
            height: 68,
            borderRadius: 20,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: space.md,
          }}
        >
          <Ionicons name="medkit" size={34} color="#FFFFFF" />
        </View>
        <Text style={[type.title, { textAlign: 'center' }]}>Medic</Text>
        <Text style={[type.small, { color: colors.inkSoft, marginTop: 4 }]}>Step {step} of 4</Text>
      </View>

      {step === 1 ? (
        <View>
          <Text style={[type.h2, { marginBottom: space.md }]}>About you</Text>
          <Field
            label="What should we call you?"
            placeholder="Your name"
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(undefined);
            }}
            error={error ?? (name.trim() ? nameError : undefined)}
            autoFocus
            returnKeyType="done"
          />
          <ToggleRow
            title="Date of birth (optional)"
            sub={hasBirth ? undefined : 'Off'}
            value={hasBirth}
            onChange={setHasBirth}
          />
          {hasBirth ? (
            <View style={{ marginTop: space.sm, marginBottom: space.lg }}>
              <DateButton
                value={birthDate}
                onChange={(k) => setBirthDate(k > dateKey(new Date()) ? dateKey(new Date()) : k)}
              />
              {birthError ? <Text style={[type.small, { color: colors.danger, marginTop: 4 }]}>{birthError}</Text> : null}
            </View>
          ) : (
            <View style={{ height: space.lg }} />
          )}
          <Button title="Next" onPress={nextFromStep1} disabled={Boolean(nameError || birthError)} />
        </View>
      ) : null}

      {step === 2 ? (
        <View>
          <Text style={[type.h2, { marginBottom: 4 }]}>Health basics</Text>
          <Text style={[type.small, { marginBottom: space.lg }]}>
            Shown on your emergency card, so others can help you.
          </Text>
          <FieldLabel>Blood group</FieldLabel>
          <ChipRow>
            {BLOOD_GROUPS.map((b) => (
              <Chip
                key={b}
                label={b}
                selected={bloodGroup === b}
                onPress={() => setBloodGroup(bloodGroup === b ? '' : b)}
                color={colors.danger}
              />
            ))}
          </ChipRow>
          <Field
            label="Allergies (optional)"
            placeholder="e.g. Penicillin, peanuts"
            value={allergies}
            onChangeText={setAllergies}
            warning={allergyWarning}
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
            label="Conditions (optional)"
            placeholder="e.g. Diabetes, asthma"
            value={conditions}
            onChangeText={setConditions}
            warning={conditionWarning}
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
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title="Back" kind="secondary" onPress={() => setStep(1)} style={{ flex: 1 }} />
            <Button title="Next" onPress={() => setStep(3)} style={{ flex: 1 }} />
          </View>
          <Pressable
            onPress={() => {
              setBloodGroup('');
              setAllergies('');
              setConditions('');
              setStep(3);
            }}
            style={{ alignItems: 'center', paddingVertical: space.md }}
            accessibilityRole="button"
          >
            <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Skip for now</Text>
          </Pressable>
        </View>
      ) : null}

      {step === 3 ? (
        <View>
          <Text style={[type.h2, { marginBottom: 4 }]}>Emergency contacts</Text>
          <Text style={[type.small, { marginBottom: space.lg }]}>
            These people can be called from your lock screen in an emergency.
          </Text>
          <EmergencyContactsEditor contacts={contacts} onChange={setContacts} />
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            <Button title="Back" kind="secondary" onPress={() => setStep(2)} style={{ flex: 1 }} />
            <Button title="Next" onPress={() => setStep(4)} style={{ flex: 1 }} />
          </View>
          <Pressable
            onPress={() => {
              setContacts([]);
              setStep(4);
            }}
            style={{ alignItems: 'center', paddingVertical: space.md }}
            accessibilityRole="button"
          >
            <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Skip for now</Text>
          </Pressable>
        </View>
      ) : null}

      {step === 4 ? (
        <View>
          <Text style={[type.h2, { marginBottom: space.md }]}>Reminders</Text>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
            <Ionicons name="notifications-outline" size={26} color={colors.primary} />
            <Text style={[type.body, { flex: 1 }]}>
              Medic needs permission to send reminders, and on newer Android phones to ring at the exact minute. Your data
              stays on this phone.
            </Text>
          </View>
          <Button title="Allow reminders" icon="notifications" onPress={() => void finish(true)} loading={busy} />
          <Button title="Not now" kind="ghost" onPress={() => void finish(false)} style={{ marginTop: space.sm }} />
          <Button title="Back" kind="ghost" onPress={() => setStep(3)} style={{ marginTop: space.xs }} />
        </View>
      ) : null}
    </Screen>
  );
}
