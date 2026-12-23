import { Picker } from '@react-native-picker/picker';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '../theme/theme';
import { SNOOZE_PRESETS } from '../types/task';

const SNOOZE_MINUTES = Array.from({ length: 60 }, (_, i) => i + 1);

interface SnoozePickerProps {
  value: number;
  onChange: (minutes: number) => void;
  /** Compact preset chips for inline quick-entry card; false renders the native iOS wheel */
  compact?: boolean;
}

export function SnoozePicker({
  value,
  onChange,
  compact = false,
}: SnoozePickerProps) {
  const p = usePalette();
  const clamped = Math.max(1, Math.min(60, value || 9));

  if (compact) {
    return (
      <View style={styles.row}>
        {SNOOZE_PRESETS.map((preset) => {
          const active = clamped === preset;
          return (
            <Pressable
              key={preset}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(preset);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Snooze ${preset} minutes`}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: active ? p.amberSoft : p.sunken,
                  borderColor: active ? p.amber : 'transparent',
                },
                pressed && { opacity: 0.6 },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? p.amberInk : p.inkSecondary },
                  active && { fontWeight: '700' },
                ]}
              >
                {preset} min
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.wheelWrap}>
      <Picker
        selectedValue={clamped}
        onValueChange={(nextVal) => {
          const mins = Number(nextVal);
          if (!Number.isNaN(mins) && mins !== clamped) {
            onChange(mins);
          }
        }}
        itemStyle={
          Platform.OS === 'ios'
            ? {
                color: p.ink,
                fontSize: 22,
                height: 196,
              }
            : undefined
        }
        style={styles.picker}
      >
        {SNOOZE_MINUTES.map((m) => (
          <Picker.Item key={m} label={`${m} min`} value={m} color={p.ink} />
        ))}
      </Picker>
    </View>
  );
}

const styles = StyleSheet.create({
  wheelWrap: {
    width: '100%',
    overflow: 'hidden',
  },
  picker: {
    width: '100%',
    height: 196,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
