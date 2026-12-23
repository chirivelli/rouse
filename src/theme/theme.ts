import { useColorScheme } from 'react-native';

export interface Palette {
  scheme: 'light' | 'dark';
  canvas: string;
  card: string;
  cardFooter: string;
  sunken: string;
  sunkenEdge: string;
  ink: string;
  inkSecondary: string;
  inkTertiary: string;
  hairline: string;
  checkbox: string;
  blue: string;
  blueTop: string;
  blueHeading: string;
  blueSoft: string;
  star: string;
  upcoming: string;
  anytime: string;
  logbook: string;
  amber: string;
  amberInk: string;
  amberSoft: string;
  danger: string;
  badge: string;
  evening: string;
  circleButton: string;
  backdrop: string;
  grainOpacity: number;
}

const light: Palette = {
  scheme: 'light',
  canvas: '#FBFBFC',
  card: '#FFFFFF',
  cardFooter: '#F4F5F7',
  sunken: '#F0F1F4',
  sunkenEdge: '#E3E5EA',
  ink: '#1B1D21',
  inkSecondary: '#5D6470',
  inkTertiary: '#9BA1AA',
  hairline: '#E2E4E8',
  checkbox: '#B7BCC5',
  blue: '#2F7CF6',
  blueTop: '#5E9DFA',
  blueHeading: '#1F64D6',
  blueSoft: '#E6EFFE',
  star: '#F6BE1A',
  upcoming: '#EA4A6C',
  anytime: '#33A398',
  logbook: '#4BAE5B',
  amber: '#EF920B',
  amberInk: '#B36600',
  amberSoft: '#FFF2DA',
  danger: '#E5484D',
  badge: '#F2457A',
  evening: '#6A7DD0',
  circleButton: '#FFFFFF',
  backdrop: 'rgba(22,26,34,0.30)',
  grainOpacity: 0.6,
};

const dark: Palette = {
  scheme: 'dark',
  canvas: '#1C2028',
  card: '#272C35',
  cardFooter: '#22262E',
  sunken: '#242932',
  sunkenEdge: '#2F3541',
  ink: '#EDF0F4',
  inkSecondary: '#A6ADB8',
  inkTertiary: '#6F7785',
  hairline: '#313744',
  checkbox: '#5A6270',
  blue: '#3F87F7',
  blueTop: '#6AA4FA',
  blueHeading: '#6EA5F6',
  blueSoft: '#243650',
  star: '#F6C43A',
  upcoming: '#F0607E',
  anytime: '#4DB8AD',
  logbook: '#5EC06C',
  amber: '#F4A23A',
  amberInk: '#F6B456',
  amberSoft: '#3A2F1E',
  danger: '#F2686C',
  badge: '#F2457A',
  evening: '#8D9CE6',
  circleButton: '#2C313B',
  backdrop: 'rgba(0,0,0,0.5)',
  grainOpacity: 0.45,
};

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Layered shadows that give surfaces physical depth. */
export function depth(p: Palette) {
  const isLight = p.scheme === 'light';
  return {
    card: isLight
      ? '0 22px 48px rgba(17,27,45,0.20), 0 4px 10px rgba(17,27,45,0.08)'
      : '0 22px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.06)',
    circle: isLight
      ? '0 1px 3px rgba(17,27,45,0.10), 0 0 0 0.5px rgba(17,27,45,0.12)'
      : '0 1px 3px rgba(0,0,0,0.45), 0 0 0 0.5px rgba(255,255,255,0.10)',
    fab: isLight
      ? '0 10px 22px rgba(47,124,246,0.40), 0 2px 5px rgba(17,27,45,0.18), inset 0 1px 0 rgba(255,255,255,0.40)'
      : '0 10px 24px rgba(0,0,0,0.55), 0 2px 5px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.28)',
    pill: isLight
      ? '0 3px 8px rgba(47,124,246,0.32), inset 0 1px 0 rgba(255,255,255,0.35)'
      : '0 3px 8px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.22)',
    sunken: isLight
      ? 'inset 0 1px 3px rgba(17,27,45,0.07)'
      : 'inset 0 1px 3px rgba(0,0,0,0.40)',
  };
}

export function blueGradient(p: Palette): string {
  return `linear-gradient(180deg, ${p.blueTop} 0%, ${p.blue} 100%)`;
}
