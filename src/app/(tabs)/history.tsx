import React, { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { listAppointments, listLogs, listMedicines, listRecords, listVitals } from '@/db/repo';
import { adherence } from '@/domain/adherence';
import { addDays, formatDay, parseDateKey, startOfDay, weekdayShort, isoWeekday } from '@/domain/time';
import { reportHtml, shareReport } from '@/report/report';
import { useAppData } from '@/state/useData';
import { Button, Card, Chip, ChipRow, Dot, Empty, Screen, SectionLabel, Title } from '@/ui/components';
import { ProfileSwitcher } from '@/ui/ProfileSwitcher';
import { colors, radius, space, type } from '@/ui/theme';

const RANGES = [7, 30, 90];

export default function History() {
  const [range, setRange] = useState(7);
  const { data } = useAppData(90);
  const [exporting, setExporting] = useState(false);

  const report = useMemo(() => {
    if (!data) return null;
    return adherence(data.medicines, data.logs, data.now, range, data.settings.missedAfterMinutes);
  }, [data, range]);

  if (!data || !report) return <Screen>{null}</Screen>;
  const { profile, profiles, medicines, settings } = data;
  const medById = new Map(medicines.map((m) => [m.id, m]));
  const maxBars = range === 7 ? report.days : report.days.slice(-14);

  const exportPdf = async () => {
    if (!profile) return;
    setExporting(true);
    try {
      // Include deleted medicines' past doses too, so the record is complete.
      const from = startOfDay(addDays(new Date(), -(range - 1))).toISOString();
      const [allMeds, logs, vitals, appts, records] = await Promise.all([
        listMedicines(profile.id),
        listLogs(from, profile.id),
        listVitals(profile.id, from),
        listAppointments(profile.id),
        listRecords(profile.id),
      ]);
      const html = reportHtml(profile, allMeds, logs, new Date(), range, settings.missedAfterMinutes, vitals, appts, records);
      await shareReport(html, `Medicine record for ${profile.name}`);
    } catch (e) {
      Alert.alert('Could not make the report', e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  const pct = report.totals.percent;
  return (
    <Screen>
      <Title sub={profile && profiles.length > 1 ? `For ${profile.name}` : undefined}>History</Title>
      {profiles.length > 1 ? <ProfileSwitcher profiles={profiles} activeId={profile?.id ?? null} /> : null}

      <ChipRow>
        {RANGES.map((r) => (
          <Chip key={r} label={`${r} days`} selected={range === r} onPress={() => setRange(r)} />
        ))}
      </ChipRow>

      {report.totals.scheduled === 0 ? (
        <Empty icon="stats-chart-outline" title="No history yet" body="Once you start marking doses, your record shows up here." />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Card style={{ flex: 1 }}>
              <Text style={type.label}>Taken</Text>
              <Text style={[type.title, { color: pct != null && pct < 80 ? colors.missed : colors.taken }]}>
                {pct == null ? '–' : `${pct}%`}
              </Text>
              <Text style={type.small}>
                {report.totals.taken} of {report.totals.taken + report.totals.skipped + report.totals.missed} doses
              </Text>
            </Card>
            <Card style={{ flex: 1 }}>
              <Text style={type.label}>Streak</Text>
              <Text style={type.title}>{report.streakDays}</Text>
              <Text style={type.small}>day{report.streakDays === 1 ? '' : 's'} with every dose</Text>
            </Card>
          </View>

          <SectionLabel>{range === 7 ? 'This week' : 'Last 14 days'}</SectionLabel>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 4 }}>
              {maxBars.map((d) => {
                const counted = d.taken + d.skipped + d.missed;
                const h = d.scheduled === 0 ? 0 : counted === 0 ? 0 : (d.taken / counted) * 100;
                const color = h >= 100 ? colors.taken : h >= 50 ? colors.due : colors.missed;
                const day = parseDateKey(d.date);
                return (
                  <View key={d.date} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={`${formatDay(day)}: ${d.taken} of ${d.scheduled} taken`}>
                    <View style={{ width: '100%', height: 96, justifyContent: 'flex-end', backgroundColor: colors.bg, borderRadius: radius.sm, overflow: 'hidden' }}>
                      <View style={{ height: `${Math.max(d.scheduled ? 4 : 0, h)}%`, backgroundColor: d.scheduled ? color : 'transparent' }} />
                    </View>
                    <Text style={{ fontSize: 10, color: colors.inkSoft, marginTop: 4 }}>
                      {range === 7 ? weekdayShort(isoWeekday(day)).slice(0, 2) : day.getDate()}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Card>

          <SectionLabel>By medicine</SectionLabel>
          {report.byMedicine.map((s) => {
            const m = medById.get(s.medicineId);
            if (!m) return null;
            return (
              <Card key={s.medicineId}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <Dot color={m.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={type.h3}>{m.name}</Text>
                    <Text style={type.small}>
                      {s.taken} taken · {s.skipped} skipped · {s.missed} missed
                    </Text>
                  </View>
                  <Text style={[type.h2, { color: s.percent != null && s.percent < 80 ? colors.missed : colors.ink }]}>
                    {s.percent == null ? '–' : `${s.percent}%`}
                  </Text>
                </View>
              </Card>
            );
          })}
        </>
      )}

      <Button
        title={`Share a ${range}-day report (PDF)`}
        icon="document-text-outline"
        kind="secondary"
        onPress={exportPdf}
        loading={exporting}
        disabled={!profile}
        style={{ marginTop: space.lg }}
      />
      <Text style={[type.small, { textAlign: 'center', marginTop: space.sm }]}>Useful to show your doctor.</Text>
    </Screen>
  );
}
