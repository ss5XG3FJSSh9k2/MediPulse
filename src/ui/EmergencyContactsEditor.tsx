import React, { useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';

import { EMERGENCY_RELATIONS } from '@/domain/health';
import type { EmergencyContact } from '@/domain/types';
import { validatePersonName, validatePhone } from '@/domain/validate';
import { Button, Card, Chip, ChipRow, Field, FieldLabel, type InputRef, Pill } from './components';
import { colors, radius, space, type } from './theme';

export type PickedContactResult = {
  name: string;
  phones: { label?: string; number: string }[];
};

export async function pickDeviceContact(): Promise<PickedContactResult | null> {
  const current = await getPermissionsAsync();
  if (current.status !== 'granted') {
    const res = await requestPermissionsAsync();
    if (res.status !== 'granted') return null;
  }
  const picked = await Contact.presentPicker();
  if (!picked) return null;
  const details = await picked.getDetails([
    ContactField.FULL_NAME,
    ContactField.GIVEN_NAME,
    ContactField.FAMILY_NAME,
    ContactField.PHONES,
  ]);
  const fullName =
    details.fullName?.trim() ||
    [details.givenName, details.familyName].filter(Boolean).join(' ').trim();
  const phones = (details.phones ?? [])
    .map((ph) => ({ label: ph.label ?? undefined, number: ph.number?.trim() ?? '' }))
    .filter((ph) => ph.number.length > 0);
  return { name: fullName, phones };
}

export function EmergencyContactsEditor({
  contacts,
  onChange,
  max = 5,
}: {
  contacts: EmergencyContact[];
  onChange: (next: EmergencyContact[]) => void;
  max?: number;
}) {
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftRelation, setDraftRelation] = useState('');
  const [phoneChoice, setPhoneChoice] = useState<PickedContactResult | null>(null);
  const phoneRef = useRef<InputRef>(null);

  const openNew = () => {
    setDraftName('');
    setDraftPhone('');
    setDraftRelation('');
    setEditingIndex('new');
  };

  const openEdit = (idx: number) => {
    const c = contacts[idx];
    setDraftName(c.name);
    setDraftPhone(c.phone);
    setDraftRelation(c.relation);
    setEditingIndex(idx);
  };

  const nameErr = draftName.trim() ? validatePersonName(draftName, { required: true }) : 'Enter a name.';
  const phoneErr = draftPhone.trim() ? validatePhone(draftPhone) : 'Enter a phone number.';
  const canSave = !nameErr && !phoneErr;

  const saveDraft = () => {
    if (!canSave) return;
    const item: EmergencyContact = {
      name: draftName.trim(),
      phone: draftPhone.trim(),
      relation: draftRelation.trim(),
    };
    if (editingIndex === 'new') {
      onChange([...contacts, item].slice(0, max));
    } else if (typeof editingIndex === 'number') {
      onChange(contacts.map((c, i) => (i === editingIndex ? item : c)));
    }
    setEditingIndex(null);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= contacts.length) return;
    const copy = [...contacts];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const remove = (idx: number) => {
    onChange(contacts.filter((_, i) => i !== idx));
  };

  const pickFromPhone = async (forNewDirect: boolean) => {
    try {
      const res = await pickDeviceContact();
      if (!res) return;
      if (res.phones.length === 0) {
        if (forNewDirect) {
          setDraftName(res.name);
          setDraftPhone('');
          setDraftRelation('');
          setEditingIndex('new');
        } else if (res.name) {
          setDraftName(res.name);
        }
        return;
      }
      if (res.phones.length === 1) {
        if (forNewDirect) {
          setDraftName(res.name);
          setDraftPhone(res.phones[0].number);
          setDraftRelation('');
          setEditingIndex('new');
        } else {
          if (res.name) setDraftName(res.name);
          setDraftPhone(res.phones[0].number);
        }
        return;
      }
      setPhoneChoice(res);
    } catch (e) {
      Alert.alert('Could not open contacts', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={{ marginBottom: space.md }}>
      {contacts.map((c, idx) => (
        <Card key={`${c.phone}-${idx}`} style={{ marginBottom: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                <Text style={type.h3}>{c.name || 'Emergency contact'}</Text>
                {idx === 0 ? <Pill label="Main" fg={colors.danger} bg="#FDECEC" /> : null}
              </View>
              <Text style={[type.small, { marginTop: 2 }]}>
                {[c.relation, c.phone].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {contacts.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Pressable
                  onPress={() => move(idx, -1)}
                  disabled={idx === 0}
                  hitSlop={6}
                  style={{ padding: 6, opacity: idx === 0 ? 0.25 : 1 }}
                  accessibilityLabel="Move up"
                >
                  <Ionicons name="arrow-up" size={18} color={colors.inkSoft} />
                </Pressable>
                <Pressable
                  onPress={() => move(idx, 1)}
                  disabled={idx === contacts.length - 1}
                  hitSlop={6}
                  style={{ padding: 6, opacity: idx === contacts.length - 1 ? 0.25 : 1 }}
                  accessibilityLabel="Move down"
                >
                  <Ionicons name="arrow-down" size={18} color={colors.inkSoft} />
                </Pressable>
              </View>
            ) : null}
            <Pressable onPress={() => openEdit(idx)} hitSlop={6} style={{ padding: 6 }} accessibilityLabel={`Edit ${c.name}`}>
              <Ionicons name="create-outline" size={18} color={colors.primary} />
            </Pressable>
            <Pressable onPress={() => remove(idx)} hitSlop={6} style={{ padding: 6 }} accessibilityLabel={`Remove ${c.name}`}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          </View>
        </Card>
      ))}

      {contacts.length < max ? (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: contacts.length > 0 ? space.xs : 0 }}>
          <Button
            title="Add contact"
            icon="person-add-outline"
            kind="secondary"
            small
            onPress={openNew}
            style={{ flex: 1 }}
          />
          <Button
            title="Pick from contacts"
            icon="book-outline"
            kind="ghost"
            small
            onPress={() => void pickFromPhone(true)}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      <Modal visible={editingIndex !== null} transparent animationType="fade" onRequestClose={() => setEditingIndex(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space.lg }}
          onPress={() => setEditingIndex(null)}
        >
          <Pressable
            style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg }}
            onPress={() => undefined}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md }}>
              <Text style={type.h2}>{editingIndex === 'new' ? 'Add emergency contact' : 'Edit contact'}</Text>
              <Button
                title="Contacts"
                icon="person-outline"
                kind="ghost"
                small
                onPress={() => void pickFromPhone(false)}
              />
            </View>
            <Field
              label="Name"
              placeholder="e.g. Saheel"
              value={draftName}
              onChangeText={setDraftName}
              error={draftName.trim() ? validatePersonName(draftName, { required: true }) : undefined}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => phoneRef.current?.focus()}
            />
            <Field
              ref={phoneRef}
              label="Phone"
              placeholder="e.g. 98765 43210"
              keyboardType="phone-pad"
              value={draftPhone}
              onChangeText={setDraftPhone}
              error={draftPhone.trim() ? validatePhone(draftPhone) : undefined}
              returnKeyType="done"
            />
            <FieldLabel>Relation</FieldLabel>
            <ChipRow>
              {EMERGENCY_RELATIONS.map((r) => (
                <Chip
                  key={r}
                  label={r}
                  selected={draftRelation === r}
                  onPress={() => setDraftRelation(draftRelation === r ? '' : r)}
                />
              ))}
            </ChipRow>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Cancel" kind="ghost" onPress={() => setEditingIndex(null)} style={{ flex: 1 }} />
              <Button title="Save" onPress={saveDraft} disabled={!canSave} style={{ flex: 1 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!phoneChoice} transparent animationType="fade" onRequestClose={() => setPhoneChoice(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space.xl }}
          onPress={() => setPhoneChoice(null)}
        >
          <Pressable
            style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg }}
            onPress={() => undefined}
          >
            <Text style={type.h3}>Choose a phone number</Text>
            {phoneChoice?.name ? <Text style={[type.small, { marginTop: 2, marginBottom: space.md }]}>{phoneChoice.name}</Text> : null}
            {phoneChoice?.phones.map((ph, idx) => (
              <Pressable
                key={`${ph.number}-${idx}`}
                onPress={() => {
                  if (editingIndex === null) {
                    setDraftName(phoneChoice.name);
                    setDraftPhone(ph.number);
                    setDraftRelation('');
                    setEditingIndex('new');
                  } else {
                    if (phoneChoice.name) setDraftName(phoneChoice.name);
                    setDraftPhone(ph.number);
                  }
                  setPhoneChoice(null);
                }}
                style={{
                  paddingVertical: space.md,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.line,
                }}
              >
                <Text style={type.body}>{ph.number}</Text>
                {ph.label ? <Text style={type.small}>{ph.label}</Text> : null}
              </Pressable>
            ))}
            <Button title="Cancel" kind="ghost" onPress={() => setPhoneChoice(null)} style={{ marginTop: space.sm }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
