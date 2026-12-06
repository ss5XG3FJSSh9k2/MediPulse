// All reads and writes go through here. Every write emits a data-changed event.

import { getDb } from './db';
import { newId } from '@/domain/id';
import type { DoseLog, DoseStatus, EmergencyContact, HealthInfo, Medicine, Profile, Settings } from '@/domain/types';
import { DEFAULT_SETTINGS, EMPTY_HEALTH } from '@/domain/types';
import type { MedicineDraft } from '@/domain/validate';
import type { Snooze } from '@/domain/reminderPlan';
import { nowIso, sortTimes } from '@/domain/time';
import { validRoutine } from '@/domain/routine';
import type { Vital } from '@/domain/vitals';
import type { Appointment } from '@/domain/appointments';
import type { HealthRecord } from '@/domain/records';
import { emitDataChanged } from '@/state/events';

/* ---------------- row mapping ---------------- */

type ProfileRow = {
  id: string; name: string; relation: string; color: string;
  created_at: string; updated_at: string; deleted_at: string | null;
  birth_date: string | null; blood_group: string; allergies: string; conditions: string;
  doctor_name: string; doctor_phone: string; emergency_name: string; emergency_phone: string;
  emergency_contacts: string; health_notes: string;
};
type MedicineRow = {
  id: string; profile_id: string; name: string; form: string; dose_amount: number; dose_unit: string;
  strength: string; food: string; notes: string; color: string; frequency: string; times: string;
  weekdays: string; interval_days: number; start_date: string; end_date: string | null;
  stock: number | null; refill_at: number | null; paused: number;
  created_at: string; updated_at: string; deleted_at: string | null;
};
type LogRow = {
  id: string; profile_id: string; medicine_id: string; scheduled_for: string | null; status: string;
  logged_at: string; note: string; updated_at: string; deleted_at: string | null;
};

function parseJsonArray<T>(s: string): T[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

export function toProfile(r: ProfileRow): Profile {
  const emergencyName = r.emergency_name ?? '';
  const emergencyPhone = r.emergency_phone ?? '';
  const parsedContacts = parseJsonArray<EmergencyContact>(r.emergency_contacts ?? '[]');
  const emergencyContacts =
    parsedContacts.length > 0
      ? parsedContacts
      : emergencyName.trim() || emergencyPhone.trim()
        ? [{ name: emergencyName, phone: emergencyPhone, relation: '' }]
        : [];
  return {
    id: r.id, name: r.name, relation: r.relation, color: r.color,
    createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
    birthDate: r.birth_date ?? null,
    bloodGroup: r.blood_group ?? '',
    allergies: parseJsonArray<string>(r.allergies ?? '[]'),
    conditions: parseJsonArray<string>(r.conditions ?? '[]'),
    doctorName: r.doctor_name ?? '',
    doctorPhone: r.doctor_phone ?? '',
    emergencyName,
    emergencyPhone,
    emergencyContacts,
    healthNotes: r.health_notes ?? '',
  };
}

function healthParams(h: HealthInfo): (string | null)[] {
  const t = (v: string | null | undefined) => (v ?? '').trim();
  const list = (v: unknown[] | null | undefined) => JSON.stringify(Array.isArray(v) ? v : []);
  const contacts = Array.isArray(h.emergencyContacts) ? h.emergencyContacts.slice(0, 5) : [];
  const primaryName = contacts[0]?.name ?? h.emergencyName;
  const primaryPhone = contacts[0]?.phone ?? h.emergencyPhone;
  return [
    h.birthDate ?? null, t(h.bloodGroup), list(h.allergies), list(h.conditions),
    t(h.doctorName), t(h.doctorPhone), t(primaryName), t(primaryPhone), list(contacts), t(h.healthNotes),
  ];
}

const HEALTH_COLS = 'birth_date, blood_group, allergies, conditions, doctor_name, doctor_phone, emergency_name, emergency_phone, emergency_contacts, health_notes';

export function toMedicine(r: MedicineRow): Medicine {
  return {
    id: r.id,
    profileId: r.profile_id,
    name: r.name,
    form: r.form as Medicine['form'],
    doseAmount: r.dose_amount,
    doseUnit: r.dose_unit,
    strength: r.strength,
    food: r.food as Medicine['food'],
    notes: r.notes,
    color: r.color,
    frequency: r.frequency as Medicine['frequency'],
    times: parseJsonArray<string>(r.times),
    weekdays: parseJsonArray<number>(r.weekdays),
    intervalDays: r.interval_days,
    startDate: r.start_date,
    endDate: r.end_date,
    stock: r.stock,
    refillAt: r.refill_at,
    paused: r.paused === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  };
}

export function toLog(r: LogRow): DoseLog {
  return {
    id: r.id, profileId: r.profile_id, medicineId: r.medicine_id, scheduledFor: r.scheduled_for,
    status: r.status as DoseStatus, loggedAt: r.logged_at, note: r.note,
    updatedAt: r.updated_at, deletedAt: r.deleted_at,
  };
}

/* ---------------- settings ---------------- */

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (!(key in s)) continue;
    try {
      (s as unknown as Record<string, unknown>)[key] = JSON.parse(value);
    } catch {
      // ignore a corrupt value, keep the default
    }
  }
  s.routine = validRoutine(s.routine);
  return s;
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const [key, value] of Object.entries(patch)) {
      await db.runAsync(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key,
        JSON.stringify(value ?? null),
      );
    }
  });
  emitDataChanged();
  return getSettings();
}

