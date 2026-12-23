import * as Linking from 'expo-linking';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SnoozePicker } from '../../components/SnoozePicker';
import { useTasks } from '../../store/taskStore';
import { colors, fonts, radii } from '../../theme/tokens';
import type { AlertMode } from '../../types/task';

export default function SettingsScreen() {
  const {
    settings,
    permissions,
    updateSettings,
    enableAlarmKit,
    enableNotifications,
  } = useTasks();

  const alertOptions: { value: AlertMode; label: string; desc: string }[] = [
    {
      value: 'alarm',
      label: 'Alarm (AlarmKit)',
      desc: 'Full iOS alarm with custom snooze duration',
    },
    {
      value: 'notification',
      label: 'Notification',
      desc: 'Standard iOS banner with Snooze and Done actions',
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Default Snooze Duration */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Default snooze duration</Text>
          <View style={styles.panel}>
            <Text style={styles.panelLead}>
              Applied to new alarms and snooze actions. You can still override
              this per task.
            </Text>
            <SnoozePicker
              value={settings.defaultSnoozeMinutes}
              onChange={(minutes) =>
                void updateSettings({ defaultSnoozeMinutes: minutes })
              }
            />
          </View>
        </View>

        {/* Default Alert Style */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Default alert style</Text>
          <View style={styles.listPanel}>
            {alertOptions.map((opt, idx) => {
              const selected = settings.defaultAlertMode === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() =>
                    void updateSettings({ defaultAlertMode: opt.value })
                  }
                  style={[
                    styles.optionRow,
                    idx < alertOptions.length - 1 && styles.divider,
                  ]}
                >
                  <View style={styles.optionText}>
                    <Text style={styles.rowTitle}>{opt.label}</Text>
                    <Text style={styles.rowSub}>{opt.desc}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterActive,
                    ]}
                  >
                    {selected && <View style={styles.radioInner} />}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Smart Time Detection */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>Smart time detection</Text>
          <View style={styles.listPanel}>
            <View style={[styles.toggleRow, styles.divider]}>
              <View style={styles.optionText}>
                <Text style={styles.rowTitle}>Detect times as you type</Text>
                <Text style={styles.rowSub}>
                  Recognizes phrases like "in 20m", "tomorrow 7:30am", "Fri 4pm",
                  and "snooze 10m".
                </Text>
              </View>
              <Switch
                value={settings.smartTimeDetectionEnabled}
                onValueChange={(val) =>
                  void updateSettings({ smartTimeDetectionEnabled: val })
                }
                trackColor={{ false: colors.hairlineStrong, true: colors.cobalt }}
              />
            </View>

            <View style={styles.toggleRow}>
              <View style={styles.optionText}>
                <Text style={styles.rowTitle}>Haptic feedback</Text>
                <Text style={styles.rowSub}>
                  Tactile confirmation when completing tasks or arming alarms.
                </Text>
              </View>
              <Switch
                value={settings.hapticsEnabled}
                onValueChange={(val) =>
                  void updateSettings({ hapticsEnabled: val })
                }
                trackColor={{ false: colors.hairlineStrong, true: colors.cobalt }}
              />
            </View>
          </View>
        </View>

        {/* System Permissions */}
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>iOS permissions</Text>
          <View style={styles.listPanel}>
            <View style={[styles.optionRow, styles.divider]}>
              <View style={styles.optionText}>
                <Text style={styles.rowTitle}>AlarmKit</Text>
                <Text style={styles.rowSub}>
                  Status: {permissions.alarmKitStatus}
                </Text>
              </View>
              {permissions.alarmKitSupported &&
                permissions.alarmKitStatus !== 'authorized' && (
                  <Pressable
                    onPress={() => void enableAlarmKit()}
                    style={styles.smallBtn}
                  >
                    <Text style={styles.smallBtnText}>Authorize</Text>
                  </Pressable>
                )}
            </View>

            <View style={[styles.optionRow, styles.divider]}>
              <View style={styles.optionText}>
                <Text style={styles.rowTitle}>Notifications</Text>
                <Text style={styles.rowSub}>
                  Status: {permissions.notificationStatus}
                </Text>
              </View>
              {permissions.notificationStatus !== 'granted' && (
                <Pressable
                  onPress={() => void enableNotifications()}
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnText}>Allow</Text>
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => void Linking.openSettings()}
              style={styles.optionRow}
            >
              <Text style={styles.linkText}>Open iOS Settings</Text>
            </Pressable>
          </View>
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
  scrollContent: {
    paddingBottom: 36,
    gap: 24,
  },
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.muted,
    paddingHorizontal: 20,
  },
  panel: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 14,
  },
  panelLead: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  listPanel: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    paddingHorizontal: 20,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  optionText: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.ink,
  },
  rowSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: colors.cobalt,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.cobalt,
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.cobaltSoft,
  },
  smallBtnText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.cobalt,
  },
  linkText: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.cobalt,
  },
});
