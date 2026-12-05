// Health records: photos and PDFs of lab reports, prescriptions, scans and device screens.
// Files live in the app's own folder on the phone; the database keeps only their details.

export type RecordKind = 'lab_report' | 'prescription' | 'scan' | 'device_reading' | 'bill' | 'other';

export interface HealthRecord {
  id: string;
  profileId: string;
  kind: RecordKind;
  title: string;
  date: string; // YYYY-MM-DD the report is from
  fileName: string; // inside <documents>/records/
  mime: string; // image/jpeg, application/pdf
  vitalId: string | null; // a photo of the BP / sugar machine for this reading
  appointmentId: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const RECORD_KINDS: { value: RecordKind; label: string; icon: string }[] = [
  { value: 'lab_report', label: 'Lab report', icon: 'flask-outline' },
  { value: 'prescription', label: 'Prescription', icon: 'document-text-outline' },
  { value: 'scan', label: 'Scan / X-ray', icon: 'scan-outline' },
  { value: 'device_reading', label: 'Machine reading', icon: 'speedometer-outline' },
  { value: 'bill', label: 'Bill', icon: 'receipt-outline' },
  { value: 'other', label: 'Other', icon: 'folder-outline' },
];

export function recordKindLabel(k: RecordKind): string {
  return RECORD_KINDS.find((x) => x.value === k)?.label ?? 'Other';
}

/** File extension from a mime type or a picked file name; falls back to .jpg. */
export function extensionFor(mime: string | null | undefined, name?: string | null): string {
  const fromName = name && /\.([a-z0-9]{2,5})$/i.exec(name)?.[1]?.toLowerCase();
  if (fromName && ['jpg', 'jpeg', 'png', 'webp', 'heic', 'pdf'].includes(fromName)) return fromName === 'jpeg' ? 'jpg' : fromName;
  switch (mime) {
    case 'application/pdf':
      return 'pdf';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/heic':
      return 'heic';
    default:
      return 'jpg';
  }
}

export function isPdf(r: Pick<HealthRecord, 'mime' | 'fileName'>): boolean {
  return r.mime === 'application/pdf' || r.fileName.toLowerCase().endsWith('.pdf');
}

/** A sensible default title, e.g. "Lab report, 5 Dec". */
export function defaultTitle(kind: RecordKind, dayLabel: string): string {
  return `${recordKindLabel(kind)}, ${dayLabel}`;
}
