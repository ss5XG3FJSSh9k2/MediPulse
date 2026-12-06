// Turns medicines into dose occurrences and works out each dose's state.
// Pure TypeScript: no React Native imports, so it is unit-tested with node.

import type { DoseLog, DoseOccurrence, Medicine, OccurrenceState } from './types';
import {
  addDays,
  addMinutes,
  dateKey,
  daysBetween,
  isoWeekday,
  parseDateKey,
  parseSlot,
  startOfDay,
} from './time';

export function occurrenceKey(medicineId: string, scheduledFor: string): string {
  return `${medicineId}@${scheduledFor}`;
}

/** Does this medicine have doses on the given local day? */
export function isScheduledOn(med: Medicine, day: Date): boolean {
  if (med.deletedAt || med.paused) return false;
  if (med.frequency === 'as_needed') return false;
  if (med.times.length === 0) return false;

  const start = parseDateKey(med.startDate);
  if (daysBetween(start, day) < 0) return false;
  if (med.endDate && daysBetween(day, parseDateKey(med.endDate)) < 0) return false;

  switch (med.frequency) {
    case 'daily':
      return true;
    case 'weekdays':
      return med.weekdays.includes(isoWeekday(day));
    case 'interval': {
      const every = Math.max(1, Math.floor(med.intervalDays || 1));
      return daysBetween(start, day) % every === 0;
    }
    default:
      return false;
  }
}

/** All dose occurrences between `from` and `to` (both inclusive), sorted by time.
 * Occurrences before a medicine's `createdAt` are excluded unless a dose log exists for them. */
export function occurrencesBetween(
  meds: Medicine[],
  from: Date,
  to: Date,
  logs: DoseLog[] = [],
): DoseOccurrence[] {
  const out: DoseOccurrence[] = [];
  const logged = logs.length > 0 ? indexLogs(logs) : null;
  const firstDay = startOfDay(from);
  const span = daysBetween(firstDay, to);
  for (let i = 0; i <= span; i++) {
    const day = addDays(firstDay, i);
    const key = dateKey(day);
    for (const med of meds) {
      if (!isScheduledOn(med, day)) continue;
      const createdMs = med.createdAt ? new Date(med.createdAt).getTime() : 0;
      const minMs = Number.isFinite(createdMs) ? createdMs : 0;
      for (const t of med.times) {
        const scheduledFor = `${key}T${t}`;
        const at = parseSlot(scheduledFor);
        if (at < from || at > to) continue;
        const occKey = occurrenceKey(med.id, scheduledFor);
        if (at.getTime() < minMs && !(logged && logged.has(occKey))) continue;
        out.push({
          key: occKey,
          medicineId: med.id,
          profileId: med.profileId,
          scheduledFor,
          at,
        });
      }
    }
  }
  out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.medicineId.localeCompare(b.medicineId));
  return out;
}

/** Occurrences for one whole local day. */
export function occurrencesOnDay(meds: Medicine[], day: Date, logs: DoseLog[] = []): DoseOccurrence[] {
  const s = startOfDay(day);
  const e = new Date(s.getTime());
  e.setHours(23, 59, 59, 999);
  return occurrencesBetween(meds, s, e, logs);
}

export function indexLogs(logs: DoseLog[]): Map<string, DoseLog> {
  const map = new Map<string, DoseLog>();
  for (const l of logs) {
    if (l.deletedAt || !l.scheduledFor) continue;
    map.set(occurrenceKey(l.medicineId, l.scheduledFor), l);
  }
  return map;
}

/**
 * State of one occurrence at time `now`.
 * due: from 0 min before until `missedAfterMinutes` after the scheduled time.
 */
export function occurrenceState(
  occ: DoseOccurrence,
  log: DoseLog | undefined,
  now: Date,
  missedAfterMinutes: number,
): OccurrenceState {
  if (log) return log.status;
  if (now < occ.at) return 'upcoming';
  if (now <= addMinutes(occ.at, missedAfterMinutes)) return 'due';
  return 'missed';
}

/** Human summary of a medicine's schedule, e.g. "Every day at 8:00 AM, 8:00 PM". */
export function scheduleSummary(med: Medicine, formatTime: (t: string) => string): string {
  const times = med.times.map(formatTime).join(', ');
  switch (med.frequency) {
    case 'daily':
      return `Every day at ${times}`;
    case 'weekdays': {
      const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const days = [...med.weekdays].sort().map((d) => names[d - 1]).join(', ');
      return `${days} at ${times}`;
    }
    case 'interval':
      return med.intervalDays === 2
        ? `Every other day at ${times}`
        : `Every ${med.intervalDays} days at ${times}`;
    case 'as_needed':
      return 'Only when needed';
  }
}

/** Is the medicine's course finished (end date in the past)? */
export function isCourseOver(med: Medicine, today: Date): boolean {
  return !!med.endDate && daysBetween(parseDateKey(med.endDate), today) > 0;
}

/** Days of stock left at the current schedule, or null if not tracked / as-needed. */
export function daysOfStockLeft(med: Medicine): number | null {
  if (med.stock == null || med.frequency === 'as_needed' || med.doseAmount <= 0) return null;
  const perDose = med.doseAmount;
  let dosesPerDay = med.times.length;
  if (med.frequency === 'weekdays') dosesPerDay = (med.times.length * med.weekdays.length) / 7;
  if (med.frequency === 'interval') dosesPerDay = med.times.length / Math.max(1, med.intervalDays);
  if (dosesPerDay <= 0) return null;
  return Math.floor(med.stock / (perDose * dosesPerDay));
}

export function daysLeftText(days: number): string {
  if (days < 1) return 'less than a day left';
  if (days === 1) return 'about 1 day';
  return `about ${days} days`;
}

export function isLowStock(med: Medicine): boolean {
  return med.stock != null && med.refillAt != null && med.stock <= med.refillAt;
}

export interface TimeSlotGroup<T extends { occ: DoseOccurrence; state: OccurrenceState }> {
  scheduledFor: string;
  time: string;
  at: Date;
  state: OccurrenceState;
  items: T[];
}

/** Groups open (upcoming/due/missed) dose items by their scheduled time slot, preserving order. */
export function groupOpenByTime<T extends { occ: DoseOccurrence; state: OccurrenceState }>(
  items: T[],
): TimeSlotGroup<T>[] {
  const groups: TimeSlotGroup<T>[] = [];
  const bySlot = new Map<string, TimeSlotGroup<T>>();
  for (const item of items) {
    const slot = item.occ.scheduledFor;
    let g = bySlot.get(slot);
    if (!g) {
      g = {
        scheduledFor: slot,
        time: slot.slice(11),
        at: item.occ.at,
        state: item.state,
        items: [],
      };
      bySlot.set(slot, g);
      groups.push(g);
    }
    g.items.push(item);
    if (item.state === 'due') g.state = 'due';
    else if (item.state === 'missed' && g.state === 'upcoming') g.state = 'missed';
  }
  return groups;
}
