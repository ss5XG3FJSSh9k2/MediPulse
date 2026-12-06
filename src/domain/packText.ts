import { COMMON_MEDICINE_NAMES } from './medicineNames';
import type { MedicineForm } from './types';

export interface OcrTextLine {
  text: string;
  top?: number;
  left?: number;
  width?: number;
  height?: number;
}

export interface ParsedPack {
  name: string;
  strength: string;
  form: MedicineForm | null;
  contains: string;
  suggestion: string | null;
  confidence: 'high' | 'low';
}

export interface ParsedBillItem {
  name: string;
  strength: string;
  quantity: number | null;
}

const STRENGTH_RE = /\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu|%)\b/i;

const FORM_MAP: [RegExp, MedicineForm][] = [
  [/\btablets?\b|\btabs?\b/i, 'tablet'],
  [/\bcapsules?\b|\bcaps?\b/i, 'capsule'],
  [/\bsyrups?\b|\bsuspensions?\b|\bsolutions?\b/i, 'syrup'],
  [/\bdrops?\b/i, 'drops'],
  [/\binjections?\b|\binj\b/i, 'injection'],
  [/\binhalers?\b/i, 'inhaler'],
  [/\bcreams?\b|\bointments?\b|\bgels?\b/i, 'cream'],
];

const CONTAINS_RE = /\b(each|contains|composition)\b/i;
const SKIP_NAME_RE = /\b(mrp|rs\.?|inr|batch|exp|mfg|ltd|pvt|limited|pharma|laboratories|labs|india|schedule|caution|warning|dosage|store|keep out|physician)\b|₹/i;

