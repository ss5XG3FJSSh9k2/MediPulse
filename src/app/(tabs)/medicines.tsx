import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { updateSettings } from '@/db/repo';
import { daysLeftText, daysOfStockLeft, isCourseOver, isLowStock, scheduleSummary } from '@/domain/schedule';
import { formatTime12 } from '@/domain/time';
import type { Medicine, MedicineSort } from '@/domain/types';
import { useAppData } from '@/state/useData';
import { Button, Card, Chip, ChipRow, Dot, Empty, Pill, Screen, Title } from '@/ui/components';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { colors, radius, space, type } from '@/ui/theme';

const SORTS: { value: MedicineSort; label: string }[] = [
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'time', label: 'Time' },
  { value: 'low_stock', label: 'Running low first' },
];

function sortMedicines(list: Medicine[], sort: MedicineSort): Medicine[] {
  const copy = [...list];
  if (sort === 'time') {
    copy.sort((a, b) => {
      const ta = a.times[0] ?? '99:99';
      const tb = b.times[0] ?? '99:99';
      return ta.localeCompare(tb) || a.name.localeCompare(b.name);
    });
  } else if (sort === 'low_stock') {
    copy.sort((a, b) => {
      const la = isLowStock(a) ? 0 : 1;
      const lb = isLowStock(b) ? 0 : 1;
      if (la !== lb) return la - lb;
      const da = daysOfStockLeft(a) ?? 9999;
      const db = daysOfStockLeft(b) ?? 9999;
      return da - db || a.name.localeCompare(b.name);
    });
  } else {
    copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  return copy;
}

export default function Medicines() {
  const { data } = useAppData(1);
  const [query, setQuery] = useState('');
  const [inactiveOpen, setInactiveOpen] = useState(false);

  const medicines = data?.medicines;
  const now = data?.now;
  const sort: MedicineSort = data?.settings.medicineSort ?? 'name';

  const { active, inactive } = useMemo(() => {
    if (!medicines || !now) return { active: [] as Medicine[], inactive: [] as Medicine[] };
    const q = query.trim().toLowerCase();
    const filtered = q
      ? medicines.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.strength.toLowerCase().includes(q) ||
            m.notes.toLowerCase().includes(q),
        )
      : medicines;
    const act = sortMedicines(
      filtered.filter((m) => !m.paused && !isCourseOver(m, now)),
      sort,
    );
    const inact = sortMedicines(
      filtered.filter((m) => m.paused || isCourseOver(m, now)),
      sort,
    );
    return { active: act, inactive: inact };
  }, [medicines, now, query, sort]);

  if (!data) return <Screen>{null}</Screen>;
  const { profile, profiles } = data;
  const totalCount = data.medicines.length;

  const renderMed = (m: Medicine, pausedOrFinished = false) => {
    const days = daysOfStockLeft(m);
    const low = isLowStock(m);
    return (
      <Card key={m.id} onPress={() => router.push(`/medicine/${m.id}`)} style={styles.rowCard}>
        <View style={styles.row}>
          <Dot color={m.color} size={12} />
          <View style={{ flex: 1 }}>
            <Text style={type.h3} numberOfLines={1}>
              {m.name}
              {m.strength ? ` ${m.strength}` : ''}
            </Text>
            <Text style={[type.small, { marginTop: 2 }]} numberOfLines={1}>
              {scheduleSummary(m, formatTime12)}
              {days != null ? ` · ${daysLeftText(days)}` : ''}
            </Text>
          </View>
          {m.paused ? <Pill label="Paused" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
          {!m.paused && pausedOrFinished ? <Pill label="Finished" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
          {!m.paused && low ? <Pill label="Refill" fg={colors.due} bg={colors.dueSoft} /> : null}
        </View>
      </Card>
    );
  };

  return (
    <Screen scroll={false}>
      <FlatList
        data={active}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => renderMed(item, false)}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: space.xl }}
        ListHeaderComponent={
          <View>
            <Title sub={profile && profiles.length > 1 ? `For ${profile.name}` : undefined}>Medicines</Title>
            {profiles.length > 1 ? <ProfileSwitcher profiles={profiles} activeId={profile?.id ?? null} /> : null}
            {totalCount === 0 ? (
              <Empty
                icon="medkit-outline"
                title="Nothing here yet"
                body="Add a medicine with its dose and times. You can also track how many are left."
                action={<Button title="Add a medicine" icon="add" onPress={() => router.push('/medicine/edit')} />}
              />
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
                  <Button
                    title="Add a medicine"
                    icon="add"
                    onPress={() => router.push('/medicine/edit')}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Scan a bill"
                    icon="scan-outline"
                    kind="secondary"
                    onPress={() => router.push('/medicine/scan?mode=bill')}
                  />
                </View>
                {totalCount > 5 ? (
                  <View style={styles.searchWrap}>
                    <Ionicons name="search" size={18} color={colors.inkSoft} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search medicines..."
                      placeholderTextColor={colors.inkFaint}
                      value={query}
                      onChangeText={setQuery}
                      clearButtonMode="while-editing"
                      returnKeyType="search"
                    />
                    {query ? (
                      <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                        <Ionicons name="close-circle" size={18} color={colors.inkFaint} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                <ChipRow>
                  {SORTS.map((s) => (
                    <Chip
                      key={s.value}
                      label={s.label}
                      selected={sort === s.value}
                      onPress={() => void updateSettings({ medicineSort: s.value })}
                    />
                  ))}
                </ChipRow>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          totalCount > 0 && inactive.length === 0 ? (
            <Text style={[type.small, { textAlign: 'center', marginTop: space.lg }]}>No matching medicines.</Text>
          ) : undefined
        }
        ListFooterComponent={
          inactive.length > 0 ? (
            <View style={{ marginTop: space.md }}>
              <Pressable
                onPress={() => setInactiveOpen((v) => !v)}
                style={styles.foldedHeader}
                accessibilityRole="button"
                accessibilityState={{ expanded: inactiveOpen }}
              >
                <Text style={type.label}>Paused and finished ({inactive.length})</Text>
                <Ionicons name={inactiveOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.inkSoft} />
              </Pressable>
              {inactiveOpen ? inactive.map((m) => renderMed(m, true)) : null}
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowCard: { paddingVertical: space.md, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    marginBottom: space.md,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
  },
  foldedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
  },
});
