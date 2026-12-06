// Shared building blocks. Plain React Native, no italics, large touch targets.

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { colors, radius, space, type } from './theme';
import { dateKey, formatDay, formatTime12, parseDateKey, timeOf } from '@/domain/time';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type InputRef = React.ComponentRef<typeof TextInput>;

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  footer,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const stickyOffset = edges.includes('bottom') ? insets.bottom : 0;
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scrollBody}
          keyboardShouldPersistTaps="handled"
          bottomOffset={24}
          extraKeyboardSpace={footer ? 84 : 0}
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View style={[styles.scrollBody, { flex: 1 }]}>{children}</View>
      )}
      {footer ? (
        <KeyboardStickyView offset={{ closed: 0, opened: stickyOffset }}>
          <View style={styles.footer}>{footer}</View>
        </KeyboardStickyView>
      ) : null}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <View style={{ marginBottom: space.lg, paddingRight: 56 }}>
      <Text style={type.title}>{children}</Text>
      {sub ? <Text style={[type.small, { marginTop: 2 }]}>{sub}</Text> : null}
    </View>
  );
}

export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={type.label}>{children}</Text>
      {right}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}
        accessibilityRole="button"
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg =
    kind === 'primary' ? colors.primary : kind === 'secondary' ? colors.primarySoft : kind === 'danger' ? '#FDECEC' : 'transparent';
  const fg = kind === 'primary' ? colors.primaryInk : kind === 'danger' ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 19} color={fg} /> : null}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color = colors.primary,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[styles.chip, selected && { backgroundColor: color, borderColor: color }]}
    >
      <Text style={[styles.chipText, selected && { color: '#FFFFFF' }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function Field({
  label,
  error,
  warning,
  hint,
  secureToggle,
  secureTextEntry,
  ref,
  ...input
}: TextInputProps & {
  label: string;
  error?: string;
  warning?: string;
  hint?: string;
  secureToggle?: boolean;
  ref?: React.Ref<InputRef>;
}) {
  const [revealed, setRevealed] = useState(false);
  const isSecure = secureToggle ? !revealed : secureTextEntry;
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={secureToggle ? styles.inputWrap : undefined}>
        <TextInput
          ref={ref}
          placeholderTextColor={colors.inkFaint}
          {...input}
          secureTextEntry={isSecure}
          style={[
            styles.input,
            secureToggle ? { paddingRight: 44 } : null,
            error ? { borderColor: colors.danger } : null,
            input.style,
          ]}
        />
        {secureToggle ? (
          <Pressable
            onPress={() => setRevealed((v) => !v)}
            style={styles.eyeBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          >
            <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.inkSoft} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : warning ? (
        <Text style={[styles.hint, { color: colors.due, fontWeight: '600' }]}>{warning}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function FieldLabel({ children, error }: { children: React.ReactNode; error?: string }) {
  return (
    <View style={{ marginBottom: space.sm }}>
      <Text style={styles.fieldLabel}>{children}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Pill({ label, fg, bg }: { label: string; fg: string; bg: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Dot({ color, size = 12 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.4 }}>{initials || '?'}</Text>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: React.ReactNode }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>
      <Text style={[type.h2, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.small, { textAlign: 'center', marginTop: space.xs, marginBottom: space.lg }]}>{body}</Text>
      {action}
    </View>
  );
}

export function Row({
  icon,
  title,
  value,
  onPress,
  danger,
}: {
  icon?: IconName;
  title: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      {icon ? <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.primary} /> : null}
      <Text style={[type.body, { flex: 1 }, danger && { color: colors.danger }]}>{title}</Text>
      {value ? <Text style={type.small}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} /> : null}
    </Pressable>
  );
}

export function ToggleRow({ title, sub, value, onChange }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={type.body}>{title}</Text>
        {sub ? <Text style={type.small}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.line }} thumbColor="#FFFFFF" />
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const isWhole = Number.isInteger(step) && Number.isInteger(min);
  const decimals = isWhole ? 0 : Math.max(0, (step.toString().split('.')[1] || '').length);
  const factor = 10 ** decimals;

  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));

  const startEdit = () => {
    setDraftText(String(value));
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    const trimmed = draftText.trim().replace(',', '.');
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    onChange(Math.round(clamped * factor) / factor);
  };

  return (
    <View style={styles.stepper}>
      <Pressable onPress={() => set(value - step)} style={styles.stepBtn} accessibilityLabel="Decrease">
        <Ionicons name="remove" size={20} color={colors.primary} />
      </Pressable>
      {editing ? (
        <View style={styles.stepCenter}>
          <TextInput
            style={[styles.stepValue, styles.stepInput]}
            value={draftText}
            onChangeText={setDraftText}
            keyboardType={isWhole ? 'number-pad' : 'decimal-pad'}
            returnKeyType="done"
            autoFocus
            selectTextOnFocus
            onBlur={commit}
            onSubmitEditing={commit}
            accessibilityLabel={suffix ? `${value} ${suffix}` : String(value)}
          />
          {suffix ? <Text style={styles.stepSuffix}>{suffix}</Text> : null}
        </View>
      ) : (
        <Pressable
          onPress={startEdit}
          style={styles.stepCenter}
          accessibilityRole="button"
          accessibilityLabel={`Edit number ${value}${suffix ? ` ${suffix}` : ''}`}
        >
          <Text style={styles.stepValue}>
            {value}
            {suffix ? ` ${suffix}` : ''}
          </Text>
        </Pressable>
      )}
      <Pressable onPress={() => set(value + step)} style={styles.stepBtn} accessibilityLabel="Increase">
        <Ionicons name="add" size={20} color={colors.primary} />
      </Pressable>
    </View>
  );
}

function timeToDate(t: string): Date {
  const [h, m] = t.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

/** Opens the system time picker. On iOS it shows an inline spinner under the button. */
export function TimeButton({ value, onChange, onRemove }: { value: string; onChange: (t: string) => void; onRemove?: () => void }) {
  const [iosOpen, setIosOpen] = useState(false);
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: timeToDate(value),
        mode: 'time',
        is24Hour: false,
        onValueChange: (_e, date) => onChange(timeOf(date)),
      });
    } else {
      setIosOpen((v) => !v);
    }
  };
  return (
    <View>
      <View style={styles.timeRow}>
        <Pressable onPress={open} style={styles.timeBtn} accessibilityLabel={`Time ${formatTime12(value)}, tap to change`}>
          <Ionicons name="alarm-outline" size={18} color={colors.primary} />
          <Text style={styles.timeText}>{formatTime12(value)}</Text>
        </Pressable>
        {onRemove ? (
          <Pressable onPress={onRemove} style={styles.iconBtn} accessibilityLabel="Remove time">
            <Ionicons name="close" size={20} color={colors.inkSoft} />
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && iosOpen ? (
        <DateTimePicker
          value={timeToDate(value)}
          mode="time"
          display="spinner"
          onValueChange={(_e, date) => onChange(timeOf(date))}
        />
      ) : null}
    </View>
  );
}

