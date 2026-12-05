// Checks a medicine form before saving. Returns a message per invalid field.

import type { Medicine } from './types';
import { daysBetween, isValidDateKey, isValidTime, parseDateKey } from './time';

export type MedicineDraft = Omit<Medicine, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

export function validateMedicine(d: MedicineDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.name.trim()) e.name = 'Enter the medicine name.';
  else if (d.name.trim().length > 60) e.name = 'Keep the name under 60 characters.';
  if (!(d.doseAmount > 0)) e.doseAmount = 'Dose must be more than 0.';
  if (!d.doseUnit.trim()) e.doseUnit = 'Choose a unit.';
  if (d.frequency !== 'as_needed') {
    if (d.times.length === 0) e.times = 'Add at least one time.';
    else if (d.times.some((t) => !isValidTime(t))) e.times = 'A time is not valid.';
    else if (d.times.length > 8) e.times = 'Up to 8 times a day.';
  }
  if (d.frequency === 'weekdays' && d.weekdays.length === 0) e.weekdays = 'Pick at least one day.';
  if (d.frequency === 'interval' && !(d.intervalDays >= 2 && d.intervalDays <= 30)) {
    e.intervalDays = 'Choose every 2 to 30 days.';
  }
  if (!isValidDateKey(d.startDate)) e.startDate = 'Start date is not valid.';
  if (d.endDate) {
    if (!isValidDateKey(d.endDate)) e.endDate = 'End date is not valid.';
    else if (isValidDateKey(d.startDate) && daysBetween(parseDateKey(d.startDate), parseDateKey(d.endDate)) < 0) {
      e.endDate = 'End date is before the start date.';
    }
  }
  if (d.stock != null && (d.stock < 0 || !Number.isFinite(d.stock))) e.stock = 'Stock cannot be negative.';
  if (d.refillAt != null && (d.refillAt < 0 || !Number.isFinite(d.refillAt))) e.refillAt = 'Refill level cannot be negative.';
  return e;
}