/* ---------------- profiles ---------------- */

export async function listProfiles(): Promise<Profile[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ProfileRow>(
    'SELECT * FROM profiles WHERE deleted_at IS NULL ORDER BY created_at',
  );
  return rows.map(toProfile);
}

export async function createProfile(name: string, relation: string, color: string): Promise<Profile> {
  const db = await getDb();
  const now = nowIso();
  const p: Profile = { ...EMPTY_HEALTH, id: newId(), name: name.trim(), relation: relation.trim(), color, createdAt: now, updatedAt: now, deletedAt: null };
  await db.runAsync(
    'INSERT INTO profiles (id, name, relation, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    p.id, p.name, p.relation, p.color, p.createdAt, p.updatedAt,
  );
  emitDataChanged();
  return p;
}

/** Saves the health card of one person. */
export async function updateHealth(id: string, h: HealthInfo): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE profiles SET birth_date = ?, blood_group = ?, allergies = ?, conditions = ?, doctor_name = ?, doctor_phone = ?,
       emergency_name = ?, emergency_phone = ?, emergency_contacts = ?, health_notes = ?, updated_at = ? WHERE id = ?`,
    ...healthParams(h), nowIso(), id,
  );
  emitDataChanged();
}

export async function getProfile(id: string): Promise<Profile | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<ProfileRow>('SELECT * FROM profiles WHERE id = ?', id);
  return r ? toProfile(r) : null;
}

export async function updateProfile(id: string, patch: Pick<Profile, 'name' | 'relation' | 'color'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE profiles SET name = ?, relation = ?, color = ?, updated_at = ? WHERE id = ?',
    patch.name.trim(), patch.relation.trim(), patch.color, nowIso(), id,
  );
  emitDataChanged();
}

/** Soft-deletes a profile and everything that belongs to it. */
export async function deleteProfile(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE profiles SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
    await db.runAsync('UPDATE medicines SET deleted_at = ?, updated_at = ? WHERE profile_id = ? AND deleted_at IS NULL', now, now, id);
    await db.runAsync('UPDATE dose_logs SET deleted_at = ?, updated_at = ? WHERE profile_id = ? AND deleted_at IS NULL', now, now, id);
    await db.runAsync('UPDATE vitals SET deleted_at = ?, updated_at = ? WHERE profile_id = ? AND deleted_at IS NULL', now, now, id);
    await db.runAsync('UPDATE appointments SET deleted_at = ?, updated_at = ? WHERE profile_id = ? AND deleted_at IS NULL', now, now, id);
    await db.runAsync('UPDATE records SET deleted_at = ?, updated_at = ? WHERE profile_id = ? AND deleted_at IS NULL', now, now, id);
    await db.runAsync('DELETE FROM snoozes WHERE medicine_id IN (SELECT id FROM medicines WHERE profile_id = ?)', id);
  });
  emitDataChanged();
}

/* ---------------- medicines ---------------- */

export async function listMedicines(profileId?: string): Promise<Medicine[]> {
  const db = await getDb();
  const rows = profileId
    ? await db.getAllAsync<MedicineRow>(
        'SELECT * FROM medicines WHERE deleted_at IS NULL AND profile_id = ? ORDER BY paused, name COLLATE NOCASE',
        profileId,
      )
    : await db.getAllAsync<MedicineRow>(
        'SELECT * FROM medicines WHERE deleted_at IS NULL ORDER BY paused, name COLLATE NOCASE',
      );
  return rows.map(toMedicine);
}

/** Past medicine names across all people (including deleted), most recent first. */
export async function listAllMedicineNames(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string }>('SELECT name FROM medicines ORDER BY updated_at DESC');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    const n = r.name.trim();
    const k = n.toLowerCase();
    if (!n || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

export async function getMedicine(id: string): Promise<Medicine | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<MedicineRow>('SELECT * FROM medicines WHERE id = ?', id);
  return r ? toMedicine(r) : null;
}

function medicineParams(m: Medicine): (string | number | null)[] {
  return [
    m.profileId, m.name.trim(), m.form, m.doseAmount, m.doseUnit.trim(), m.strength.trim(), m.food,
    m.notes.trim(), m.color, m.frequency, JSON.stringify(sortTimes(m.times)), JSON.stringify([...m.weekdays].sort()),
    m.intervalDays, m.startDate, m.endDate, m.stock, m.refillAt, m.paused ? 1 : 0, m.updatedAt,
  ];
}

export async function createMedicine(draft: MedicineDraft): Promise<Medicine> {
  const db = await getDb();
  const now = nowIso();
  const m: Medicine = { ...draft, id: newId(), createdAt: now, updatedAt: now, deletedAt: null };
  await db.runAsync(
    `INSERT INTO medicines (profile_id, name, form, dose_amount, dose_unit, strength, food, notes, color, frequency,
      times, weekdays, interval_days, start_date, end_date, stock, refill_at, paused, updated_at, id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ...medicineParams(m), m.id, m.createdAt,
  );
  emitDataChanged();
  return m;
}

