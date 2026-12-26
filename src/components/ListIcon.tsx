import React from 'react';
import { StyleSheet, View } from 'react-native';

import { usePalette } from '../theme/theme';
import { AppIcon, type IconName, resolveIconName } from './AppIcon';

export const LIST_COLORS = [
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

export const LIST_ICONS: IconName[] = [
  'list.bullet',
  'house.fill',
  'briefcase.fill',
  'cart.fill',
  'banknote.fill',
  'curlybraces',
  'building.2.fill',
  'heart.fill',
  'figure.run',
  'airplane',
  'car.fill',
  'book.fill',
  'graduationcap.fill',
  'fork.knife',
  'cup.and.saucer.fill',
  'music.note',
  'gamecontroller.fill',
  'film.fill',
  'camera.fill',
  'lightbulb.fill',
  'sparkles',
  'flag.fill',
  'bookmark.fill',
  'star.fill',
  'repeat',
  'person.fill',
  'person.2.fill',
  'pawprint.fill',
  'leaf.fill',
  'cross.case.fill',
  'dumbbell.fill',
  'wallet.bifold.fill',
  'creditcard.fill',
  'wrench.and.screwdriver.fill',
  'hammer.fill',
  'globe',
];

export const DEFAULT_LIST_ICON: IconName = 'list.bullet';

export function ListIcon({
  icon,
  color,
  size = 30,
}: {
  icon?: string;
  color?: string;
  size?: number;
}) {
  const p = usePalette();
  const bg = color ?? p.blue;
  const resolvedIcon = resolveIconName(icon, DEFAULT_LIST_ICON);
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
      <AppIcon name={resolvedIcon} size={glyphSize} color="#FFFFFF" weight="semibold" />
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
