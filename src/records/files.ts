// Picking photos / PDFs and keeping them in the app's own folder.

import { Alert, Linking } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';

import { deleteRecordRow } from '@/db/repo';
import { newId } from '@/domain/id';
import { extensionFor, isPdf, type HealthRecord } from '@/domain/records';

const DIR = `${FileSystem.documentDirectory}records/`;

export function recordUri(fileName: string): string {
  return `${DIR}${fileName}`;
}

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
}

export interface PickedFile {
  id: string;
  fileName: string;
  mime: string;
}

async function keep(uri: string, mime: string, name?: string | null): Promise<PickedFile> {
  await ensureDir();
  const id = newId();
  const fileName = `${id}.${extensionFor(mime, name)}`;
  await FileSystem.copyAsync({ from: uri, to: recordUri(fileName) });
  return { id, fileName, mime };
}

/** Copies a photo (for example from the scan camera) into the records folder. */
export function keepPhoto(uri: string, mime = 'image/jpeg'): Promise<PickedFile> {
  return keep(uri, mime, null);
}

/** Takes a photo with the camera. Returns null if cancelled or not allowed. */
export async function takePhoto(): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera not allowed', 'Allow camera access for Medic in your phone settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open settings', onPress: () => void Linking.openSettings() },
    ]);
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, exif: false });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return keep(a.uri, a.mimeType ?? 'image/jpeg', a.fileName);
}

/** Picks a photo from the gallery. */
export async function pickPhoto(): Promise<PickedFile | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, exif: false });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return keep(a.uri, a.mimeType ?? 'image/jpeg', a.fileName);
}

/** Picks a PDF (or an image) from files. */
export async function pickFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.size && a.size > 25 * 1024 * 1024) {
    Alert.alert('File too big', 'Pick a file under 25 MB.');
    return null;
  }
  return keep(a.uri, a.mimeType ?? 'application/pdf', a.name);
}

/** Removes a file that was picked but never saved as a record. */
export async function discardFile(fileName: string): Promise<void> {
  await FileSystem.deleteAsync(recordUri(fileName), { idempotent: true }).catch(() => undefined);
}

export async function shareRecord(r: HealthRecord): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) return;
  await Sharing.shareAsync(recordUri(r.fileName), {
    mimeType: r.mime,
    dialogTitle: r.title,
    UTI: isPdf(r) ? 'com.adobe.pdf' : 'public.image',
  });
}

/** Deletes a record and its file. */
export async function deleteRecord(r: HealthRecord): Promise<void> {
  await deleteRecordRow(r.id);
  await discardFile(r.fileName);
}
