import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { addRecord, getSettings, listProfiles } from '@/db/repo';
import { defaultTitle, RECORD_KINDS, type RecordKind } from '@/domain/records';
import type { Profile } from '@/domain/types';
import { dateKey, formatDay, parseDateKey } from '@/domain/time';
import { discardFile, pickFile, pickPhoto, recordUri, takePhoto, type PickedFile } from '@/records/files';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, type InputRef, Screen } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

export default function AddRecord() {
  const params = useLocalSearchParams<{ kind?: string; appointmentId?: string }>();
  const initialKind = RECORD_KINDS.some((k) => k.value === params.kind) ? (params.kind as RecordKind) : 'lab_report';
  const [file, setFile] = useState<PickedFile | null>(null);
  const [kind, setKind] = useState<RecordKind>(initialKind);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(dateKey(new Date()));
  const [notes, setNotes] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);
  const fileRef = useRef<PickedFile | null>(null);
  const notesRef = useRef<InputRef>(null);

  useEffect(() => {
    void Promise.all([getSettings(), listProfiles()]).then(([s, ps]) => {
      setProfiles(ps);
      setProfileId(s.activeProfileId ?? ps[0]?.id ?? '');
    });
    // A picked file that was never saved is removed when leaving the screen.
    return () => {
      if (!saved.current && fileRef.current) void discardFile(fileRef.current.fileName);
    };
  }, []);

  const choose = async (how: 'camera' | 'photo' | 'file') => {
    try {
      const f = how === 'camera' ? await takePhoto() : how === 'photo' ? await pickPhoto() : await pickFile();
      if (!f) return;
      if (fileRef.current) void discardFile(fileRef.current.fileName);
      fileRef.current = f;
      setFile(f);
    } catch (e) {
      Alert.alert('Could not add the file', e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    if (!file || !profileId) return;
    setSaving(true);
    try {
      await addRecord({
        id: file.id,
        profileId,
        kind,
        title: title.trim() || defaultTitle(kind, formatDay(parseDateKey(date))),
        date,
        fileName: file.fileName,
        mime: file.mime,
        vitalId: null,
        appointmentId: params.appointmentId ?? null,
        notes,
      });
      saved.current = true;
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Add a record' }} />
      <Screen edges={['bottom']} footer={<Button title="Save record" onPress={save} loading={saving} disabled={!file || !profileId} />}>
        {file ? (
          <View style={styles.preview}>
            {file.mime.startsWith('image/') ? (
              <Image source={{ uri: recordUri(file.fileName) }} style={StyleSheet.absoluteFill} contentFit="contain" />
            ) : (
              <View style={{ alignItems: 'center', gap: space.sm }}>
                <Ionicons name="document-attach-outline" size={48} color={colors.primary} />
                <Text style={type.h3}>PDF added</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.preview, { gap: space.sm }]}>
            <Ionicons name="images-outline" size={42} color={colors.inkFaint} />
            <Text style={type.small}>Add a photo or a PDF</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>
          <Button title="Camera" icon="camera-outline" small onPress={() => void choose('camera')} style={{ flex: 1 }} />
          <Button title="Gallery" icon="image-outline" kind="secondary" small onPress={() => void choose('photo')} style={{ flex: 1 }} />
          <Button title="PDF" icon="document-outline" kind="secondary" small onPress={() => void choose('file')} style={{ flex: 1 }} />
        </View>

        {profiles.length > 1 ? (
          <>
            <FieldLabel>For</FieldLabel>
            <ChipRow>
              {profiles.map((p) => (
                <Chip key={p.id} label={p.name} selected={profileId === p.id} color={p.color} onPress={() => setProfileId(p.id)} />
              ))}
            </ChipRow>
          </>
        ) : null}
        <FieldLabel>Type</FieldLabel>
        <ChipRow>
          {RECORD_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </ChipRow>
        <Field
          label="Title (optional)"
          placeholder={defaultTitle(kind, formatDay(parseDateKey(date)))}
          value={title}
          onChangeText={setTitle}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => notesRef.current?.focus()}
        />
        <FieldLabel>Date of the report</FieldLabel>
        <View style={{ marginBottom: space.lg }}>
          <DateButton value={date} onChange={(k) => setDate(k > dateKey(new Date()) ? dateKey(new Date()) : k)} />
        </View>
        <Field
          ref={notesRef}
          label="Notes (optional)"
          placeholder="e.g. HbA1c 6.8, doctor said repeat in 3 months"
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 70, textAlignVertical: 'top' }}
        />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  preview: {
    height: 260,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: space.md,
  },
});
