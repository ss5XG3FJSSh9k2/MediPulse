import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import * as Notifications from 'expo-notifications';

import { getDb } from '@/db/db';
import { getProfile, getSettings, listMedicines, listProfiles } from '@/db/repo';
import { configureNotifications, handleResponse, rebuildReminders, restorePinnedCard } from '@/notify/reminders';
import { onDataChanged } from '@/state/events';
import { colors, type } from '@/ui/theme';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rebuildTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start-up: database, notification setup, first-run check.
  useEffect(() => {
    (async () => {
      try {
        await getDb();
        await configureNotifications();
        const [settings, profiles] = await Promise.all([getSettings(), listProfiles()]);
        setReady(true);
        if (!settings.onboarded || profiles.length === 0) {
          router.replace('/welcome');
        }
        void rebuildReminders();
        // Put a pinned lock-screen emergency card back (it is cleared by a reboot).
        if (settings.pinnedEmergencyProfileId) {
          const p = await getProfile(settings.pinnedEmergencyProfileId);
          if (p && !p.deletedAt) {
            const meds = (await listMedicines(p.id)).filter((m) => !m.paused).map((m) => m.name);
            void restorePinnedCard(p, meds);
          }
        }
        // A tap or button press that launched the app from a killed state.
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last) {
          const url = await handleResponse(last);
          await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
          if (url && url !== '/') router.push(url as never);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  // Taps and action buttons while the app is running or in the background.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleResponse(response).then((url) => {
        if (url && url !== '/') router.push(url as never);
      });
    });
    return () => sub.remove();
  }, []);

  // Any data change rebuilds the reminder schedule (debounced). So does coming back to the app.
  useEffect(() => {
    const schedule = () => {
      if (rebuildTimer.current) clearTimeout(rebuildTimer.current);
      rebuildTimer.current = setTimeout(() => void rebuildReminders(), 600);
    };
    const off = onDataChanged(schedule);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') schedule();
    });
    return () => {
      off();
      sub.remove();
      if (rebuildTimer.current) clearTimeout(rebuildTimer.current);
    };
  }, []);

  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={type.h2}>Medic could not start</Text>
        <Text style={[type.small, { textAlign: 'center', marginTop: 8 }]}>{error}</Text>
      </View>
    );
  }

  return (
    <KeyboardProvider>
      <SafeAreaProvider>
        <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="medicine/edit" options={{ title: 'Medicine', presentation: 'modal' }} />
        <Stack.Screen name="medicine/scan" options={{ title: 'Scan', presentation: 'fullScreenModal' }} />
        <Stack.Screen name="medicine/[id]" options={{ title: '' }} />
        <Stack.Screen name="profiles" options={{ title: 'People' }} />
        <Stack.Screen name="sync" options={{ title: 'Account and sync' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
        <Stack.Screen name="health/[id]" options={{ title: 'Health card' }} />
        <Stack.Screen name="emergency/[id]" options={{ title: 'Emergency card' }} />
        <Stack.Screen name="vitals/add" options={{ title: 'Log a reading', presentation: 'modal' }} />
        <Stack.Screen name="vitals/[kind]" options={{ title: 'Vitals' }} />
        <Stack.Screen name="vitals/scan" options={{ title: 'Scan the machine', presentation: 'fullScreenModal' }} />
        <Stack.Screen name="appointment/edit" options={{ title: 'Appointment', presentation: 'modal' }} />
        <Stack.Screen name="appointments" options={{ title: 'Appointments' }} />
        <Stack.Screen name="backup" options={{ title: 'Backup and restore' }} />
        <Stack.Screen name="records/index" options={{ title: 'Records' }} />
        <Stack.Screen name="records/add" options={{ title: 'Add a record', presentation: 'modal' }} />
        <Stack.Screen name="records/[id]" options={{ title: 'Record' }} />
      </Stack>
      {!ready ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      </SafeAreaProvider>
    </KeyboardProvider>
  );
}
