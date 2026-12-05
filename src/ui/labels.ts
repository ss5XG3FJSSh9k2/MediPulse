// User-facing words for enums.

import type { FoodInstruction, Frequency, Medicine, MedicineForm, OccurrenceState } from '@/domain/types';
import type { VitalFlag } from '@/domain/vitals';
import { colors } from './theme';

export const FORMS: { value: MedicineForm; label: string; unit: string }[] = [
  { value: 'tablet', label: 'Tablet', unit: 'tablet' },
  { value: 'capsule', label: 'Capsule', unit: 'capsule' },
  { value: 'syrup', label: 'Syrup', unit: 'ml' },
  { value: 'drops', label: 'Drops', unit: 'drop' },
  { value: 'injection', label: 'Injection', unit: 'ml' },
  { value: 'inhaler', label: 'Inhaler', unit: 'puff' },
  { value: 'cream', label: 'Cream', unit: 'application' },
  { value: 'other', label: 'Other', unit: 'dose' },
];

export const UNITS = ['tablet', 'capsule', 'ml', 'mg', 'drop', 'puff', 'unit', 'application', 'dose'];

export const FOODS: { value: FoodInstruction; label: string }[] = [
  { value: 'any', label: 'Any time' },
  { value: 'before_food', label: 'Before food' },
  { value: 'after_food', label: 'After food' },
  { value: 'with_food', label: 'With food' },
];

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Some days' },
  { value: 'interval', label: 'Every few days' },
  { value: 'as_needed', label: 'When needed' },
];

export function foodLabel(f: FoodInstruction): string {
  return FOODS.find((x) => x.value === f)?.label ?? '';
}

export function formLabel(f: MedicineForm): string {
  return FORMS.find((x) => x.value === f)?.label ?? 'Other';
}

function plural(unit: string, n: number): string {
  if (n === 1) return unit;
  if (['ml', 'mg'].includes(unit)) return unit;
  return `${unit}s`;
}

/** "1 tablet", "2 puffs", "5 ml" */
export function doseLabel(m: Pick<Medicine, 'doseAmount' | 'doseUnit'>): string {
  const n = Number.isInteger(m.doseAmount) ? String(m.doseAmount) : String(Math.round(m.doseAmount * 100) / 100);
  return `${n} ${plural(m.doseUnit, m.doseAmount)}`;
}

export function stockLabel(m: Pick<Medicine, 'stock' | 'doseUnit'>): string {
  if (m.stock == null) return '';
  const n = Math.round(m.stock * 100) / 100;
  return `${n} ${plural(m.doseUnit, n)} left`;
}

export const STATE_LABEL: Record<OccurrenceState, string> = {
  upcoming: 'Upcoming',
  due: 'Due now',
  taken: 'Taken',
  skipped: 'Skipped',
  missed: 'Missed',
};

export const FLAG_COLORS: Record<VitalFlag, { fg: string; bg: string }> = {
  normal: { fg: colors.taken, bg: colors.takenSoft },
  borderline: { fg: colors.due, bg: colors.dueSoft },
  high: { fg: colors.missed, bg: colors.missedSoft },
  low: { fg: colors.missed, bg: colors.missedSoft },
};
