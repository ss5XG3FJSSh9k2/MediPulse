import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { createProfile, deleteProfile, updateProfile, updateSettings } from '@/db/repo';
import type { Profile } from '@/domain/types';
import { validatePersonName } from '@/domain/validate';
import { unpinEmergencyCard } from '@/notify/reminders';
import { useAppData } from '@/state/useData';
import { Avatar, Button, Card, Chip, ChipRow, Field, FieldLabel, Screen } from '@/ui/components';
import { colors, profileColors, space, type } from '@/ui/theme';

const RELATIONS = ['Me', 'Mother', 'Father', 'Partner', 'Child', 'Grandparent', 'Other'];

export default function Profiles() {
  const { data } = useAppData(1);
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Mother');
  const [color, setColor] = useState(profileColors[1]);
  const [error, setError] = useState<string | undefined>();

  if (!data) return <Screen edges={['bottom']}>{null}</Screen>;
  const { profiles, settings } = data;

  const startNew = () => {
    setEditing('new');
    setName('');
    setRelation('Mother');
    setColor(profileColors[profiles.length % profileColors.length]);
    setError(undefined);
  };
  const startEdit = (p: Profile) => {
    setEditing(p);
    setName(p.name);
    setRelation(p.relation || 'Other');
    setColor(p.color);
    setError(undefined);
  };

  const nameError = editing ? validatePersonName(name, { required: true }) : undefined;

  const save = async () => {
    const err = validatePersonName(name, { required: true });
    if (err) {
      setError(err);
      return;
    }
    if (editing === 'new') {
      const p = await createProfile(name, relation, color);
      await updateSettings({ activeProfileId: p.id });
    } else if (editing) {
      await updateProfile(editing.id, { name, relation, color });
    }
    setEditing(null);
  };

  const remove = (p: Profile) => {
    if (profiles.length <= 1) {
      Alert.alert('Keep at least one person', 'Add someone else first if you want to remove this one.');
      return;
    }
    Alert.alert(`Remove ${p.name}?`, 'Their medicines, reminders and history are deleted from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteProfile(p.id);
          if (settings.pinnedEmergencyProfileId === p.id) {
            await unpinEmergencyCard();
            await updateSettings({ pinnedEmergencyProfileId: null });
          }
          if (settings.activeProfileId === p.id) {
            const other = profiles.find((x) => x.id !== p.id);
            await updateSettings({ activeProfileId: other?.id ?? null });
          }
          setEditing(null);
        },
      },
    ]);
  };

  if (editing) {
    return (
      <Screen edges={['bottom']}>
        <Field label="Name" value={name} onChangeText={(t) => { setName(t); setError(undefined); }} error={error ?? (name.trim() ? nameError : undefined)} autoFocus />
        <FieldLabel>Relation</FieldLabel>
        <ChipRow>
          {RELATIONS.map((r) => (
            <Chip key={r} label={r} selected={relation === r} onPress={() => setRelation(r)} />
          ))}
        </ChipRow>
        <FieldLabel>Colour</FieldLabel>
        <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
          {profileColors.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityLabel="Colour"
              accessibilityState={{ selected: color === c }}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 3, borderColor: color === c ? colors.ink : 'transparent' }}
            />
          ))}
        </View>
        {editing !== 'new' ? (
          <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>
            <Button title="Health card" icon="heart-outline" kind="secondary" small onPress={() => router.push(`/health/${editing.id}`)} style={{ flex: 1 }} />
            <Button title="Emergency card" icon="medical-outline" kind="secondary" small onPress={() => router.push(`/emergency/${editing.id}`)} style={{ flex: 1 }} />
          </View>
        ) : null}
        <Button title="Save" onPress={save} disabled={Boolean(nameError)} />
        <Button title="Cancel" kind="ghost" onPress={() => setEditing(null)} style={{ marginTop: space.sm }} />
        {editing !== 'new' ? (
          <Button title="Remove this person" kind="danger" onPress={() => remove(editing)} style={{ marginTop: space.xl }} />
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Text style={[type.small, { marginBottom: space.lg }]}>
        Keep medicines for your family in one place. Each person has their own reminders, history and health card. Tap the
        red cross for their emergency card.
      </Text>
      {profiles.map((p) => (
        <Card key={p.id} onPress={() => startEdit(p)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Avatar name={p.name} color={p.color} />
            <View style={{ flex: 1 }}>
              <Text style={type.h3}>{p.name}</Text>
              <Text style={type.small}>
                {[p.relation, p.bloodGroup ? `Blood ${p.bloodGroup}` : null, p.allergies.length ? `Allergic: ${p.allergies.join(', ')}` : null]
                  .filter(Boolean)
                  .join(' · ') || ' '}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push(`/emergency/${p.id}`)}
              hitSlop={10}
              accessibilityLabel={`Emergency card for ${p.name}`}
              style={{ padding: 6 }}
            >
              <Ionicons name="medical" size={22} color={colors.danger} />
            </Pressable>
            {settings.activeProfileId === p.id ? <Text style={[type.small, { color: colors.primary, fontWeight: '600' }]}>Showing</Text> : null}
          </View>
        </Card>
      ))}
      <Button title="Add a person" icon="person-add-outline" onPress={startNew} style={{ marginTop: space.md }} />
    </Screen>
  );
}
