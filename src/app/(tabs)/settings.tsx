import React, { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';

import { updateSettings } from '@/db/repo';
import {
  getExactAlarms,
  getPermission,
  rebuildReminders,
  requestExactAlarms,
  requestPermission,
  sendTestReminder,
  type PermissionState,
} from '@/notify/reminders';
import { useAppData } from '@/state/useData';
import { Button, Card, Chip, ChipRow, FieldLabel, Row, Screen, SectionLabel, TimeButton, Title } from '@/ui/components';
import { ROUTINE_LABELS, type Routine } from '@/domain/routine';
import { colors, space, type } from '@/ui/theme';

export default function SettingsScreen() {
  const { data } = useAppData(1);
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [exact, setExact] = useState(true);

  useFocusEffect(
    useCallback(() => {
      void getPermission().then(setPerm);
      void getExactAlarms().then(setExact);
    }, []),
  );

  if (!data) return <Screen>{null}</Screen>;
  const { settings, profiles } = data;

  const fixPermission = async () => {
    if (perm === 'denied') {
      await Linking.openSettings();
      return;
    }
    const p = await requestPermission();
    setPerm(p);
    await rebuildReminders();
  };

  const fixExact = async () => {
    setExact(await requestExactAlarms());
    await rebuildReminders();
  };

  return (
    <Screen>
      <Title>Settings</Title>

      {perm !== 'granted' ? (
        <Card style={{ backgroundColor: colors.missedSoft, borderColor: '#F5CDB8' }}>
          <Text style={type.h3}>Reminders are off</Text>
          <Text style={[type.small, { marginVertical: space.sm }]}>
            Medic cannot remind you until notifications are allowed.
          </Text>
          <Button title={perm === 'denied' ? 'Open phone settings' : 'Allow reminders'} small onPress={fixPermission} />
        </Card>
      ) : null}
      {perm === 'granted' && !exact && Platform.OS === 'android' ? (
        <Card style={{ backgroundColor: colors.dueSoft, borderColor: '#F3D9B5' }}>
          <Text style={type.h3}>Reminders may be a few minutes late</Text>
          <Text style={[type.small, { marginVertical: space.sm }]}>
            {'Allow "Alarms and reminders" so Medic rings at the exact minute.'}
          </Text>
          <Button title="Allow exact alarms" small onPress={fixExact} />
        </Card>
      ) : null}

      <SectionLabel>People</SectionLabel>
      <Card style={{ paddingVertical: 0 }}>
        <Row icon="people-outline" title="Family members" value={`${profiles.length}`} onPress={() => router.push('/profiles')} />
        {data.profile ? (
          <>
            <Row icon="heart-outline" title={`${data.profile.name}'s health card`} onPress={() => router.push(`/health/${data.profile?.id}`)} />
            <Row icon="medical-outline" title="Emergency card" onPress={() => router.push(`/emergency/${data.profile?.id}`)} />
          </>
        ) : null}
      </Card>

      <SectionLabel>Your day</SectionLabel>
      <Card>
        <Text style={[type.small, { marginBottom: space.md }]}>
          Used for prescriptions written like 1-0-1. Changing these does not move medicines you already added.
        </Text>
        {(Object.keys(ROUTINE_LABELS) as (keyof Routine)[]).map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}>
            <Text style={type.body}>{ROUTINE_LABELS[k]}</Text>
            <TimeButton value={settings.routine[k]} onChange={(t) => void updateSettings({ routine: { ...settings.routine, [k]: t } })} />
          </View>
        ))}
      </Card>

      <SectionLabel>Reminders</SectionLabel>
      <Card>
        <FieldLabel>Snooze for</FieldLabel>
        <ChipRow>
          {[5, 10, 15, 30].map((m) => (
            <Chip key={m} label={`${m} min`} selected={settings.snoozeMinutes === m} onPress={() => void updateSettings({ snoozeMinutes: m })} />
          ))}
        </ChipRow>
        <FieldLabel>Remind again if not marked</FieldLabel>
        <ChipRow>
          {[0, 15, 30, 60].map((m) => (
            <Chip
              key={m}
              label={m === 0 ? 'Off' : `After ${m} min`}
              selected={settings.followUpMinutes === m}
              onPress={() => void updateSettings({ followUpMinutes: m })}
            />
          ))}
        </ChipRow>
        <FieldLabel>Count a dose as missed after</FieldLabel>
        <ChipRow>
          {[30, 60, 120, 240].map((m) => (
            <Chip
              key={m}
              label={m < 60 ? `${m} min` : `${m / 60} h`}
              selected={settings.missedAfterMinutes === m}
              onPress={() => void updateSettings({ missedAfterMinutes: m })}
            />
          ))}
        </ChipRow>
        <Button
          title="Send a test reminder"
          icon="notifications-outline"
          kind="secondary"
          small
          onPress={async () => {
            if (perm !== 'granted') return fixPermission();
            await sendTestReminder();
            Alert.alert('Sent', 'It will arrive in about 5 seconds. Lock the phone to see how it looks.');
          }}
        />
      </Card>

      <SectionLabel>Account</SectionLabel>
      <Card style={{ paddingVertical: 0 }}>
        <Row
          icon="cloud-outline"
          title="Account and sync"
          value={settings.authToken ? settings.accountEmail : 'Off'}
          onPress={() => router.push('/sync')}
        />
        <Row icon="archive-outline" title="Backup and restore" onPress={() => router.push('/backup')} />
        <Row icon="shield-checkmark-outline" title="Privacy" onPress={() => router.push('/privacy')} />
      </Card>

      <View style={{ alignItems: 'center', marginTop: space.xl }}>
        <Text style={type.small}>Medic {Constants.expoConfig?.version ?? ''}</Text>
        <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>
          {"A reminder tool, not medical advice. Follow your doctor's instructions."}
        </Text>
      </View>
    </Screen>
  );
}
