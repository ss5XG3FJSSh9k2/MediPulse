// Doctor's shorthand used on Indian prescriptions: "1-0-1" = morning and night,
// "1-1-1" = morning, afternoon, night, "1-1-1-1" adds the evening. "½-0-½" = half a tablet twice.
// The user's own routine decides what clock time "morning" etc. means.

import { isValidTime, sortTimes } from './time';

export interface Routine {
  morning: string;
  afternoon: string;
  evening: string;
  night: string;
}

export const DEFAULT_ROUTINE: Routine = {
  morning: '08:00',
  afternoon: '13:00',
  evening: '18:00',
  night: '21:00',
};

export const ROUTINE_LABELS: Record<keyof Routine, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
};

export const COMMON_SHORTHANDS = ['1-0-0', '0-0-1', '1-0-1', '1-1-1', '1-1-1-1', '½-0-½'];

export type ShorthandResult =
  | { ok: true; times: string[]; doseAmount: number }
  | { ok: false; error: string };

function parsePart(p: string): number | null {
  const t = p.trim().replace(',', '.');
  if (t === '½' || t === '1/2') return 0.5;
  if (t === '¼' || t === '1/4') return 0.25;
  if (t === '1½' || t === '1 1/2') return 1.5;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= 0 && n <= 10 ? n : null;
}

/** "1-0-1" -> times at the routine's morning and night, dose 1. */
export function parseShorthand(input: string, routine: Routine): ShorthandResult {
  const joined = input
    .trim()
    .split(/\s*[-–—]\s*|\s+/)
    .filter((p) => p.length > 0);
  if (joined.length !== 3 && joined.length !== 4) {
    return { ok: false, error: 'Write it like 1-0-1 (morning-afternoon-night) or 1-1-1-1.' };
  }
  const values = joined.map(parsePart);
  if (values.some((v) => v == null)) return { ok: false, error: 'Use numbers like 1, 0 or ½.' };
  const slots: (keyof Routine)[] = joined.length === 3 ? ['morning', 'afternoon', 'night'] : ['morning', 'afternoon', 'evening', 'night'];
  const times: string[] = [];
  const doses = new Set<number>();
  values.forEach((v, i) => {
    if ((v as number) > 0) {
      times.push(routine[slots[i]]);
      doses.add(v as number);
    }
  });
  if (times.length === 0) return { ok: false, error: 'At least one part must be more than 0.' };
  if (doses.size > 1) {
    return { ok: false, error: 'Different amounts at different times: add it as two medicines (one per amount).' };
  }
  return { ok: true, times: sortTimes(times), doseAmount: [...doses][0] };
}

/** Times -> "1-0-1" when they line up with the routine, else null. */
export function toShorthand(times: string[], doseAmount: number, routine: Routine): string | null {
  if (times.length === 0) return null;
  const amount = doseAmount === 0.5 ? '½' : String(doseAmount);
  const three: (keyof Routine)[] = ['morning', 'afternoon', 'night'];
  const four: (keyof Routine)[] = ['morning', 'afternoon', 'evening', 'night'];
  for (const slots of [three, four]) {
    const slotTimes = slots.map((s) => routine[s]);
    if (times.every((t) => slotTimes.includes(t))) {
      return slots.map((s) => (times.includes(routine[s]) ? amount : '0')).join('-');
    }
  }
  return null;
}

export function validRoutine(r: Partial<Routine> | null | undefined): Routine {
  const out = { ...DEFAULT_ROUTINE };
  if (!r) return out;
  for (const k of Object.keys(DEFAULT_ROUTINE) as (keyof Routine)[]) {
    const v = r[k];
    if (typeof v === 'string' && isValidTime(v)) out[k] = v;
  }
  return out;
}
