import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { DoseLog, Medicine, Profile } from './types';
import { EMPTY_HEALTH } from './types';
import { ageFrom, allergyMatches, parseList } from './health';
import { isScheduledOn, occurrencesOnDay, occurrenceState, occurrencesBetween, daysOfStockLeft, scheduleSummary } from './schedule';
import { adherence } from './adherence';
import { planReminders, parseReminderId, reminderId, MAX_PENDING } from './reminderPlan';
import { validateMedicine } from './validate';
import { formatTime12, parseDateKey, parseSlot, sortTimes } from './time';

const T = '2026-12-01T00:00:00.000Z';

function med(over: Partial<Medicine> = {}): Medicine {
  return {
    id: 'm1',
    profileId: 'p1',
    name: 'Paracetamol',
    form: 'tablet',
    doseAmount: 1,
    doseUnit: 'tablet',
    strength: '500 mg',
    food: 'after_food',
    notes: '',
    color: '#0F766E',
    frequency: 'daily',
    times: ['08:00', '20:00'],
    weekdays: [],
    intervalDays: 2,
    startDate: '2026-12-01',
    endDate: null,
    stock: 20,
    refillAt: 5,
    paused: false,
    createdAt: T,
    updatedAt: T,
    deletedAt: null,
    ...over,
  };
}

const profile: Profile = { ...EMPTY_HEALTH, id: 'p1', name: 'Me', relation: 'Me', color: '#0F766E', createdAt: T, updatedAt: T, deletedAt: null };

function log(medicineId: string, scheduledFor: string, status: 'taken' | 'skipped' = 'taken'): DoseLog {
  return { id: `l-${scheduledFor}`, profileId: 'p1', medicineId, scheduledFor, status, loggedAt: T, note: '', updatedAt: T, deletedAt: null };
}

test('daily schedule respects start and end dates', () => {
  const m = med({ endDate: '2026-12-03' });
  assert.equal(isScheduledOn(m, parseDateKey('2026-11-30')), false);
  assert.equal(isScheduledOn(m, parseDateKey('2026-12-01')), true);
  assert.equal(isScheduledOn(m, parseDateKey('2026-12-03')), true);
  assert.equal(isScheduledOn(m, parseDateKey('2026-12-04')), false);
});

test('weekday schedule: 2026-12-05 is a Saturday (6)', () => {
  const m = med({ frequency: 'weekdays', weekdays: [6, 7] });
  assert.equal(isScheduledOn(m, parseDateKey('2026-12-05')), true);
  assert.equal(isScheduledOn(m, parseDateKey('2026-12-07')), false);
});

test('interval schedule counts from the start date', () => {
  const m = med({ frequency: 'interval', intervalDays: 3 });
  const on = ['2026-12-01', '2026-12-04', '2026-12-07'];
  const off = ['2026-12-02', '2026-12-03', '2026-12-05'];
  for (const d of on) assert.equal(isScheduledOn(m, parseDateKey(d)), true, d);
  for (const d of off) assert.equal(isScheduledOn(m, parseDateKey(d)), false, d);
});

test('paused, deleted and as-needed medicines have no occurrences', () => {
  const day = parseDateKey('2026-12-02');
  assert.equal(occurrencesOnDay([med({ paused: true })], day).length, 0);
  assert.equal(occurrencesOnDay([med({ deletedAt: T })], day).length, 0);
  assert.equal(occurrencesOnDay([med({ frequency: 'as_needed', times: [] })], day).length, 0);
});

test('occurrences are sorted and keyed', () => {
  const day = parseDateKey('2026-12-02');
  const occ = occurrencesOnDay([med({ id: 'b', times: ['20:00'] }), med({ id: 'a', times: ['08:00', '13:30'] })], day);
  assert.deepEqual(occ.map((o) => o.key), ['a@2026-12-02T08:00', 'a@2026-12-02T13:30', 'b@2026-12-02T20:00']);
});

test('occurrence state moves upcoming -> due -> missed, and logs win', () => {
  const [o] = occurrencesBetween([med({ times: ['08:00'] })], parseSlot('2026-12-02T00:00'), parseSlot('2026-12-02T23:59'));
  assert.equal(occurrenceState(o, undefined, parseSlot('2026-12-02T07:59'), 60), 'upcoming');
  assert.equal(occurrenceState(o, undefined, parseSlot('2026-12-02T08:30'), 60), 'due');
  assert.equal(occurrenceState(o, undefined, parseSlot('2026-12-02T09:01'), 60), 'missed');
  assert.equal(occurrenceState(o, log('m1', '2026-12-02T08:00'), parseSlot('2026-12-02T09:30'), 60), 'taken');
});

test('adherence counts taken, skipped, missed and pending', () => {
  const now = parseSlot('2026-12-03T12:00');
  const logs = [
    log('m1', '2026-12-01T08:00'),
    log('m1', '2026-12-01T20:00'),
    log('m1', '2026-12-02T08:00'),
    log('m1', '2026-12-02T20:00', 'skipped'),
    log('m1', '2026-12-03T08:00'),
  ];
  const r = adherence([med()], logs, now, 3, 60);
  assert.equal(r.totals.scheduled, 6);
  assert.equal(r.totals.taken, 4);
  assert.equal(r.totals.skipped, 1);
  assert.equal(r.totals.missed, 0);
  assert.equal(r.days[2].pending, 1); // tonight's 20:00
  assert.equal(r.totals.percent, 80); // 4 of 5 counted
  assert.equal(r.streakDays, 0); // yesterday had a skip, today is not complete
});

