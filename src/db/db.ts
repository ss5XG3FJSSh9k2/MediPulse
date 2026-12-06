// SQLite database: schema, migrations and a shared connection.
// Rows use soft deletes (deleted_at) and updated_at so they can sync later.

import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    relation TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#0F766E',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS medicines (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL,
    name TEXT NOT NULL,
    form TEXT NOT NULL,
    dose_amount REAL NOT NULL,
    dose_unit TEXT NOT NULL,
    strength TEXT NOT NULL DEFAULT '',
    food TEXT NOT NULL DEFAULT 'any',
    notes TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL,
    frequency TEXT NOT NULL,
    times TEXT NOT NULL DEFAULT '[]',
    weekdays TEXT NOT NULL DEFAULT '[]',
    interval_days INTEGER NOT NULL DEFAULT 2,
    start_date TEXT NOT NULL,
    end_date TEXT,
    stock REAL,
    refill_at REAL,
    paused INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_medicines_profile ON medicines(profile_id);
  CREATE TABLE IF NOT EXISTS dose_logs (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    scheduled_for TEXT,
    status TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_logs_slot ON dose_logs(medicine_id, scheduled_for) WHERE scheduled_for IS NOT NULL AND deleted_at IS NULL;
  CREATE INDEX IF NOT EXISTS idx_logs_logged ON dose_logs(logged_at);
  CREATE TABLE IF NOT EXISTS snoozes (
    medicine_id TEXT NOT NULL,
    scheduled_for TEXT NOT NULL,
    until TEXT NOT NULL,
    PRIMARY KEY (medicine_id, scheduled_for)
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // v2: health card per person (CareHub)
  `
  ALTER TABLE profiles ADD COLUMN birth_date TEXT;
  ALTER TABLE profiles ADD COLUMN blood_group TEXT NOT NULL DEFAULT '';
  ALTER TABLE profiles ADD COLUMN allergies TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE profiles ADD COLUMN conditions TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE profiles ADD COLUMN doctor_name TEXT NOT NULL DEFAULT '';
  ALTER TABLE profiles ADD COLUMN doctor_phone TEXT NOT NULL DEFAULT '';
  ALTER TABLE profiles ADD COLUMN emergency_name TEXT NOT NULL DEFAULT '';
  ALTER TABLE profiles ADD COLUMN emergency_phone TEXT NOT NULL DEFAULT '';
  ALTER TABLE profiles ADD COLUMN health_notes TEXT NOT NULL DEFAULT '';
  `,
  // v3: vitals log and doctor appointments
  `
  CREATE TABLE IF NOT EXISTS vitals (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    value1 REAL NOT NULL,
    value2 REAL,
    context TEXT NOT NULL DEFAULT '',
    taken_at TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_vitals_profile ON vitals(profile_id, kind, taken_at);
  CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL,
    title TEXT NOT NULL,
    doctor TEXT NOT NULL DEFAULT '',
    place TEXT NOT NULL DEFAULT '',
    at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_appts_profile ON appointments(profile_id, at);
  `,
  // v4: health records (photos / PDFs kept in the app's folder)
  `
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    vital_id TEXT,
    appointment_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_records_profile ON records(profile_id, date);
  CREATE INDEX IF NOT EXISTS idx_records_vital ON records(vital_id);
  `,
  // v5: several emergency contacts per person
  `
  ALTER TABLE profiles ADD COLUMN emergency_contacts TEXT NOT NULL DEFAULT '[]';
  UPDATE profiles
    SET emergency_contacts = json_array(json_object('name', emergency_name, 'phone', emergency_phone, 'relation', ''))
    WHERE trim(emergency_name) != '' OR trim(emergency_phone) != '';
  `,
];

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version++;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('medic.db');
      await migrate(db);
      return db;
    })();
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}
