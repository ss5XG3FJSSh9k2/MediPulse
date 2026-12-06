import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Share, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { getProfile, getSettings, listMedicines, listProfiles, updateSettings } from '@/db/repo';
import { ageFrom, getEmergencyContacts, uniqueMedicines } from '@/domain/health';
import type { Medicine, Profile } from '@/domain/types';
import { emergencyText, pinEmergencyCard, unpinEmergencyCard } from '@/notify/reminders';
import { onDataChanged } from '@/state/events';
import { Avatar, Button, Card, Screen, ToggleRow } from '@/ui/components';
import { doseLabel } from '@/ui/labels';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { colors, radius, space, type } from '@/ui/theme';

function call(phone: string) {
  Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not open the dialer', phone));
}

function doctorCallLabel(name: string): string {
  const t = name.trim();
  if (!t) return 'Call doctor';
  return /^dr\.?\b/i.test(t) ? `Call ${t}` : `Call Dr. ${t}`;
}

export default function EmergencyCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [overrideId, setOverrideId] = useState<string | null>(null);
  const activeId = overrideId ?? id;
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [meds, setMeds] = useState<Medicine[]>([]);
  const [pinned, setPinned] = useState(false);

  const load = useCallback(async () => {
    const [x, s, ps] = await Promise.all([getProfile(activeId), getSettings(), listProfiles()]);
    setProfiles(ps);
    setP(x && !x.deletedAt ? x : null);
    setPinned(s.pinnedEmergencyProfileId === activeId);
    if (x) setMeds(uniqueMedicines((await listMedicines(x.id)).filter((m) => !m.paused)));
  }, [activeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from SQLite, then subscribes to changes
    void load();
    return onDataChanged(() => void load());
  }, [load]);

  if (p === undefined) return <Screen edges={['bottom']}>{null}</Screen>;
  if (p === null) {
    return (
      <Screen edges={['bottom']}>
        <Text style={type.body}>This person was removed.</Text>
      </Screen>
    );
  }

  const age = ageFrom(p.birthDate, new Date());
  const contacts = getEmergencyContacts(p);
  const empty = !p.bloodGroup && !p.allergies.length && !p.conditions.length && contacts.length === 0 && !p.doctorPhone;

  const togglePin = async (on: boolean) => {
    if (on) {
      const ok = await pinEmergencyCard(p, meds.map((m) => m.name));
      if (!ok) {
        Alert.alert('Notifications are off', 'Allow notifications in Settings to pin the card.');
        return;
      }
      await updateSettings({ pinnedEmergencyProfileId: p.id });
    } else {
      await unpinEmergencyCard();
      await updateSettings({ pinnedEmergencyProfileId: null });
    }
  };

  const share = async () => {
    const t = emergencyText(p, meds.map((m) => `${m.name} ${doseLabel(m)}`));
    await Share.share({ message: `${t.title}\n${t.body.split(' · ').join('\n')}${p.healthNotes ? `\n${p.healthNotes}` : ''}` });
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Emergency card' }} />

      {profiles.length > 1 ? (
        <ProfileSwitcher profiles={profiles} activeId={p.id} onSelect={setOverrideId} />
      ) : null}

      <View style={styles.header}>
        <Avatar name={p.name} color={p.color} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={type.title}>{p.name}</Text>
          <Text style={type.small}>{[age != null ? `${age} years` : null, p.relation].filter(Boolean).join(' · ')}</Text>
        </View>
        {p.bloodGroup ? (
          <View style={styles.blood} accessibilityLabel={`Blood group ${p.bloodGroup}`}>
            <Text style={styles.bloodLabel}>BLOOD</Text>
            <Text style={styles.bloodValue}>{p.bloodGroup}</Text>
          </View>
        ) : null}
      </View>

      {empty ? (
        <Card style={{ backgroundColor: colors.dueSoft, borderColor: '#F3D9B5' }}>
          <Text style={type.h3}>The card is empty</Text>
          <Text style={[type.small, { marginVertical: space.sm }]}>Add a blood group, allergies and an emergency contact.</Text>
          <Button title="Fill in the health card" small onPress={() => router.push(`/health/${p.id}`)} />
        </Card>
      ) : null}

      <Card style={p.allergies.length ? { borderColor: colors.danger, borderWidth: 1.5 } : undefined}>
        <View style={styles.titleRow}>
          <Ionicons name="warning-outline" size={20} color={p.allergies.length ? colors.danger : colors.inkSoft} />
          <Text style={type.label}>Allergies</Text>
        </View>
        <Text style={[styles.big, p.allergies.length ? { color: colors.danger } : null]}>
          {p.allergies.length ? p.allergies.join(', ') : 'None known'}
        </Text>
      </Card>

      {p.conditions.length ? (
        <Card>
          <View style={styles.titleRow}>
            <Ionicons name="pulse-outline" size={20} color={colors.primary} />
            <Text style={type.label}>Conditions</Text>
          </View>
          <Text style={styles.big}>{p.conditions.join(', ')}</Text>
        </Card>
      ) : null}

      <Card>
        <View style={styles.titleRow}>
          <Ionicons name="medkit-outline" size={20} color={colors.primary} />
          <Text style={type.label}>Current medicines</Text>
        </View>
        {meds.length ? (
          meds.map((m) => (
            <Text key={m.id} style={[type.body, { marginTop: 4 }]}>
              {m.name}
              {m.strength ? ` ${m.strength}` : ''} · {doseLabel(m)}
            </Text>
          ))
        ) : (
          <Text style={type.small}>None</Text>
        )}
      </Card>

      {p.healthNotes ? (
        <Card>
          <Text style={type.label}>Notes</Text>
          <Text style={[type.body, { marginTop: 4 }]}>{p.healthNotes}</Text>
        </Card>
      ) : null}

      {contacts.length > 0 ? (
        contacts.map((c, idx) => (
          <View key={`${c.phone}-${idx}`} style={{ marginBottom: space.md }}>
            <Button
              title={
                c.name.trim()
                  ? `Call ${c.name.trim()}${c.relation ? ` (${c.relation.toLowerCase()})` : idx === 0 ? ' (emergency contact)' : ''}`
                  : 'Call emergency contact'
              }
              icon={idx === 0 ? 'call' : 'call-outline'}
              kind={idx === 0 ? 'danger' : 'secondary'}
              onPress={() => call(c.phone)}
            />
            <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>{c.phone}</Text>
          </View>
        ))
      ) : (
        <Button
          title="Add an emergency contact"
          icon="person-add-outline"
          kind="secondary"
          onPress={() => router.push(`/health/${p.id}`)}
          style={{ marginBottom: space.md }}
        />
      )}
      {p.doctorPhone ? (
        <View style={{ marginBottom: space.md }}>
          <Button
            title={doctorCallLabel(p.doctorName)}
            icon="call-outline"
            kind="secondary"
            onPress={() => call(p.doctorPhone)}
          />
          <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>{p.doctorPhone}</Text>
        </View>
      ) : null}
      <Button title="Call 112 (emergency)" icon="alert-circle-outline" kind="ghost" onPress={() => call('112')} />

      <Card style={{ marginTop: space.lg }}>
        <ToggleRow
          title="Show on lock screen"
          sub="Keeps blood group, allergies and the emergency contact in the notifications, even when the phone is locked."
          value={pinned}
          onChange={(v) => void togglePin(v)}
        />
      </Card>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Edit" icon="create-outline" kind="secondary" onPress={() => router.push(`/health/${p.id}`)} style={{ flex: 1 }} />
        <Button title="Share" icon="share-outline" kind="secondary" onPress={() => void share()} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  blood: {
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    alignItems: 'center',
  },
  bloodLabel: { color: '#FDECEC', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  bloodValue: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  big: { fontSize: 18, fontWeight: '600', color: colors.ink, lineHeight: 24 },
});
