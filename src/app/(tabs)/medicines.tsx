import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';

import { daysOfStockLeft, isCourseOver, isLowStock, scheduleSummary } from '@/domain/schedule';
import { formatTime12 } from '@/domain/time';
import { useAppData } from '@/state/useData';
import { Button, Card, Dot, Empty, Pill, Screen, SectionLabel, Title } from '@/ui/components';
import { doseLabel, stockLabel } from '@/ui/labels';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { colors, space, type } from '@/ui/theme';

export default function Medicines() {
  const { data } = useAppData(1);
  if (!data) return <Screen>{null}</Screen>;
  const { medicines, profile, profiles, now } = data;
  const active = medicines.filter((m) => !m.paused && !isCourseOver(m, now));
  const inactive = medicines.filter((m) => m.paused || isCourseOver(m, now));

  const renderMed = (m: (typeof medicines)[number]) => {
    const days = daysOfStockLeft(m);
    const low = isLowStock(m);
    return (
      <Card key={m.id} onPress={() => router.push(`/medicine/${m.id}`)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Dot color={m.color} size={14} />
          <View style={{ flex: 1 }}>
            <Text style={type.h3}>
              {m.name}
              {m.strength ? ` ${m.strength}` : ''}
            </Text>
            <Text style={[type.small, { marginTop: 2 }]}>
              {doseLabel(m)} · {scheduleSummary(m, formatTime12)}
            </Text>
            {m.stock != null ? (
              <Text style={[type.small, { marginTop: 2, color: low ? colors.due : colors.inkSoft }]}>
                {stockLabel(m)}
                {days != null ? ` · about ${days} day${days === 1 ? '' : 's'}` : ''}
              </Text>
            ) : null}
          </View>
          {m.paused ? <Pill label="Paused" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
          {!m.paused && isCourseOver(m, now) ? <Pill label="Finished" fg={colors.skipped} bg={colors.skippedSoft} /> : null}
          {!m.paused && low ? <Pill label="Refill" fg={colors.due} bg={colors.dueSoft} /> : null}
        </View>
      </Card>
    );
  };

  return (
    <Screen>
      <Title sub={profile && profiles.length > 1 ? `For ${profile.name}` : undefined}>Medicines</Title>
      {profiles.length > 1 ? <ProfileSwitcher profiles={profiles} activeId={profile?.id ?? null} /> : null}
      {medicines.length === 0 ? (
        <Empty
          icon="medkit-outline"
          title="Nothing here yet"
          body="Add a medicine with its dose and times. You can also track how many are left."
          action={<Button title="Add a medicine" icon="add" onPress={() => router.push('/medicine/edit')} />}
        />
      ) : (
        <>
          <Button title="Add a medicine" icon="add" onPress={() => router.push('/medicine/edit')} style={{ marginBottom: space.md }} />
          {active.map(renderMed)}
          {inactive.length > 0 ? <SectionLabel>Paused or finished</SectionLabel> : null}
          {inactive.map(renderMed)}
        </>
      )}
    </Screen>
  );
}