export async function updateMedicine(id: string, draft: MedicineDraft): Promise<void> {
  const db = await getDb();
  const existing = await getMedicine(id);
  if (!existing) throw new Error('Medicine not found');
  const m: Medicine = { ...existing, ...draft, id, updatedAt: nowIso() };
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE medicines SET profile_id = ?, name = ?, form = ?, dose_amount = ?, dose_unit = ?, strength = ?, food = ?,
        notes = ?, color = ?, frequency = ?, times = ?, weekdays = ?, interval_days = ?, start_date = ?, end_date = ?,
        stock = ?, refill_at = ?, paused = ?, updated_at = ? WHERE id = ?`,
      ...medicineParams(m), id,
    );
    // A changed schedule makes old snoozes meaningless.
    await db.runAsync('DELETE FROM snoozes WHERE medicine_id = ?', id);
  });
  emitDataChanged();
}

export async function setMedicinePaused(id: string, paused: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE medicines SET paused = ?, updated_at = ? WHERE id = ?', paused ? 1 : 0, nowIso(), id);
  if (paused) await db.runAsync('DELETE FROM snoozes WHERE medicine_id = ?', id);
  emitDataChanged();
}

export async function setMedicineStock(id: string, stock: number | null): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE medicines SET stock = ?, updated_at = ? WHERE id = ?', stock, nowIso(), id);
  emitDataChanged();
}

export async function deleteMedicine(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE medicines SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
    await db.runAsync('DELETE FROM snoozes WHERE medicine_id = ?', id);
  });
  emitDataChanged();
}

/* ---------------- dose logs ---------------- */

export async function listLogs(fromIso: string, profileId?: string): Promise<DoseLog[]> {
  const db = await getDb();
  // scheduled_for is local "YYYY-MM-DDTHH:MM"; logged_at is ISO. Compare on the date prefix for both.
  const day = fromIso.slice(0, 10);
  const rows = profileId
    ? await db.getAllAsync<LogRow>(
        `SELECT * FROM dose_logs WHERE deleted_at IS NULL AND profile_id = ?
         AND (scheduled_for >= ? OR (scheduled_for IS NULL AND logged_at >= ?)) ORDER BY logged_at`,
        profileId, day, fromIso,
      )
    : await db.getAllAsync<LogRow>(
        `SELECT * FROM dose_logs WHERE deleted_at IS NULL
         AND (scheduled_for >= ? OR (scheduled_for IS NULL AND logged_at >= ?)) ORDER BY logged_at`,
        day, fromIso,
      );
  return rows.map(toLog);
}

export interface LogResult {
  log: DoseLog;
  lowStock: Medicine | null; // set when this dose took the stock to the refill level
}

type SQLiteDb = Awaited<ReturnType<typeof getDb>>;

async function logOneInTx(
  db: SQLiteDb,
  medicineId: string,
  scheduledFor: string | null,
  status: DoseStatus,
  now: string,
): Promise<LogResult> {
  const row = await db.getFirstAsync<MedicineRow>('SELECT * FROM medicines WHERE id = ?', medicineId);
  if (!row) throw new Error('Medicine not found');
  const med = toMedicine(row);
  let lowStock: Medicine | null = null;
  const log: DoseLog = {
    id: newId(), profileId: med.profileId, medicineId, scheduledFor, status,
    loggedAt: now, note: '', updatedAt: now, deletedAt: null,
  };
  if (scheduledFor) {
    const prev = await db.getFirstAsync<LogRow>(
      'SELECT * FROM dose_logs WHERE medicine_id = ? AND scheduled_for = ? AND deleted_at IS NULL',
      medicineId, scheduledFor,
    );
    if (prev) {
      if (prev.status === 'taken' && med.stock != null) med.stock += med.doseAmount;
      await db.runAsync('UPDATE dose_logs SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, prev.id);
    }
    await db.runAsync('DELETE FROM snoozes WHERE medicine_id = ? AND scheduled_for = ?', medicineId, scheduledFor);
  }
  await db.runAsync(
    `INSERT INTO dose_logs (id, profile_id, medicine_id, scheduled_for, status, logged_at, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    log.id, log.profileId, log.medicineId, log.scheduledFor, log.status, log.loggedAt, log.note, log.updatedAt,
  );
  if (med.stock != null) {
    const stored = row.stock ?? med.stock;
    const base = med.stock;
    const after = status === 'taken' ? Math.max(0, base - med.doseAmount) : base;
    if (after !== stored) {
      await db.runAsync('UPDATE medicines SET stock = ?, updated_at = ? WHERE id = ?', after, now, medicineId);
    }
    if (status === 'taken' && med.refillAt != null && after <= med.refillAt && stored > med.refillAt) {
      lowStock = { ...med, stock: after };
    }
  }
  return { log, lowStock };
}

