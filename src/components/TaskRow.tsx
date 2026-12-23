import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii } from '../theme/tokens';
import type { TaskItem } from '../types/task';
import { formatDueLabel } from '../utils/smartTimeParser';

interface TaskRowProps {
  task: TaskItem;
  onToggleComplete: () => void;
  onPress: () => void;
  onSnooze?: () => void;
  showDivider?: boolean;
}

export function TaskRow({
  task,
  onToggleComplete,
  onPress,
  onSnooze,
  showDivider = true,
}: TaskRowProps) {
  const effectiveTime = task.snoozedUntil ?? task.dueAt;
  const now = Date.now();
  const isOverdue =
    !task.completed && Boolean(effectiveTime && effectiveTime < now);
  const isSnoozed =
    !task.completed && Boolean(task.snoozedUntil && task.snoozedUntil > now);

  const ringColor = task.completed
    ? colors.success
    : isOverdue
      ? colors.danger
      : task.alertMode === 'alarm' && effectiveTime
        ? colors.amber
        : task.alertMode === 'notification' && effectiveTime
          ? colors.cobalt
          : colors.hairlineStrong;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        showDivider && styles.divider,
        pressed && styles.pressed,
      ]}
    >
      <Pressable
        onPress={(e) => {
          e.stopPropagation();
          onToggleComplete();
        }}
        hitSlop={10}
        style={[
          styles.checkRing,
          { borderColor: ringColor },
          task.completed && styles.checkRingDone,
        ]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: task.completed }}
        accessibilityLabel={`Mark ${task.title} as ${task.completed ? 'incomplete' : 'complete'}`}
      >
        {task.completed && (
          <Ionicons name="checkmark" size={14} color={colors.surface} />
        )}
      </Pressable>

      <View style={styles.content}>
        <Text
          style={[styles.title, task.completed && styles.titleDone]}
          numberOfLines={2}
        >
          {task.title}
        </Text>

        {effectiveTime ? (
          <View style={styles.metaRow}>
            <Text
              style={[
                styles.timeText,
                isOverdue && styles.timeOverdue,
                isSnoozed && styles.timeSnoozed,
                task.completed && styles.timeDone,
              ]}
            >
              {isSnoozed
                ? `Snoozed to ${formatDueLabel(effectiveTime)}`
                : formatDueLabel(effectiveTime)}
            </Text>

            {!task.completed && task.alertMode === 'alarm' && (
              <View style={styles.alarmPill}>
                <Ionicons name="alarm" size={11} color={colors.amberInk} />
                <Text style={styles.alarmPillText}>{task.snoozeMinutes}m</Text>
              </View>
            )}

            {!task.completed && task.alertMode === 'notification' && (
              <View style={styles.notifyPill}>
                <Ionicons
                  name="notifications"
                  size={11}
                  color={colors.cobalt}
                />
                <Text style={styles.notifyPillText}>{task.snoozeMinutes}m</Text>
              </View>
            )}
          </View>
        ) : task.notes ? (
          <Text style={styles.notesPreview} numberOfLines={1}>
            {task.notes}
          </Text>
        ) : null}
      </View>

      {isOverdue && onSnooze ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onSnooze();
          }}
          style={({ pressed }) => [
            styles.quickSnooze,
            pressed && styles.pressed,
          ]}
          accessibilityLabel={`Snooze for ${task.snoozeMinutes} minutes`}
        >
          <Text style={styles.quickSnoozeText}>+{task.snoozeMinutes}m</Text>
        </Pressable>
      ) : (
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.hairlineStrong}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    gap: 14,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  pressed: {
    backgroundColor: colors.surfaceSubtle,
  },
  checkRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkRingDone: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  titleDone: {
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  timeOverdue: {
    color: colors.danger,
    fontFamily: fonts.medium,
  },
  timeSnoozed: {
    color: colors.amberInk,
    fontFamily: fonts.medium,
  },
  timeDone: {
    color: colors.muted,
  },
  alarmPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.amberSoft,
  },
  alarmPillText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.amberInk,
    fontVariant: ['tabular-nums'],
  },
  notifyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.cobaltSoft,
  },
  notifyPillText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.cobalt,
    fontVariant: ['tabular-nums'],
  },
  notesPreview: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  quickSnooze: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: colors.amberBorder,
  },
  quickSnoozeText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.amberInk,
    fontVariant: ['tabular-nums'],
  },
});
