import { SymbolView, type SymbolWeight } from 'expo-symbols';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

export type IconName = SFSymbol;

/** Legacy Ionicons → SF Symbol fallback map for any previously saved list icons */
const LEGACY_ICON_MAP: Record<string, SFSymbol> = {
  list: 'list.bullet',
  'list-outline': 'list.bullet',
  home: 'house.fill',
  briefcase: 'briefcase.fill',
  cart: 'cart.fill',
  cash: 'banknote.fill',
  'code-slash': 'curlybraces',
  business: 'building.2.fill',
  heart: 'heart.fill',
  fitness: 'figure.run',
  airplane: 'airplane',
  car: 'car.fill',
  book: 'book.fill',
  school: 'graduationcap.fill',
  restaurant: 'fork.knife',
  cafe: 'cup.and.saucer.fill',
  'musical-notes': 'music.note',
  'game-controller': 'gamecontroller.fill',
  film: 'film.fill',
  camera: 'camera.fill',
  bulb: 'lightbulb.fill',
  sparkles: 'sparkles',
  flag: 'flag.fill',
  bookmark: 'bookmark.fill',
  star: 'star.fill',
  repeat: 'repeat',
  person: 'person.fill',
  people: 'person.2.fill',
  paw: 'pawprint.fill',
  leaf: 'leaf.fill',
  medkit: 'cross.case.fill',
  barbell: 'dumbbell.fill',
  wallet: 'wallet.bifold.fill',
  card: 'creditcard.fill',
  construct: 'wrench.and.screwdriver.fill',
  hammer: 'hammer.fill',
  globe: 'globe',
  cube: 'cube.fill',
};

export function resolveIconName(name: string | undefined, fallback: SFSymbol = 'list.bullet'): SFSymbol {
  if (!name) return fallback;
  return LEGACY_ICON_MAP[name] ?? (name as SFSymbol);
}

export function AppIcon({
  name,
  size = 20,
  color,
  weight = 'medium',
  style,
}: {
  name: IconName;
  size?: number;
  color: string;
  weight?: SymbolWeight;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={style}
    />
  );
}
