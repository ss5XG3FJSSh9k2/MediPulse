// Doctor appointments and their reminders.

import { addMinutes, parseSlot } from './time';

export interface Appointment {
  id: string;
  profileId: string;
  title: string; // "BP check-up"
  doctor: string; // "Dr. Rao"
  place: string; // "Apollo Clinic, Kondapur"
  at: string; // local "YYYY-MM-DDTHH:MM"
  notes: string;
  done: boolean;
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface PlannedAppointmentReminder {
  id: string;
  appointmentId: string;
  at: Date;
  when: 'day' | 'soon';
}

export function appointmentReminderId(appointmentId: string, when: 'day' | 'soon'): string {
  return `appt|${appointmentId}|${when}`;
}

export function isAppointmentReminderId(id: string): boolean {
  return id.startsWith('appt|');
}

/** One reminder the evening before (7 PM) and one 2 hours before, for appointments in the next 30 days. */
export function planAppointmentReminders(list: Appointment[], now: Date): PlannedAppointmentReminder[] {
  const out: PlannedAppointmentReminder[] = [];
  const horizon = addMinutes(now, 30 * 24 * 60);
  for (const a of list) {
    if (a.deletedAt || a.done) continue;
    const at = parseSlot(a.at);
    if (Number.isNaN(at.getTime()) || at <= now || at > horizon) continue;
    const evening = new Date(at.getFullYear(), at.getMonth(), at.getDate() - 1, 19, 0, 0, 0);
    if (evening > now) out.push({ id: appointmentReminderId(a.id, 'day'), appointmentId: a.id, at: evening, when: 'day' });
    const soon = addMinutes(at, -120);
    if (soon > now) out.push({ id: appointmentReminderId(a.id, 'soon'), appointmentId: a.id, at: soon, when: 'soon' });
  }
  out.sort((x, y) => x.at.getTime() - y.at.getTime());
  return out;
}

export function upcomingAppointments(list: Appointment[], now: Date): Appointment[] {
  return list
    .filter((a) => !a.deletedAt && !a.done && parseSlot(a.at) >= addMinutes(now, -60))
    .sort((x, y) => x.at.localeCompare(y.at));
}
