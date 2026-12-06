import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { createMedicine, getMedicine, getSettings, listAllMedicineNames, listProfiles, updateMedicine, updateSettings } from '@/db/repo';
import type { FoodInstruction, Frequency, MedicineForm, Profile } from '@/domain/types';
import { addDays, dateKey, daysBetween, formatDay, formatTime12, parseDateKey, sortTimes, weekdayShort } from '@/domain/time';
import { validateMedicine, type MedicineDraft } from '@/domain/validate';
import { allergyMatches } from '@/domain/health';
import { suggestMedicineNames } from '@/domain/medicineNames';
import { COMMON_SHORTHANDS, DEFAULT_ROUTINE, parseShorthand, toShorthand, type Routine } from '@/domain/routine';
import { requestPermission, getPermission } from '@/notify/reminders';
import {
  Button,
  Chip,
  ChipRow,
  DateButton,
  Field,
  FieldLabel,
  type InputRef,
  Screen,
  SectionLabel,
  Stepper,
  TimeButton,
  ToggleRow,
} from '@/ui/components';
import { FOODS, FORMS, FREQUENCIES, UNITS } from '@/ui/labels';
import { colors, medicineColors, space, type } from '@/ui/theme';

const DEFAULT_TIMES: Record<number, string[]> = {
  1: ['09:00'],
  2: ['09:00', '21:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
};

function emptyDraft(profileId: string): MedicineDraft {
  return {
    profileId,
    name: '',
    form: 'tablet',
    doseAmount: 1,
    doseUnit: 'tablet',
    strength: '',
    food: 'any',
    notes: '',
    color: medicineColors[Math.floor(Math.random() * medicineColors.length)],
    frequency: 'daily',
    times: ['09:00'],
    weekdays: [1, 2, 3, 4, 5],
    intervalDays: 2,
    startDate: dateKey(new Date()),
    endDate: null,
    stock: null,
    refillAt: null,
    paused: false,
  };
}

function numOrNull(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export default function EditMedicine() {
  const { id, copyFrom } = useLocalSearchParams<{ id?: string; copyFrom?: string }>();
  const strengthRef = useRef<InputRef>(null);
  const refillRef = useRef<InputRef>(null);
  const [draft, setDraft] = useState<MedicineDraft | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [pastNames, setPastNames] = useState<string[]>([]);
  const [stockText, setStockText] = useState('');
  const [refillText, setRefillText] = useState('');
  const [durationDays, setDurationDays] = useState(7);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [routine, setRoutine] = useState<Routine>(DEFAULT_ROUTINE);
  const [shortText, setShortText] = useState('');
  const [shortError, setShortError] = useState<string | undefined>();

  useEffect(() => {
    (async () => {
      const [s, ps, names] = await Promise.all([getSettings(), listProfiles(), listAllMedicineNames()]);
      setProfiles(ps);
      setPastNames(names);
      setRoutine(s.routine);
      if (id) {
        const m = await getMedicine(id);
        if (m) {
          const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = m;
          setDraft(rest);
          setStockText(m.stock != null ? String(m.stock) : '');
          setRefillText(m.refillAt != null ? String(m.refillAt) : '');
          if (m.endDate) setDurationDays(Math.max(1, daysBetween(parseDateKey(m.startDate), parseDateKey(m.endDate)) + 1));
          return;
        }
      }
      if (copyFrom) {
        const m = await getMedicine(copyFrom);
        if (m) {
          const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = m;
          setDraft({
            ...rest,
            name: '',
            strength: '',
            stock: null,
            refillAt: null,
            notes: '',
            paused: false,
          });
          if (m.endDate) setDurationDays(Math.max(1, daysBetween(parseDateKey(m.startDate), parseDateKey(m.endDate)) + 1));
          return;
        }
      }
      const base = emptyDraft(s.activeProfileId ?? ps[0]?.id ?? '');
      const form = s.lastMedicineForm ?? 'tablet';
      const unit = FORMS.find((f) => f.value === form)?.unit ?? 'tablet';
      setDraft({ ...base, form, doseUnit: unit, food: s.lastMedicineFood ?? 'any' });
    })();
  }, [id, copyFrom]);

  const set = <K extends keyof MedicineDraft>(k: K, v: MedicineDraft[K]) =>
    setDraft((d) => (d ? { ...d, [k]: v } : d));

  const hasEnd = !!draft?.endDate;
  const endFromDuration = useMemo(
    () => (draft ? dateKey(addDays(parseDateKey(draft.startDate), Math.max(1, durationDays) - 1)) : ''),
    [draft, durationDays],
  );

  if (!draft) return <Screen>{null}</Screen>;

  const setForm = (form: MedicineForm) => {
    const unit = FORMS.find((f) => f.value === form)?.unit ?? 'dose';
    setDraft((d) => (d ? { ...d, form, doseUnit: unit } : d));
  };

  const setTimesPerDay = (n: number) => set('times', DEFAULT_TIMES[n] ?? DEFAULT_TIMES[1]);

  const applyShorthand = (text: string) => {
    const r = parseShorthand(text, routine);
    if (!r.ok) {
      setShortError(r.error);
      return;
    }
    setShortError(undefined);
    setShortText(text);
    setDraft((d) => (d ? { ...d, times: r.times, doseAmount: r.doseAmount } : d));
  };
  const currentShort = toShorthand(draft.times, draft.doseAmount, routine);

  const save = async () => {
    const stock = numOrNull(stockText);
    const refillAt = numOrNull(refillText);
    const final: MedicineDraft = {
      ...draft,
      name: draft.name.trim(),
      times: draft.frequency === 'as_needed' ? [] : sortTimes(draft.times),
      stock: stock != null && Number.isNaN(stock) ? -1 : stock,
      refillAt: refillAt != null && Number.isNaN(refillAt) ? -1 : refillAt,
    };
    const e = validateMedicine(final);
    if (!final.profileId) e.profileId = 'Choose who this medicine is for.';
    setErrors(e);
    if (Object.keys(e).length) {
      Alert.alert('Check the form', Object.values(e)[0]);
      return;
    }
    const owner = profiles.find((p) => p.id === final.profileId);
    const clash = owner ? allergyMatches(final.name, owner.allergies) : [];
    if (clash.length) {
      const go = await new Promise<boolean>((resolve) =>
        Alert.alert(
          'Possible allergy',
          `${owner?.name} is listed as allergic to ${clash.join(', ')}. ${final.name} may be related. Check with a doctor or pharmacist before taking it.`,
          [
            { text: 'Go back', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Save anyway', style: 'destructive', onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        ),
      );
      if (!go) return;
    }
    setSaving(true);
    try {
      if (id) {
        await updateMedicine(id, final);
        if ((await getPermission()) === 'undetermined') await requestPermission();
        router.back();
      } else {
        await createMedicine(final);
        await updateSettings({
          activeProfileId: final.profileId,
          lastMedicineForm: final.form,
          lastMedicineFood: final.food,
        });
        setPastNames((prev) => [final.name, ...prev.filter((n) => n.toLowerCase() !== final.name.toLowerCase())]);
        if ((await getPermission()) === 'undetermined') await requestPermission();
        Alert.alert('Saved', `${final.name} added.`, [
          {
            text: 'Add another',
            onPress: () => {
              setDraft((d) =>
                d
                  ? {
                      ...d,
                      name: '',
                      strength: '',
                      stock: null,
                      refillAt: null,
                      notes: '',
                      color: medicineColors[Math.floor(Math.random() * medicineColors.length)],
                    }
                  : d,
              );
              setStockText('');
              setRefillText('');
              setErrors({});
            },
          },
          { text: 'Done', onPress: () => router.back() },
        ]);
      }
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit medicine' : 'Add medicine' }} />
      <Screen edges={['bottom']} footer={<Button title={id ? 'Save changes' : 'Save medicine'} onPress={save} loading={saving} />}>
        {profiles.length > 1 ? (
          <>
            <FieldLabel error={errors.profileId}>For</FieldLabel>
            <ChipRow>
              {profiles.map((p) => (
                <Chip key={p.id} label={p.name} selected={draft.profileId === p.id} color={p.color} onPress={() => set('profileId', p.id)} />
              ))}
            </ChipRow>
          </>
        ) : null}

        <Field
          label="Medicine name"
          placeholder="e.g. Paracetamol"
          value={draft.name}
          onChangeText={(t) => set('name', t)}
          error={errors.name}
          autoCapitalize="words"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => strengthRef.current?.focus()}
        />
        {(() => {
          const suggestions = suggestMedicineNames(draft.name, pastNames);
          return suggestions.length > 0 ? (
            <ChipRow>
              {suggestions.map((s) => (
                <Chip key={s} label={s} onPress={() => set('name', s)} />
              ))}
            </ChipRow>
          ) : null;
        })()}
        {(() => {
          const owner = profiles.find((p) => p.id === draft.profileId);
          const clash = owner && draft.name.trim().length >= 3 ? allergyMatches(draft.name, owner.allergies) : [];
          return clash.length ? (
            <Text style={[type.small, { color: colors.danger, marginTop: -space.sm, marginBottom: space.lg, fontWeight: '600' }]}>
              Possible match with {owner?.name}&apos;s allergy: {clash.join(', ')}. Check with a doctor or pharmacist.
            </Text>
          ) : null;
        })()}
        <Field
          ref={strengthRef}
          label="Strength (optional)"
          placeholder="e.g. 500 mg"
          value={draft.strength}
          onChangeText={(t) => set('strength', t)}
          returnKeyType="done"
        />

        <FieldLabel>Type</FieldLabel>
        <ChipRow>
          {FORMS.map((f) => (
            <Chip key={f.value} label={f.label} selected={draft.form === f.value} onPress={() => setForm(f.value)} />
          ))}
        </ChipRow>

        <FieldLabel error={errors.doseAmount || errors.doseUnit}>Dose each time</FieldLabel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md }}>
          <Stepper value={draft.doseAmount} onChange={(v) => set('doseAmount', v)} min={0.25} max={100} step={draft.doseAmount < 1 ? 0.25 : draft.doseUnit === 'ml' ? 2.5 : 0.5} />
          <Text style={type.body}>{draft.doseUnit}</Text>
        </View>
        <ChipRow>
          {UNITS.map((u) => (
            <Chip key={u} label={u} selected={draft.doseUnit === u} onPress={() => set('doseUnit', u)} />
          ))}
        </ChipRow>

        <FieldLabel>When to take it</FieldLabel>
        <ChipRow>
          {FOODS.map((f) => (
            <Chip key={f.value} label={f.label} selected={draft.food === f.value} onPress={() => set('food', f.value as FoodInstruction)} />
          ))}
        </ChipRow>

        <SectionLabel>Schedule</SectionLabel>
        <ChipRow>
          {FREQUENCIES.map((f) => (
            <Chip
              key={f.value}
              label={f.label}
              selected={draft.frequency === f.value}
              onPress={() => {
                set('frequency', f.value as Frequency);
                if (f.value !== 'as_needed' && draft.times.length === 0) set('times', ['09:00']);
              }}
            />
          ))}
        </ChipRow>

        {draft.frequency === 'weekdays' ? (
          <>
            <FieldLabel error={errors.weekdays}>On these days</FieldLabel>
            <ChipRow>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                const on = draft.weekdays.includes(d);
                return (
                  <Chip
                    key={d}
                    label={weekdayShort(d)}
                    selected={on}
                    onPress={() => set('weekdays', on ? draft.weekdays.filter((x) => x !== d) : [...draft.weekdays, d])}
                  />
                );
              })}
            </ChipRow>
          </>
        ) : null}

        {draft.frequency === 'interval' ? (
          <View style={{ marginBottom: space.lg }}>
            <FieldLabel error={errors.intervalDays}>Every how many days?</FieldLabel>
            <Stepper value={draft.intervalDays} onChange={(v) => set('intervalDays', v)} min={2} max={30} suffix="days" />
            <Text style={[type.small, { marginTop: 6 }]}>Counted from the start date.</Text>
          </View>
        ) : null}

        {draft.frequency !== 'as_needed' ? (
          <>
            <FieldLabel>Like on the prescription</FieldLabel>
            <ChipRow>
              {COMMON_SHORTHANDS.map((c) => (
                <Chip key={c} label={c} selected={currentShort === c} onPress={() => applyShorthand(c)} />
              ))}
            </ChipRow>
            <Field
              label="Or type it"
              placeholder="e.g. 1-0-1 or ½-0-½"
              value={shortText}
              onChangeText={(t) => {
                setShortText(t);
                setShortError(undefined);
              }}
              onSubmitEditing={() => applyShorthand(shortText)}
              onBlur={() => (shortText.trim() ? applyShorthand(shortText) : undefined)}
              returnKeyType="done"
              error={shortError}
              hint={`Morning ${formatTime12(routine.morning)}, afternoon ${formatTime12(routine.afternoon)}, night ${formatTime12(routine.night)}. Change these in Settings.`}
            />
            <FieldLabel error={errors.times}>Times</FieldLabel>
            <ChipRow>
              {[1, 2, 3, 4].map((n) => (
                <Chip key={n} label={`${n}× a day`} selected={draft.times.length === n} onPress={() => setTimesPerDay(n)} />
              ))}
            </ChipRow>
            <View style={{ gap: space.sm, marginBottom: space.md }}>
              {draft.times.map((t, i) => (
                <TimeButton
                  key={`${i}-${t}`}
                  value={t}
                  onChange={(nt) => set('times', draft.times.map((x, j) => (j === i ? nt : x)))}
                  onRemove={draft.times.length > 1 ? () => set('times', draft.times.filter((_, j) => j !== i)) : undefined}
                />
              ))}
            </View>
            {draft.times.length < 8 ? (
              <Button
                title="Add a time"
                icon="add"
                kind="ghost"
                small
                onPress={() => set('times', [...draft.times, '12:00'])}
                style={{ alignSelf: 'flex-start', marginBottom: space.lg }}
              />
            ) : null}

            <FieldLabel error={errors.startDate}>Starts</FieldLabel>
            <View style={{ marginBottom: space.lg }}>
              <DateButton
                value={draft.startDate}
                onChange={(k) => {
                  setDraft((d) =>
                    d ? { ...d, startDate: k, endDate: d.endDate ? dateKey(addDays(parseDateKey(k), Math.max(1, durationDays) - 1)) : null } : d,
                  );
                }}
              />
            </View>

            <ToggleRow
              title="Fixed number of days"
              sub={hasEnd ? `Ends ${formatDay(parseDateKey(draft.endDate as string))}` : 'Off: keeps going until you stop it'}
              value={hasEnd}
              onChange={(v) => set('endDate', v ? endFromDuration : null)}
            />
            {hasEnd ? (
              <View style={{ marginTop: space.md, marginBottom: space.lg }}>
                <FieldLabel error={errors.endDate}>For how many days?</FieldLabel>
                <Stepper
                  value={durationDays}
                  onChange={(v) => {
                    setDurationDays(v);
                    set('endDate', dateKey(addDays(parseDateKey(draft.startDate), Math.max(1, v) - 1)));
                  }}
                  min={1}
                  max={365}
                  suffix="days"
                />
              </View>
            ) : null}
          </>
        ) : (
          <Text style={[type.small, { marginBottom: space.lg }]}>
            No reminders. Log a dose from the Today screen whenever you take one.
          </Text>
        )}

        <SectionLabel>Stock (optional)</SectionLabel>
        <Field
          label={`How many ${draft.doseUnit}s do you have?`}
          placeholder="e.g. 30"
          keyboardType="decimal-pad"
          value={stockText}
          onChangeText={setStockText}
          error={errors.stock}
          hint="Each dose you take is subtracted."
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => refillRef.current?.focus()}
        />
        <Field
          ref={refillRef}
          label="Remind me to refill at"
          placeholder="e.g. 5"
          keyboardType="decimal-pad"
          value={refillText}
          onChangeText={setRefillText}
          error={errors.refillAt}
          returnKeyType="done"
        />

        <SectionLabel>Look and notes</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginBottom: space.lg }}>
          {medicineColors.map((c) => (
            <Pressable
              key={c}
              onPress={() => set('color', c)}
              accessibilityRole="button"
              accessibilityLabel="Colour"
              accessibilityState={{ selected: draft.color === c }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: c,
                borderWidth: 3,
                borderColor: draft.color === c ? colors.ink : 'transparent',
              }}
            />
          ))}
        </View>
        <Field
          label="Notes (optional)"
          placeholder="e.g. Prescribed by Dr. Rao for BP"
          value={draft.notes}
          onChangeText={(t) => set('notes', t)}
          multiline
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
        <Text style={[type.small, { color: colors.inkFaint }]}>
          {"Medic is a reminder tool. Always follow your doctor's or pharmacist's instructions."}
        </Text>
      </Screen>
    </>
  );
}