/**
 * Marks a scheduled dose taken or skipped (or logs an as-needed dose when scheduledFor is null).
 * Taking a dose subtracts it from the stock.
 */
export async function logDose(
  medicineId: string,
  scheduledFor: string | null,
  status: DoseStatus,
): Promise<LogResult> {
  const db = await getDb();
  const now = nowIso();
  let result!: LogResult;
  await db.withTransactionAsync(async () => {
    result = await logOneInTx(db, medicineId, scheduledFor, status, now);
  });
  emitDataChanged();
  return result;
}

/** Logs several scheduled doses in one transaction and emits data-changed once. */
export async function logDoses(
  items: { medicineId: string; scheduledFor: string | null }[],
  status: DoseStatus,
): Promise<{ logs: DoseLog[]; lowStock: Medicine[] }> {
  const db = await getDb();
  const now = nowIso();
  const logs: DoseLog[] = [];
  const lowStock: Medicine[] = [];
  await db.withTransactionAsync(async () => {
    for (const item of items) {
      const r = await logOneInTx(db, item.medicineId, item.scheduledFor, status, now);
      logs.push(r.log);
      if (r.lowStock) lowStock.push(r.lowStock);
    }
  });
  emitDataChanged();
  return { logs, lowStock };
}

async function undoOneInTx(db: SQLiteDb, logId: string, now: string): Promise<void> {
  const row = await db.getFirstAsync<LogRow>('SELECT * FROM dose_logs WHERE id = ?', logId);
  if (!row || row.deleted_at) return;
  await db.runAsync('UPDATE dose_logs SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, logId);
  if (row.status === 'taken') {
    await db.runAsync(
      'UPDATE medicines SET stock = stock + dose_amount, updated_at = ? WHERE id = ? AND stock IS NOT NULL',
      now, row.medicine_id,
    );
  }
}

/** Undo a logged dose: removes the log and gives the stock back if it was taken. */
export async function undoDose(logId: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    await undoOneInTx(db, logId, now);
  });
  emitDataChanged();
}

