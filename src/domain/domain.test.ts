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
  const many = Array.from({ length: 10 }, (_, i) =>
    med({ id: `m${i}`, times: [`06:0${i}`, `12:0${i}`, `18:0${i}`, `21:0${i}`] }),
  );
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

test('prescription shorthand', async () => {
  const { parseShorthand, toShorthand, DEFAULT_ROUTINE } = await import('./routine');
  const r = DEFAULT_ROUTINE;
  assert.deepEqual(parseShorthand('1-0-1', r), { ok: true, times: ['08:00', '21:00'], doseAmount: 1 });
  assert.deepEqual(parseShorthand('1 - 1 - 1', r), { ok: true, times: ['08:00', '13:00', '21:00'], doseAmount: 1 });
  assert.deepEqual(parseShorthand('0-0-2', r), { ok: true, times: ['21:00'], doseAmount: 2 });
  assert.deepEqual(parseShorthand('½-0-½', r), { ok: true, times: ['08:00', '21:00'], doseAmount: 0.5 });
  assert.deepEqual(parseShorthand('1/2-0-1/2', r), { ok: true, times: ['08:00', '21:00'], doseAmount: 0.5 });
  assert.deepEqual(parseShorthand('1-1-1-1', r), { ok: true, times: ['08:00', '13:00', '18:00', '21:00'], doseAmount: 1 });
  assert.equal(parseShorthand('1-0-2', r).ok, false);
  assert.equal(parseShorthand('0-0-0', r).ok, false);
  assert.equal(parseShorthand('twice', r).ok, false);
  assert.equal(toShorthand(['08:00', '21:00'], 1, r), '1-0-1');
  assert.equal(toShorthand(['08:00', '18:00'], 1, r), '1-0-1-0');
  assert.equal(toShorthand(['07:15'], 1, r), null);
});

test('vitals: validation, flags and stats', async () => {
  const { validateVital, classifyVital, vitalStats, formatVital } = await import('./vitals');
  assert.equal(validateVital('bp', 120, 80), null);
  assert.ok(validateVital('bp', 80, 120));
  assert.ok(validateVital('bp', 120, null));
  assert.ok(validateVital('spo2', 120, null));
  assert.equal(classifyVital({ kind: 'bp', value1: 118, value2: 76, context: '' }), 'normal');
  assert.equal(classifyVital({ kind: 'bp', value1: 134, value2: 78, context: '' }), 'borderline');
  assert.equal(classifyVital({ kind: 'bp', value1: 150, value2: 95, context: '' }), 'high');
  assert.equal(classifyVital({ kind: 'sugar', value1: 110, value2: null, context: 'fasting' }), 'borderline');
  assert.equal(classifyVital({ kind: 'sugar', value1: 150, value2: null, context: 'after_meal' }), 'borderline');
  assert.equal(classifyVital({ kind: 'sugar', value1: 65, value2: null, context: 'random' }), 'low');
  assert.equal(classifyVital({ kind: 'spo2', value1: 92, value2: null, context: '' }), 'borderline');
  assert.equal(classifyVital({ kind: 'temp', value1: 101.2, value2: null, context: '' }), 'high');
  assert.equal(formatVital({ kind: 'bp', value1: 120, value2: 80 }), '120/80');
  assert.equal(formatVital({ kind: 'weight', value1: 68.25, value2: null }), '68.3');
  const base = { profileId: 'p1', context: '' as const, takenAt: T, note: '', updatedAt: T, deletedAt: null };
  const s = vitalStats([
    { ...base, id: '1', kind: 'bp', value1: 120, value2: 80 },
    { ...base, id: '2', kind: 'bp', value1: 140, value2: 90 },
  ]);
  assert.deepEqual(s, { count: 2, avg1: 130, avg2: 85, min1: 120, max1: 140 });
});

