/* eslint-disable import/namespace -- AndroidImportance etc. are re-exported by expo-notifications; tsc checks them */
// Local notifications: setup, permission, rebuilding the schedule, and handling taps/actions.
// Everything works offline. The plan comes from src/domain/reminderPlan.ts.

import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import {
  listAppointments,
  clearOldSnoozes,
  getMedicine,
  getSettings,
  listLogs,
  listMedicines,
  listProfiles,
  listSnoozes,
  logDose,
  logDoses,
  snoozeDose,
  snoozeDoses,
} from '@/db/repo';
import { parseGroupReminderId, parseReminderId, planReminders, type PlannedReminder } from '@/domain/reminderPlan';
import { isAppointmentReminderId, planAppointmentReminders } from '@/domain/appointments';
import type { Medicine, Profile } from '@/domain/types';
import { addDays, formatTime12, parseSlot } from '@/domain/time';
import { doseLabel, foodLabel } from '@/ui/labels';

export const DOSE_CHANNEL = 'doses';
export const REFILL_CHANNEL = 'refills';
export const DOSE_CATEGORY = 'dose';

export const ACTION_TAKEN = 'TAKEN';
export const ACTION_SNOOZE = 'SNOOZE';
export const ACTION_SKIP = 'SKIP';

let configured = false;

/** Call once at startup. Safe to call again. */
export async function configureNotifications(): Promise<void> {
  if (configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(DOSE_CHANNEL, {
      name: 'Medicine reminders',
      description: 'Reminds you when a dose is due.',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 250, 400],
      lightColor: '#0F766E',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: false,
    });
    await Notifications.setNotificationChannelAsync(REFILL_CHANNEL, {
      name: 'Refill alerts',
      description: 'Tells you when a medicine is running low.',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  // The actions open the app so the choice is always saved, even if Android had stopped the app.
  await Notifications.setNotificationCategoryAsync(DOSE_CATEGORY, [
    { identifier: ACTION_TAKEN, buttonTitle: 'Taken', options: { opensAppToForeground: true } },
    { identifier: ACTION_SNOOZE, buttonTitle: 'Snooze', options: { opensAppToForeground: true } },
    { identifier: ACTION_SKIP, buttonTitle: 'Skip', options: { opensAppToForeground: true } },
  ]);
}

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function getPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<PermissionState> {
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Android 12+: exact alarms make reminders ring on the minute instead of "about" then. */
export async function getExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const r = await Notifications.getExactAlarmPermissionsAsync();
    return r.granted;
  } catch {
    return true;
  }
}

export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const r = await Notifications.requestExactAlarmPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

function contentFor(
  p: PlannedReminder,
  med: Medicine,
  profile: Profile | undefined,
  profileCount: number,
  medById: Map<string, Medicine>,
) {
  const who = profileCount > 1 && profile ? `${profile.name}: ` : '';
  const when = formatTime12(p.scheduledFor.slice(11));
  if (p.medicineIds && p.medicineIds.length > 1) {
    const names = p.medicineIds.map((id) => medById.get(id)?.name).filter((n): n is string => Boolean(n));
    const joined = names.join(', ');
    const body = joined.length > 120 ? `${joined.slice(0, 117)}…` : joined;
    const title =
      p.kind === 'followup'
        ? `${who}${when}: Did you take ${p.medicineIds.length} medicines?`
        : `${who}${when}: ${p.medicineIds.length} medicines`;
    return {
      title,
      body,
      data: { kind: p.kind, medicineIds: p.medicineIds, scheduledFor: p.scheduledFor, url: '/' },
      categoryIdentifier: DOSE_CATEGORY,
      sound: true,
    } satisfies Notifications.NotificationContentInput;
  }
  const food = med.food !== 'any' ? ` · ${foodLabel(med.food)}` : '';
  const strength = med.strength ? ` ${med.strength}` : '';
  const title =
    p.kind === 'followup'
      ? `${who}Did you take ${med.name}?`
      : p.kind === 'snooze'
        ? `${who}Reminder: ${med.name}${strength}`
        : `${who}Time for ${med.name}${strength}`;
  const body =
    p.kind === 'followup'
      ? `${doseLabel(med)} was due at ${when}. Tap Taken or Skip.`
      : `${doseLabel(med)} · ${when}${food}`;
  return {
    title,
    body,
    data: { kind: p.kind, medicineId: p.medicineId, scheduledFor: p.scheduledFor, url: '/' },
    categoryIdentifier: DOSE_CATEGORY,
    sound: true,
  } satisfies Notifications.NotificationContentInput;
}

let rebuilding: Promise<void> | null = null;
let rebuildAgain = false;

/**
 * Cancels every scheduled dose reminder and schedules exactly what the plan says.
 * Calls made while one is running are merged into one more run.
 */
export function rebuildReminders(): Promise<void> {
  if (rebuilding) {
    rebuildAgain = true;
    return rebuilding;
  }
  rebuilding = (async () => {
    try {
      do {
        rebuildAgain = false;
        await rebuildOnce();
      } while (rebuildAgain);
    } finally {
      rebuilding = null;
    }
  })();
  return rebuilding;
}

async function rebuildOnce(): Promise<void> {
  if ((await getPermission()) !== 'granted') return;
  await clearOldSnoozes();
  const [settings, profiles, meds, snoozes, appts] = await Promise.all([
    getSettings(),
    listProfiles(),
    listMedicines(),
    listSnoozes(),
    listAppointments(),
  ]);
  const logs = await listLogs(addDays(new Date(), -1).toISOString());
  const plan = planReminders(meds, profiles, logs, snoozes, settings, new Date()).slice(0, 48);

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of existing) {
    if (parseReminderId(n.identifier) || parseGroupReminderId(n.identifier) || isAppointmentReminderId(n.identifier)) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }

  // Clear reminders already in the tray for doses that have since been logged.
  const loggedKeys = new Set(logs.filter((l) => l.scheduledFor).map((l) => `${l.medicineId}|${l.scheduledFor}`));
  const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  for (const n of presented) {
    const r = parseReminderId(n.request.identifier);
    if (r && loggedKeys.has(`${r.medicineId}|${r.scheduledFor}`)) {
      await Notifications.dismissNotificationAsync(n.request.identifier).catch(() => undefined);
    }
  }

  const medById = new Map(meds.map((m) => [m.id, m]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  // Appointments first: there are few of them and they must not be cut by the cap.
  const apptById = new Map(appts.map((a) => [a.id, a]));
  const apptPlan = planAppointmentReminders(
    appts.filter((a) => profileById.has(a.profileId)),
    new Date(),
  ).slice(0, 10);
  for (const r of apptPlan) {
    const a = apptById.get(r.appointmentId);
    if (!a) continue;
    const who = profiles.length > 1 ? `${profileById.get(a.profileId)?.name ?? ''}: ` : '';
    const time = formatTime12(a.at.slice(11));
    const where = [a.doctor, a.place].filter(Boolean).join(', ');
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: {
          title: r.when === 'day' ? `${who}Tomorrow: ${a.title}` : `${who}${a.title} at ${time}`,
          body: `${r.when === 'day' ? `At ${time}` : 'In 2 hours'}${where ? ` · ${where}` : ''}`,
          data: { kind: 'appointment', url: `/appointment/edit?id=${a.id}` },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: DOSE_CHANNEL },
      });
    } catch (e) {
      console.warn('Could not schedule appointment reminder', r.id, e);
    }
  }
  for (const p of plan) {
    if (p.at.getTime() < Date.now() + 5000) continue;
    const med = medById.get(p.medicineId);
    if (!med) continue;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: contentFor(p, med, profileById.get(med.profileId), profiles.length, medById),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: p.at,
          channelId: DOSE_CHANNEL,
        },
      });
    } catch (e) {
      console.warn('Could not schedule reminder', p.id, e);
    }
  }
}

