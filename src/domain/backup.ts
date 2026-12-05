// Backup file format and its validation. Restoring merges rows (newest updatedAt wins), never wipes.

import type { DoseLog, Medicine, Profile } from './types';
import type { Vital } from './vitals';
import type { Appointment } from './appointments';

export const BACKUP_APP = 'medic';
export const BACKUP_VERSION = 1;

export interface BackupData {
  profiles: Profile[];
  medicines: Medicine[];
  doseLogs: DoseLog[];
  vitals: Vital[];
  appointments: Appointment[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

export function makeBackup(data: BackupData, now: Date): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hasId = (r: Record<string, unknown>) => isStr(r.id) && r.id.length >= 8 && r.id.length <= 64;
const hasStamp = (r: Record<string, unknown>) => isStr(r.updatedAt) && !Number.isNaN(Date.parse(r.updatedAt));

type Check = (r: Record<string, unknown>) => boolean;

const CHECKS: Record<keyof BackupData, Check> = {
  profiles: (r) => hasId(r) && hasStamp(r) && isStr(r.name) && isStr(r.createdAt),
  medicines: (r) =>
    hasId(r) && hasStamp(r) && isStr(r.profileId) && isStr(r.name) && isNum(r.doseAmount) && isStr(r.frequency) &&
    Array.isArray(r.times) && isStr(r.startDate) && isStr(r.createdAt),
  doseLogs: (r) =>
    hasId(r) && hasStamp(r) && isStr(r.profileId) && isStr(r.medicineId) && (r.status === 'taken' || r.status === 'skipped') &&
    isStr(r.loggedAt),
  vitals: (r) => hasId(r) && hasStamp(r) && isStr(r.profileId) && isStr(r.kind) && isNum(r.value1) && isStr(r.takenAt),
  appointments: (r) => hasId(r) && hasStamp(r) && isStr(r.profileId) && isStr(r.title) && isStr(r.at) && isStr(r.createdAt),
};

export type ParseResult =
  | { ok: true; data: BackupData; skipped: number; exportedAt: string }
  | { ok: false; error: string };

/** Parses and checks a backup file's text. Bad rows are skipped and counted, not fatal. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not a Medic backup (not valid JSON).' };
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) {
    return { ok: false, error: 'This file is not a Medic backup.' };
  }
  if (!isNum(raw.version) || raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of Medic. Update the app first.' };
  }
  const data = {} as BackupData;
  let skipped = 0;
  for (const key of Object.keys(CHECKS) as (keyof BackupData)[]) {
    const list = raw.data[key];
    const rows = Array.isArray(list) ? list : [];
    const good = rows.filter((r) => isObj(r) && CHECKS[key](r));
    skipped += rows.length - good.length;
    (data as unknown as Record<string, unknown[]>)[key] = good;
  }
  // Rows whose person is not in the file can't be shown: drop them.
  const people = new Set(data.profiles.map((p) => p.id));
  const meds = new Set(data.medicines.map((m) => m.id));
  const before = data.medicines.length + data.doseLogs.length + data.vitals.length + data.appointments.length;
  data.medicines = data.medicines.filter((m) => people.has(m.profileId));
  data.doseLogs = data.doseLogs.filter((l) => people.has(l.profileId) && meds.has(l.medicineId));
  data.vitals = data.vitals.filter((v) => people.has(v.profileId));
  data.appointments = data.appointments.filter((a) => people.has(a.profileId));
  skipped += before - (data.medicines.length + data.doseLogs.length + data.vitals.length + data.appointments.length);
  if (data.profiles.length === 0) return { ok: false, error: 'The backup has no people in it.' };
  return { ok: true, data, skipped, exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '' };
}
