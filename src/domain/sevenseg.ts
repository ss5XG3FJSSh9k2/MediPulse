// Turns digit boxes from the seven-segment detector into a reading.
// Pure TypeScript (no RN imports). ml/sevenseg_post.py is a line-by-line Python copy used for evaluation;
// keep the two in sync.
//
// Detector classes: "0".."9" for digits, "display" for the LCD area. Boxes are centre x/y, width, height
// in any consistent unit (pixels or 0..1).

export interface Detection {
  cls: string;
  x: number;
  y: number;
  w: number;
  h: number;
  conf: number;
}

export interface ReadNumber {
  value: number;
  text: string;
  x: number;
  y: number;
  h: number; // digit height, bigger = more important
  conf: number; // lowest digit confidence
}

export type DeviceKind = 'bp' | 'sugar' | 'auto';

export interface BpReading {
  kind: 'bp';
  sys: number;
  dia: number;
  pulse: number | null;
  conf: number;
  warnings: string[];
}

export interface SugarReading {
  kind: 'sugar';
  value: number;
  conf: number;
  warnings: string[];
}

export type ScanResult = BpReading | SugarReading | { kind: 'none'; warnings: string[] };

export const MIN_DIGIT_CONF = 0.25;
export const CHECK_CONF = 0.6;

const RANGES = {
  sys: [50, 260],
  dia: [30, 160],
  pulse: [25, 250],
  sugar: [20, 600],
} as const;

const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

/** Detectors often draw the display box a little tight, so allow 10% extra on each side. */
const DISPLAY_MARGIN = 0.1;

function inside(d: Detection, box: Detection): boolean {
  return (
    Math.abs(d.x - box.x) <= box.w * (0.5 + DISPLAY_MARGIN) &&
    Math.abs(d.y - box.y) <= box.h * (0.5 + DISPLAY_MARGIN)
  );
}

/** Groups digit boxes into numbers: same row (similar centre y and height) and close together in x. */
export function groupNumbers(dets: Detection[]): ReadNumber[] {
  const displays = dets.filter((d) => d.cls === 'display').sort((a, b) => b.conf - a.conf);
  let digits = dets.filter((d) => /^[0-9]$/.test(d.cls) && d.conf >= MIN_DIGIT_CONF);
  if (displays.length) {
    const inDisplay = digits.filter((d) => inside(d, displays[0]));
    if (inDisplay.length) digits = inDisplay;
  }
  // Remove duplicate boxes on the same spot (keep the most confident).
  digits.sort((a, b) => b.conf - a.conf);
  const kept: Detection[] = [];
  for (const d of digits) {
    if (!kept.some((k) => Math.abs(k.x - d.x) < Math.min(k.w, d.w) * 0.5 && Math.abs(k.y - d.y) < Math.min(k.h, d.h) * 0.5)) kept.push(d);
  }

  // Rows.
  kept.sort((a, b) => a.y - b.y);
  const rows: Detection[][] = [];
  for (const d of kept) {
    const row = rows.find((r) => {
      const ry = r.reduce((s, x) => s + x.y, 0) / r.length;
      const rh = r.reduce((s, x) => s + x.h, 0) / r.length;
      return Math.abs(d.y - ry) < rh * 0.5 && d.h > rh * 0.6 && d.h < rh / 0.6;
    });
    if (row) row.push(d);
    else rows.push([d]);
  }

  // Split each row into numbers at big gaps.
  const numbers: ReadNumber[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let cur: Detection[] = [row[0]];
    const flush = () => {
      const text = cur.map((c) => c.cls).join('');
      numbers.push({
        value: Number(text),
        text,
        x: cur.reduce((s, c) => s + c.x, 0) / cur.length,
        y: cur.reduce((s, c) => s + c.y, 0) / cur.length,
        h: cur.reduce((s, c) => s + c.h, 0) / cur.length,
        conf: Math.min(...cur.map((c) => c.conf)),
      });
    };
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const d = row[i];
      const gap = d.x - d.w / 2 - (prev.x + prev.w / 2);
      if (gap > ((prev.w + d.w) / 2) * 0.8) {
        flush();
        cur = [d];
      } else cur.push(d);
    }
    flush();
  }
  return numbers.sort((a, b) => a.y - b.y || a.x - b.x);
}