/** Undo several logged doses in one transaction. */
export async function undoDoses(logIds: string[]): Promise<void> {
  if (logIds.length === 0) return;
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    for (const id of logIds) {
      await undoOneInTx(db, id, now);
    }
  });
  emitDataChanged();
}

/* ---------------- snoozes ---------------- */

export async function listSnoozes(): Promise<Snooze[]> {
  const db = await getDb();
  return db.getAllAsync<Snooze>('SELECT medicine_id AS medicineId, scheduled_for AS scheduledFor, until FROM snoozes');
}

export async function snoozeDose(medicineId: string, scheduledFor: string, minutes: number): Promise<Date> {
  const db = await getDb();
  const until = new Date(Date.now() + minutes * 60_000);
  await db.runAsync(
    `INSERT INTO snoozes (medicine_id, scheduled_for, until) VALUES (?, ?, ?)
     ON CONFLICT(medicine_id, scheduled_for) DO UPDATE SET until = excluded.until`,
    medicineId, scheduledFor, until.toISOString(),
  );
  emitDataChanged();
  return until;
}

export async function snoozeDoses(medicineIds: string[], scheduledFor: string, minutes: number): Promise<Date> {
  const db = await getDb();
  const until = new Date(Date.now() + minutes * 60_000);
  const iso = until.toISOString();
  await db.withTransactionAsync(async () => {
    for (const medicineId of medicineIds) {
      await db.runAsync(
        `INSERT INTO snoozes (medicine_id, scheduled_for, until) VALUES (?, ?, ?)
         ON CONFLICT(medicine_id, scheduled_for) DO UPDATE SET until = excluded.until`,
        medicineId, scheduledFor, iso,
      );
    }
  });
  emitDataChanged();
  return until;
}

export async function clearOldSnoozes(): Promise<void> {
  const db = await getDb();
  const cutoff = new Date(Date.now() - 24 * 3600_000).toISOString();
  await db.runAsync('DELETE FROM snoozes WHERE until < ?', cutoff);
}

/* ---------------- sync helpers ---------------- */

export interface ChangeSet {
  profiles: Profile[];
  medicines: Medicine[];
  doseLogs: DoseLog[];
  vitals?: Vital[];
  appointments?: Appointment[];
}

/** Every row (including soft-deleted ones) changed after `sinceIso` (or all rows when null). */
export async function changesSince(sinceIso: string | null): Promise<ChangeSet> {
  const db = await getDb();
  const since = sinceIso ?? '';
  const [p, m, l, v, a] = await Promise.all([
    db.getAllAsync<ProfileRow>('SELECT * FROM profiles WHERE updated_at > ?', since),
    db.getAllAsync<MedicineRow>('SELECT * FROM medicines WHERE updated_at > ?', since),
    db.getAllAsync<LogRow>('SELECT * FROM dose_logs WHERE updated_at > ?', since),
    db.getAllAsync<VitalRow>('SELECT * FROM vitals WHERE updated_at > ?', since),
    db.getAllAsync<AppointmentRow>('SELECT * FROM appointments WHERE updated_at > ?', since),
  ]);
  return {
    profiles: p.map(toProfile),
    medicines: m.map(toMedicine),
    doseLogs: l.map(toLog),
    vitals: v.map(toVital),
    appointments: a.map(toAppointment),
  };
}

