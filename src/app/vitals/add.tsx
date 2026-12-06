import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { addRecord, addVital, getSettings, listProfiles } from '@/db/repo';
import { discardFile, pickPhoto, recordUri, takePhoto, type PickedFile } from '@/records/files';
import { takePendingScan } from '@/scan/reader';
import { Image } from 'expo-image';
import type { Profile } from '@/domain/types';
import { dateKey, timeOf } from '@/domain/time';
import {
  classifyVital,
  formatVital,
  FLAG_LABEL,
  SUGAR_CONTEXTS,
  validateVital,
  vitalMeta,
  VITALS,
  type SugarContext,
  type VitalKind,
} from '@/domain/vitals';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, type InputRef, Pill, Screen, TimeButton, ToggleRow } from '@/ui/components';
import { FLAG_COLORS } from '@/ui/labels';
import { colors, space, type } from '@/ui/theme';

function num(s: string): number {
  const t = s.trim().replace(',', '.');
  return t ? Number(t) : NaN;
}

export default function AddVital() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const initial = VITALS.some((v) => v.kind === params.kind) ? (params.kind as VitalKind) : 'bp';
  const [kind, setKind] = useState<VitalKind>(initial);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [context, setContext] = useState<SugarContext>('fasting');
  const [day, setDay] = useState(dateKey(new Date()));
  const [time, setTime] = useState(timeOf(new Date()));
  const [note, setNote] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const photoRef = useRef<PickedFile | null>(null);
  const saved = useRef(false);
  // Set when the numbers came from "Scan the machine": the user must check them.
  const [scan, setScan] = useState<{ found: boolean; warnings: string[] } | null>(null);
  const [pulse, setPulse] = useState<number | null>(null);
  const [savePulse, setSavePulse] = useState(true);
  const lowerRef = useRef<InputRef>(null);
  const noteRef = useRef<InputRef>(null);

  // Picks up a photo (and maybe numbers) from the scan screen when this form opens or comes back into view.
  useFocusEffect(
    useCallback(() => {
      const p = takePendingScan();
      if (!p) return;
      setKind(p.kind);
      setA(p.prefill.a);
      setB(p.prefill.b);
      setPulse(p.prefill.pulse);
      setSavePulse(p.prefill.pulse !== null);
      setScan({ found: p.prefill.found, warnings: p.prefill.warnings });
      if (photoRef.current && photoRef.current.fileName !== p.photo.fileName) void discardFile(photoRef.current.fileName);
      photoRef.current = p.photo;
      setPhoto(p.photo);
    }, []),
  );

  useEffect(() => {
    void Promise.all([getSettings(), listProfiles()]).then(([s, ps]) => {
      setProfiles(ps);
      setProfileId(s.activeProfileId ?? ps[0]?.id ?? '');
    });
    return () => {
      if (!saved.current && photoRef.current) void discardFile(photoRef.current.fileName);
    };
  }, []);

  const addPhoto = async (how: 'camera' | 'gallery') => {
    const f = how === 'camera' ? await takePhoto() : await pickPhoto();
    if (!f) return;
    if (photoRef.current) void discardFile(photoRef.current.fileName);
    photoRef.current = f;
    setPhoto(f);
  };

  const m = vitalMeta(kind);
  const v1 = num(a);
  const v2 = kind === 'bp' ? num(b) : null;
  const err = a ? validateVital(kind, v1, v2) : null;
  const flag = a && !err ? classifyVital({ kind, value1: v1, value2: v2, context: kind === 'sugar' ? context : '' }) : null;

  const save = async () => {
    const e = validateVital(kind, v1, v2);
    if (e) {
      Alert.alert('Check the reading', e);
      return;
    }
    const [h, mi] = time.split(':').map(Number);
    const [y, mo, d] = day.split('-').map(Number);
    const takenAt = new Date(y, mo - 1, d, h, mi);
    if (takenAt.getTime() > Date.now() + 5 * 60_000) {
      Alert.alert('Check the time', 'The reading is in the future.');
      return;
    }
    setSaving(true);
    try {
      const vital = await addVital({
        profileId,
        kind,
        value1: v1,
        value2: kind === 'bp' ? v2 : null,
        context: kind === 'sugar' ? context : '',
        takenAt: takenAt.toISOString(),
        note,
      });
      if (kind === 'bp' && pulse !== null && savePulse && !validateVital('pulse', pulse, null)) {
        await addVital({
          profileId,
          kind: 'pulse',
          value1: pulse,
          value2: null,
          context: '',
          takenAt: takenAt.toISOString(),
          note,
        });
      }
      if (photo) {
        await addRecord({
          id: photo.id,
          profileId,
          kind: 'device_reading',
          title: `${m.label} ${formatVital(vital)} ${m.unit}`,
          date: day,
          fileName: photo.fileName,
          mime: photo.mime,
          vitalId: vital.id,
          appointmentId: null,
          notes: note,
        });
      }
      saved.current = true;
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Log a reading' }} />
      <Screen edges={['bottom']} footer={<Button title="Save reading" onPress={save} loading={saving} disabled={!a || !profileId} />}>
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
        <FieldLabel>What</FieldLabel>
        <ChipRow>
          {VITALS.map((v) => (
            <Chip
              key={v.kind}
              label={v.label}
              selected={kind === v.kind}
              onPress={() => {
                setKind(v.kind);
                setA('');
                setB('');
                setPulse(null);
                setScan(null);
              }}
            />
          ))}
        </ChipRow>

        {kind === 'bp' || kind === 'sugar' ? (
          <Button
            title={scan ? 'Scan again' : 'Scan the machine'}
            icon="scan-outline"
            kind="secondary"
            small
            onPress={() => router.push(`/vitals/scan?kind=${kind}&from=add`)}
            style={{ marginBottom: space.lg }}
          />
        ) : null}
        {scan ? (
          <View style={{ backgroundColor: colors.dueSoft, borderRadius: 12, padding: space.md, marginBottom: space.lg }}>
            <Text style={[type.h3, { color: colors.due }]}>
              {scan.found ? 'Read from the photo: check every number' : 'Type the numbers from the photo'}
            </Text>
            {scan.warnings.map((w) => (
              <Text key={w} style={[type.small, { marginTop: 4, color: colors.ink }]}>
                {w}
              </Text>
            ))}
          </View>
        ) : null}

        {kind === 'bp' ? (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Upper (systolic)"
                placeholder="120"
                keyboardType="number-pad"
                value={a}
                onChangeText={setA}
                autoFocus
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => lowerRef.current?.focus()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                ref={lowerRef}
                label="Lower (diastolic)"
                placeholder="80"
                keyboardType="number-pad"
                value={b}
                onChangeText={setB}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => noteRef.current?.focus()}
              />
            </View>
          </View>
        ) : (
          <Field
            label={`${m.label} (${m.unit})`}
            placeholder={kind === 'sugar' ? '110' : kind === 'weight' ? '68.5' : kind === 'pulse' ? '72' : kind === 'spo2' ? '98' : '98.6'}
            keyboardType="decimal-pad"
            value={a}
            onChangeText={setA}
            autoFocus
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => noteRef.current?.focus()}
          />
        )}
        {kind === 'bp' && pulse !== null ? (
          <ToggleRow title={`Also save pulse: ${pulse} bpm`} sub="Read from the same screen" value={savePulse} onChange={setSavePulse} />
        ) : null}
        {err ? <Text style={[type.small, { color: colors.danger, marginTop: -space.sm, marginBottom: space.md }]}>{err}</Text> : null}
        {flag ? (
          <View style={{ marginTop: -space.sm, marginBottom: space.lg }}>
            <Pill label={FLAG_LABEL[flag]} fg={FLAG_COLORS[flag].fg} bg={FLAG_COLORS[flag].bg} />
            {flag !== 'normal' ? (
              <Text style={[type.small, { marginTop: 6 }]}>
                Outside the usual range for most adults. If this keeps happening, or you feel unwell, talk to your doctor.
              </Text>
            ) : null}
          </View>
        ) : null}

        {kind === 'sugar' ? (
          <>
            <FieldLabel>When</FieldLabel>
            <ChipRow>
              {SUGAR_CONTEXTS.map((c) => (
                <Chip key={c.value} label={c.label} selected={context === c.value} onPress={() => setContext(c.value)} />
              ))}
            </ChipRow>
          </>
        ) : null}

        <FieldLabel>Taken</FieldLabel>
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg, flexWrap: 'wrap' }}>
          <DateButton value={day} onChange={setDay} />
          <TimeButton value={time} onChange={setTime} />
        </View>
        <Field ref={noteRef} label="Note (optional)" placeholder="e.g. after a walk" value={note} onChangeText={setNote} returnKeyType="done" />

        <FieldLabel>Photo of the machine (optional)</FieldLabel>
        {photo ? (
          <View style={{ marginBottom: space.md }}>
            <Image source={{ uri: recordUri(photo.fileName) }} style={{ width: '100%', height: 200, borderRadius: 12, backgroundColor: '#0E1716' }} contentFit="contain" />
            <Text style={[type.small, { marginTop: 6 }]}>Check the numbers above match the screen. The photo is saved with this reading.</Text>
          </View>
        ) : (
          <Text style={[type.small, { marginBottom: space.sm }]}>
            Keeps proof of the reading for your doctor. It is saved in Records too.
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title={photo ? 'Retake' : 'Take photo'} icon="camera-outline" kind="secondary" small onPress={() => void addPhoto('camera')} style={{ flex: 1 }} />
          <Button title="Gallery" icon="image-outline" kind="ghost" small onPress={() => void addPhoto('gallery')} style={{ flex: 1 }} />
        </View>
      </Screen>
    </>
  );
}
