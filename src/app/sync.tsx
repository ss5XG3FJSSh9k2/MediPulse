import React, { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { getSettings, updateSettings } from '@/db/repo';
import { api } from '@/sync/api';
import { signOut, syncNow } from '@/sync/sync';
import { useAppData } from '@/state/useData';
import { Button, Card, Chip, ChipRow, Field, type InputRef, Screen } from '@/ui/components';
import { colors, space, type } from '@/ui/theme';

export default function SyncScreen() {
  const { data } = useAppData(1);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [url, setUrl] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  if (!data) return <Screen edges={['bottom']}>{null}</Screen>;
  const s = data.settings;
  const serverUrl = url ?? s.serverUrl;

  const signIn = async () => {
    if (!/^https?:\/\/.+/.test(serverUrl.trim())) {
      Alert.alert('Server address', 'Enter the full address, for example http://192.168.1.5:8080');
      return;
    }
    if (!email.trim() || password.length < 6) {
      Alert.alert('Check your details', 'Enter your email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const r =
        mode === 'register'
          ? await api.register(serverUrl, name.trim() || email.trim(), email.trim(), password)
          : await api.login(serverUrl, email.trim(), password);
      await updateSettings({ serverUrl: serverUrl.trim(), authToken: r.token, accountEmail: r.user.email, lastSyncAt: null });
      setPassword('');
      const res = await syncNow();
      Alert.alert('Signed in', `Synced: sent ${res.pushed}, received ${res.pulled}.`);
    } catch (e) {
      Alert.alert('Could not sign in', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const doSync = async () => {
    setBusy(true);
    try {
      const r = await syncNow();
      Alert.alert('Synced', `Sent ${r.pushed}, received ${r.pulled}.`);
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (s.authToken) {
    return (
      <Screen edges={['bottom']}>
        <Card>
          <Text style={type.label}>Signed in</Text>
          <Text style={[type.h3, { marginTop: 4 }]}>{s.accountEmail}</Text>
          <Text style={type.small}>{s.serverUrl}</Text>
          <Text style={[type.small, { marginTop: space.sm }]}>
            Last sync: {s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : 'never'}
          </Text>
        </Card>
        <Button title="Sync now" icon="sync-outline" onPress={doSync} loading={busy} />
        <Button
          title="Sign out"
          kind="ghost"
          style={{ marginTop: space.sm }}
          onPress={() =>
            Alert.alert('Sign out?', 'Your data stays on this phone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign out', onPress: () => void signOut().then(getSettings) },
            ])
          }
        />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <Text style={[type.body, { marginBottom: space.lg, color: colors.inkSoft }]}>
        Optional. Sign in to a Medic server to back up your data and share it between phones, for example with a family
        member who looks after your medicines. Medic works fully without this.
      </Text>
      <ChipRow>
        <Chip label="Sign in" selected={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label="Create account" selected={mode === 'register'} onPress={() => setMode('register')} />
      </ChipRow>
      <Field
        label="Server address"
        placeholder="http://192.168.1.5:8080"
        value={serverUrl}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => (mode === 'register' ? nameRef.current?.focus() : emailRef.current?.focus())}
      />
      {mode === 'register' ? (
        <Field
          ref={nameRef}
          label="Name"
          value={name}
          onChangeText={setName}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
      ) : null}
      <Field
        ref={emailRef}
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureToggle
        autoComplete="password"
        returnKeyType="done"
        onSubmitEditing={signIn}
      />
      <View>
        <Button title={mode === 'login' ? 'Sign in' : 'Create account'} onPress={signIn} loading={busy} />
      </View>
    </Screen>
  );
}