test('appointment reminders: evening before and 2 hours before', async () => {
  const { planAppointmentReminders, upcomingAppointments } = await import('./appointments');
  const a = { id: 'a1', profileId: 'p1', title: 'BP check', doctor: '', place: '', at: '2026-12-10T10:00', notes: '', done: false, createdAt: T, updatedAt: T, deletedAt: null };
  const plan = planAppointmentReminders([a], parseSlot('2026-12-05T09:00'));
  assert.deepEqual(plan.map((p) => [p.when, p.at.getDate(), p.at.getHours()]), [['day', 9, 19], ['soon', 10, 8]]);
  assert.equal(planAppointmentReminders([a], parseSlot('2026-12-09T20:00')).length, 1); // evening already passed
  assert.equal(planAppointmentReminders([{ ...a, done: true }], parseSlot('2026-12-05T09:00')).length, 0);
  assert.equal(upcomingAppointments([a], parseSlot('2026-12-11T09:00')).length, 0);
});

test('backup round-trip and validation', async () => {
  const { makeBackup, parseBackup } = await import('./backup');
  const p = { ...profile, id: 'profile-0001' };
  const m = { ...med(), id: 'medicine-0001', profileId: p.id };
  const l = { ...log(m.id, '2026-12-02T08:00'), id: 'doselog-0001', profileId: p.id };
  const orphan = { ...log('missing-med-1', '2026-12-02T08:00'), id: 'doselog-0002', profileId: p.id };
  const file = makeBackup({ profiles: [p], medicines: [m], doseLogs: [l, orphan, { junk: true } as never], vitals: [], appointments: [] }, new Date(T));
  const r = parseBackup(JSON.stringify(file));
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.medicines.length, 1);
    assert.equal(r.data.doseLogs.length, 1);
    assert.equal(r.skipped, 2);
  }
  assert.equal(parseBackup('nope').ok, false);
  assert.equal(parseBackup(JSON.stringify({ app: 'other', data: {} })).ok, false);
  assert.equal(parseBackup(JSON.stringify({ ...file, version: 99 })).ok, false);
});

test('records: file extensions and titles', async () => {
  const { extensionFor, isPdf, defaultTitle } = await import('./records');
  assert.equal(extensionFor('image/jpeg', 'IMG_001.JPEG'), 'jpg');
  assert.equal(extensionFor('application/pdf', 'report.pdf'), 'pdf');
  assert.equal(extensionFor('image/png', null), 'png');
  assert.equal(extensionFor(null, 'weird.exe'), 'jpg');
  assert.equal(isPdf({ mime: 'application/octet-stream', fileName: 'x.PDF' }), true);
  assert.equal(defaultTitle('lab_report', 'Sat, 5 Dec'), 'Lab report, Sat, 5 Dec');
});

test('seven-segment: BP monitor layout with clock and pulse', async () => {
  const { readDisplay } = await import('./sevenseg');
  const digit = (cls: string, x: number, y: number, h: number, conf = 0.9) => ({ cls, x, y, w: h * 0.55, h, conf });
  const row = (text: string, x0: number, y: number, h: number, conf = 0.9) =>
    text.split('').map((c, i) => digit(c, x0 + i * h * 0.65, y, h, conf));
  const dets = [
    { cls: 'display', x: 300, y: 300, w: 400, h: 460, conf: 0.95 },
    ...row('1406', 150, 100, 30), // clock: 4 digits, ignored
    ...row('128', 250, 180, 90), // systolic
    ...row('84', 300, 300, 90), // diastolic
    ...row('76', 380, 420, 45), // pulse
    digit('8', 800, 800, 50), // outside the display, ignored
  ];
  const r = readDisplay(dets, 'bp');
  assert.equal(r.kind, 'bp');
  if (r.kind === 'bp') {
    assert.deepEqual([r.sys, r.dia, r.pulse], [128, 84, 76]);
    assert.deepEqual(r.warnings, []);
  }
  const auto = readDisplay(dets, 'auto');
  assert.equal(auto.kind, 'bp');
  // A tight display box that clips the first digit's centre still keeps that digit.
  const tight = [{ cls: 'display', x: 420, y: 300, w: 330, h: 460, conf: 0.95 }, ...dets.slice(1)];
  const t = readDisplay(tight, 'bp');
  assert.equal(t.kind, 'bp');
  if (t.kind === 'bp') assert.equal(t.sys, 128);
});

