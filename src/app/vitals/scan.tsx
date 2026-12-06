// Scan the machine: a camera with a frame guide. The photo is kept as proof and, when the digit model is
// in the app, its numbers are filled into the Log a reading form. The user always checks and saves.

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { keepPhoto, recordUri } from '@/records/files';
import { canReadAutomatically, readMachinePhoto, setPendingScan } from '@/scan/reader';
import { Button } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

type Machine = 'bp' | 'sugar';

export default function ScanMachine() {
  const params = useLocalSearchParams<{ kind?: string; from?: string }>();
  const [machine, setMachine] = useState<Machine>(params.kind === 'sugar' ? 'sugar' : 'bp');
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const camera = useRef<CameraView>(null);
  const insets = useSafeAreaInsets();

  // Only one camera preview can run at a time: stop this one when the screen is not in front.
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => {
        setActive(false);
        setReady(false);
      };
    }, []),
  );

  const typeInstead = () => {
    if (params.from === 'add') router.back();
    else router.replace(`/vitals/add?kind=${machine}`);
  };

  const capture = async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const shot = await camera.current.takePictureAsync({ quality: 0.8 });
      if (!shot?.uri) return;
      const photo = await keepPhoto(shot.uri, 'image/jpeg');
      const prefill = await readMachinePhoto(recordUri(photo.fileName), machine);
      setPendingScan({ kind: machine, photo, prefill });
      if (params.from === 'add') router.back();
      else router.replace(`/vitals/add?kind=${machine}&scan=1`);
    } finally {
      setBusy(false);
    }
  };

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
        <Stack.Screen options={{ title: 'Scan the machine' }} />
        <Ionicons name="camera-outline" size={48} color={colors.primary} />
        <Text style={[type.h2, { marginTop: space.md, textAlign: 'center' }]}>Allow the camera</Text>
        <Text style={[type.body, { marginTop: space.sm, textAlign: 'center', color: colors.inkSoft }]}>
          Medic needs the camera to photograph the screen of your BP monitor or sugar meter. The photo stays on your phone.
        </Text>
        <Button
          title={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
          icon="camera-outline"
          onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
          style={{ marginTop: space.xl, alignSelf: 'stretch' }}
        />
        <Button title="Type the numbers instead" kind="ghost" onPress={typeInstead} style={{ marginTop: space.sm, alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      {active ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} onCameraReady={() => setReady(true)} />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </Pressable>
        <View style={styles.switch}>
          {(['bp', 'sugar'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => setMachine(m)}
              style={[styles.switchItem, machine === m && styles.switchOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: machine === m }}
            >
              <Text style={[styles.switchText, machine === m && { color: colors.ink }]}>{m === 'bp' ? 'BP monitor' : 'Sugar meter'}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => setTorch((t) => !t)} hitSlop={12} accessibilityRole="button" accessibilityLabel={torch ? 'Turn light off' : 'Turn light on'}>
          <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={26} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={styles.middle} pointerEvents="none">
        <View style={[styles.frame, machine === 'bp' ? styles.frameBp : styles.frameSugar]} />
        <Text style={styles.hint}>Fit the machine&apos;s screen inside the box</Text>
        <Text style={styles.subHint}>Tilt the phone a little if you see glare</Text>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]}>
        {!canReadAutomatically() ? (
          <Text style={styles.note}>Automatic reading is coming soon. For now the photo is saved and you type the numbers.</Text>
        ) : null}
        <Pressable
          onPress={() => void capture()}
          disabled={!ready || busy}
          style={({ pressed }) => [styles.shutter, (pressed || !ready) && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
        >
          {busy ? <ActivityIndicator color={colors.primary} /> : <View style={styles.shutterInner} />}
        </Pressable>
        <Pressable onPress={typeInstead} hitSlop={8} accessibilityRole="button">
          <Text style={styles.link}>Type the numbers instead</Text>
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
  switch: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.pill, padding: 3 },
  switchItem: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill },
  switchOn: { backgroundColor: '#FFFFFF' },
  switchText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '78%', borderWidth: 3, borderColor: '#FFFFFF', borderRadius: radius.lg },
  frameBp: { aspectRatio: 3 / 4 },
  frameSugar: { aspectRatio: 4 / 3 },
  hint: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginTop: space.lg, textAlign: 'center' },
  subHint: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 4, textAlign: 'center' },
  bottom: { alignItems: 'center', gap: space.md, paddingTop: space.md, backgroundColor: 'rgba(0,0,0,0.35)' },
  note: { color: 'rgba(255,255,255,0.85)', fontSize: 12, textAlign: 'center', paddingHorizontal: space.xl },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#FFFFFF' },
  link: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
});
