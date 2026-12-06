// Checks forms before saving. Returns a message per invalid field.

import type { Medicine } from './types';
import { daysBetween, isValidDateKey, isValidTime, parseDateKey } from './time';
import { ageFrom } from './health';

export type MedicineDraft = Omit<Medicine, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

export function validatePersonName(raw: string, opts: { required?: boolean } = {}): string | undefined {
  const s = raw.trim();
  if (!s) return opts.required ? 'Enter a name.' : undefined;
  if (s.length < 2 || s.length > 60) return 'Use letters only, like Dr. Rao.';
  if (!/^[\p{L}\p{M} .'-]+$/u.test(s) || !/\p{L}/u.test(s)) return 'Use letters only, like Dr. Rao.';
  return undefined;
}

export function validatePhone(raw: string): string | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  const compact = s.replace(/[\s\-()]/g, '');
  const indianMobile = /^(?:\+91|0)?[6-9]\d{9}$/;
  const indianLandline = /^(?:0|\+91)\d{10}$/;
  const international = /^\+\d{8,15}$/;
  if (indianMobile.test(compact) || indianLandline.test(compact) || international.test(compact)) {
    return undefined;
  }
  return 'Enter a 10-digit mobile number, or include the country code.';
}

export function validateBirthDate(birthDate: string | null, now = new Date()): string | undefined {
  if (!birthDate) return undefined;
  if (!isValidDateKey(birthDate)) return 'Check the date of birth.';
  const age = ageFrom(birthDate, now);
  if (age === null || age > 120) return 'Check the date of birth.';
  return undefined;
}

/** Soft check for comma-separated allergies or conditions. Returns a warning string, or undefined if fine. */
export function softCheckList(text: string): string | undefined {
  for (const raw of text.split(/[,;\n]+/)) {
    const item = raw.trim().replace(/\s+/g, ' ');
    if (!item) continue;
    const letters = item.match(/\p{L}/gu) ?? [];
    // Skip non-Latin scripts.
    if (letters.some((ch) => !/^\p{Script=Latin}$/u.test(ch))) continue;
    if (letters.length < 3) return `Check: '${item}' doesn't look like a word.`;
    if (new Set(letters.map((ch) => ch.toLowerCase())).size === 1) {
      return `Check: '${item}' doesn't look like a word.`;
    }
    if (letters.length > 3 && !/[aeiouy]/i.test(letters.join(''))) {
      return `Check: '${item}' doesn't look like a word.`;
    }
  }
  return undefined;
}

export function validateMedicine(d: MedicineDraft): Record<string, string> {
  const e: Record<string, string> = {};
  const name = d.name.trim();
  if (name.length < 2 || !/\p{L}/u.test(name)) e.name = 'Enter the medicine name.';
  else if (name.length > 60) e.name = 'Keep the name under 60 characters.';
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
