import React, { useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getEmergencyContacts } from '@/domain/health';
import { useAppData } from '@/state/useData';
import { Button } from '@/ui/components';
import { colors, radius, space, type } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: unknown; size: number }) {
    return <Ionicons name={name} color={String(color)} size={size} />;
  }
  return TabIcon;
}

function EmergencyHeaderButton() {
  const insets = useSafeAreaInsets();
  const { data } = useAppData(1);
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = data?.profile ?? null;
  if (!profile) return null;

  const contacts = getEmergencyContacts(profile).filter((c) => c.phone);

  const dial = (phone: string) => {
    setMenuOpen(false);
    Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not open the dialer', phone));
  };

  return (
    <>
      <Pressable
        onPress={() => router.push(`/emergency/${profile.id}`)}
        onLongPress={() => setMenuOpen(true)}
        style={({ pressed }) => [styles.sos, { top: insets.top + space.lg, opacity: pressed ? 0.8 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Emergency card"
        hitSlop={8}
      >
        <Ionicons name="medkit" size={20} color="#FFFFFF" />
      </Pressable>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: space.xl }}
          onPress={() => setMenuOpen(false)}
        >
          <Pressable
            style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm }}
            onPress={() => undefined}
          >
            <Text style={type.h2}>Emergency call</Text>
            <Text style={[type.small, { marginBottom: space.xs }]}>{profile.name}</Text>
            {contacts.map((c, idx) => (
              <Button
                key={`${c.phone}-${idx}`}
                title={c.name ? `Call ${c.name}${c.relation ? ` (${c.relation.toLowerCase()})` : ''}` : 'Call emergency contact'}
                icon={idx === 0 ? 'call' : 'call-outline'}
                kind={idx === 0 ? 'danger' : 'secondary'}
                onPress={() => dial(c.phone)}
              />
            ))}
            <Button title="Call 112" icon="alert-circle-outline" kind="ghost" onPress={() => dial('112')} />
            <Button title="Cancel" kind="ghost" onPress={() => setMenuOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.inkFaint,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('today-outline') }} />
        <Tabs.Screen name="medicines" options={{ title: 'Medicines', tabBarIcon: icon('medkit-outline') }} />
        <Tabs.Screen name="health" options={{ title: 'Health', tabBarIcon: icon('heart-outline') }} />
        <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon('stats-chart-outline') }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings-outline') }} />
      </Tabs>
      <EmergencyHeaderButton />
    </View>
  );
}

const styles = StyleSheet.create({
  sos: {
    position: 'absolute',
    right: space.lg,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
});