test('seven-segment: glucometer, low confidence and nothing found', async () => {
  const { readDisplay, groupNumbers } = await import('./sevenseg');
  const d = (cls: string, x: number, y: number, h: number, conf = 0.9) => ({ cls, x, y, w: h * 0.55, h, conf });
  const sugar = [d('1', 100, 100, 80), d('1', 152, 100, 80, 0.5), d('2', 204, 100, 80), d('0', 300, 250, 20), d('9', 313, 250, 20)];
  const r = readDisplay(sugar, 'sugar');
  assert.equal(r.kind, 'sugar');
  if (r.kind === 'sugar') {
    assert.equal(r.value, 112);
    assert.equal(r.warnings.length, 1); // one digit at 0.5 -> check
  }
  // Two numbers on one row separated by a gap are split.
  const split = groupNumbers([d('1', 0, 0, 40), d('2', 26, 0, 40), d('7', 200, 0, 40), d('5', 226, 0, 40)]);
  assert.deepEqual(split.map((n) => n.value), [12, 75]);
  assert.equal(readDisplay([], 'auto').kind, 'none');
  // Diastolic above systolic is impossible: no BP.
  assert.equal(readDisplay([d('8', 0, 0, 50), d('0', 30, 0, 50), d('1', 0, 100, 50), d('2', 30, 100, 50), d('0', 60, 100, 50)], 'bp').kind, 'none');
});

test('seven-segment: scan result to form values', async () => {
  const { scanPrefill } = await import('./sevenseg');
  const bp = scanPrefill({ kind: 'bp', sys: 128, dia: 84, pulse: 76, conf: 0.9, warnings: [] }, 'bp');
  assert.deepEqual([bp.found, bp.a, bp.b, bp.pulse], [true, '128', '84', 76]);
  const sugar = scanPrefill({ kind: 'sugar', value: 112, conf: 0.5, warnings: ['Check'] }, 'sugar');
  assert.deepEqual([sugar.found, sugar.a, sugar.b, sugar.warnings.length], [true, '112', '', 1]);
  // A sugar meter scanned on the BP form is not used.
  const wrong = scanPrefill({ kind: 'sugar', value: 112, conf: 0.9, warnings: [] }, 'bp');
  assert.equal(wrong.found, false);
  assert.equal(wrong.a, '');
  const none = scanPrefill({ kind: 'none', warnings: ['No numbers found.'] }, 'sugar');
  assert.deepEqual([none.found, none.warnings], [false, ['No numbers found.']]);
});

test('person names, phones, birth dates, medicine names and list soft checks', async () => {
  const { validatePersonName, validatePhone, validateBirthDate, validateMedicine, softCheckList } = await import('./validate');
  const { toggleListItem, hasListItem } = await import('./health');

  // Person names
  assert.equal(validatePersonName(''), undefined);
  assert.ok(validatePersonName('', { required: true }));
  assert.equal(validatePersonName('Dr. Rao'), undefined);
  assert.equal(validatePersonName('राम शर्मा'), undefined);
  assert.equal(validatePersonName('సహీల్'), undefined);
  assert.ok(validatePersonName('Nnn8'));
  assert.ok(validatePersonName('A'));

  // Phones
  assert.equal(validatePhone(''), undefined);
  assert.equal(validatePhone('98765 43210'), undefined);
  assert.equal(validatePhone('+91 9876543210'), undefined);
  assert.equal(validatePhone('040-23456789'), undefined);
  assert.equal(validatePhone('+1 (415) 555-2671'), undefined);
  assert.ok(validatePhone('3151010'));
  assert.ok(validatePhone('1234567890'));

  // Birth date
  const now = new Date(2026, 11, 6);
  assert.equal(validateBirthDate(null, now), undefined);
  assert.equal(validateBirthDate('1990-01-01', now), undefined);
  assert.ok(validateBirthDate('2027-01-01', now));
  assert.ok(validateBirthDate('1900-01-01', now));

  // Medicine name
  assert.equal(validateMedicine({ ...med(), name: 'Dolo 650' }).name, undefined);
  assert.equal(validateMedicine({ ...med(), name: 'B12' }).name, undefined);
  assert.ok(validateMedicine({ ...med(), name: '123' }).name);
  assert.ok(validateMedicine({ ...med(), name: 'A' }).name);

  // Soft check list
  assert.equal(softCheckList('Penicillin, peanuts'), undefined);
  assert.equal(softCheckList('पेनिसिलिन'), undefined);
  assert.equal(softCheckList('Penicillin, Vbmn'), "Check: 'Vbmn' doesn't look like a word.");
  assert.ok(softCheckList('aa'));
  assert.ok(softCheckList('aaa'));

  // Toggle list item
  assert.equal(toggleListItem('', 'Penicillin'), 'Penicillin');
  assert.equal(toggleListItem('penicillin, Dust', 'Penicillin'), 'Dust');
  assert.equal(hasListItem('penicillin, Dust', 'Penicillin'), true);
});

