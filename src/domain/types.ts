import { DEFAULT_ROUTINE, type Routine } from './routine';

// Core types shared by the app, the database and the sync client.
// Times are local wall-clock times ("HH:MM"); dates are local "YYYY-MM-DD".

export type MedicineForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'drops'
  | 'injection'
  | 'inhaler'
  | 'cream'
  | 'other';

export type FoodInstruction = 'before_food' | 'after_food' | 'with_food' | 'any';

export type Frequency = 'daily' | 'weekdays' | 'interval' | 'as_needed';

export type DoseStatus = 'taken' | 'skipped';

export interface EmergencyContact {
  name: string;
  phone: string;
  relation: string;
}

/** Health card details kept per person (from the CareHub idea). All optional. */
export interface HealthInfo {
  birthDate: string | null; // YYYY-MM-DD
  bloodGroup: string; // "", "A+", "O-", ...
  allergies: string[]; // ["Penicillin", "Peanuts"]
  conditions: string[]; // ["Type 2 diabetes", "Asthma"]
  doctorName: string;
  doctorPhone: string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyContacts: EmergencyContact[];
  healthNotes: string;
}

export const EMPTY_HEALTH: HealthInfo = {
  birthDate: null,
  bloodGroup: '',
  allergies: [],
  conditions: [],
  doctorName: '',
  doctorPhone: '',
  emergencyName: '',
  emergencyPhone: '',
  emergencyContacts: [],
  healthNotes: '',
};

export interface Profile extends HealthInfo {
  id: string;
  name: string;
  relation: string; // "Me", "Mother", ...
  color: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Medicine {
  id: string;
  profileId: string;
  name: string;
  form: MedicineForm;
  doseAmount: number; // e.g. 1 (tablet), 5 (ml)
  doseUnit: string; // "tablet", "ml", "mg", "puff", ...
  strength: string; // free text, e.g. "500 mg"
  food: FoodInstruction;
  notes: string;
  color: string;
  frequency: Frequency;
  times: string[]; // ["08:00", "20:00"], sorted; empty for as_needed
  weekdays: number[]; // 1 = Monday ... 7 = Sunday (only for 'weekdays')
  intervalDays: number; // only for 'interval' (2 = every other day)
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD inclusive, null = ongoing
  stock: number | null; // units left, null = not tracked
  refillAt: number | null; // warn when stock <= refillAt
  paused: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DoseLog {
  id: string;
  profileId: string;
  medicineId: string;
  scheduledFor: string | null; // "YYYY-MM-DDTHH:MM" local, null for as-needed doses
  status: DoseStatus;
  loggedAt: string; // ISO timestamp
  note: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type MedicineSort = 'name' | 'time' | 'low_stock';

export interface Settings {
  activeProfileId: string | null;
  snoozeMinutes: number;
  followUpMinutes: number; // 0 = off
  missedAfterMinutes: number;
  serverUrl: string;
  authToken: string;
  accountEmail: string;
  lastSyncAt: string | null;
  onboarded: boolean;
  pinnedEmergencyProfileId: string | null;
  emergencyPromptDismissals: number;
  medicineSort: MedicineSort;
  lastMedicineForm: MedicineForm;
  lastMedicineFood: FoodInstruction;
  routine: Routine;
}

export const DEFAULT_SETTINGS: Settings = {
  activeProfileId: null,
  snoozeMinutes: 10,
  followUpMinutes: 30,
  missedAfterMinutes: 60,
  serverUrl: '',
  authToken: '',
  accountEmail: '',
  lastSyncAt: null,
  onboarded: false,
  pinnedEmergencyProfileId: null,
  emergencyPromptDismissals: 0,
  medicineSort: 'name',
  lastMedicineForm: 'tablet',
  lastMedicineFood: 'any',
  routine: DEFAULT_ROUTINE,
};

/** One scheduled dose on the timeline (computed, not stored). */
export interface DoseOccurrence {
  key: string; // `${medicineId}@${scheduledFor}`
  medicineId: string;
  profileId: string;
  scheduledFor: string; // "YYYY-MM-DDTHH:MM"
  at: Date;
}

export type OccurrenceState = 'upcoming' | 'due' | 'taken' | 'skipped' | 'missed';
