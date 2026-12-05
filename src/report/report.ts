// Builds a printable adherence report for a doctor and shares it as a PDF.

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { adherence } from '@/domain/adherence';
import { ageFrom } from '@/domain/health';
import { scheduleSummary } from '@/domain/schedule';
import type { DoseLog, Medicine, Profile } from '@/domain/types';
import { formatDay, formatTime12, parseDateKey, parseSlot } from '@/domain/time';
import { classifyVital, formatVital, vitalStats, VITALS, type Vital } from '@/domain/vitals';
import { upcomingAppointments, type Appointment } from '@/domain/appointments';
import { recordKindLabel, type HealthRecord } from '@/domain/records';
import { doseLabel, foodLabel } from '@/ui/labels';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function healthHtml(p: Profile, now: Date): string {
  const age = ageFrom(p.birthDate, now);
  const rows: [string, string][] = [];
  if (age != null) rows.push(['Age', `${age} years`]);
  if (p.bloodGroup) rows.push(['Blood group', p.bloodGroup]);
  rows.push(['Allergies', p.allergies.length ? p.allergies.join(', ') : 'None known']);
  if (p.conditions.length) rows.push(['Conditions', p.conditions.join(', ')]);
  if (p.doctorName || p.doctorPhone) rows.push(['Doctor', [p.doctorName, p.doctorPhone].filter(Boolean).join(', ')]);
  if (p.emergencyName || p.emergencyPhone) rows.push(['Emergency contact', [p.emergencyName, p.emergencyPhone].filter(Boolean).join(', ')]);
  if (p.healthNotes) rows.push(['Notes', p.healthNotes]);
  return `<h2>Health card</h2><table>${rows
    .map(([k, v]) => `<tr><th style="width:30%">${esc(k)}</th><td${k === 'Allergies' && p.allergies.length ? ' style="color:#B91C1C;font-weight:700"' : ''}>${esc(v)}</td></tr>`)
    .join('')}</table>`;
}

function vitalsHtml(vitals: Vital[]): string {
  const rows = VITALS.map((m) => {
    const list = vitals.filter((v) => v.kind === m.kind && !v.deletedAt).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    if (!list.length) return '';
    const s = vitalStats(list);
    const latest = list[0];
    const flagged = list.filter((v) => classifyVital(v) !== 'normal').length;
    const avg = m.kind === 'bp' ? `${Math.round(s.avg1 ?? 0)}/${Math.round(s.avg2 ?? 0)}` : String(s.avg1);
    return `<tr><td><b>${esc(m.label)}</b></td><td>${esc(formatVital(latest))} ${esc(m.unit)}<br><span class="muted">${esc(
      formatDay(new Date(latest.takenAt)),
    )}</span></td><td class="num">${esc(avg)}</td><td class="num">${s.min1} – ${s.max1}</td><td class="num">${s.count}</td><td class="num">${flagged}</td></tr>`;
  }).join('');
  if (!rows) return '';
  return `<h2>Vitals</h2><table><tr><th>Measure</th><th>Latest</th><th class="num">Average</th><th class="num">Range</th><th class="num">Readings</th><th class="num">Outside usual range</th></tr>${rows}</table>`;
}

function recordsHtml(list: HealthRecord[]): string {
  const live = list.filter((r) => !r.deletedAt && r.kind !== 'device_reading').slice(0, 15);
  if (!live.length) return '';
  return `<h2>Reports on the phone</h2><table>${live
    .map(
      (r) =>
        `<tr><td style="width:22%">${esc(formatDay(parseDateKey(r.date)))}</td><td><b>${esc(r.title)}</b> <span class="muted">(${esc(
          recordKindLabel(r.kind),
        )})</span>${r.notes ? `<br>${esc(r.notes)}` : ''}</td></tr>`,
    )
    .join('')}</table><div class="muted">The photos themselves can be shown from the Medic app.</div>`;
}

function appointmentsHtml(list: Appointment[], now: Date): string {
  const next = upcomingAppointments(list, now).slice(0, 5);
  if (!next.length) return '';
  return `<h2>Upcoming appointments</h2><table>${next
    .map(
      (a) =>
        `<tr><td>${esc(formatDay(parseSlot(a.at)))}, ${esc(formatTime12(a.at.slice(11)))}</td><td><b>${esc(a.title)}</b>${
          a.doctor ? ` · ${esc(a.doctor)}` : ''
        }${a.place ? ` · ${esc(a.place)}` : ''}</td></tr>`,
    )
    .join('')}</table>`;
}

