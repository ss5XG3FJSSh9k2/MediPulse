// Decides which local notifications should exist right now.
// The notifications layer cancels everything and schedules exactly this plan,
// so the plan is always rebuilt from the database (no drift).

import type { DoseLog, Medicine, Profile, Settings } from './types';
import { indexLogs, occurrencesBetween, occurrenceKey } from './schedule';
import { addMinutes, parseSlot } from './time';

export interface Snooze {
  medicineId: string;
  scheduledFor: string;
  until: string; // ISO
}

export type PlannedKind = 'dose' | 'followup' | 'snooze';

export interface PlannedReminder {
  id: string; // stable notification identifier
  kind: PlannedKind;
  at: Date;
  medicineId: string;
  medicineIds?: string[]; // set when >1 medicines of the same profile share this slot
  profileId: string;
  scheduledFor: string;
}

/** iOS keeps at most 64 pending local notifications; stay well under it. */
export const MAX_PENDING = 60;
/** How far ahead doses are scheduled. Rebuilt whenever the app opens or data changes. */
export const WINDOW_HOURS = 72;

export function reminderId(kind: PlannedKind, medicineId: string, scheduledFor: string): string {
  return `${kind}|${medicineId}|${scheduledFor}`;
}

export function groupReminderId(kind: PlannedKind, profileId: string, scheduledFor: string): string {
  return `group|${kind}|${profileId}|${scheduledFor}`;
}

export function planReminders(
  meds: Medicine[],
  profiles: Profile[],
  logs: DoseLog[],
  snoozes: Snooze[],
  settings: Pick<Settings, 'followUpMinutes'>,
  now: Date,
): PlannedReminder[] {
  const liveProfiles = new Set(profiles.filter((p) => !p.deletedAt).map((p) => p.id));
  const active = meds.filter((m) => !m.deletedAt && !m.paused && liveProfiles.has(m.profileId));
  const end = addMinutes(now, WINDOW_HOURS * 60);
  // Look back far enough that a follow-up for a dose due a little earlier still fires.
  const lookBack = addMinutes(now, -Math.max(settings.followUpMinutes, 0) - 1);
  const occ = occurrencesBetween(active, lookBack, end, logs);
  const logged = indexLogs(logs);
  const snoozed = new Map(snoozes.map((s) => [occurrenceKey(s.medicineId, s.scheduledFor), s]));

  const plan: PlannedReminder[] = [];
  for (const o of occ) {
    if (logged.has(o.key)) continue;
    const base = { medicineId: o.medicineId, profileId: o.profileId, scheduledFor: o.scheduledFor };
    const sn = snoozed.get(o.key);
    if (sn) {
      const until = new Date(sn.until);
      if (until > now) plan.push({ ...base, id: reminderId('snooze', o.medicineId, o.scheduledFor), kind: 'snooze', at: until });
      continue; // a snoozed dose gets no other reminders
    }
    if (o.at > now) {
      plan.push({ ...base, id: reminderId('dose', o.medicineId, o.scheduledFor), kind: 'dose', at: o.at });
    }
    if (settings.followUpMinutes > 0) {
      const f = addMinutes(o.at, settings.followUpMinutes);
      if (f > now) plan.push({ ...base, id: reminderId('followup', o.medicineId, o.scheduledFor), kind: 'followup', at: f });
    }
  }

  // Snoozes for doses outside the window (e.g. snoozed after the follow-up lookback).
  for (const s of snoozes) {
    const key = occurrenceKey(s.medicineId, s.scheduledFor);
    if (logged.has(key)) continue;
    const id = reminderId('snooze', s.medicineId, s.scheduledFor);
    if (plan.some((p) => p.id === id)) continue;
    const med = active.find((m) => m.id === s.medicineId);
    const until = new Date(s.until);
    if (!med || until <= now) continue;
    plan.push({ id, kind: 'snooze', at: until, medicineId: s.medicineId, profileId: med.profileId, scheduledFor: s.scheduledFor });
  }

  // Group reminders of the same person, kind, slot and trigger time into one notification.
  const grouped = new Map<string, PlannedReminder[]>();
  for (const r of plan) {
    const gk = `${r.profileId}|${r.kind}|${r.scheduledFor}|${r.at.getTime()}`;
    const list = grouped.get(gk);
    if (list) list.push(r);
    else grouped.set(gk, [r]);
  }
  const merged: PlannedReminder[] = [];
  for (const list of grouped.values()) {
    if (list.length === 1) {
      merged.push(list[0]);
    } else {
      const first = list[0];
      merged.push({
        id: groupReminderId(first.kind, first.profileId, first.scheduledFor),
        kind: first.kind,
        at: first.at,
        medicineId: first.medicineId,
        medicineIds: list.map((x) => x.medicineId),
        profileId: first.profileId,
        scheduledFor: first.scheduledFor,
      });
    }
  }

  merged.sort((a, b) => a.at.getTime() - b.at.getTime());
  return merged.slice(0, MAX_PENDING);
}

/** Parses a single-dose notification identifier back into its parts. */
export function parseReminderId(id: string): { kind: PlannedKind; medicineId: string; scheduledFor: string } | null {
  const parts = id.split('|');
  if (parts.length !== 3) return null;
  const [kind, medicineId, scheduledFor] = parts;
  if (kind !== 'dose' && kind !== 'followup' && kind !== 'snooze') return null;
  if (Number.isNaN(parseSlot(scheduledFor).getTime())) return null;
  return { kind, medicineId, scheduledFor };
}

/** Parses a grouped-dose notification identifier back into its parts. */
export function parseGroupReminderId(id: string): { kind: PlannedKind; profileId: string; scheduledFor: string } | null {
  const parts = id.split('|');
  if (parts.length !== 4 || parts[0] !== 'group') return null;
  const [, kind, profileId, scheduledFor] = parts;
  if (kind !== 'dose' && kind !== 'followup' && kind !== 'snooze') return null;
  if (Number.isNaN(parseSlot(scheduledFor).getTime())) return null;
  return { kind, profileId, scheduledFor };
}