/** Applies rows from the server. Last write wins on updatedAt. */
export async function applyServerChanges(c: ChangeSet): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const p of c.profiles) {
      let contacts: EmergencyContact[];
      if (Array.isArray(p.emergencyContacts)) {
        contacts = p.emergencyContacts.slice(0, 5);
      } else {
        // Server or backup does not know emergencyContacts yet: keep the phone's own list
        // and only update its first contact if emergencyName/emergencyPhone changed.
        const existing = await db.getFirstAsync<Pick<ProfileRow, 'emergency_name' | 'emergency_phone' | 'emergency_contacts'>>(
          'SELECT emergency_name, emergency_phone, emergency_contacts FROM profiles WHERE id = ?',
          p.id,
        );
        const existingList = existing ? parseJsonArray<EmergencyContact>(existing.emergency_contacts ?? '[]') : [];
        const incomingName = (p.emergencyName ?? '').trim();
        const incomingPhone = (p.emergencyPhone ?? '').trim();
        if (existingList.length > 0) {
          const changed =
            incomingName !== (existing?.emergency_name ?? '').trim() ||
            incomingPhone !== (existing?.emergency_phone ?? '').trim();
          if (changed && (incomingName || incomingPhone)) {
            contacts = [{ ...existingList[0], name: incomingName, phone: incomingPhone }, ...existingList.slice(1)];
          } else {
            contacts = existingList;
          }
        } else if (incomingName || incomingPhone) {
          contacts = [{ name: incomingName, phone: incomingPhone, relation: '' }];
        } else {
          contacts = [];
        }
      }
      const h: HealthInfo = {
        ...EMPTY_HEALTH,
        ...p,
        allergies: p.allergies ?? [],
        conditions: p.conditions ?? [],
        emergencyContacts: contacts,
        emergencyName: contacts[0]?.name ?? p.emergencyName ?? '',
        emergencyPhone: contacts[0]?.phone ?? p.emergencyPhone ?? '',
      };
      await db.runAsync(
        `INSERT INTO profiles (id, name, relation, color, created_at, updated_at, deleted_at, ${HEALTH_COLS})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, relation = excluded.relation, color = excluded.color,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
           birth_date = excluded.birth_date, blood_group = excluded.blood_group, allergies = excluded.allergies,
           conditions = excluded.conditions, doctor_name = excluded.doctor_name, doctor_phone = excluded.doctor_phone,
           emergency_name = excluded.emergency_name, emergency_phone = excluded.emergency_phone,
           emergency_contacts = excluded.emergency_contacts, health_notes = excluded.health_notes
         WHERE excluded.updated_at > profiles.updated_at`,
        p.id, p.name, p.relation, p.color, p.createdAt, p.updatedAt, p.deletedAt, ...healthParams(h),
      );
    }
    for (const m of c.medicines) {
      await db.runAsync(
        `INSERT INTO medicines (profile_id, name, form, dose_amount, dose_unit, strength, food, notes, color, frequency,
          times, weekdays, interval_days, start_date, end_date, stock, refill_at, paused, updated_at, id, created_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET profile_id = excluded.profile_id, name = excluded.name, form = excluded.form,
           dose_amount = excluded.dose_amount, dose_unit = excluded.dose_unit, strength = excluded.strength,
           food = excluded.food, notes = excluded.notes, color = excluded.color, frequency = excluded.frequency,
           times = excluded.times, weekdays = excluded.weekdays, interval_days = excluded.interval_days,
           start_date = excluded.start_date, end_date = excluded.end_date, stock = excluded.stock,
           refill_at = excluded.refill_at, paused = excluded.paused, updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE excluded.updated_at > medicines.updated_at`,
        ...medicineParams(m), m.id, m.createdAt, m.deletedAt,
      );
    }
    for (const l of c.doseLogs) {
      // Two devices can log the same dose slot with different ids: keep the newest one.
      if (l.scheduledFor && !l.deletedAt) {
        const clash = await db.getFirstAsync<LogRow>(
          'SELECT * FROM dose_logs WHERE medicine_id = ? AND scheduled_for = ? AND deleted_at IS NULL AND id <> ?',
          l.medicineId, l.scheduledFor, l.id,
        );
        if (clash) {
          if (clash.updated_at >= l.updatedAt) continue;
          await db.runAsync('UPDATE dose_logs SET deleted_at = ?, updated_at = ? WHERE id = ?', l.updatedAt, l.updatedAt, clash.id);
        }
      }
      await db.runAsync(
        `INSERT INTO dose_logs (id, profile_id, medicine_id, scheduled_for, status, logged_at, note, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, note = excluded.note,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
         WHERE excluded.updated_at > dose_logs.updated_at`,
        l.id, l.profileId, l.medicineId, l.scheduledFor, l.status, l.loggedAt, l.note, l.updatedAt, l.deletedAt,
      );
    }
    for (const v of c.vitals ?? []) {
      await db.runAsync(
        `INSERT INTO vitals (id, profile_id, kind, value1, value2, context, taken_at, note, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, value1 = excluded.value1, value2 = excluded.value2,
           context = excluded.context, taken_at = excluded.taken_at, note = excluded.note,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
         WHERE excluded.updated_at > vitals.updated_at`,
        v.id, v.profileId, v.kind, v.value1, v.value2 ?? null, v.context ?? '', v.takenAt, v.note ?? '', v.updatedAt, v.deletedAt ?? null,
      );
    }
    for (const a of c.appointments ?? []) {
      await db.runAsync(
        `INSERT INTO appointments (id, profile_id, title, doctor, place, at, notes, done, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET profile_id = excluded.profile_id, title = excluded.title, doctor = excluded.doctor,
           place = excluded.place, at = excluded.at, notes = excluded.notes, done = excluded.done,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
         WHERE excluded.updated_at > appointments.updated_at`,
        a.id, a.profileId, a.title, a.doctor ?? '', a.place ?? '', a.at, a.notes ?? '', a.done ? 1 : 0, a.createdAt, a.updatedAt,
        a.deletedAt ?? null,
      );
    }
  });
  emitDataChanged();
}

