// Loads what a screen needs and reloads it whenever data changes or the screen gets focus.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { onDataChanged } from './events';
import { getSettings, listAppointments, listLogs, listMedicines, listProfiles } from '@/db/repo';
import type { Appointment } from '@/domain/appointments';
import type { DoseLog, Medicine, Profile, Settings } from '@/domain/types';
import { addDays, startOfDay } from '@/domain/time';

export interface AppData {
  settings: Settings;
  profiles: Profile[];
  profile: Profile | null; // the active profile
  medicines: Medicine[]; // of the active profile
  logs: DoseLog[]; // of the active profile, last `days` days
  appointments: Appointment[]; // of the active profile
  now: Date;
}

export function useAppData(days = 2): { data: AppData | null; reload: () => void; error: string | null } {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [settings, profiles] = await Promise.all([getSettings(), listProfiles()]);
      const profile = profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0] ?? null;
      const [medicines, logs, appointments] = profile
        ? await Promise.all([
            listMedicines(profile.id),
            listLogs(startOfDay(addDays(new Date(), -(days - 1))).toISOString(), profile.id),
            listAppointments(profile.id),
          ])
        : [[], [], []];
      if (alive.current) {
        setData({ settings, profiles, profile, medicines, logs, appointments, now: new Date() });
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e));
    }
  }, [days]);

  useEffect(() => {
    alive.current = true;
    const off = onDataChanged(() => {
      void load();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void load();
    });
    // Keep "due" / "missed" states fresh while the screen is open.
    const timer = setInterval(() => {
      if (alive.current) setData((d) => (d ? { ...d, now: new Date() } : d));
    }, 60_000);
    return () => {
      alive.current = false;
      off();
      sub.remove();
      clearInterval(timer);
    };
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data, reload: () => void load(), error };
}