test('doses before medicine createdAt are excluded unless logged, and daysLeftText', async () => {
  const { daysLeftText } = await import('./schedule');
  const created = new Date(2026, 11, 5, 20, 46, 0).toISOString();
  const m = med({ startDate: '2026-12-05', times: ['08:00'], createdAt: created });
  const day = new Date(2026, 11, 5, 21, 0, 0);
  const tomorrow = new Date(2026, 11, 6, 9, 0, 0);

  // No 08:00 dose on creation day, has one tomorrow
  assert.equal(occurrencesOnDay([m], day).length, 0);
  assert.equal(occurrencesOnDay([m], tomorrow).length, 1);

  // Adherence on creation day counts 0 of 0
  const rep0 = adherence([m], [], day, 1, 60);
  assert.equal(rep0.totals.scheduled, 0);

  // Reminders on creation day exclude 08:00
  const rem = planReminders([m], [profile], [], [], { followUpMinutes: 15 }, day);
  assert.equal(rem.every((r) => r.scheduledFor !== '2026-12-05T08:00'), true);

  // With a log for 08:00 that day, it counts
  const pastLog = log(m.id, '2026-12-05T08:00', 'taken');
  assert.equal(occurrencesOnDay([m], day, [pastLog]).length, 1);
  const rep1 = adherence([m], [pastLog], day, 1, 60);
  assert.equal(rep1.totals.scheduled, 1);
  assert.equal(rep1.totals.taken, 1);

  // daysLeftText
  assert.equal(daysLeftText(0), 'less than a day left');
  assert.equal(daysLeftText(1), 'about 1 day');
  assert.equal(daysLeftText(5), 'about 5 days');
});

test('uniqueMedicines keeps the first medicine per name case-insensitively', async () => {
  const { uniqueMedicines } = await import('./health');
  const list = [
    med({ id: '1', name: 'Freedays', doseAmount: 1 }),
    med({ id: '2', name: 'freedays', doseAmount: 2 }),
    med({ id: '3', name: 'Dolo 650', doseAmount: 1 }),
  ];
  const unique = uniqueMedicines(list);
  assert.deepEqual(
    unique.map((m) => m.id),
    ['1', '3'],
  );
});

test('syncPrimaryEmergency and getEmergencyContacts', async () => {
  const { syncPrimaryEmergency, getEmergencyContacts } = await import('./health');
  const synced = syncPrimaryEmergency([
    { name: ' Saheel ', phone: ' 9876543210 ', relation: 'Son' },
    { name: 'Amina', phone: '9123456780', relation: 'Spouse' },
    { name: 'C3', phone: '9000000003', relation: 'Friend' },
    { name: 'C4', phone: '9000000004', relation: 'Friend' },
    { name: 'C5', phone: '9000000005', relation: 'Friend' },
    { name: 'C6', phone: '9000000006', relation: 'Friend' },
  ]);
  assert.equal(synced.emergencyContacts.length, 5);
  assert.equal(synced.emergencyName, 'Saheel');
  assert.equal(synced.emergencyPhone, '9876543210');

  const legacy = getEmergencyContacts({ emergencyContacts: [], emergencyName: 'Rao', emergencyPhone: '9876500000' });
  assert.deepEqual(legacy, [{ name: 'Rao', phone: '9876500000', relation: '' }]);
});

