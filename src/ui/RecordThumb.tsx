import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { isPdf, type HealthRecord } from '@/domain/records';
import { recordUri } from '@/records/files';
import { colors, radius } from './theme';

export function RecordThumb({ r, size = 64 }: { r: HealthRecord; size?: number }) {
  if (isPdf(r)) {
    return (
      <View style={[styles.thumb, { width: size, height: size }]}>
        <Ionicons name="document-text-outline" size={size * 0.45} color={colors.primary} />
      </View>
    );
  }
  return <Image source={{ uri: recordUri(r.fileName) }} style={[styles.thumb, { width: size, height: size }]} contentFit="cover" />;
}


const styles = StyleSheet.create({
  thumb: {
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