function titleCase(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => {
      if (/^\d/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

export function closestMedicineSuggestion(name: string, pastNames: string[] = []): string | null {
  const q = name.trim().toLowerCase().replace(/\s+\d+$/, '').trim();
  if (q.length < 3) return null;

  for (const source of [pastNames, COMMON_MEDICINE_NAMES]) {
    for (const raw of source) {
      const cand = raw.trim();
      const low = cand.toLowerCase();
      if (low === name.trim().toLowerCase()) return null;
      if (low.startsWith(q) || q.startsWith(low)) return cand;
      if (Math.abs(low.length - q.length) <= 2 && levenshtein(low, q) <= 2) return cand;
    }
  }
  return null;
}

export function parsePack(lines: OcrTextLine[], pastNames: string[] = []): ParsedPack {
  const clean = lines
    .map((l) => ({ ...l, text: l.text.trim() }))
    .filter((l) => l.text.length > 0);

  if (clean.length === 0) {
    return { name: '', strength: '', form: null, contains: '', suggestion: null, confidence: 'low' };
  }

  let strength = '';
  let form: MedicineForm | null = null;
  let contains = '';

  for (const l of clean) {
    if (!strength) {
      const m = l.text.match(STRENGTH_RE);
      if (m) {
        const unit = m[2].toLowerCase() === 'iu' ? 'IU' : m[2].toLowerCase();
        strength = `${m[1]} ${unit}`;
      }
    }
    if (!form) {
      for (const [re, mapped] of FORM_MAP) {
        if (re.test(l.text)) {
          form = mapped;
          break;
        }
      }
    }
    if (!contains && CONTAINS_RE.test(l.text)) {
      contains = l.text;
    }
  }

  const isPureStrength = (t: string) => new RegExp(`^\\s*${STRENGTH_RE.source}\\s*$`, 'i').test(t);
  const isPureForm = (t: string) =>
    FORM_MAP.some(([re]) => re.test(t) && t.replace(re, '').trim().length < 3);

  const candidates = clean
    .filter((l) => {
      const t = l.text;
      if (t.length < 2 || !/[a-zA-Z]{2,}/.test(t)) return false;
      if (CONTAINS_RE.test(t) || SKIP_NAME_RE.test(t)) return false;
      if (isPureStrength(t) || isPureForm(t)) return false;
      return true;
    })
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));

  let name = '';
  if (candidates.length > 0) {
    let rawName = candidates[0].text;
    // Remove trailing strength with unit (e.g. "Paracetamol 500 mg" -> "Paracetamol"),
    // but keep bare numbers like "DOLO 650" -> "Dolo 650".
    rawName = rawName.replace(/\s+\d+(?:\.\d+)?\s*(mg|mcg|g|ml|iu|%)\b.*$/i, '').trim();
    rawName = rawName.replace(/[®™©]+/g, '').trim();
    name = titleCase(rawName);
  }

  const totalLetters = clean.reduce((acc, l) => acc + (l.text.match(/[a-zA-Z]/g)?.length ?? 0), 0);
  const confidence: 'high' | 'low' =
    totalLetters < 6 || (!name && !strength && !form) ? 'low' : name && (strength || form || contains) ? 'high' : 'low';

  const suggestion = name ? closestMedicineSuggestion(name, pastNames) : null;
  return { name, strength, form, contains, suggestion, confidence };
}

const BILL_SKIP_RE = /\b(total|sub\s*total|grand\s*total|net\s*amount|amount\s*payable|gst|cgst|sgst|igst|tax|discount|round\s*off|invoice|bill\s*no|receipt|date|time|phone|mob|tel|address|road|street|pin|doctor|patient|cash|card|upi|balance|change|thank\s*you)\b/i;

function parseBillLineText(text: string): ParsedBillItem | null {
  const t = text.trim();
  if (t.length < 4 || BILL_SKIP_RE.test(t)) return null;
  // Skip phone numbers or dates
  if (/^\+?\d[\d\s\-()]{7,}$/.test(t) || /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(t)) return null;

  // Match: <name (+ optional strength)> <qty> <price> (or <qty> <unitPrice> <totalPrice>)
  const m = t.match(/^([A-Za-z][A-Za-z0-9\s.+/-]{1,45}?)\s+(\d{1,3})\s+(?:₹|rs\.?\s*)?(\d+(?:\.\d{1,2})?)(?:\s+(?:₹|rs\.?\s*)?\d+(?:\.\d{1,2})?)?\s*$/i);
  if (!m) return null;

  let rawName = m[1].trim();
  const qty = Number(m[2]);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 500) return null;

  let strength = '';
  const sm = rawName.match(STRENGTH_RE);
  if (sm) {
    const unit = sm[2].toLowerCase() === 'iu' ? 'IU' : sm[2].toLowerCase();
    strength = `${sm[1]} ${unit}`;
    rawName = rawName.replace(sm[0], '').replace(/\s+/g, ' ').trim();
  }
  // Remove leading serial number like "1." or "1)"
  rawName = rawName.replace(/^\d+[.)]\s*/, '').trim();
  if (!/[a-zA-Z]{2,}/.test(rawName)) return null;

  return { name: titleCase(rawName), strength, quantity: qty };
}

export function parseBill(lines: OcrTextLine[]): ParsedBillItem[] {
  // Group fragments that sit on roughly the same horizontal row (same `top` within 14 px),
  // or parse single lines directly when `top` is omitted.
  const hasCoords = lines.some((l) => typeof l.top === 'number');
  let mergedTexts: string[];
  if (!hasCoords) {
    mergedTexts = lines.map((l) => l.text);
  } else {
    const sorted = [...lines]
      .filter((l) => l.text.trim().length > 0)
      .sort((a, b) => (a.top ?? 0) - (b.top ?? 0) || (a.left ?? 0) - (b.left ?? 0));
    const rows: OcrTextLine[][] = [];
    for (const l of sorted) {
      const last = rows[rows.length - 1];
      const tol = Math.max(12, Math.round((l.height ?? 20) * 0.6));
      if (last && Math.abs((last[0].top ?? 0) - (l.top ?? 0)) <= tol) {
        last.push(l);
      } else {
        rows.push([l]);
      }
    }
    mergedTexts = rows.map((r) =>
      r
        .sort((a, b) => (a.left ?? 0) - (b.left ?? 0))
        .map((x) => x.text.trim())
        .join(' '),
    );
  }

  const out: ParsedBillItem[] = [];
  for (const text of mergedTexts) {
    const item = parseBillLineText(text);
    if (item) out.push(item);
  }
  return out;
}
