import React, { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { deleteAppointment, getAppointment, getProfile, getSettings, listProfiles, saveAppointment, setAppointmentDone } from '@/db/repo';
import type { Appointment } from '@/domain/appointments';
import type { Profile } from '@/domain/types';
import { addDays, dateKey, parseSlot } from '@/domain/time';
import { validatePersonName } from '@/domain/validate';
import { Button, Chip, ChipRow, DateButton, Field, FieldLabel, type InputRef, Screen, TimeButton } from '@/ui/components';
import { space, type } from '@/ui/theme';

export default function EditAppointment() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing, setExisting] = useState<Appointment | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [title, setTitle] = useState('');
  const [doctor, setDoctor] = useState('');
  const [place, setPlace] = useState('');
  const [day, setDay] = useState(dateKey(addDays(new Date(), 1)));
  const [time, setTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const doctorRef = useRef<InputRef>(null);
  const placeRef = useRef<InputRef>(null);

  useEffect(() => {
    (async () => {
      const [s, ps] = await Promise.all([getSettings(), listProfiles()]);
      setProfiles(ps);
      if (id) {
        const a = await getAppointment(id);
        if (a && !a.deletedAt) {
          setExisting(a);
          setProfileId(a.profileId);
          setTitle(a.title);
          setDoctor(a.doctor);
          setPlace(a.place);
          setDay(a.at.slice(0, 10));
          setTime(a.at.slice(11));
          setNotes(a.notes);
          return;
        }
      }
      const pid = s.activeProfileId ?? ps[0]?.id ?? '';
      setProfileId(pid);
      const p = pid ? await getProfile(pid) : null;
      if (p?.doctorName) setDoctor(p.doctorName);
    })();
  }, [id]);

  const doctorError = validatePersonName(doctor);
  const titleError = title.trim().length > 0 && title.trim().length < 2 ? 'What is the visit for?' : undefined;
  const hasErrors = Boolean(doctorError || title.trim().length < 2);

  const save = async () => {
    if (title.trim().length < 2) {
      setError('What is the visit for?');
      return;
    }
    if (doctorError) return;
    const at = `${day}T${time}`;
    if (!existing && parseSlot(at) < new Date()) {
      Alert.alert('Check the date', 'This time has already passed.');
      return;
    }
    setSaving(true);
    try {
      await saveAppointment(existing?.id ?? null, { profileId, title, doctor, place, at, notes });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    existing &&
    Alert.alert('Delete this appointment?', existing.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAppointment(existing.id);
          router.back();
        },
      },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Appointment' : 'New appointment' }} />
      <Screen edges={['bottom']} footer={<Button title={existing ? 'Save changes' : 'Save appointment'} onPress={save} loading={saving} disabled={hasErrors} />}>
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
        <Field
          label="Visit for"
          placeholder="e.g. BP check-up"
          value={title}
          onChangeText={(t) => { setTitle(t); setError(undefined); }}
          error={error ?? titleError}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => doctorRef.current?.focus()}
        />
        <Field
          ref={doctorRef}
          label="Doctor (optional)"
          placeholder="e.g. Dr. Rao"
          value={doctor}
          onChangeText={setDoctor}
          error={doctorError}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => placeRef.current?.focus()}
        />
        <Field
          ref={placeRef}
          label="Place (optional)"
          placeholder="e.g. Apollo Clinic, Kondapur"
          value={place}
          onChangeText={setPlace}
          returnKeyType="done"
        />
        <FieldLabel>When</FieldLabel>
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg, flexWrap: 'wrap' }}>
          <DateButton value={day} onChange={setDay} minimum={existing ? undefined : dateKey(new Date())} />
          <TimeButton value={time} onChange={setTime} />
        </View>
        <Field
          label="Notes (optional)"
          placeholder="e.g. Take fasting sugar report. Ask about the cough."
          value={notes}
          onChangeText={setNotes}
          multiline
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
        <Text style={[type.small, { marginBottom: space.lg }]}>You get a reminder at 7 PM the day before and 2 hours before.</Text>
        {existing ? (
          <View style={{ gap: space.sm }}>
            <Button
              title={existing.done ? 'Mark as not done' : 'Mark as done'}
              icon="checkmark-done-outline"
              kind="secondary"
              onPress={async () => {
                await setAppointmentDone(existing.id, !existing.done);
                router.back();
              }}
            />
            <Button title="Delete appointment" icon="trash-outline" kind="danger" onPress={() => void remove()} />
          </View>
        ) : null}
      </Screen>
    </>
  );
}
