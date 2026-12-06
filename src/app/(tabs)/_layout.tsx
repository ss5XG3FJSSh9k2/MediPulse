import React from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppData } from '@/state/useData';
import { colors, space } from '@/ui/theme';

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
  const profile = data?.profile ?? null;
  if (!profile) return null;

  const dial = (phone: string) => {
    Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not open the dialer', phone));
  };

  const onLongPress = () => {
    const buttons: { text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }[] = [];
    if (profile.emergencyPhone) {
      const label = profile.emergencyName.trim() ? `Call ${profile.emergencyName.trim()}` : 'Call emergency contact';
      buttons.push({ text: label, onPress: () => dial(profile.emergencyPhone) });
    }
    buttons.push({ text: 'Call 112', onPress: () => dial('112') });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Emergency call', profile.name, buttons);
  };

  return (
    <Pressable
      onPress={() => router.push(`/emergency/${profile.id}`)}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.sos, { top: insets.top + space.lg, opacity: pressed ? 0.8 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel="Emergency card"
      hitSlop={8}
    >
      <Ionicons name="medkit" size={20} color="#FFFFFF" />
    </Pressable>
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