/* ---------------- vitals ---------------- */

type VitalRow = {
  id: string; profile_id: string; kind: string; value1: number; value2: number | null; context: string;
  taken_at: string; note: string; updated_at: string; deleted_at: string | null;
};

export function toVital(r: VitalRow): Vital {
  return {
    id: r.id, profileId: r.profile_id, kind: r.kind as Vital['kind'], value1: r.value1, value2: r.value2,
    context: (r.context ?? '') as Vital['context'], takenAt: r.taken_at, note: r.note ?? '',
    updatedAt: r.updated_at, deletedAt: r.deleted_at,
  };
}

export async function listVitals(profileId: string, fromIso?: string): Promise<Vital[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<VitalRow>(
    'SELECT * FROM vitals WHERE deleted_at IS NULL AND profile_id = ? AND taken_at >= ? ORDER BY taken_at DESC',
    profileId, fromIso ?? '',
  );
  return rows.map(toVital);
}

export async function addVital(v: Omit<Vital, 'id' | 'updatedAt' | 'deletedAt'>): Promise<Vital> {
  const db = await getDb();
  const full: Vital = { ...v, id: newId(), updatedAt: nowIso(), deletedAt: null };
  await db.runAsync(
    `INSERT INTO vitals (id, profile_id, kind, value1, value2, context, taken_at, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    full.id, full.profileId, full.kind, full.value1, full.value2, full.context, full.takenAt, full.note.trim(), full.updatedAt,
  );
  emitDataChanged();
  return full;
}

export async function deleteVital(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.runAsync('UPDATE vitals SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  emitDataChanged();
}

/* ---------------- appointments ---------------- */

type AppointmentRow = {
  id: string; profile_id: string; title: string; doctor: string; place: string; at: string; notes: string;
  done: number; created_at: string; updated_at: string; deleted_at: string | null;
};

export function toAppointment(r: AppointmentRow): Appointment {
  return {
    id: r.id, profileId: r.profile_id, title: r.title, doctor: r.doctor, place: r.place, at: r.at, notes: r.notes,
    done: r.done === 1, createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
  };
}

export async function listAppointments(profileId?: string): Promise<Appointment[]> {
  const db = await getDb();
  const rows = profileId
    ? await db.getAllAsync<AppointmentRow>('SELECT * FROM appointments WHERE deleted_at IS NULL AND profile_id = ? ORDER BY at', profileId)
    : await db.getAllAsync<AppointmentRow>('SELECT * FROM appointments WHERE deleted_at IS NULL ORDER BY at');
  return rows.map(toAppointment);
}

export async function getAppointment(id: string): Promise<Appointment | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<AppointmentRow>('SELECT * FROM appointments WHERE id = ?', id);
  return r ? toAppointment(r) : null;
}

export type AppointmentDraft = Pick<Appointment, 'profileId' | 'title' | 'doctor' | 'place' | 'at' | 'notes'>;

export async function saveAppointment(id: string | null, d: AppointmentDraft): Promise<string> {
  const db = await getDb();
  const now = nowIso();
  if (id) {
    await db.runAsync(
      'UPDATE appointments SET profile_id = ?, title = ?, doctor = ?, place = ?, at = ?, notes = ?, updated_at = ? WHERE id = ?',
      d.profileId, d.title.trim(), d.doctor.trim(), d.place.trim(), d.at, d.notes.trim(), now, id,
    );
  } else {
    id = newId();
    await db.runAsync(
      `INSERT INTO appointments (id, profile_id, title, doctor, place, at, notes, done, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      id, d.profileId, d.title.trim(), d.doctor.trim(), d.place.trim(), d.at, d.notes.trim(), now, now,
    );
  }
  emitDataChanged();
  return id;
}

