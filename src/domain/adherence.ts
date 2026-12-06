// Adherence numbers for the History screen and the doctor report.

import type { DoseLog, Medicine, OccurrenceState } from './types';
import { indexLogs, occurrencesBetween, occurrenceState } from './schedule';
import { addDays, dateKey, startOfDay } from './time';

export interface DayStats {
  date: string; // YYYY-MM-DD
  scheduled: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number; // upcoming or due (today only)
}

export interface MedicineStats {
  medicineId: string;
  scheduled: number;
  taken: number;
  skipped: number;
  missed: number;
  percent: number | null; // taken / (scheduled - pending), null if nothing counted yet
}

export interface AdherenceReport {
  days: DayStats[]; // oldest first
  byMedicine: MedicineStats[];
  totals: MedicineStats & { medicineId: '' };
  streakDays: number; // consecutive full days with every dose taken, ending yesterday or today
}

function emptyDay(date: string): DayStats {
  return { date, scheduled: 0, taken: 0, skipped: 0, missed: 0, pending: 0 };
}

function percent(taken: number, counted: number): number | null {
  return counted > 0 ? Math.round((taken / counted) * 100) : null;
}

/** Adherence over the last `days` days ending today (inclusive). */
export function adherence(
  meds: Medicine[],
  logs: DoseLog[],
  now: Date,
  days: number,
  missedAfterMinutes: number,
): AdherenceReport {
  const from = startOfDay(addDays(now, -(days - 1)));
  const to = new Date(now.getTime());
  to.setHours(23, 59, 59, 999);
  // Include paused / ended medicines for the past: history should not vanish when paused.
  const visible = meds.filter((m) => !m.deletedAt).map((m) => ({ ...m, paused: false }));
  const occ = occurrencesBetween(visible, from, to, logs);
  const byKey = indexLogs(logs);

  const dayMap = new Map<string, DayStats>();
  for (let i = 0; i < days; i++) {
    const k = dateKey(addDays(from, i));
    dayMap.set(k, emptyDay(k));
  }
  const medMap = new Map<string, MedicineStats>();
  const bump = (state: OccurrenceState, d: DayStats, m: MedicineStats) => {
    d.scheduled++;
    m.scheduled++;
    if (state === 'taken') {
      d.taken++;
      m.taken++;
    } else if (state === 'skipped') {
      d.skipped++;
      m.skipped++;
    } else if (state === 'missed') {
      d.missed++;
      m.missed++;
    } else {
      d.pending++;
    }
  };

  for (const o of occ) {
    const state = occurrenceState(o, byKey.get(o.key), now, missedAfterMinutes);
    const d = dayMap.get(o.scheduledFor.slice(0, 10));
    if (!d) continue;
    let m = medMap.get(o.medicineId);
    if (!m) {
      m = { medicineId: o.medicineId, scheduled: 0, taken: 0, skipped: 0, missed: 0, percent: null };
      medMap.set(o.medicineId, m);
    }
    bump(state, d, m);
  }

  const byMedicine = [...medMap.values()].map((m) => {
    const pending = m.scheduled - m.taken - m.skipped - m.missed;
    return { ...m, percent: percent(m.taken, m.scheduled - pending) };
  });

  const dayList = [...dayMap.values()];
  const t = dayList.reduce(
    (acc, d) => {
      acc.scheduled += d.scheduled;
      acc.taken += d.taken;
      acc.skipped += d.skipped;
      acc.missed += d.missed;
      acc.pending += d.pending;
      return acc;
    },
    { scheduled: 0, taken: 0, skipped: 0, missed: 0, pending: 0 },
  );

  // Streak: walk back from today; today counts only if it is already complete.
  let streak = 0;
  for (let i = dayList.length - 1; i >= 0; i--) {
    const d = dayList[i];
    const isToday = i === dayList.length - 1;
    if (d.scheduled === 0) continue; // nothing due that day: neither breaks nor extends the streak
    if (isToday && d.pending > 0) continue;
    if (d.taken === d.scheduled) streak++;
    else break;
  }

  return {
    days: dayList,
    byMedicine,
    totals: {
      medicineId: '',
      scheduled: t.scheduled,
      taken: t.taken,
      skipped: t.skipped,
      missed: t.missed,
      percent: percent(t.taken, t.scheduled - t.pending),
    },
    streakDays: streak,
  };
}