export function reportHtml(
  profile: Profile,
  meds: Medicine[],
  logs: DoseLog[],
  now: Date,
  days: number,
  missedAfterMinutes: number,
  vitals: Vital[] = [],
  appointments: Appointment[] = [],
  records: HealthRecord[] = [],
): string {
  const r = adherence(meds, logs, now, days, missedAfterMinutes);
  const byId = new Map(r.byMedicine.map((m) => [m.medicineId, m]));
  const from = formatDay(parseDateKey(r.days[0].date));
  const to = formatDay(now);
  const live = meds.filter((m) => !m.deletedAt);

  const medRows = live
    .map((m) => {
      const s = byId.get(m.id);
      const pct = s?.percent == null ? '–' : `${s.percent}%`;
      return `<tr>
        <td><b>${esc(m.name)}</b>${m.strength ? ` ${esc(m.strength)}` : ''}${m.paused ? ' <span class="muted">(paused)</span>' : ''}</td>
        <td>${esc(doseLabel(m))}${m.food !== 'any' ? `, ${esc(foodLabel(m.food).toLowerCase())}` : ''}</td>
        <td>${esc(scheduleSummary(m, formatTime12))}</td>
        <td class="num">${s ? s.taken : 0}</td>
        <td class="num">${s ? s.skipped : 0}</td>
        <td class="num">${s ? s.missed : 0}</td>
        <td class="num"><b>${pct}</b></td>
      </tr>`;
    })
    .join('');

  const dayRows = [...r.days]
    .reverse()
    .filter((d) => d.scheduled > 0)
    .map(
      (d) => `<tr>
        <td>${esc(formatDay(parseDateKey(d.date)))}</td>
        <td class="num">${d.scheduled}</td>
        <td class="num">${d.taken}</td>
        <td class="num">${d.skipped}</td>
        <td class="num">${d.missed}</td>
      </tr>`,
    )
    .join('');

  const prn = logs.filter((l) => !l.scheduledFor && !l.deletedAt && l.status === 'taken');
  const prnRows = live
    .filter((m) => m.frequency === 'as_needed')
    .map((m) => `<tr><td>${esc(m.name)}</td><td class="num">${prn.filter((l) => l.medicineId === m.id).length}</td></tr>`)
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #13211F; padding: 28px; font-size: 12px; }
  h1 { font-size: 22px; margin: 0; }
  h2 { font-size: 14px; margin: 22px 0 8px; text-transform: uppercase; letter-spacing: .5px; color: #0F766E; }
  .muted { color: #4B5B58; }
  .big { font-size: 28px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #E2E8E6; vertical-align: top; }
  th { background: #F6F8F7; font-size: 11px; }
  .num { text-align: right; white-space: nowrap; }
  .cards { display: flex; gap: 16px; margin-top: 16px; }
  .card { flex: 1; border: 1px solid #E2E8E6; border-radius: 10px; padding: 12px; }
  footer { margin-top: 24px; font-size: 10px; color: #8A9996; }
</style></head><body>
  <h1>Medicine record: ${esc(profile.name)}</h1>
  <div class="muted">${esc(from)} to ${esc(to)} (${days} days) · made with Medic</div>
  <div class="cards">
    <div class="card"><div class="muted">Doses taken on schedule</div><div class="big">${r.totals.percent == null ? '–' : `${r.totals.percent}%`}</div></div>
    <div class="card"><div class="muted">Taken / skipped / missed</div><div class="big">${r.totals.taken} / ${r.totals.skipped} / ${r.totals.missed}</div></div>
    <div class="card"><div class="muted">Current streak</div><div class="big">${r.streakDays} day${r.streakDays === 1 ? '' : 's'}</div></div>
  </div>
  ${healthHtml(profile, now)}
  ${vitalsHtml(vitals)}
  ${appointmentsHtml(appointments, now)}
  ${recordsHtml(records)}
  <h2>Medicines</h2>
  <table><tr><th>Medicine</th><th>Dose</th><th>Schedule</th><th class="num">Taken</th><th class="num">Skipped</th><th class="num">Missed</th><th class="num">Adherence</th></tr>${medRows}</table>
  ${prnRows ? `<h2>Taken when needed</h2><table><tr><th>Medicine</th><th class="num">Times</th></tr>${prnRows}</table>` : ''}
  <h2>Day by day</h2>
  <table><tr><th>Day</th><th class="num">Due</th><th class="num">Taken</th><th class="num">Skipped</th><th class="num">Missed</th></tr>${dayRows || '<tr><td colspan="5" class="muted">No scheduled doses in this period.</td></tr>'}</table>
  <footer>A dose counts as missed when it was not marked within ${missedAfterMinutes} minutes of its time. This record is kept by the patient and is not a medical document.</footer>
</body></html>`;
}

export async function shareReport(html: string, fileTitle: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: fileTitle, UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ uri });
  }
}