export function UndoBar({
  message,
  actionKey,
  onUndo,
  onDismiss,
  durationMs = 5000,
}: {
  message: string | null;
  actionKey?: string | number;
  onUndo: () => void;
  onDismiss: () => void;
  durationMs?: number;
}) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(t);
  }, [message, actionKey, onDismiss, durationMs]);

  if (!message) return null;
  return (
    <View style={styles.undoBarWrap} pointerEvents="box-none">
      <View style={styles.undoBar}>
        <Text style={styles.undoBarText} numberOfLines={2}>
          {message}
        </Text>
        <Pressable onPress={onUndo} hitSlop={8} accessibilityRole="button" accessibilityLabel="Undo">
          <Text style={styles.undoBarAction}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function DateButton({
  value,
  onChange,
  minimum,
}: {
  value: string;
  onChange: (key: string) => void;
  minimum?: string;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: parseDateKey(value),
        mode: 'date',
        minimumDate: minimum ? parseDateKey(minimum) : undefined,
        onValueChange: (_e, date) => onChange(dateKey(date)),
      });
    } else {
      setIosOpen((v) => !v);
    }
  };
  return (
    <View>
      <Pressable onPress={open} style={styles.timeBtn} accessibilityLabel={`Date ${formatDay(parseDateKey(value))}, tap to change`}>
        <Ionicons name="calendar-outline" size={18} color={colors.primary} />
        <Text style={styles.timeText}>{formatDay(parseDateKey(value))}</Text>
      </Pressable>
      {Platform.OS === 'ios' && iosOpen ? (
        <DateTimePicker
          value={parseDateKey(value)}
          mode="date"
          display="inline"
          minimumDate={minimum ? parseDateKey(minimum) : undefined}
          onValueChange={(_e, date) => onChange(dateKey(date))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollBody: { padding: space.lg, paddingBottom: 48 },
  footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: space.md,
  },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: space.md },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  inputWrap: { position: 'relative', justifyContent: 'center' },
  eyeBtn: {
    position: 'absolute',
    right: 4,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
  },
  error: { color: colors.danger, fontSize: 13, marginTop: 4 },
  hint: { color: colors.inkSoft, fontSize: 13, marginTop: 4 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: space.xl },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  stepBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepCenter: { minWidth: 64, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  stepValue: { textAlign: 'center', fontSize: 16, fontWeight: '600', color: colors.ink },
  stepInput: { minWidth: 40, paddingVertical: 6, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.primary },
  stepSuffix: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  timeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignSelf: 'flex-start',
  },
  timeText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  undoBarWrap: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.md,
  },
  undoBar: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  undoBarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '500', flex: 1 },
  undoBarAction: { color: '#5EEAD4', fontSize: 15, fontWeight: '700' },
});