function warn(conf: number, extra: string[] = []): string[] {
  return conf < CHECK_CONF ? ['Some digits were hard to read. Please check them.', ...extra] : extra;
}

/** Reads a BP monitor: systolic on top, diastolic below, pulse (smaller) at the bottom. */
function readBp(nums: ReadNumber[]): BpReading | null {
  // Values with 2-3 digits only (4 digits are clock or date).
  const c = nums.filter((n) => n.text.length >= 2 && n.text.length <= 3);
  for (let i = 0; i < c.length; i++) {
    const sys = c[i];
    if (!inRange(sys.value, RANGES.sys)) continue;
    for (let j = i + 1; j < c.length; j++) {
      const dia = c[j];
      if (dia.y <= sys.y || !inRange(dia.value, RANGES.dia) || dia.value >= sys.value) continue;
      if (dia.h < sys.h * 0.5) continue; // sys and dia are about the same size
      const pulse = c.slice(j + 1).find((p) => p.y > dia.y && inRange(p.value, RANGES.pulse)) ?? null;
      const conf = Math.min(sys.conf, dia.conf, pulse?.conf ?? 1);
      const extra = pulse ? [] : ['Pulse not found. Type it if your machine shows it.'];
      return { kind: 'bp', sys: sys.value, dia: dia.value, pulse: pulse?.value ?? null, conf, warnings: warn(conf, extra) };
    }
  }
  return null;
}

/** Reads a glucometer: the biggest number in the sugar range. */
function readSugar(nums: ReadNumber[]): SugarReading | null {
  const c = nums
    .filter((n) => n.text.length >= 2 && n.text.length <= 3 && inRange(n.value, RANGES.sugar))
    .sort((a, b) => b.h - a.h);
  if (!c.length) return null;
  const best = c[0];
  return { kind: 'sugar', value: best.value, conf: best.conf, warnings: warn(best.conf) };
}

export function readDisplay(dets: Detection[], device: DeviceKind): ScanResult {
  const nums = groupNumbers(dets);
  if (!nums.length) return { kind: 'none', warnings: ['No numbers found. Fit the screen inside the box and avoid glare.'] };
  if (device === 'bp') return readBp(nums) ?? { kind: 'none', warnings: ['Could not find the two BP numbers. Please type them.'] };
  if (device === 'sugar') return readSugar(nums) ?? { kind: 'none', warnings: ['Could not find the sugar value. Please type it.'] };
  return readBp(nums) ?? readSugar(nums) ?? { kind: 'none', warnings: ['Could not read this screen. Please type the numbers.'] };
}

/** What the Log a reading form gets from a scan: text for its fields, plus what to warn about. */
export interface ScanPrefill {
  found: boolean;
  a: string; // systolic, or the sugar value
  b: string; // diastolic ('' for sugar)
  pulse: number | null;
  warnings: string[];
}

/** Turns a scan into form values. The user always checks and saves them; nothing is saved from here. */
export function scanPrefill(result: ScanResult, wanted: 'bp' | 'sugar'): ScanPrefill {
  if (result.kind === 'bp' && wanted === 'bp') {
    return { found: true, a: String(result.sys), b: String(result.dia), pulse: result.pulse, warnings: result.warnings };
  }
  if (result.kind === 'sugar' && wanted === 'sugar') {
    return { found: true, a: String(result.value), b: '', pulse: null, warnings: result.warnings };
  }
  const warnings =
    result.kind === 'none'
      ? result.warnings
      : [`This looks like a ${result.kind === 'bp' ? 'BP monitor' : 'sugar meter'}. Please type the numbers.`];
  return { found: false, a: '', b: '', pulse: null, warnings };
}