test('streak counts complete days ending yesterday', () => {
  const now = parseSlot('2026-12-03T07:00');
  const logs = ['2026-12-01T08:00', '2026-12-01T20:00', '2026-12-02T08:00', '2026-12-02T20:00'].map((s) => log('m1', s));
  assert.equal(adherence([med()], logs, now, 3, 60).streakDays, 2);
});

test('reminder plan: doses, follow-ups, logged doses skipped, snoozes replace', () => {
  const now = parseSlot('2026-12-02T07:00');
  const plan = planReminders([med()], [profile], [log('m1', '2026-12-02T08:00')], [
    { medicineId: 'm1', scheduledFor: '2026-12-02T20:00', until: parseSlot('2026-12-02T20:10').toISOString() },
  ], { followUpMinutes: 30 }, now);
  const ids = plan.map((p) => p.id);
  assert.ok(!ids.includes(reminderId('dose', 'm1', '2026-12-02T08:00')), 'taken dose not reminded');
  assert.ok(!ids.includes(reminderId('dose', 'm1', '2026-12-02T20:00')), 'snoozed dose replaced');
  assert.ok(ids.includes(reminderId('snooze', 'm1', '2026-12-02T20:00')));
  assert.ok(ids.includes(reminderId('dose', 'm1', '2026-12-03T08:00')));
  assert.ok(ids.includes(reminderId('followup', 'm1', '2026-12-03T08:00')));
  assert.ok(plan.every((p, i) => i === 0 || plan[i - 1].at <= p.at), 'sorted');
});

test('reminder plan keeps a follow-up for a dose that just passed', () => {
  const now = parseSlot('2026-12-02T08:10');
  const plan = planReminders([med()], [profile], [], [], { followUpMinutes: 30 }, now);
  assert.equal(plan[0].id, reminderId('followup', 'm1', '2026-12-02T08:00'));
});

test('reminder plan is capped for iOS', () => {
  const many = Array.from({ length: 10 }, (_, i) => med({ id: `m${i}`, times: ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'] }));
  const plan = planReminders(many, [profile], [], [], { followUpMinutes: 30 }, parseSlot('2026-12-02T00:00'));
  assert.equal(plan.length, MAX_PENDING);
});

test('reminder ids round-trip', () => {
  const id = reminderId('dose', 'abc-123', '2026-12-02T08:00');
  assert.deepEqual(parseReminderId(id), { kind: 'dose', medicineId: 'abc-123', scheduledFor: '2026-12-02T08:00' });
  assert.equal(parseReminderId('nonsense'), null);
});

test('validation catches the common mistakes', () => {
  const base = med();
  const { id, createdAt, updatedAt, deletedAt, ...draft } = base;
  void id; void createdAt; void updatedAt; void deletedAt;
  assert.deepEqual(validateMedicine(draft), {});
  const bad = validateMedicine({ ...draft, name: ' ', times: [], endDate: '2026-11-01', doseAmount: 0 });
  assert.ok(bad.name && bad.times && bad.endDate && bad.doseAmount);
  assert.ok(validateMedicine({ ...draft, frequency: 'weekdays', weekdays: [] }).weekdays);
  assert.deepEqual(validateMedicine({ ...draft, frequency: 'as_needed', times: [] }), {});
});

test('stock and summaries', () => {
  assert.equal(daysOfStockLeft(med({ stock: 20 })), 10);
  assert.equal(daysOfStockLeft(med({ stock: null })), null);
  assert.equal(scheduleSummary(med(), formatTime12), 'Every day at 8:00 AM, 8:00 PM');
  assert.equal(scheduleSummary(med({ frequency: 'interval', intervalDays: 2 }), formatTime12), 'Every other day at 8:00 AM, 8:00 PM');
  assert.deepEqual(sortTimes(['20:00', '08:00', '08:00', '25:00']), ['08:00', '20:00']);
  assert.equal(formatTime12('00:05'), '12:05 AM');
  assert.equal(formatTime12('12:30'), '12:30 PM');
});

test('health: age, lists and allergy matches', () => {
  assert.equal(ageFrom('2004-12-06', parseDateKey('2026-12-05')), 21);
  assert.equal(ageFrom('2004-12-05', parseDateKey('2026-12-05')), 22);
  assert.equal(ageFrom(null, new Date()), null);
  assert.deepEqual(parseList('Penicillin, peanuts;  dust\n penicillin'), ['Penicillin', 'peanuts', 'dust']);
  assert.deepEqual(allergyMatches('Amoxicillin', ['Penicillin']), ['Penicillin']);
  assert.deepEqual(allergyMatches('Augmentin 625', ['penicillins']), ['penicillins']);
  assert.deepEqual(allergyMatches('Brufen 400', ['NSAIDs', 'dust']), ['NSAIDs']);
  assert.deepEqual(allergyMatches('Dolo 650', ['Paracetamol']), ['Paracetamol']);
  assert.deepEqual(allergyMatches('Paracetamol', ['Penicillin', 'Sulfa']), []);
  assert.deepEqual(allergyMatches('Metformin', ['peanuts']), []);
  assert.deepEqual(allergyMatches('Iodine solution', ['Iodine']), ['Iodine']);
});
