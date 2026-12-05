import React, { useState } from 'react';
import { Alert, Text } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { applyServerChanges, changesSince, updateSettings, getSettings } from '@/db/repo';
import { makeBackup, parseBackup } from '@/domain/backup';
import { dateKey } from '@/domain/time';
import { Button, Card, Screen } from '@/ui/components';
import { colors, space, type } from '@/ui/theme';

export default function Backup() {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const exportFile = async () => {
    setBusy('export');
    try {
      const all = await changesSince(null);
      const file = makeBackup(
        {
          profiles: all.profiles,
          medicines: all.medicines,
          doseLogs: all.doseLogs,
          vitals: all.vitals ?? [],
          appointments: all.appointments ?? [],
        },
        new Date(),
      );
      const uri = `${FileSystem.cacheDirectory}medic-backup-${dateKey(new Date())}.json`;
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(file), { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save your Medic backup' });
      } else {
        Alert.alert('Saved', uri);
      }
    } catch (e) {
      Alert.alert('Could not make the backup', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const importFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    setBusy('import');
    try {
      const text = await FileSystem.readAsStringAsync(res.assets[0].uri, { encoding: FileSystem.EncodingType.UTF8 });
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        Alert.alert('Could not restore', parsed.error);
        return;
      }
      const d = parsed.data;
      const summary = `${d.profiles.length} people, ${d.medicines.length} medicines, ${d.doseLogs.length} dose records, ${d.vitals.length} vitals, ${d.appointments.length} appointments`;
      const go = await new Promise<boolean>((resolve) =>
        Alert.alert(
          'Restore this backup?',
          `${summary}.\n\nIt is merged with what is on this phone: for anything in both, the newer copy is kept. Nothing is deleted.`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Restore', onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        ),
      );
      if (!go) return;
      await applyServerChanges(d);
      const s = await getSettings();
      if (!s.activeProfileId) await updateSettings({ activeProfileId: d.profiles[0].id, onboarded: true });
      Alert.alert('Restored', parsed.skipped ? `Done. ${parsed.skipped} broken entries were skipped.` : 'Done.');
    } catch (e) {
      Alert.alert('Could not restore', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Text style={[type.body, { color: colors.inkSoft, marginBottom: space.lg }]}>
        Keep a copy of everything (people, medicines, dose history, vitals and appointments) in one file. Save it to Google
        Drive or send it to yourself, and restore it on a new phone. No account needed.
      </Text>
      <Card>
        <Text style={type.h3}>Make a backup</Text>
        <Text style={[type.small, { marginVertical: space.sm }]}>Creates a .json file and opens the share menu.</Text>
        <Button title="Back up now" icon="cloud-upload-outline" onPress={exportFile} loading={busy === 'export'} disabled={!!busy} />
      </Card>
      <Card>
        <Text style={type.h3}>Restore</Text>
        <Text style={[type.small, { marginVertical: space.sm }]}>Pick a Medic backup file. It is merged with this phone, nothing is deleted.</Text>
        <Button title="Restore from a file" icon="cloud-download-outline" kind="secondary" onPress={importFile} loading={busy === 'import'} disabled={!!busy} />
      </Card>
      <Text style={[type.small, { marginTop: space.md }]}>
        The file contains health information. Keep it somewhere private.
      </Text>
    </Screen>
  );
}
