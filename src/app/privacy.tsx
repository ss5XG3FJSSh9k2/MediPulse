import React from 'react';
import { Text } from 'react-native';

import { Screen } from '@/ui/components';
import { space, type } from '@/ui/theme';

const POINTS = [
  'Medic works without an account. Your medicines, reminders and history are stored only on this phone.',
  'Nothing is sent anywhere unless you turn on Account and sync. Then your data goes only to the server address you enter.',
  'No ads, no tracking, no analytics.',
  'Reports and backup files you share are made on the phone. You choose where they go. They contain health information, so keep them private.',
  'Deleting a medicine or a person removes it from your reminders. Uninstalling Medic removes everything on this phone.',
  'Medic is a reminder tool. It does not give medical advice. Always follow your doctor or pharmacist.',
];

export default function Privacy() {
  return (
    <Screen edges={['bottom']}>
      {POINTS.map((p) => (
        <Text key={p} style={[type.body, { marginBottom: space.md }]}>
          {'•  '}
          {p}
        </Text>
      ))}
    </Screen>
  );
}
