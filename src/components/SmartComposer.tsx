import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTasks } from '../store/taskStore';
import { colors, fonts, radii } from '../theme/tokens';
import type { AlertMode } from '../types/task';
import { formatDueLabel, parseSmartTime } from '../utils/smartTimeParser';
import { SnoozePicker } from './SnoozePicker';

interface SmartComposerProps {
  externalDraft?: string;
  onExternalDraftConsumed?: () => void;
}

export function SmartComposer({
  externalDraft,
  onExternalDraftConsumed,
}: SmartComposerProps) {
  const { addTask, settings } = useTasks();

  const [text, setText] = useState('');
  const [ignoreDetected, setIgnoreDetected] = useState(false);
  const [alertMode, setAlertMode] = useState<AlertMode>(
    settings.defaultAlertMode
  );
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(
    settings.defaultSnoozeMinutes
  );
  const [showSnoozeRow, setShowSnoozeRow] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    setAlertMode(settings.defaultAlertMode);
    setSnoozeMinutes(settings.defaultSnoozeMinutes);
  }, [settings.defaultAlertMode, settings.defaultSnoozeMinutes]);

  useEffect(() => {
    if (externalDraft) {
      setText(externalDraft);
      setIgnoreDetected(false);
      onExternalDraftConsumed?.();
    }
  }, [externalDraft, onExternalDraftConsumed]);

  const smartMatch = useMemo(() => {
    if (!settings.smartTimeDetectionEnabled || ignoreDetected) return null;
    return parseSmartTime(text);
  }, [text, settings.smartTimeDetectionEnabled, ignoreDetected]);

  // If user typed an inline snooze like "snooze 10m", adopt it automatically
  const effectiveSnooze = smartMatch?.detectedSnoozeMinutes ?? snoozeMinutes;

  const canSubmit = text.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;

    const title = smartMatch?.cleanTitle || text.trim();
    const dueAt = smartMatch?.dueAt;

    await addTask({
      title,
      dueAt,
      alertMode: dueAt ? alertMode : 'none',
      snoozeMinutes: effectiveSnooze,
      detectedPhrase: smartMatch?.matchedText,
    });

    setText('');
    setIgnoreDetected(false);
    setShowSnoozeRow(false);
    Keyboard.dismiss();
  };

  const cycleAlertMode = () => {
    void Haptics.selectionAsync();
    setAlertMode((prev) =>
      prev === 'alarm' ? 'notification' : prev === 'notification' ? 'none' : 'alarm'
    );
  };

  return (
    <View style={styles.wrapper}>
      {/* Live Smart Time Detection Banner */}
      {smartMatch && (
        <View style={styles.detectionBar}>
          <View style={styles.detectionLeft}>
            <View style={styles.detectedPill}>
              <Ionicons name="sparkles" size={12} color={colors.cobalt} />
              <Text style={styles.detectedPillText}>
                {smartMatch.isRelative && smartMatch.relativeLabel
                  ? `${smartMatch.relativeLabel}, ${formatDueLabel(smartMatch.dueAt)}`
                  : formatDueLabel(smartMatch.dueAt)}
              </Text>
            </View>
            <Text style={styles.detectedQuote} numberOfLines={1}>
              from "{smartMatch.matchedText}"
            </Text>
          </View>
          <Pressable
            onPress={() => setIgnoreDetected(true)}
            hitSlop={8}
            accessibilityLabel="Clear detected time"
          >
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        </View>
      )}

      {/* Optional inline snooze picker */}
      {showSnoozeRow && (
        <View style={styles.snoozeDrawer}>
          <Text style={styles.snoozeDrawerLabel}>Snooze interval</Text>
          <SnoozePicker
            value={effectiveSnooze}
            onChange={(m) => {
              setSnoozeMinutes(m);
              setShowSnoozeRow(false);
            }}
            compact
          />
        </View>
      )}

      {/* Input Row */}
      <View style={[styles.inputRow, isFocused && styles.inputRowFocused]}>
        <TextInput
          value={text}
          onChangeText={(next) => {
            setText(next);
            if (ignoreDetected && next.trim() === '') {
              setIgnoreDetected(false);
            }
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onSubmitEditing={handleSubmit}
          placeholder='Add a task, e.g. "Call Maya in 20m"'
          placeholderTextColor={colors.muted}
          style={styles.input}
          returnKeyType="done"
          blurOnSubmit={false}
        />

        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.addButton,
            !canSubmit && styles.addButtonDisabled,
            pressed && canSubmit && styles.pressed,
          ]}
          accessibilityLabel="Add task"
        >
          <Text
            style={[
              styles.addButtonText,
              !canSubmit && styles.addButtonTextDisabled,
            ]}
          >
            Add
          </Text>
        </Pressable>
      </View>

      {/* Alert Mode & Snooze Controls (visible when typing or focused) */}
      {(isFocused || text.length > 0 || Boolean(smartMatch)) && (
        <View style={styles.controlsRow}>
          <Pressable
            onPress={cycleAlertMode}
            style={({ pressed }) => [
              styles.controlChip,
              alertMode === 'alarm' && styles.controlChipAlarm,
              alertMode === 'notification' && styles.controlChipNotify,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={
                alertMode === 'alarm'
                  ? 'alarm'
                  : alertMode === 'notification'
                    ? 'notifications'
                    : 'notifications-off-outline'
              }
              size={14}
              color={
                alertMode === 'alarm'
                  ? colors.amberInk
                  : alertMode === 'notification'
                    ? colors.cobalt
                    : colors.muted
              }
            />
            <Text
              style={[
                styles.controlChipText,
                alertMode === 'alarm' && { color: colors.amberInk },
                alertMode === 'notification' && { color: colors.cobalt },
              ]}
            >
              {alertMode === 'alarm'
                ? 'Alarm'
                : alertMode === 'notification'
                  ? 'Notification'
                  : 'No alert'}
            </Text>
          </Pressable>

          {alertMode !== 'none' && (
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setShowSnoozeRow((v) => !v);
              }}
              style={({ pressed }) => [
                styles.controlChip,
                showSnoozeRow && styles.controlChipAlarm,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="timer-outline"
                size={14}
                color={showSnoozeRow ? colors.amberInk : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.controlChipText,
                  showSnoozeRow && { color: colors.amberInk },
                ]}
              >
                Snooze {effectiveSnooze}m
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
  },
  detectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detectionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.cobaltSoft,
    borderWidth: 1,
    borderColor: colors.cobaltBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  detectedPillText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.cobalt,
    fontVariant: ['tabular-nums'],
  },
  detectedQuote: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  snoozeDrawer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
  },
  snoozeDrawerLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.canvas,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  inputRowFocused: {
    borderColor: colors.cobalt,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 6,
  },
  addButton: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  addButtonDisabled: {
    backgroundColor: colors.surfaceSubtle,
  },
  addButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.surface,
  },
  addButtonTextDisabled: {
    color: colors.muted,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
  controlChipAlarm: {
    backgroundColor: colors.amberSoft,
    borderColor: colors.amberBorder,
  },
  controlChipNotify: {
    backgroundColor: colors.cobaltSoft,
    borderColor: colors.cobaltBorder,
  },
  controlChipText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.72,
  },
});