/** Shows a refill alert right away. */
export async function notifyLowStock(med: Medicine): Promise<void> {
  if ((await getPermission()) !== 'granted') return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Running low: ${med.name}`,
      body: `${med.stock ?? 0} ${med.doseUnit} left. Time to get a refill.`,
      data: { kind: 'refill', medicineId: med.id, url: `/medicine/${med.id}` },
    },
    trigger: null,
  });
}

/** Sends a test reminder in 5 seconds so the user can check sound and buttons. */
export async function sendTestReminder(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Test reminder',
      body: 'This is how your medicine reminders will look.',
      data: { kind: 'test' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: DOSE_CHANNEL,
    },
  });
}

const handled = new Set<string>();

/**
 * Handles a tap or an action button. Returns a route to open, if any.
 * The same response can arrive twice (listener + last response on cold start), so it is de-duplicated.
 */
export async function handleResponse(response: Notifications.NotificationResponse): Promise<string | null> {
  const req = response.notification.request;
  const dedupe = `${req.identifier}|${response.actionIdentifier}|${response.notification.date}`;
  if (handled.has(dedupe)) return null;
  handled.add(dedupe);

  const data = (req.content.data ?? {}) as {
    kind?: string;
    medicineId?: string;
    medicineIds?: string[];
    scheduledFor?: string;
    url?: string;
    emergencyPhone?: string;
  };
  if (data.kind === 'emergency') {
    if (response.actionIdentifier === ACTION_CALL_EMERGENCY && data.emergencyPhone) {
      void Linking.openURL(`tel:${data.emergencyPhone}`).catch(() => undefined);
      return typeof data.url === 'string' ? data.url : '/';
    }
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      return typeof data.url === 'string' ? data.url : '/';
    }
    return null;
  }

  const parsed = parseReminderId(req.identifier);
  const parsedGroup = parseGroupReminderId(req.identifier);
  const medicineId = parsed?.medicineId ?? data.medicineId;
  const medicineIds = Array.isArray(data.medicineIds) ? data.medicineIds : undefined;
  const scheduledFor = parsed?.scheduledFor ?? parsedGroup?.scheduledFor ?? data.scheduledFor;

  try {
    if (medicineIds && medicineIds.length > 0 && scheduledFor) {
      if (response.actionIdentifier === ACTION_TAKEN) {
        const r = await logDoses(
          medicineIds.map((id) => ({ medicineId: id, scheduledFor })),
          'taken',
        );
        for (const m of r.lowStock) await notifyLowStock(m);
      } else if (response.actionIdentifier === ACTION_SKIP) {
        await logDoses(
          medicineIds.map((id) => ({ medicineId: id, scheduledFor })),
          'skipped',
        );
      } else if (response.actionIdentifier === ACTION_SNOOZE) {
        const s = await getSettings();
        await snoozeDoses(medicineIds, scheduledFor, s.snoozeMinutes);
      }
    } else if (medicineId && scheduledFor) {
      const med = await getMedicine(medicineId);
      if (med && !med.deletedAt) {
        if (response.actionIdentifier === ACTION_TAKEN) {
          const r = await logDose(medicineId, scheduledFor, 'taken');
          if (r.lowStock) await notifyLowStock(r.lowStock);
        } else if (response.actionIdentifier === ACTION_SKIP) {
          await logDose(medicineId, scheduledFor, 'skipped');
        } else if (response.actionIdentifier === ACTION_SNOOZE) {
          const s = await getSettings();
          await snoozeDose(medicineId, scheduledFor, s.snoozeMinutes);
        }
      }
    }
  } finally {
    await Notifications.dismissNotificationAsync(req.identifier).catch(() => undefined);
    await rebuildReminders();
  }
  if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    return typeof data.url === 'string' ? data.url : '/';
  }
  return null;
}

/** Reminder time for a slot, for display. */
export function slotTime(scheduledFor: string): Date {
  return parseSlot(scheduledFor);
}

export const EMERGENCY_CHANNEL = 'emergency';
export const EMERGENCY_CATEGORY = 'emergency';
export const ACTION_CALL_EMERGENCY = 'CALL_EMERGENCY';
const EMERGENCY_ID = 'emergency-card';

/** Short emergency text for the lock screen. */
export function emergencyText(p: Profile, medicineNames: string[]): { title: string; body: string } {
  const uniqueNames: string[] = [];
  const seen = new Set<string>();
  for (const n of medicineNames) {
    const k = n.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    uniqueNames.push(n);
  }
  const parts: string[] = [];
  if (p.bloodGroup) parts.push(`Blood ${p.bloodGroup}`);
  parts.push(p.allergies.length ? `Allergic to: ${p.allergies.join(', ')}` : 'No known allergies');
  if (p.conditions.length) parts.push(`Conditions: ${p.conditions.join(', ')}`);
  if (uniqueNames.length) parts.push(`Takes: ${uniqueNames.join(', ')}`);
  if (p.emergencyPhone) parts.push(`Contact: ${p.emergencyName.trim() || 'call'} ${p.emergencyPhone}`);
  return { title: `Medical info: ${p.name}`, body: parts.join(' · ') };
}

/**
 * Shows the emergency card as an ongoing notification that stays on the lock screen (Android).
 * On iOS it is a normal notification. Reboots clear it; the app re-pins it on next open.
 */
export async function pinEmergencyCard(p: Profile, medicineNames: string[]): Promise<boolean> {
  if ((await getPermission()) !== 'granted') {
    if ((await requestPermission()) !== 'granted') return false;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(EMERGENCY_CHANNEL, {
      name: 'Emergency card',
      description: 'Keeps medical info visible on the lock screen.',
      importance: Notifications.AndroidImportance.LOW,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    });
  }
  if (p.emergencyPhone) {
    const contactLabel = p.emergencyName.trim() ? `Call ${p.emergencyName.trim()}` : 'Call emergency contact';
    await Notifications.setNotificationCategoryAsync(EMERGENCY_CATEGORY, [
      { identifier: ACTION_CALL_EMERGENCY, buttonTitle: contactLabel, options: { opensAppToForeground: true } },
    ]);
  }
  await Notifications.dismissNotificationAsync(EMERGENCY_ID).catch(() => undefined);
  const { title, body } = emergencyText(p, medicineNames);
  await Notifications.scheduleNotificationAsync({
    identifier: EMERGENCY_ID,
    content: {
      title,
      body,
      sticky: true,
      autoDismiss: false,
      sound: false,
      categoryIdentifier: p.emergencyPhone ? EMERGENCY_CATEGORY : undefined,
      data: { kind: 'emergency', url: `/emergency/${p.id}`, emergencyPhone: p.emergencyPhone || undefined },
    },
    trigger: Platform.OS === 'android' ? { channelId: EMERGENCY_CHANNEL } : null,
  });
  return true;
}

export async function unpinEmergencyCard(): Promise<void> {
  await Notifications.dismissNotificationAsync(EMERGENCY_ID).catch(() => undefined);
}

/** Puts the pinned card back if it was cleared (for example after a reboot). */
export async function restorePinnedCard(p: Profile | null, medicineNames: string[]): Promise<void> {
  if (!p) return;
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  if (shown.some((n) => n.request.identifier === EMERGENCY_ID)) return;
  await pinEmergencyCard(p, medicineNames).catch(() => undefined);
}
