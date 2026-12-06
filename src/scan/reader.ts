// "Scan the machine": turns a photo of a BP monitor or sugar meter into form values.
//
// The digit model (ml/train_sevenseg.ipynb -> sevenseg_int8.tflite) is not in the app yet. Until it is,
// there is no detector, and every scan comes back as "type the numbers", with the photo kept as proof.
// To add the model later: load it in a DigitDetector (for example with react-native-fast-tflite in a
// development build) and call setDetector() once at startup. Nothing else changes.

import { readDisplay, scanPrefill, type Detection, type ScanPrefill } from '@/domain/sevenseg';
import type { PickedFile } from '@/records/files';

export interface DigitDetector {
  /** Finds digit and display boxes in the photo at `uri`. */
  detect(uri: string): Promise<Detection[]>;
}

let detector: DigitDetector | null = null;

export function setDetector(d: DigitDetector | null): void {
  detector = d;
}

export function canReadAutomatically(): boolean {
  return detector !== null;
}

export async function readMachinePhoto(uri: string, wanted: 'bp' | 'sugar'): Promise<ScanPrefill> {
  if (!detector) {
    return {
      found: false,
      a: '',
      b: '',
      pulse: null,
      warnings: ['Automatic reading is coming soon. Type the numbers from the photo.'],
    };
  }
  try {
    const dets = await detector.detect(uri);
    return scanPrefill(readDisplay(dets, wanted), wanted);
  } catch {
    return { found: false, a: '', b: '', pulse: null, warnings: ['Could not read the photo. Please type the numbers.'] };
  }
}

// The scan screen hands its result to the Log a reading form through this one slot.
export interface PendingScan {
  kind: 'bp' | 'sugar';
  photo: PickedFile;
  prefill: ScanPrefill;
}

let pending: PendingScan | null = null;

export function setPendingScan(p: PendingScan): void {
  pending = p;
}

/** Returns the waiting scan once, then clears it. */
export function takePendingScan(): PendingScan | null {
  const p = pending;
  pending = null;
  return p;
}