export async function setAppointmentDone(id: string, done: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE appointments SET done = ?, updated_at = ? WHERE id = ?', done ? 1 : 0, nowIso(), id);
  emitDataChanged();
}

export async function deleteAppointment(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.runAsync('UPDATE appointments SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  emitDataChanged();
}

/* ---------------- records (photos / PDFs) ---------------- */

type RecordRow = {
  id: string; profile_id: string; kind: string; title: string; date: string; file_name: string; mime: string;
  vital_id: string | null; appointment_id: string | null; notes: string; created_at: string; updated_at: string;
  deleted_at: string | null;
};

function toRecord(r: RecordRow): HealthRecord {
  return {
    id: r.id, profileId: r.profile_id, kind: r.kind as HealthRecord['kind'], title: r.title, date: r.date,
    fileName: r.file_name, mime: r.mime, vitalId: r.vital_id, appointmentId: r.appointment_id, notes: r.notes,
    createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
  };
}

export async function listRecords(profileId: string): Promise<HealthRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RecordRow>(
    'SELECT * FROM records WHERE deleted_at IS NULL AND profile_id = ? ORDER BY date DESC, created_at DESC',
    profileId,
  );
  return rows.map(toRecord);
}

export async function getRecord(id: string): Promise<HealthRecord | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<RecordRow>('SELECT * FROM records WHERE id = ?', id);
  return r ? toRecord(r) : null;
}

/** Photos linked to vitals, by vital id. */
export async function recordsByVital(profileId: string): Promise<Map<string, HealthRecord>> {
  const db = await getDb();
  const rows = await db.getAllAsync<RecordRow>(
    'SELECT * FROM records WHERE deleted_at IS NULL AND profile_id = ? AND vital_id IS NOT NULL',
    profileId,
  );
  return new Map(rows.map((r) => [r.vital_id as string, toRecord(r)]));
}

export async function addRecord(r: Omit<HealthRecord, 'createdAt' | 'updatedAt' | 'deletedAt'>): Promise<HealthRecord> {
  const db = await getDb();
  const now = nowIso();
  const full: HealthRecord = { ...r, createdAt: now, updatedAt: now, deletedAt: null };
  await db.runAsync(
    `INSERT INTO records (id, profile_id, kind, title, date, file_name, mime, vital_id, appointment_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    full.id, full.profileId, full.kind, full.title.trim(), full.date, full.fileName, full.mime, full.vitalId,
    full.appointmentId, full.notes.trim(), now, now,
  );
  emitDataChanged();
  return full;
}

export async function updateRecord(id: string, patch: Pick<HealthRecord, 'kind' | 'title' | 'date' | 'notes'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE records SET kind = ?, title = ?, date = ?, notes = ?, updated_at = ? WHERE id = ?',
    patch.kind, patch.title.trim(), patch.date, patch.notes.trim(), nowIso(), id,
  );
  emitDataChanged();
}

export async function deleteRecordRow(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.runAsync('UPDATE records SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  emitDataChanged();
}
