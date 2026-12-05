// Vitals log: blood pressure, blood sugar, weight, pulse, oxygen, temperature.
// Flags use common general ranges and only say "outside the usual range"; they are not a diagnosis.

export type VitalKind = 'bp' | 'sugar' | 'weight' | 'pulse' | 'spo2' | 'temp';
export type SugarContext = 'fasting' | 'after_meal' | 'random';
export type VitalFlag = 'normal' | 'borderline' | 'high' | 'low';

export interface Vital {
  id: string;
  profileId: string;
  kind: VitalKind;
  value1: number; // systolic, sugar mg/dL, kg, bpm, %, °F
  value2: number | null; // diastolic for BP
  context: SugarContext | ''; // for sugar
  takenAt: string; // ISO
  note: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface VitalMeta {
  kind: VitalKind;
  label: string;
  unit: string;
  icon: string; // Ionicons name
  min: number;
  max: number;
  step: number;
}

export const VITALS: VitalMeta[] = [
  { kind: 'bp', label: 'Blood pressure', unit: 'mmHg', icon: 'heart-outline', min: 50, max: 260, step: 1 },
  { kind: 'sugar', label: 'Blood sugar', unit: 'mg/dL', icon: 'water-outline', min: 20, max: 600, step: 1 },
  { kind: 'weight', label: 'Weight', unit: 'kg', icon: 'barbell-outline', min: 2, max: 300, step: 0.1 },
  { kind: 'pulse', label: 'Pulse', unit: 'bpm', icon: 'pulse-outline', min: 25, max: 250, step: 1 },
  { kind: 'spo2', label: 'Oxygen (SpO2)', unit: '%', icon: 'fitness-outline', min: 50, max: 100, step: 1 },
  { kind: 'temp', label: 'Temperature', unit: '°F', icon: 'thermometer-outline', min: 90, max: 110, step: 0.1 },
];

export function vitalMeta(kind: VitalKind): VitalMeta {
  return VITALS.find((v) => v.kind === kind) as VitalMeta;
}

export const SUGAR_CONTEXTS: { value: SugarContext; label: string }[] = [
  { value: 'fasting', label: 'Fasting' },
  { value: 'after_meal', label: '2 h after a meal' },
  { value: 'random', label: 'Random' },
];

/** Returns an error message, or null when the reading is plausible. */
export function validateVital(kind: VitalKind, value1: number, value2: number | null): string | null {
  const m = vitalMeta(kind);
  if (!Number.isFinite(value1)) return `Enter the ${m.label.toLowerCase()}.`;
  if (value1 < m.min || value1 > m.max) return `${m.label} should be between ${m.min} and ${m.max} ${m.unit}.`;
  if (kind === 'bp') {
    if (value2 == null || !Number.isFinite(value2)) return 'Enter both numbers, like 120 / 80.';
    if (value2 < 30 || value2 > 160) return 'The lower number should be between 30 and 160.';
    if (value2 >= value1) return 'The first number (systolic) should be higher than the second.';
  }
  return null;
}

export function classifyVital(v: Pick<Vital, 'kind' | 'value1' | 'value2' | 'context'>): VitalFlag {
  const a = v.value1;
  const b = v.value2 ?? 0;
  switch (v.kind) {
    case 'bp':
      if (a >= 140 || b >= 90) return 'high';
      if (a < 90 || b < 60) return 'low';
      if (a >= 130 || b >= 80) return 'borderline';
      return 'normal';
    case 'sugar':
      if (a < 70) return 'low';
      if (v.context === 'fasting') return a >= 126 ? 'high' : a >= 100 ? 'borderline' : 'normal';
      if (v.context === 'after_meal') return a >= 200 ? 'high' : a >= 140 ? 'borderline' : 'normal';
      return a >= 200 ? 'high' : a >= 140 ? 'borderline' : 'normal';
    case 'pulse':
      if (a > 100) return 'high';
      if (a < 50) return 'low';
      return 'normal';
    case 'spo2':
      if (a < 90) return 'low';
      if (a < 95) return 'borderline';
      return 'normal';
    case 'temp':
      if (a >= 100.4) return 'high';
      if (a >= 99.5) return 'borderline';
      if (a < 95) return 'low';
      return 'normal';
    case 'weight':
      return 'normal';
  }
}

export function formatVital(v: Pick<Vital, 'kind' | 'value1' | 'value2'>): string {
  const n = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  if (v.kind === 'bp') return `${n(v.value1)}/${n(v.value2 ?? 0)}`;
  return n(v.value1);
}

export const FLAG_LABEL: Record<VitalFlag, string> = {
  normal: 'In the usual range',
  borderline: 'A little outside',
  high: 'High',
  low: 'Low',
};

/** Simple stats for a series (newest first or any order). */
export function vitalStats(list: Vital[]): { count: number; avg1: number | null; avg2: number | null; min1: number | null; max1: number | null } {
  const live = list.filter((v) => !v.deletedAt);
  if (!live.length) return { count: 0, avg1: null, avg2: null, min1: null, max1: null };
  const s1 = live.reduce((t, v) => t + v.value1, 0);
  const withB = live.filter((v) => v.value2 != null);
  const s2 = withB.reduce((t, v) => t + (v.value2 as number), 0);
  const r = (x: number) => Math.round(x * 10) / 10;
  return {
    count: live.length,
    avg1: r(s1 / live.length),
    avg2: withB.length ? r(s2 / withB.length) : null,
    min1: Math.min(...live.map((v) => v.value1)),
    max1: Math.max(...live.map((v) => v.value1)),
  };
}
