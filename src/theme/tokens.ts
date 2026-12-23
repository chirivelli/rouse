export const colors = {
  canvas: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F3F7',
  ink: '#111622',
  inkSecondary: '#3A4254',
  muted: '#646E82',
  hairline: '#E4E7EC',
  hairlineStrong: '#D0D5DD',

  // Swiss signal cobalt for smart time detection & primary actions
  cobalt: '#1D4ED8',
  cobaltSoft: '#EFF4FF',
  cobaltBorder: '#BFDBFE',

  // Horological amber reserved strictly for AlarmKit alarms & snooze state
  amber: '#D97706',
  amberInk: '#92400E',
  amberSoft: '#FEF3C7',
  amberBorder: '#FDE68A',

  // Semantic
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  success: '#15803D',
  successSoft: '#F0FDF4',
} as const;

export const fonts = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  // Reserved strictly for live horological countdown / clock face numerals
  clockMedium: 'JetBrainsMono_500Medium',
  clockSemibold: 'JetBrainsMono_600SemiBold',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;
