import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { getRecord, updateRecord } from '@/db/repo';
import { isPdf, RECORD_KINDS, recordKindLabel, type HealthRecord, type RecordKind } from '@/domain/records';
import { formatDay, parseDateKey } from '@/domain/time';
import { deleteRecord, recordUri, shareRecord } from '@/records/files';
import { Button, Chip, ChipRow, Field, FieldLabel, Screen } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

export default function RecordView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [r, setR] = useState<HealthRecord | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RecordKind>('other');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    const x = await getRecord(id);
    setR(x && !x.deletedAt ? x : null);
    if (x) {
      setTitle(x.title);
      setKind(x.kind);
      setNotes(x.notes);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite once
    void load();
  }, [load]);

  if (r === undefined) return <Screen edges={['bottom']}>{null}</Screen>;
  if (r === null) {
    return (
      <Screen edges={['bottom']}>
        <Text style={type.body}>This record was deleted.</Text>
      </Screen>
    );
  }

  const remove = () =>
    Alert.alert('Delete this record?', 'The photo or file is removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteRecord(r);
          router.back();
        },
      },
    ]);

  const saveEdit = async () => {
    await updateRecord(r.id, { kind, title: title.trim() || r.title, date: r.date, notes });
    setEditing(false);
    await load();
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: recordKindLabel(r.kind) }} />
      {isPdf(r) ? (
        <View style={[styles.viewer, { height: 180, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="document-text-outline" size={56} color={colors.primary} />
          <Text style={[type.small, { marginTop: space.sm }]}>Open it with Share to view the PDF.</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.viewer}
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <Image source={{ uri: recordUri(r.fileName) }} style={{ width: '100%', height: 460 }} contentFit="contain" />
        </ScrollView>
      )}

      {editing ? (
        <>
          <Field label="Title" value={title} onChangeText={setTitle} />
          <FieldLabel>Type</FieldLabel>
          <ChipRow>
            {RECORD_KINDS.map((k) => (
              <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
            ))}
          </ChipRow>
          <Field label="Notes" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
          <Button title="Save" onPress={() => void saveEdit()} />
          <Button title="Cancel" kind="ghost" onPress={() => setEditing(false)} style={{ marginTop: space.sm }} />
        </>
      ) : (
        <>
          <Text style={type.h2}>{r.title}</Text>
          <Text style={[type.small, { marginTop: 2 }]}>
            {recordKindLabel(r.kind)} · {formatDay(parseDateKey(r.date))}
          </Text>
          {r.notes ? <Text style={[type.body, { marginTop: space.md }]}>{r.notes}</Text> : null}
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xl }}>
            <Button title="Share" icon="share-outline" onPress={() => void shareRecord(r)} style={{ flex: 1 }} />
            <Button title="Edit" icon="create-outline" kind="secondary" onPress={() => setEditing(true)} style={{ flex: 1 }} />
          </View>
          <Button title="Delete" icon="trash-outline" kind="danger" onPress={remove} style={{ marginTop: space.sm }} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  viewer: {
    backgroundColor: '#0E1716',
    borderRadius: radius.lg,
    marginBottom: space.lg,
    maxHeight: 460,
  },
});
