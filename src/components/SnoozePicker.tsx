import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii } from '../theme/tokens';
import { SNOOZE_PRESETS } from '../types/task';

interface SnoozePickerProps {
  value: number;
  onChange: (minutes: number) => void;
  compact?: boolean;
}

export function SnoozePicker({
  value,
  onChange,
  compact = false,
}: SnoozePickerProps) {
  const select = (minutes: number) => {
    const clamped = Math.max(1, Math.min(60, minutes));
    void Haptics.selectionAsync();
    onChange(clamped);
  };

  return (
    <View style={styles.container}>
      <View style={styles.presetsRow}>
        {SNOOZE_PRESETS.map((preset) => {
          const active = value === preset;
          return (
            <Pressable
              key={preset}
              onPress={() => select(preset)}
              style={({ pressed }) => [
                styles.chip,
                compact && styles.chipCompact,
                active && styles.chipActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Snooze ${preset} minutes`}
            >
              <Text
                style={[
                  styles.chipText,
                  compact && styles.chipTextCompact,
                  active && styles.chipTextActive,
                ]}
              >
                {preset}m
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!compact && (
        <View style={styles.stepperRow}>
          <Text style={styles.stepperLabel}>Custom interval</Text>
          <View style={styles.stepperControls}>
            <Pressable
              onPress={() => select(value - 1)}
              style={({ pressed }) => [
                styles.stepBtn,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Decrease snooze by 1 minute"
            >
              <Ionicons name="remove" size={16} color={colors.ink} />
            </Pressable>
            <Text style={styles.stepperValue}>{value} min</Text>
            <Pressable
              onPress={() => select(value + 1)}
              style={({ pressed }) => [
                styles.stepBtn,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Increase snooze by 1 minute"
            >
              <Ionicons name="add" size={16} color={colors.ink} />
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surface,
  },
  chipCompact: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipActive: {
    backgroundColor: colors.amberSoft,
    borderColor: colors.amber,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  chipTextCompact: {
    fontSize: 12,
  },
  chipTextActive: {
    fontFamily: fonts.semibold,
    color: colors.amberInk,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  stepperLabel: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
    minWidth: 56,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.7,
  },
});
