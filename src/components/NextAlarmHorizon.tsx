import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii } from '../theme/tokens';
import type { TaskItem } from '../types/task';
import { formatCountdown, formatDueLabel } from '../utils/smartTimeParser';

interface NextAlarmHorizonProps {
  task: TaskItem;
  onPress: () => void;
  onSnooze: () => void;
}

export function NextAlarmHorizon({
  task,
  onPress,
  onSnooze,
}: NextAlarmHorizonProps) {
  const targetMs = task.snoozedUntil ?? task.dueAt ?? 0;
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!targetMs) return null;

  const isOverdue = targetMs <= nowMs;
  const countdown = isOverdue ? 'Due now' : formatCountdown(targetMs, nowMs);
  const isSnoozed = Boolean(task.snoozedUntil && task.snoozedUntil > nowMs);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <View style={styles.leftMeta}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isOverdue ? colors.danger : colors.amber },
            ]}
          />
          <Text style={styles.metaText}>
            {isSnoozed
              ? `Snoozed alarm, ${formatDueLabel(targetMs)}`
              : `Next alarm, ${formatDueLabel(targetMs)}`}
          </Text>
        </View>
        <Text style={styles.backendTag}>
          {task.scheduledBackend === 'alarmkit' ? 'AlarmKit' : 'Alert'}
        </Text>
      </View>

      <View style={styles.bodyRow}>
        <View style={styles.titleBlock}>
          <Text
            style={[
              styles.countdown,
              isOverdue && { color: colors.danger },
            ]}
          >
            {countdown}
          </Text>
          <Text style={styles.taskTitle} numberOfLines={1}>
            {task.title}
          </Text>
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onSnooze();
          }}
          style={({ pressed }) => [
            styles.snoozeButton,
            pressed && styles.pressed,
          ]}
          accessibilityLabel={`Snooze for ${task.snoozeMinutes} minutes`}
        >
          <Ionicons name="alarm-outline" size={15} color={colors.amberInk} />
          <Text style={styles.snoozeButtonText}>
            Snooze {task.snoozeMinutes}m
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.hairline,
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  metaText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  backendTag: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.amberInk,
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 3,
  },
  countdown: {
    fontFamily: fonts.clockSemibold,
    fontSize: 28,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  taskTitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.inkSecondary,
  },
  snoozeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: colors.amberBorder,
  },
  snoozeButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.amberInk,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.72,
  },
});
