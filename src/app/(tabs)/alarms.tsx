import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { scheduleTestAlarm } from '../../services/alertService';
import { useTasks } from '../../store/taskStore';
import { colors, fonts, radii } from '../../theme/tokens';
import { formatDueLabel, formatTimeShort } from '../../utils/smartTimeParser';

export default function AlarmsScreen() {
  const {
    tasks,
    settings,
    permissions,
    enableAlarmKit,
    enableNotifications,
    toggleAlertMode,
    snoozeTask,
  } = useTasks();
  const [testing, setTesting] = useState(false);

  const scheduledTasks = useMemo(() => {
    return tasks
      .filter((t) => !t.completed && t.dueAt && t.alertMode !== 'none')
      .sort(
        (a, b) =>
          (a.snoozedUntil ?? a.dueAt ?? 0) - (b.snoozedUntil ?? b.dueAt ?? 0)
      );
  }, [tasks]);

  const handleTestAlarm = async () => {
    setTesting(true);
    try {
      const res = await scheduleTestAlarm(settings.defaultSnoozeMinutes);
      if (res.backend === 'none') {
        Alert.alert(
          'Permissions needed',
          'Enable Alarms or Notifications so Rouse can deliver your test alert.'
        );
      } else {
        const channelName =
          res.backend === 'alarmkit' ? 'iOS AlarmKit' : 'Local Notification';
        Alert.alert(
          'Test alarm armed',
          `Fires in 10 seconds (${formatTimeShort(res.fireAt)}) via ${channelName} with ${settings.defaultSnoozeMinutes}m snooze.`
        );
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Alarms</Text>
        <Pressable
          onPress={() => void handleTestAlarm()}
          disabled={testing}
          style={({ pressed }) => [
            styles.testButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="play" size={13} color={colors.amberInk} />
          <Text style={styles.testButtonText}>Test 10s alarm</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* AlarmKit Engine Status Strip */}
        <View style={styles.statusPanel}>
          <View style={styles.statusRow}>
            <View style={styles.statusTextBlock}>
              <Text style={styles.statusTitle}>iOS Alarms API (AlarmKit)</Text>
              <Text style={styles.statusDesc}>
                {permissions.alarmKitStatus === 'authorized'
                  ? 'Active. Alarms break through Silent and Focus modes with custom snooze.'
                  : permissions.alarmKitSupported
                    ? 'Authorize AlarmKit to schedule native Lock Screen alarms with custom snooze.'
                    : 'Requires an iOS 26+ development build. Currently using Time-Sensitive Notifications with snooze actions.'}
              </Text>
            </View>
            {permissions.alarmKitSupported &&
              permissions.alarmKitStatus !== 'authorized' && (
                <Pressable
                  onPress={() => void enableAlarmKit()}
                  style={({ pressed }) => [
                    styles.enableBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.enableBtnText}>Enable</Text>
                </Pressable>
              )}
          </View>

          {permissions.notificationStatus !== 'granted' && (
            <View style={[styles.statusRow, styles.statusRowDivider]}>
              <View style={styles.statusTextBlock}>
                <Text style={styles.statusTitle}>Notifications</Text>
                <Text style={styles.statusDesc}>
                  Allow notifications for reminders and interactive snooze.
                </Text>
              </View>
              <Pressable
                onPress={() => void enableNotifications()}
                style={({ pressed }) => [
                  styles.enableBtnSecondary,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.enableBtnSecondaryText}>Allow</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Armed Alerts List */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Scheduled alerts</Text>
            <Text style={styles.sectionCount}>{scheduledTasks.length}</Text>
          </View>

          {scheduledTasks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No alerts armed</Text>
              <Text style={styles.emptyCopy}>
                Add a task with a time on Today to arm an alarm or notification.
              </Text>
            </View>
          ) : (
            <View style={styles.listSurface}>
              {scheduledTasks.map((task, idx) => {
                const target = task.snoozedUntil ?? task.dueAt!;
                const isAlarm = task.alertMode === 'alarm';
                return (
                  <Pressable
                    key={task.id}
                    onPress={() =>
                      router.push({
                        pathname: '/task/[id]',
                        params: { id: task.id },
                      })
                    }
                    style={({ pressed }) => [
                      styles.alarmRow,
                      idx < scheduledTasks.length - 1 && styles.rowDivider,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.alarmLeft}>
                      <Text style={styles.alarmClock}>
                        {formatTimeShort(target)}
                      </Text>
                      <Text style={styles.alarmTitle} numberOfLines={1}>
                        {task.title}
                      </Text>
                      <Text style={styles.alarmSub}>
                        {task.snoozedUntil
                          ? `Snoozed to ${formatDueLabel(target)}`
                          : formatDueLabel(target)}
                      </Text>
                    </View>

                    <View style={styles.alarmActions}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void toggleAlertMode(task.id);
                        }}
                        style={[
                          styles.modeTag,
                          isAlarm ? styles.modeTagAlarm : styles.modeTagNotify,
                        ]}
                      >
                        <Ionicons
                          name={isAlarm ? 'alarm' : 'notifications'}
                          size={12}
                          color={isAlarm ? colors.amberInk : colors.cobalt}
                        />
                        <Text
                          style={[
                            styles.modeTagText,
                            {
                              color: isAlarm ? colors.amberInk : colors.cobalt,
                            },
                          ]}
                        >
                          {isAlarm ? 'Alarm' : 'Notify'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void snoozeTask(task.id);
                        }}
                        style={({ pressed }) => [
                          styles.snoozePill,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.snoozePillText}>
                          Snooze {task.snoozeMinutes}m
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  testButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.amberInk,
  },
  scrollContent: {
    paddingBottom: 32,
    gap: 22,
  },
  statusPanel: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    paddingHorizontal: 20,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  statusRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  statusTextBlock: {
    flex: 1,
    gap: 3,
  },
  statusTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
  },
  statusDesc: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  enableBtn: {
    backgroundColor: colors.amber,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  enableBtnText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.surface,
  },
  enableBtnSecondary: {
    backgroundColor: colors.cobaltSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  enableBtnSecondaryText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.cobalt,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.muted,
  },
  sectionCount: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  listSurface: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  alarmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  rowPressed: {
    backgroundColor: colors.surfaceSubtle,
  },
  alarmLeft: {
    flex: 1,
    gap: 2,
  },
  alarmClock: {
    fontFamily: fonts.clockSemibold,
    fontSize: 20,
    color: colors.ink,
  },
  alarmTitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.ink,
  },
  alarmSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  alarmActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  modeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  modeTagAlarm: {
    backgroundColor: colors.amberSoft,
  },
  modeTagNotify: {
    backgroundColor: colors.cobaltSoft,
  },
  modeTagText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  snoozePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.canvas,
  },
  snoozePillText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    paddingHorizontal: 20,
    paddingVertical: 28,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
  },
  emptyCopy: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
