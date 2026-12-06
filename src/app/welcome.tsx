import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { createProfile, listProfiles, updateSettings } from '@/db/repo';
import { validatePersonName } from '@/domain/validate';
import { requestExactAlarms, requestPermission, rebuildReminders } from '@/notify/reminders';
import { Button, Field, Screen } from '@/ui/components';
import { colors, space, type } from '@/ui/theme';

export default function Welcome() {
  const [step, setStep] = useState<0 | 1>(0);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const nameError = validatePersonName(name, { required: true });

  const saveName = async () => {
    const err = validatePersonName(name, { required: true });
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    try {
      const existing = await listProfiles();
      const me = existing[0] ?? (await createProfile(name, 'Me', colors.primary));
      await updateSettings({ activeProfileId: me.id });
      setStep(1);
    } finally {
      setBusy(false);
    }
  };

  const finish = async (ask: boolean) => {
    setBusy(true);
    try {
      if (ask) {
        await requestPermission();
        await requestExactAlarms();
      }
      await updateSettings({ onboarded: true });
      await rebuildReminders();
      router.replace('/');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', marginTop: 48, marginBottom: 32 }}>
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 24,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: space.lg,
          }}
        >
          <Ionicons name="medkit" size={42} color="#FFFFFF" />
        </View>
        <Text style={[type.title, { textAlign: 'center' }]}>Medic</Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.inkSoft, marginTop: 6 }]}>
          Never miss a dose. Reminders, refills and a record for your doctor, for you and your family.
        </Text>
      </View>

      {step === 0 ? (
        <View>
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
            returnKeyType="next"
            onSubmitEditing={saveName}
          />
          <Button title="Continue" onPress={saveName} loading={busy} disabled={Boolean(nameError)} />
        </View>
      ) : (
        <View>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
            <Ionicons name="notifications-outline" size={26} color={colors.primary} />
            <Text style={[type.body, { flex: 1 }]}>
              Medic needs permission to send reminders, and on newer Android phones to ring at the exact minute. Your data
              stays on this phone.
            </Text>
          </View>
          <Button title="Allow reminders" icon="notifications" onPress={() => finish(true)} loading={busy} />
          <Button title="Not now" kind="ghost" onPress={() => finish(false)} style={{ marginTop: space.sm }} />
        </View>
      )}
    </Screen>
  );
}
