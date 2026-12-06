// Health card helpers: age, list parsing, and a simple allergy cross-check.
// The allergy check is a safety net, not a medical check: it says "possible match", never "safe".

import { daysBetween, isValidDateKey, parseDateKey } from './time';
import type { EmergencyContact, Profile } from './types';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const EMERGENCY_RELATIONS = ['Spouse', 'Parent', 'Child', 'Brother/Sister', 'Friend', 'Neighbour', 'Other'];

export const COMMON_ALLERGIES = [
  'Penicillin',
  'Sulfa drugs',
  'Aspirin',
  'Ibuprofen',
  'Peanuts',
  'Shellfish',
  'Eggs',
  'Milk',
  'Dust',
  'Pollen',
  'Latex',
];

export const COMMON_CONDITIONS = [
  'Diabetes',
  'High blood pressure',
  'Asthma',
  'Thyroid',
  'Heart disease',
  'Kidney disease',
  'Epilepsy',
  'Pregnancy',
];

export function ageFrom(birthDate: string | null, now: Date): number | null {
  if (!birthDate || !isValidDateKey(birthDate)) return null;
  const b = parseDateKey(birthDate);
  if (daysBetween(b, now) < 0) return null;
  let age = now.getFullYear() - b.getFullYear();
  const beforeBirthday = now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
  if (beforeBirthday) age--;
  return age;
}

/** "Penicillin, peanuts;  dust" -> ["Penicillin", "peanuts", "dust"] (deduplicated, trimmed). */
export function parseList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (!v || v.length > 60) continue;
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out.slice(0, 20);
}

export function joinList(list: string[]): string {
  return list.join(', ');
}

export function hasListItem(text: string, item: string): boolean {
  const target = item.trim().toLowerCase();
  return parseList(text).some((x) => x.toLowerCase() === target);
}

export function toggleListItem(text: string, item: string): string {
  const list = parseList(text);
  const target = item.trim().toLowerCase();
  const exists = list.some((x) => x.toLowerCase() === target);
  const next = exists ? list.filter((x) => x.toLowerCase() !== target) : [...list, item];
  return joinList(next);
}

/** Keeps the first medicine for each name (case-insensitive). */
export function uniqueMedicines<T extends { name: string }>(meds: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const m of meds) {
    const k = m.name.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(m);
  }
  return out;
}

/** Keeps at most 5 contacts and mirrors the first into emergencyName/emergencyPhone for older apps/servers. */
export function syncPrimaryEmergency(contacts: EmergencyContact[]): {
  emergencyContacts: EmergencyContact[];
  emergencyName: string;
  emergencyPhone: string;
} {
  const cleaned = contacts
    .map((c) => ({ name: c.name.trim(), phone: c.phone.trim(), relation: c.relation.trim() }))
    .filter((c) => c.name || c.phone)
    .slice(0, 5);
  return {
    emergencyContacts: cleaned,
    emergencyName: cleaned[0]?.name ?? '',
    emergencyPhone: cleaned[0]?.phone ?? '',
  };
}

/** Returns the person's emergency contacts, falling back to legacy single-contact fields if needed. */
export function getEmergencyContacts(p: Pick<Profile, 'emergencyContacts' | 'emergencyName' | 'emergencyPhone'>): EmergencyContact[] {
  if (p.emergencyContacts && p.emergencyContacts.length > 0) return p.emergencyContacts;
  if (p.emergencyName.trim() || p.emergencyPhone.trim()) {
    return [{ name: p.emergencyName.trim(), phone: p.emergencyPhone.trim(), relation: '' }];
  }
  return [];
}

/**
 * Common drug families a patient may list as an allergy, with members a medicine name may contain.
 * Includes common Indian brand names. Deliberately small and conservative.
 */
const FAMILIES: Record<string, string[]> = {
  penicillin: ['penicillin', 'amoxicillin', 'amoxycillin', 'ampicillin', 'cloxacillin', 'piperacillin', 'augmentin', 'amoxyclav', 'mox', 'clavam'],
  sulfa: ['sulfamethoxazole', 'sulphamethoxazole', 'cotrimoxazole', 'co-trimoxazole', 'septran', 'bactrim', 'sulfasalazine'],
  nsaid: ['ibuprofen', 'brufen', 'combiflam', 'diclofenac', 'voveran', 'naproxen', 'aceclofenac', 'zerodol', 'aspirin', 'ecosprin', 'disprin', 'mefenamic', 'meftal', 'ketorolac', 'etoricoxib'],
  aspirin: ['aspirin', 'ecosprin', 'disprin'],
  cephalosporin: ['cephalexin', 'cefalexin', 'cefixime', 'cefuroxime', 'ceftriaxone', 'cefpodoxime', 'cefadroxil', 'taxim', 'zifi'],
  macrolide: ['azithromycin', 'azithral', 'azee', 'clarithromycin', 'erythromycin'],
  fluoroquinolone: ['ciprofloxacin', 'ciplox', 'levofloxacin', 'ofloxacin', 'norfloxacin', 'moxifloxacin'],
  paracetamol: ['paracetamol', 'acetaminophen', 'crocin', 'dolo', 'calpol'],
  codeine: ['codeine', 'tramadol'],
};

const FAMILY_ALIASES: Record<string, string> = {
  penicillins: 'penicillin',
  sulfonamide: 'sulfa',
  sulfonamides: 'sulfa',
  sulpha: 'sulfa',
  'sulfa drugs': 'sulfa',
  nsaids: 'nsaid',
  painkillers: 'nsaid',
  cephalosporins: 'cephalosporin',
  macrolides: 'macrolide',
  quinolones: 'fluoroquinolone',
  fluoroquinolones: 'fluoroquinolone',
  acetaminophen: 'paracetamol',
  opioids: 'codeine',
};

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9+\- ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function words(s: string): string[] {
  return norm(s).split(' ').filter((w) => w.length >= 3);
}

/**
 * Returns the allergies a medicine name might clash with.
 * Matches the allergy word inside the name, the name inside the allergy, or a known drug family.
 */
export function allergyMatches(medicineName: string, allergies: string[]): string[] {
  const name = norm(medicineName);
  if (!name) return [];
  const nameWords = words(medicineName);
  const hits: string[] = [];
  for (const allergy of allergies) {
    const a = norm(allergy);
    if (a.length < 3) continue;
    const family = FAMILIES[a] ? a : FAMILY_ALIASES[a];
    let hit = false;
    if (family && FAMILIES[family].some((m) => nameWords.some((w) => w === m || (m.length >= 5 && w.startsWith(m))))) hit = true;
    if (!hit && a.length >= 4 && (name.includes(a) || nameWords.some((w) => w.length >= 4 && a.split(' ').includes(w)))) hit = true;
    if (hit) hits.push(allergy);
  }
  return hits;
}
