// One place for colours, spacing and type. No italics anywhere.

export const colors = {
  bg: '#F6F8F7',
  surface: '#FFFFFF',
  ink: '#13211F',
  inkSoft: '#4B5B58',
  inkFaint: '#8A9996',
  line: '#E2E8E6',
  primary: '#0F766E',
  primarySoft: '#E3F2EF',
  primaryInk: '#FFFFFF',
  taken: '#15803D',
  takenSoft: '#E6F4EA',
  due: '#B45309',
  dueSoft: '#FDF1E2',
  missed: '#C2410C',
  missedSoft: '#FCEBE3',
  skipped: '#64748B',
  skippedSoft: '#EEF1F4',
  danger: '#B91C1C',
};

export const medicineColors = ['#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#EA580C', '#CA8A04', '#16A34A', '#475569'];
export const profileColors = ['#0F766E', '#2563EB', '#DB2777', '#EA580C', '#7C3AED', '#16A34A'];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const type = {
  title: { fontSize: 28, fontWeight: '700' as const, color: colors.ink, letterSpacing: -0.3 },
  h2: { fontSize: 20, fontWeight: '700' as const, color: colors.ink },
  h3: { fontSize: 16, fontWeight: '600' as const, color: colors.ink },
  body: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  small: { fontSize: 13, color: colors.inkSoft, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600' as const, color: colors.inkSoft, letterSpacing: 0.4, textTransform: 'uppercase' as const },
};