test('groupOpenByTime and grouped reminder plan', async () => {
  const { groupOpenByTime } = await import('./schedule');
  const { parseGroupReminderId } = await import('./reminderPlan');
  const now = new Date(2026, 11, 5, 8, 5, 0);
  const m1 = med({ id: 'm1', name: 'A', times: ['08:00', '20:00'] });
  const m2 = med({ id: 'm2', name: 'B', times: ['08:00'] });
  const m3 = med({ id: 'm3', name: 'C', times: ['08:00', '21:00'] });

  const occ = occurrencesOnDay([m1, m2, m3], now);
  const items = occ.map((o) => ({ occ: o, state: occurrenceState(o, undefined, now, 60) }));
  const groups = groupOpenByTime(items);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].time, '08:00');
  assert.equal(groups[0].items.length, 3);
  assert.equal(groups[0].state, 'due');
  assert.equal(groups[1].time, '20:00');
  assert.equal(groups[1].items.length, 1);
  assert.equal(groups[1].state, 'upcoming');

  const plan = planReminders([m1, m2, m3], [profile], [], [], { followUpMinutes: 0 }, new Date(2026, 11, 5, 7, 0, 0));
  const morning = plan.filter((r) => r.scheduledFor === '2026-12-05T08:00');
  assert.equal(morning.length, 1);
  assert.deepEqual(morning[0].medicineIds?.sort(), ['m1', 'm2', 'm3']);
  assert.ok(parseGroupReminderId(morning[0].id));
  const evening = plan.filter((r) => r.scheduledFor === '2026-12-05T20:00');
  assert.equal(evening.length, 1);
  assert.equal(evening[0].medicineIds, undefined);
});

test('suggestMedicineNames matches past names first, then bundled generics', async () => {
  const { suggestMedicineNames } = await import('./medicineNames');
  assert.deepEqual(suggestMedicineNames('m', ['Metformin']), []);
  const res = suggestMedicineNames('met', ['Methotrexate', 'Dolo']);
  assert.equal(res[0], 'Methotrexate');
  assert.ok(res.includes('Metformin'));
  assert.ok(res.length <= 6);
  // Word-start matching
  const vit = suggestMedicineNames('b12', []);
  assert.ok(vit.includes('Vitamin B12'));
});

test('parsePack and parseBill read strips, syrup boxes, bills and reject nonsense', async () => {
  const { parsePack, parseBill } = await import('./packText');

  // Dolo 650 strip
  const dolo = parsePack([
    { text: 'DOLO 650', height: 64 },
    { text: 'Paracetamol Tablets IP', height: 24 },
    { text: 'Each uncoated tablet contains: Paracetamol IP 650 mg', height: 18 },
    { text: 'MRP Rs. 33.76', height: 16 },
  ]);
  assert.equal(dolo.name, 'Dolo 650');
  assert.equal(dolo.strength, '650 mg');
  assert.equal(dolo.form, 'tablet');
  assert.ok(dolo.contains.toLowerCase().includes('contains'));
  assert.equal(dolo.confidence, 'high');

  // Syrup box with 5 ml
  const syrup = parsePack([
    { text: 'AMBROXOL SYRUP', height: 50 },
    { text: 'Each 5 ml contains Ambroxol 30 mg', height: 20 },
  ]);
  assert.equal(syrup.name, 'Ambroxol Syrup');
  assert.equal(syrup.strength, '5 ml');
  assert.equal(syrup.form, 'syrup');
  assert.equal(syrup.confidence, 'high');

  // Nonsense / handwritten
  const junk = parsePack([{ text: 'x1?', height: 12 }]);
  assert.equal(junk.confidence, 'low');

  // Pharmacy bill with 3 medicines and GST line
  const bill = parseBill([
    { text: 'Apollo Pharmacy', top: 10, left: 20, height: 24 },
    { text: 'Metformin 500 mg 30 45.00', top: 80, left: 20, height: 20 },
    { text: 'Amlodipine 5 mg 15 32.50', top: 110, left: 20, height: 20 },
    { text: 'Atorvastatin 10 mg 10 85.00', top: 140, left: 20, height: 20 },
    { text: 'GST 12% 19.50', top: 180, left: 20, height: 20 },
    { text: 'Grand Total 182.00', top: 210, left: 20, height: 22 },
  ]);
  assert.equal(bill.length, 3);
  assert.deepEqual(bill[0], { name: 'Metformin', strength: '500 mg', quantity: 30 });
  assert.deepEqual(bill[1], { name: 'Amlodipine', strength: '5 mg', quantity: 15 });
  assert.deepEqual(bill[2], { name: 'Atorvastatin', strength: '10 mg', quantity: 10 });
});
