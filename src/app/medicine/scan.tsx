import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listAllMedicineNames } from '@/db/repo';
import { parseBill, parsePack, type ParsedBillItem } from '@/domain/packText';
import { clearPendingBillQueue, setPendingBillQueue, setPendingPackScan } from '@/scan/packScan';
import { readImage } from '@/scan/readImage';
import { Button, Card, Screen } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

type ReviewRow = ParsedBillItem & { selected: boolean; qtyText: string };

export default function ScanMedicine() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = params.mode === 'bill' ? 'bill' : 'pack';
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [billRows, setBillRows] = useState<ReviewRow[] | null>(null);
  const camera = useRef<CameraView>(null);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => {
        setActive(false);
        setReady(false);
      };
    }, []),
  );

  const capture = async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    let photoUri: string | null = null;
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const shot = await camera.current.takePictureAsync({ quality: 0.8 });
      if (!shot?.uri) return;
      photoUri = shot.uri;

      const ocr = await readImage(photoUri);
      if (mode === 'pack') {
        const pastNames = await listAllMedicineNames();
        const parsed = parsePack(ocr.lines, pastNames);
        if (ocr.lines.length === 0 || parsed.confidence === 'low') {
          Alert.alert(
            'Could not read',
            "Couldn't read this. Handwritten prescriptions can't be read; type the medicine in instead.",
          );
          return;
        }
        setPendingPackScan(parsed);
        router.back();
      } else {
        const items = parseBill(ocr.lines);
        if (items.length === 0) {
          Alert.alert(
            'Could not read',
            "Couldn't read this. Handwritten prescriptions can't be read; type the medicine in instead.",
          );
          return;
        }
        setBillRows(
          items.map((it) => ({
            ...it,
            selected: true,
            qtyText: it.quantity != null ? String(it.quantity) : '',
          })),
        );
      }
    } catch (e) {
      Alert.alert('Could not read', e instanceof Error ? e.message : String(e));
    } finally {
      if (photoUri) {
        await FileSystem.deleteAsync(photoUri, { idempotent: true }).catch(() => undefined);
      }
      setBusy(false);
    }
  };

  const addSelected = () => {
    if (!billRows) return;
    const chosen: ParsedBillItem[] = billRows
      .filter((r) => r.selected && r.name.trim().length > 0)
      .map((r) => {
        const q = Number(r.qtyText.trim());
        return {
          name: r.name.trim(),
          strength: r.strength.trim(),
          quantity: Number.isFinite(q) && q > 0 ? q : null,
        };
      });
    if (chosen.length === 0) {
      Alert.alert('Nothing selected', 'Tick at least one medicine to add.');
      return;
    }
    setPendingBillQueue(chosen);
    router.replace('/medicine/edit?fromBill=1');
  };

  if (billRows) {
    return (
      <Screen edges={['top', 'bottom']} scroll={false}>
        <Stack.Screen options={{ title: 'Medicines from bill', headerShown: true }} />
        <Text style={[type.small, { marginBottom: space.md }]}>
          The photo is deleted after reading. Always check the details against the pack.
        </Text>
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
          {billRows.map((row, idx) => (
            <Card key={idx} style={{ marginBottom: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm }}>
                <Pressable
                  onPress={() =>
                    setBillRows((prev) =>
                      prev ? prev.map((r, i) => (i === idx ? { ...r, selected: !r.selected } : r)) : prev,
                    )
                  }
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: row.selected }}
                >
                  <Ionicons
                    name={row.selected ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={row.selected ? colors.primary : colors.inkFaint}
                  />
                </Pressable>
                <TextInput
                  style={[styles.billInput, { flex: 1, fontWeight: '600' }]}
                  value={row.name}
                  placeholder="Medicine name"
                  placeholderTextColor={colors.inkFaint}
                  onChangeText={(t) =>
                    setBillRows((prev) => prev?.map((r, i) => (i === idx ? { ...r, name: t } : r)) ?? null)
                  }
                />
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm, paddingLeft: 32 }}>
                <TextInput
                  style={[styles.billInput, { flex: 1 }]}
                  value={row.strength}
                  placeholder="Strength (e.g. 500 mg)"
                  placeholderTextColor={colors.inkFaint}
                  onChangeText={(t) =>
                    setBillRows((prev) => prev?.map((r, i) => (i === idx ? { ...r, strength: t } : r)) ?? null)
                  }
                />
                <TextInput
                  style={[styles.billInput, { width: 84 }]}
                  value={row.qtyText}
                  placeholder="Qty"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="number-pad"
                  onChangeText={(t) =>
                    setBillRows((prev) => prev?.map((r, i) => (i === idx ? { ...r, qtyText: t } : r)) ?? null)
                  }
                />
              </View>
            </Card>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: space.sm, paddingTop: space.md }}>
          <Button
            title="Cancel"
            kind="ghost"
            onPress={() => {
              clearPendingBillQueue();
              router.back();
            }}
            style={{ flex: 1 }}
          />
          <Button title="Add selected" onPress={addSelected} style={{ flex: 2 }} />
        </View>
      </Screen>
    );
  }

  if (!permission) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg, padding: space.xl }]}>
        <Stack.Screen options={{ title: mode === 'bill' ? 'Scan a pharmacy bill' : 'Scan strip or box' }} />
        <Ionicons name="camera-outline" size={48} color={colors.primary} />
        <Text style={[type.h2, { marginTop: space.md, textAlign: 'center' }]}>Allow the camera</Text>
        <Text style={[type.body, { marginTop: space.sm, textAlign: 'center', color: colors.inkSoft }]}>
          Medic reads the text on your phone and deletes the photo straight after.
        </Text>
        <Button
          title={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
          icon="camera-outline"
          onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
          style={{ marginTop: space.xl, alignSelf: 'stretch' }}
        />
        <Button title="Back" kind="ghost" onPress={() => router.back()} style={{ marginTop: space.sm, alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      {active ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          onCameraReady={() => setReady(true)}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.topTitle}>{mode === 'bill' ? 'Scan pharmacy bill' : 'Scan strip or box'}</Text>
        <Pressable
          onPress={() => setTorch((t) => !t)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={torch ? 'Turn light off' : 'Turn light on'}
        >
          <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={26} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={styles.middle} pointerEvents="none">
        <View style={[styles.frame, mode === 'bill' && styles.frameBill]} />
        <Text style={styles.hint}>
          {mode === 'bill' ? 'Fit the printed bill inside the box' : 'Fit the medicine name and strength inside the box'}
        </Text>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]}>
        <Text style={styles.note}>The photo is deleted after reading. Always check the details against the pack.</Text>
        <Pressable
          onPress={() => void capture()}
          disabled={!ready || busy}
          style={({ pressed }) => [styles.shutter, (pressed || !ready) && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
        >
          {busy ? <ActivityIndicator color={colors.primary} /> : <View style={styles.shutterInner} />}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  topTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  frame: {
    width: '92%',
    height: 220,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
  },
  frameBill: { height: 360 },
  hint: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginTop: space.md, textAlign: 'center' },
  bottom: {
    alignItems: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    backgroundColor: 'rgba(0,0,0,0.45)',
    gap: space.md,
  },
  note: { color: '#E2E8F0', fontSize: 13, textAlign: 'center' },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFFFFF' },
  billInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 8,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.bg,
  },
});
