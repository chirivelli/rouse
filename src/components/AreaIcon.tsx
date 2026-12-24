import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { usePalette } from '../theme/theme';
import type { IconName } from './Chrome';

export const AREA_COLORS = [
  '#2F7CF6', // Blue
  '#5E5CE6', // Indigo
  '#AF52DE', // Purple
  '#F2457A', // Pink
  '#E5484D', // Red
  '#F57C00', // Orange
  '#F6BE1A', // Amber / Yellow
  '#4BAE5B', // Green
  '#33A398', // Teal
  '#32ADE6', // Sky
  '#A2845E', // Warm Brown
  '#6E7889', // Slate
] as const;

export const AREA_ICONS: IconName[] = [
  'home',
  'briefcase',
  'cart',
  'cash',
  'code-slash',
  'business',
  'heart',
  'fitness',
  'airplane',
  'car',
  'book',
  'school',
  'restaurant',
  'cafe',
  'musical-notes',
  'game-controller',
  'film',
  'camera',
  'bulb',
  'sparkles',
  'flag',
  'bookmark',
  'star',
  'repeat',
  'person',
  'people',
  'paw',
  'leaf',
  'medkit',
  'barbell',
  'wallet',
  'card',
  'construct',
  'hammer',
  'globe',
  'cube',
];

export const DEFAULT_AREA_ICON: IconName = 'cube';

export function AreaIcon({
  icon,
  color,
  size = 30,
}: {
  icon?: string;
  color?: string;
  size?: number;
}) {
  const p = usePalette();
  const bg = color ?? p.inkTertiary;
  const resolvedIcon = (icon || DEFAULT_AREA_ICON) as IconName;
  const glyphSize = Math.round(size * 0.54);

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
      ]}
    >
      <Ionicons name={resolvedIcon} size={glyphSize} color="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.24)',
  },
});
